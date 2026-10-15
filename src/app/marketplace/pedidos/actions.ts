"use server";

import { auth } from "@/auth";
import { getSupabaseAdmin, supabaseErrorMessage } from "@/lib/supabase-admin";
import { notifyOrderRegisteredInFactory, notifyOrderStatusChanged } from "@/lib/notifications/events";
import { MARKETPLACE_STATUS_TO_FACTORY } from "@/config/factory-order-status";
import { MarketplaceOrder } from "@/types/marketplace.types";
import { BalanceApproval } from "@/types/customer-finance";

export type OrdersResult = { ok: true; data: MarketplaceOrder[] } | { ok: false; error: string };

async function requireAdmin(): Promise<string | null> {
  const session = await auth();
  if (!session?.user) return "Sessão expirada — faça login novamente.";
  if (session.user.access_level !== "administrator") {
    return "Apenas administradores podem ver os pedidos da loja.";
  }
  return null;
}

export type ActionResult = { ok: true } | { ok: false; error: string };

const API_BASE = (
  process.env.CORE_API_URL ??
  process.env.NEXT_PUBLIC_API_URL ??
  "http://localhost:3001/api/v1"
).replace(/\/$/, "");

// Transições de status permitidas na central (Etapa 10).
const STATUS_TRANSITIONS: Record<string, string[]> = {
  awaiting_payment: ["cancelled"],
  paid: ["cancelled"], // avança para confirmed via "Registrar na fábrica"
  pending: ["cancelled"], // fluxo antigo, idem
  confirmed: ["in_production", "cancelled"],
  in_production: ["shipped", "cancelled"],
  shipped: ["delivered"],
  delivered: [],
  payment_expired: [],
  cancelled: []
};

export async function getMarketplaceOrders(): Promise<OrdersResult> {
  const denied = await requireAdmin();
  if (denied) return { ok: false, error: denied };
  try {
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from("orders")
      .select(
        `id, customer_id, status, subtotal, total, notes, factory_order_id, created_at,
         payment_method, balance_purchase_id, balance_environment, balance_debt_cents,
         customers(full_name, phone, cpf),
         customer_addresses(street, number, complement, neighborhood, city, state, zip_code),
         order_items(quantity, unit_price, product_marketplace_config(display_title, factory_sku, factory_product_id))`
      )
      .order("created_at", { ascending: false })
      .retry(false)
      .abortSignal(AbortSignal.timeout(10_000));
    if (error) return { ok: false, error: supabaseErrorMessage(error) };

    const orders = (data ?? []) as unknown as MarketplaceOrder[];

    // Email vive em auth.users, não na tabela customers — resolve via admin API.
    try {
      const { data: usersPage } = await supabase.auth.admin.listUsers({
        page: 1,
        perPage: 1000
      });
      const emailById = new Map((usersPage?.users ?? []).map((u) => [u.id, u.email ?? null]));
      for (const order of orders) {
        order.customer_email = emailById.get((order as unknown as { customer_id?: string }).customer_id ?? "") ?? null;
      }
    } catch {
      // sem email não é bloqueante
    }

    return { ok: true, data: orders };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? supabaseErrorMessage(e) : "Erro inesperado."
    };
  }
}

async function coreApiFetch(path: string, init: RequestInit, accessToken: string) {
  const resp = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
      ...(init.headers ?? {})
    },
    cache: "no-store"
  });
  const text = await resp.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    // resposta não-JSON
  }
  if (!resp.ok) {
    const message = (json as { message?: string })?.message ?? `core-api respondeu ${resp.status} em ${path}`;
    throw new Error(message);
  }
  return json;
}

const onlyDigits = (v: string | null | undefined) => (v ?? "").replace(/\D/g, "");

/**
 * Registra um pedido do marketplace na fábrica (Etapa 10):
 * cria/reusa o Customer espelho (decisão 3a), cria o Order no core-api e
 * grava o vínculo + status "confirmed" no Supabase.
 */
