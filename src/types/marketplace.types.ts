// Tabelas do Supabase usadas pela seção "Loja online" (marketplace).

export type MarketplaceProductImage = {
  id: string;
  marketplace_config_id: string;
  storage_path: string;
  alt_text?: string | null;
  is_primary: boolean;
  display_order: number;
  created_at: string;
};

export type MarketplaceConfig = {
  id: string;
  factory_product_id: number;
  factory_sku: string;
  is_visible: boolean;
  display_title: string;
  display_description?: string | null;
  display_price: number;
  display_order: number;
  category?: string | null;
  seo_slug?: string | null;
  created_at: string;
  updated_at: string;
  product_images?: MarketplaceProductImage[];
};

export type MarketplaceOrderStatus =
  | "awaiting_payment"
  | "paid"
  | "awaiting_balance_approval"
  | "balance_approved"
  | "balance_rejected"
  | "balance_cancelled"
  | "pending" // fluxo antigo (pré-pagamento Cora), tratado como "aguardando"
  | "confirmed"
  | "in_production"
  | "shipped"
  | "delivered"
  | "payment_expired"
  | "cancelled";

export type MarketplaceOrderItem = {
  quantity: number;
  unit_price: number;
  product_marketplace_config: {
    display_title: string;
    factory_sku: string;
    factory_product_id: number;
  } | null;
};

export type MarketplaceOrderAddress = {
  street: string;
  number: string;
  complement: string | null;
  neighborhood: string;
  city: string;
  state: string;
  zip_code: string;
};

export type MarketplaceOrder = {
  id: string;
  status: MarketplaceOrderStatus | string;
  subtotal: number;
  total: number;
  notes: string | null;
  factory_order_id: number | null;
  created_at: string;
  customers: { full_name: string; phone: string | null; cpf: string | null } | null;
  customer_addresses: MarketplaceOrderAddress | null;
  order_items: MarketplaceOrderItem[];
  order_payments?: { amount: number | string; status: string; paid_at: string | null }[];
  customer_email?: string | null; // resolvido via auth admin (não vive na tabela)
  customer_id?: string;
  payment_method?: "cora" | "account_balance";
  balance_purchase_id?: string | null;
  balance_environment?: "STAGE" | "PRODUCTION" | null;
  balance_debt_cents?: number;
};

export type MarketplaceConfigInput = {
  factory_product_id: number;
  factory_sku: string;
  is_visible: boolean;
  display_title: string;
  display_description?: string | null;
  display_price: number;
  category?: string | null;
  seo_slug?: string | null;
};
