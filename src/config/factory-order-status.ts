// Status do pedido da fábrica (Orders.status no core-api, Int 1–5).
// A nomenclatura é a MESMA da loja online (marketplace/pedidos/order-status.ts):
// os rótulos e cores são derivados de lá para os dois sistemas nunca divergirem.
// Fluxo linear 1 → 2 → 3 → 4; Cancelado (5) fica fora do fluxo de avançar/voltar.

import { ORDER_STATUS_LABELS, ORDER_STATUS_STYLES } from "@/app/marketplace/pedidos/order-status";

// Int da fábrica ↔ status (string) da loja online.
export const FACTORY_STATUS_TO_MARKETPLACE: Record<number, string> = {
  1: "confirmed",
  2: "in_production",
  3: "shipped",
  4: "delivered",
  5: "cancelled"
};

export const MARKETPLACE_STATUS_TO_FACTORY: Record<string, number> = Object.fromEntries(
  Object.entries(FACTORY_STATUS_TO_MARKETPLACE).map(([factory, marketplace]) => [marketplace, Number(factory)])
);

export const FACTORY_ORDER_STATUS: Record<number, { label: string; className: string }> =
  Object.fromEntries(
    Object.entries(FACTORY_STATUS_TO_MARKETPLACE).map(([factory, marketplaceKey]) => [
      Number(factory),
      {
        label: ORDER_STATUS_LABELS[marketplaceKey] ?? marketplaceKey,
        className: ORDER_STATUS_STYLES[marketplaceKey] ?? "bg-gray-100 text-gray-800"
      }
    ])
  );

// Ordem do ciclo normal (sem o Cancelado).
export const FACTORY_ORDER_STATUS_FLOW = [1, 2, 3, 4];

export const factoryOrderStatusLabel = (status: number | null | undefined): string =>
  FACTORY_ORDER_STATUS[Number(status)]?.label ?? `Status ${status ?? "?"}`;

export const nextFactoryOrderStatus = (status: number): number | null => {
  const index = FACTORY_ORDER_STATUS_FLOW.indexOf(Number(status));
  if (index === -1 || index === FACTORY_ORDER_STATUS_FLOW.length - 1) return null;
  return FACTORY_ORDER_STATUS_FLOW[index + 1];
};

export const previousFactoryOrderStatus = (status: number): number | null => {
  const index = FACTORY_ORDER_STATUS_FLOW.indexOf(Number(status));
  if (index <= 0) return null;
  return FACTORY_ORDER_STATUS_FLOW[index - 1];
};