export async function registerOrderInFactory(orderId: string): Promise<ActionResult> {
  const denied = await requireAdmin();
  if (denied) return { ok: false, error: denied };

  const session = await auth();
  const accessToken = session?.user?.accessToken;
  if (!accessToken) return { ok: false, error: "Sessão sem token de acesso à API da fábrica." };

  try {
    const supabase = getSupabaseAdmin();

    const { data: order, error } = await supabase
      .from("orders")
      .select(
        `id, customer_id, status, total, notes, factory_order_id, created_at,
         payment_method, balance_purchase_id, balance_environment, balance_debt_cents,
         customers(full_name, phone, cpf),
         customer_addresses(street, number, complement, neighborhood, city, state, zip_code),
         order_items(quantity, unit_price, product_marketplace_config(display_title, factory_sku, factory_product_id)),
         order_payments(amount, status, paid_at)`
      )
      .eq("id", orderId)
      .maybeSingle();
    if (error) return { ok: false, error: error.message };
    if (!order) return { ok: false, error: "Pedido não encontrado." };

    const o = order as unknown as MarketplaceOrder & { customer_id: string };
    // A compra com saldo já tem cliente e autorização financeira no Core. O registro
    // atômico reutiliza esse vínculo e nunca transforma o crédito aprovado em recebimento.
    if (o.payment_method === "account_balance") {
      if (!o.balance_purchase_id || !/^[0-9a-f-]{36}$/i.test(o.balance_purchase_id)) {
        return { ok: false, error: "Pedido sem solicitação de saldo válida. Confira a integração financeira." };
      }
      const purchase = (await coreApiFetch(
        `/customer-finance/approvals/${o.balance_purchase_id}`,
        { method: "GET" },
        accessToken
      )) as BalanceApproval;
      if (
        purchase.external_order_id !== o.id ||
        purchase.external_customer_id !== o.customer_id ||
        purchase.environment !== o.balance_environment ||
        purchase.amount_cents !== Math.round(Number(o.total) * 100)
      ) {
        return {
          ok: false,
          error: "O pedido difere da solicitação financeira. Revise os dados antes de registrar na fábrica."
        };
      }
      if (purchase.status !== "APPROVED")
        return {
          ok: false,
          error: "A continuidade deste pedido depende da aprovação da Pontalti em Financeiro → Aprovações de pedidos."
        };
      if (o.order_items.some((item) => !item.product_marketplace_config))
        return { ok: false, error: "Há produto removido da loja. Revise o pedido antes de registrá-lo." };
      const registered = (await coreApiFetch(
        `/customer-finance/approvals/${purchase.id}/register-order`,
        {
          method: "POST",
          body: JSON.stringify({
            version: purchase.version,
            products: o.order_items.map((item) => ({
              id: item.product_marketplace_config!.factory_product_id,
              quantity: item.quantity,
              unit_price: Number(item.unit_price)
            }))
          })
        },
        accessToken
      )) as { core_order_id: number };
      if (!registered.core_order_id)
        throw new Error("A fábrica não retornou o vínculo do pedido. Atualize a solicitação antes de repetir.");
      if (o.factory_order_id && o.factory_order_id !== registered.core_order_id)
        throw new Error("O pedido já possui outro vínculo com a fábrica. Confira a integração financeira.");
      if (!o.factory_order_id) {
        const { error: linkError } = await supabase
          .from("orders")
          .update({ factory_order_id: registered.core_order_id, status: "confirmed" })
          .eq("id", o.id)
          .is("factory_order_id", null);
        if (linkError)
          return {
            ok: false,
            error: `Pedido #${registered.core_order_id} registrado na fábrica. Falhou a atualização da loja; repita a sincronização para recuperar o mesmo pedido.`
          };
        await notifyOrderRegisteredInFactory(o.id, registered.core_order_id);
      }
      return { ok: true };
    }
    if (o.factory_order_id) {
      return {
        ok: false,
        error: `Este pedido já está registrado na fábrica (#${o.factory_order_id}).`
      };
    }
    if (!["paid", "pending"].includes(o.status)) {
      return {
        ok: false,
        error: "Só é possível registrar pedidos pagos (ou do fluxo antigo)."
      };
    }

    const missingProduct = o.order_items.find((i) => !i.product_marketplace_config);
    if (missingProduct) {
      return {
        ok: false,
        error: "Há item cujo produto foi removido da loja — não é possível registrar."
      };
    }

    const cpfDigits = onlyDigits(o.customers?.cpf);
    if (!cpfDigits) {
      return {
        ok: false,
        error:
          "O cliente não tem CPF cadastrado, e a fábrica exige CPF ou CNPJ. Peça ao cliente para preencher o CPF em Minha conta → Meus dados."
      };
    }

    // Email do cliente (auth.users)
    let email: string | null = null;
    try {
      const { data: userData } = await supabase.auth.admin.getUserById(o.customer_id);
      email = userData?.user?.email ?? null;
    } catch {
      // segue sem email
    }

    // 1. Reusar Customer espelho se já existir (match por CPF)
    let factoryCustomerId: number | null = null;
    const listResp = (await coreApiFetch("/customers", { method: "GET" }, accessToken)) as
      | { data?: { id: number; cpf?: string | null }[] }
      | { id: number; cpf?: string | null }[]
      | null;
    const customersList = Array.isArray(listResp) ? listResp : listResp?.data ?? [];
    const existing = customersList.find((c) => onlyDigits(c.cpf) === cpfDigits);
    if (existing) factoryCustomerId = existing.id;

    // 2. Criar o espelho se necessário
    if (!factoryCustomerId) {
      const address = o.customer_addresses;
      if (!address) return { ok: false, error: "Pedido sem endereço de entrega." };
      const phoneDigits = onlyDigits(o.customers?.phone);
      const addressNumber = parseInt(onlyDigits(address.number), 10);

      const payload: Record<string, unknown> = {
        name: o.customers?.full_name ?? "Cliente Marketplace",
        status: 1,
        store_name: "Marketplace",
        deliver: true,
        pontalti: false,
        secondary_line: false,
        credit_limit: 0,
        debts: 0, // exigido pelo Prisma (sem default) apesar de ausente no Yup
        cpf: cpfDigits,
        address: {
          zip_code: address.zip_code,
          neighborhood: address.neighborhood,
          public_place: address.street,
          city: address.city,
          state: address.state,
          complement: address.complement ?? undefined,
          address_number: Number.isFinite(addressNumber) ? addressNumber : 0
        }
      };
      if (email) payload.email = email;
      if (phoneDigits.length === 11) payload.cel_number = phoneDigits;
      else if (phoneDigits.length === 10) payload.phone = phoneDigits;

      const created = (await coreApiFetch(
        "/customers",
        { method: "POST", body: JSON.stringify(payload) },
        accessToken
      )) as { id?: number; data?: { id?: number } } | null;
      factoryCustomerId = created?.id ?? created?.data?.id ?? null;
      if (!factoryCustomerId)
        return {
          ok: false,
          error: "A fábrica não retornou o id do cliente criado."
        };
    }

    // 3. Criar o Order na fábrica
    const orderPayload = {
      order: {
        final_price: Number(o.total),
        discount: 0,
        date: new Date().toISOString(),
        customer_id: factoryCustomerId
      },
      products: o.order_items.map((i) => ({
        id: i.product_marketplace_config!.factory_product_id,
        quantity: i.quantity,
        unit_price: Number(i.unit_price)
      }))
    };
    const createdOrder = (await coreApiFetch(
      "/orders",
      { method: "POST", body: JSON.stringify(orderPayload) },
      accessToken
    )) as {
      order?: { id?: number };
      id?: number;
      data?: { id?: number };
    } | null;
    // POST /orders responde { order: {...}, products: [...] }
    const factoryOrderId = createdOrder?.order?.id ?? createdOrder?.id ?? createdOrder?.data?.id ?? null;
    if (!factoryOrderId)
      return {
        ok: false,
        error: "A fábrica não retornou o id do pedido criado."
      };

    // 4. Vincular no Supabase
    const { error: updateError } = await supabase
      .from("orders")
      .update({ factory_order_id: factoryOrderId, status: "confirmed" })
      .eq("id", orderId);
    if (updateError) {
      return {
        ok: false,
        error: `Pedido criado na fábrica (#${factoryOrderId}), mas falhou ao vincular no Supabase: ${updateError.message}`
      };
    }

    // Telegram interno + WhatsApp do cliente; nunca lança (erros só no log).
    await notifyOrderRegisteredInFactory(orderId, factoryOrderId);

    // 5. Registrar o pagamento da Cora no financeiro da fábrica.
    const paidPayment = (o.order_payments ?? []).find((p) => p.status === "paid");
    if (paidPayment) {
      try {
        const amountPaid = Number(paidPayment.amount) || 0;
        await coreApiFetch(
          "/payments",
          {
            method: "POST",
            body: JSON.stringify({
              amount_paid: amountPaid,
              remaining: Math.max(0, Number(o.total) - amountPaid),
              date: paidPayment.paid_at ?? new Date().toISOString(),
              payment_method: "Cora (loja online)",
              order_id: factoryOrderId
            })
          },
          accessToken
        );
      } catch (e) {
        return {
          ok: false,
          error:
            `Pedido registrado na fábrica (#${factoryOrderId}), mas falhou ao registrar o pagamento: ` +
            `${e instanceof Error ? e.message : "erro inesperado"}. Registre manualmente em Recebimento → Pagamentos.`
        };
      }
    }

    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Erro inesperado."
    };
  }
}

