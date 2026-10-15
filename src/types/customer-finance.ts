export type CustomerFinanceEnvironment = "STAGE" | "PRODUCTION";
export type BalanceApprovalStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";

export type CustomerFinanceSummary = {
  customer_id: number;
  name: string;
  environment: CustomerFinanceEnvironment;
  balance_cents: number;
  reserved_cents: number;
  available_cents: number;
  debts_cents: number;
  credit_limit_cents: number;
  account_revision: number;
};

export type BalanceApproval = {
  id: string;
  external_order_id: string;
  external_customer_id: string;
  customer_id: number;
  customer: { id: number; name: string; cpf?: string | null; cnpj?: string | null };
  environment: CustomerFinanceEnvironment;
  status: BalanceApprovalStatus;
  version: number;
  amount_cents: number;
  reserved_cents: number;
  cash_applied_cents: number;
  balance_before_cents: number;
  projected_balance_cents: number;
  consented_projected_balance_cents: number;
  requires_approval: boolean;
  core_order_id: number | null;
  order_snapshot: { items: { name: string; quantity: number; unit_price_cents: number; product_id?: number }[] };
  reason: string | null;
  created_at: string;
  reviewed_at: string | null;
  reviewed_by: number | null;
  summary: CustomerFinanceSummary;
  audit: { id: string; action: string; reason?: string | null; user_id?: number | null; created_at: string }[];
};

export type CustomerFinanceLink = {
  id: string;
  external_customer_id: string;
  customer_id: number;
  environment: CustomerFinanceEnvironment;
  status: "PENDING" | "APPROVED" | "REJECTED";
  version: number;
  name: string;
  document: string;
  created_at: string;
};

export type CustomerFinanceStatementEntry = {
  id: string;
  kind: string;
  amount_cents: number;
  description?: string | null;
  created_at: string;
  purchase_id: string | null;
  deposit_id: string | null;
  payment_id: number | null;
};

export type CustomerBankEntry = {
  id: string;
  connection_key: string;
  environment: CustomerFinanceEnvironment;
  remote_id: string;
  amount_cents: number;
  occurred_at: string;
  type: "CREDIT";
  counterparty_document: string | null;
  counterparty_name: string | null;
  description: string | null;
  transaction_type: string | null;
  authenticated_at: string;
};

export type CustomerDeposit = {
  id: string;
  customer_id: number;
  external_customer_id: string;
  customer: { id: number; name: string };
  environment: CustomerFinanceEnvironment;
  status: "PENDING" | "OPEN" | "UNKNOWN" | "CREDITED" | "REJECTED";
  kind: "BANK_CLAIM" | "BOLETO";
  version: number;
  amount_cents: number;
  deposited_at: string | null;
  reference: string | null;
  invoice_id: string | null;
  boleto_url: string | null;
  digitable: string | null;
  created_at: string;
  reason?: string | null;
  bank_entry?: CustomerBankEntry | null;
};
