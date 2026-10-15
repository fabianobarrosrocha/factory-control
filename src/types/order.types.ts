import { Customer } from "./customer.types";
import { Product } from "./product.types";

// Item do pedido como vem da API (GET /orders): snapshot de preço + produto populado.
export type OrderProduct = {
  product_id: number;
  quantity: number;
  unit_price: number;
  registered_price: number | null;
  product?: Product | null;
};

export type OrderPayment = {
  id: number;
  amount_paid: number;
  remaining: number;
  payment_method: string;
  date: string;
};

// 1: Em planejamento, 2: Em rota, 3: Entregue (prisma Delivery.status)
export type OrderDelivery = {
  id: number;
  status: number;
  delivery_date: string;
  created_at: string;
};

// 1: Planejamento, 2: Em produção, 3: Concluído (prisma ProductionControl.status)
export type OrderProductionControl = {
  id: number;
  status: number;
  material_disponibility: number;
  estimated_start_date: string | null;
  estimated_end_date: string | null;
  actual_start_date: string | null;
  actual_end_date: string | null;
  production_priority: number;
  observations: string | null;
};

export type OrderInvoice = {
  id: number;
  number: string;
  status: string;
  type: string;
  issue_date: string;
  recipient: string | null;
  note: string | null;
};

export type Order = {
  id: number;
  final_price: number;
  discount: number;
  date: Date;
  status: number; // ver src/config/factory-order-status.ts
  created_at: Date;
  updated_at: Date;
  customer_id: number;
  customer: Customer;
  products: OrderProduct[];
  // Presentes apenas no GET /orders/:id (tela de detalhes).
  payments?: OrderPayment[];
  deliveries?: OrderDelivery[];
  productionControl?: OrderProductionControl[];
  invoice?: OrderInvoice | null;
  financePurchase?: {
    id: string;
    status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
    environment: "PRODUCTION" | "STAGE";
    amount_cents: number;
    cash_applied_cents: number;
    projected_balance_cents: number;
    external_order_id: string;
  } | null;
};