/** Transição manual de status na central (confirmed → in_production → shipped → delivered; cancelamento). */
export async function updateMarketplaceOrderStatus(orderId: string, nextStatus: string): Promise<ActionResult> {
  const denied = await requireAdmin();
  if (denied) return { ok: false, error: denied };
  try {
    const supabase = getSupabaseAdmin();
    const { data: order, error } = await supabase
      .from("orders")
      .select("status, factory_order_id, payment_method, balance_purchase_id")
      .eq("id", orderId)
      .maybeSingle();
    if (error) return { ok: false, error: error.message };
    if (!order) return { ok: false, error: "Pedido não encontrado." };

    if (order.payment_method === "account_balance") {
      const session = await auth();
      const accessToken = session?.user?.accessToken;
      if (!accessToken || !order.balance_purchase_id)
        return { ok: false, error: "Pedido sem vínculo financeiro válido." };
      const purchase = (await coreApiFetch(
        `/customer-finance/approvals/${order.balance_purchase_id}`,
        { method: "GET" },
        accessToken
      )) as BalanceApproval;
      if (nextStatus === "cancelled")
        return {
          ok: false,
          error:
            "Para cancelar uma compra com saldo, acesse Financeiro → Aprovações de pedidos e abra a solicitação. Pedidos já registrados exigem revisão da fase de produção."
        };
      if (
        purchase.status !== "APPROVED" ||
        purchase.core_order_id !== order.factory_order_id ||
        purchase.external_order_id !== orderId
      ) {
        return { ok: false, error: "Este pedido não tem autorização financeira válida para continuar." };
      }
    }

    const allowed = STATUS_TRANSITIONS[order.status] ?? [];
    if (!allowed.includes(nextStatus)) {
      return {
        ok: false,
        error: `Transição inválida: ${order.status} → ${nextStatus}.`
      };
    }

    const { error: updateError } = await supabase.from("orders").update({ status: nextStatus }).eq("id", orderId);
    if (updateError) return { ok: false, error: updateError.message };

    // Telegram interno + WhatsApp do cliente; nunca lança (erros só no log).
    await notifyOrderStatusChanged(orderId, nextStatus);

    // Espelha o status no pedido da fábrica, quando já registrado lá.
    const factoryStatus = MARKETPLACE_STATUS_TO_FACTORY[nextStatus];
    const factoryOrderId = (order as { factory_order_id?: number | null }).factory_order_id;
    if (factoryStatus && factoryOrderId) {
      try {
        const session = await auth();
        const accessToken = session?.user?.accessToken;
        if (accessToken) {
          await coreApiFetch(
            `/orders/${factoryOrderId}`,
            {
              method: "PATCH",
              body: JSON.stringify({ order: { status: factoryStatus } })
            },
            accessToken
          );
        }
      } catch (e) {
        console.error("[marketplace] falha ao sincronizar status com a fábrica:", e);
      }
    }

    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Erro inesperado."
    };
  }
}
