// Rótulos e estilos dos status de pedido do marketplace (ciclo da Etapa 8+).

export const ORDER_STATUS_LABELS: Record<string, string> = {
  awaiting_payment: "Aguardando pagamento",
  paid: "Pago",
  awaiting_balance_approval: "Aguardando aprovação da Pontalti",
  balance_approved: "Compra com saldo autorizada",
  balance_rejected: "Pagamento com saldo recusado",
  balance_cancelled: "Pagamento com saldo cancelado",
  pending: "Aguardando (fluxo antigo)",
  confirmed: "Registrado na fábrica",
  in_production: "Em produção",
  shipped: "Enviado",
  delivered: "Entregue",
  payment_expired: "Pagamento expirado",
  cancelled: "Cancelado"
};

export const ORDER_STATUS_STYLES: Record<string, string> = {
  awaiting_payment: "bg-amber-100 text-amber-800",
  paid: "bg-green-100 text-green-800",
  awaiting_balance_approval: "bg-amber-100 text-amber-800",
  balance_approved: "bg-blue-100 text-blue-800",
  balance_rejected: "bg-red-100 text-red-800",
  balance_cancelled: "bg-gray-100 text-gray-800",
  pending: "bg-amber-100 text-amber-800",
  confirmed: "bg-blue-100 text-blue-800",
  in_production: "bg-indigo-100 text-indigo-800",
  shipped: "bg-violet-100 text-violet-800",
  delivered: "bg-emerald-100 text-emerald-800",
  payment_expired: "bg-red-100 text-red-800",
  cancelled: "bg-red-100 text-red-800"
};

// Status que pedem ação do admin (badge de pendências na central).
export const ACTIONABLE_STATUSES = ["paid", "pending", "awaiting_balance_approval", "balance_approved"];

// Próxima transição "para frente" de cada status (Etapa 10) + rótulo do botão.
export const NEXT_STATUS: Record<string, { status: string; label: string } | undefined> = {
  confirmed: { status: "in_production", label: "Iniciar produção" },
  in_production: { status: "shipped", label: "Marcar como enviado" },
  shipped: { status: "delivered", label: "Marcar como entregue" }
};

// Status a partir dos quais o cancelamento é permitido.
export const CANCELLABLE_STATUSES = ["awaiting_payment", "paid", "pending", "confirmed", "in_production"];

export const formatBRL = (value: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
