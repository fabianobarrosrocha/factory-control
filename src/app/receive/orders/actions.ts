"use server";

import { auth } from "@/auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { notifyOrderStatusChanged } from "@/lib/notifications/events";
import { FACTORY_STATUS_TO_MARKETPLACE } from "@/config/factory-order-status";

export type ActionResult = { ok: true } | { ok: false; error: string };

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api/v1";

async function requireAdminToken(): Promise<{ token: string } | { error: string }> {
  const session = await auth();
  if (!session?.user) return { error: "Sessão expirada — faça login novamente." };
  if (session.user.access_level !== "administrator") {
    return { error: "Apenas administradores podem alterar pedidos." };
  }
  const token = session.user.accessToken;
  if (!token) return { error: "Sessão sem token de acesso à API da fábrica." };
  return { token };
}

/**
 * Se o pedido da fábrica veio da loja online (orders.factory_order_id no
 * Supabase), espelha o novo status lá e dispara as notificações
 * (Telegram interno + WhatsApp do cliente). Nunca lança.
 */
async function syncMarketplaceSide(factoryOrderId: number, statusInt: number): Promise<void> {
  const marketplaceStatus = FACTORY_STATUS_TO_MARKETPLACE[statusInt];
  if (!marketplaceStatus) return;
  try {
    const supabase = getSupabaseAdmin();
    const { data: order, error } = await supabase
      .from("orders")
      .select("id, status")
      .eq("factory_order_id", factoryOrderId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!order || order.status === marketplaceStatus) return;

    const { error: updateError } = await supabase
      .from("orders")
      .update({ status: marketplaceStatus })
      .eq("id", order.id);
    if (updateError) throw new Error(updateError.message);

    await notifyOrderStatusChanged(order.id as string, marketplaceStatus);
  } catch (e) {
    console.error("[orders] falha ao sincronizar status com a loja online:", e);
  }
}

/** Muda o status do pedido da fábrica e espelha na loja online (quando vinculado). */
export async function updateFactoryOrderStatus(
  factoryOrderId: number,
  statusInt: number
): Promise<ActionResult> {
  const adm = await requireAdminToken();
  if ("error" in adm) return { ok: false, error: adm.error };
  if (!FACTORY_STATUS_TO_MARKETPLACE[statusInt]) {
    return { ok: false, error: `Status inválido: ${statusInt}.` };
  }
  try {
    const resp = await fetch(`${API_BASE}/orders/${factoryOrderId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adm.token}` },
      body: JSON.stringify({ order: { status: statusInt } }),
      cache: "no-store"
    });
    if (!resp.ok) return { ok: false, error: `A API da fábrica respondeu ${resp.status}.` };

    await syncMarketplaceSide(factoryOrderId, statusInt);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Erro inesperado." };
  }
}

/**
 * Sync apenas do lado da loja — usado pelo modal de edição, que já fez o PATCH
 * do pedido na fábrica por conta própria.
 */
export async function syncMarketplaceOrderFromFactory(
  factoryOrderId: number,
  statusInt: number
): Promise<void> {
  const adm = await requireAdminToken();
  if ("error" in adm) return;
  await syncMarketplaceSide(factoryOrderId, statusInt);
}
