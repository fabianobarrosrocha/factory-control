// Eventos da central de pedidos do marketplace → Telegram (interno) + WhatsApp
// (cliente). Importar APENAS em server actions. Todas as funções engolem os
// próprios erros: notificação nunca pode quebrar o registro/transição do pedido.

import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { ORDER_STATUS_LABELS, formatBRL } from "@/app/marketplace/pedidos/order-status";
import { escapeHtml, sendTelegramMessage, type NotifyOutcome } from "./telegram";
import { sendWhatsAppTemplate, toWhatsAppNumber, WHATSAPP_TEMPLATES } from "./whatsapp";

const shortId = (id: string) => id.slice(0, 8);

const firstName = (fullName: string) => fullName.trim().split(/\s+/)[0] || "cliente";

// Texto do status na mensagem ao cliente (via template pedido_atualizado).
// Status fora deste mapa não geram WhatsApp — só o aviso interno no Telegram.
const CUSTOMER_STATUS_TEXT: Record<string, string> = {
  confirmed: "confirmado pela fábrica",
  in_production: "em produção",
  shipped: "enviado",
  delivered: "entregue",
  cancelled: "cancelado"
};

// Relações embutidas do PostgREST podem vir como objeto ou array de 1.
const one = <T>(rel: T | T[] | null | undefined): T | null =>
  Array.isArray(rel) ? (rel[0] ?? null) : (rel ?? null);

type OrderContext = { total: number; customerName: string; phone: string | null };

async function getOrderContext(orderId: string): Promise<OrderContext | null> {
  const { data, error } = await getSupabaseAdmin()
    .from("orders")
    .select("id, total, customers(full_name, phone)")
    .eq("id", orderId)
    .maybeSingle();
  if (error || !data) return null;
  const customer = one(data.customers as { full_name?: string | null; phone?: string | null } | null);
  return {
    total: Number(data.total),
    customerName: customer?.full_name || "Cliente Marketplace",
    phone: customer?.phone ?? null
  };
}

async function logNotification(input: {
  channel: "telegram" | "whatsapp";
  event: string;
  orderId: string;
  recipient?: string | null;
  outcome: NotifyOutcome;
}): Promise<void> {
  try {
    const { error } = await getSupabaseAdmin().from("notification_log").insert({
      channel: input.channel,
      event: input.event,
      order_id: input.orderId,
      recipient: input.recipient ?? null,
      status: input.outcome.status,
      error: input.outcome.error ?? null
    });
    if (error) throw new Error(error.message);
  } catch (e) {
    console.error("[notifications] falha ao gravar notification_log:", e);
  }
}

async function dispatch(input: {
  event: string;
  orderId: string;
  telegramText: string;
  whatsapp?: { phone: string | null; template: string; params: string[] } | null;
}): Promise<void> {
  const jobs: Promise<void>[] = [
    sendTelegramMessage(input.telegramText).then((outcome) =>
      logNotification({ channel: "telegram", event: input.event, orderId: input.orderId, outcome })
    )
  ];
  if (input.whatsapp) {
    const { phone, template, params } = input.whatsapp;
    const to = toWhatsAppNumber(phone);
    const send = to
      ? sendWhatsAppTemplate(to, template, params)
      : Promise.resolve({ status: "skipped" as const, error: "cliente sem telefone cadastrado" });
    jobs.push(
      send.then((outcome) =>
        logNotification({ channel: "whatsapp", event: input.event, orderId: input.orderId, recipient: to, outcome })
      )
    );
  }
  await Promise.all(jobs);
}

/** Pedido pago registrado na fábrica (orders.status → confirmed). */
export async function notifyOrderRegisteredInFactory(
  orderId: string,
  factoryOrderId: number
): Promise<void> {
  try {
    const ctx = await getOrderContext(orderId);
    if (!ctx) return;
    await dispatch({
      event: "factory_registered",
      orderId,
      telegramText: [
        `🏭 <b>Pedido #${shortId(orderId)} registrado na fábrica</b> (Order #${factoryOrderId})`,
        `Cliente: ${escapeHtml(ctx.customerName)}`,
        `Total: ${formatBRL(ctx.total)}`
      ].join("\n"),
      whatsapp: {
        phone: ctx.phone,
        template: WHATSAPP_TEMPLATES.orderUpdated,
        params: [firstName(ctx.customerName), `#${shortId(orderId)}`, CUSTOMER_STATUS_TEXT.confirmed]
      }
    });
  } catch (e) {
    console.error("[notifications] notifyOrderRegisteredInFactory falhou:", e);
  }
}

/** Transição manual de status na central (in_production, shipped, delivered, cancelled…). */
export async function notifyOrderStatusChanged(orderId: string, nextStatus: string): Promise<void> {
  try {
    const ctx = await getOrderContext(orderId);
    if (!ctx) return;
    const label = ORDER_STATUS_LABELS[nextStatus] ?? nextStatus;
    const customerText = CUSTOMER_STATUS_TEXT[nextStatus];
    await dispatch({
      event: "status_changed",
      orderId,
      telegramText: [
        `📦 <b>Pedido #${shortId(orderId)} → ${escapeHtml(label)}</b>`,
        `Cliente: ${escapeHtml(ctx.customerName)}`
      ].join("\n"),
      whatsapp: customerText
        ? {
            phone: ctx.phone,
            template: WHATSAPP_TEMPLATES.orderUpdated,
            params: [firstName(ctx.customerName), `#${shortId(orderId)}`, customerText]
          }
        : null
    });
  } catch (e) {
    console.error("[notifications] notifyOrderStatusChanged falhou:", e);
  }
}
