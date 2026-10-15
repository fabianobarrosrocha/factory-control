import { EmployeeBankAccount, TransferStatus } from "./banking";

export type PaymentPurpose = "SUPPLIER" | "REIMBURSEMENT";
export type Beneficiary = EmployeeBankAccount & {
  id: string;
  name: string;
  document_type: "CPF" | "CNPJ";
  holder_document: string;
  document?: string;
  employee_id: number | null;
  vendor_id: number | null;
  active: boolean;
};
export type BeneficiaryReferences = {
  employees: { id: number; name: string; cpf: string; bankAccount: EmployeeBankAccount | null }[];
  vendors: { id: number; name: string; cnpj: string }[];
};
export type ExpenseChoice = {
  id: number;
  amount: string;
  description: string | null;
  classification: string | null;
  requires_reimbursement: boolean;
  actor: { vendor_id: number | null; employee_id: number | null };
};
export type FinancialAudit = { id: string; action: string; created_at: string; user: { name: string } | null };
export type PayableReceipt = { id: string; name: string; mime: string; size: number; created_at: string };
export type Payable = {
  id: string;
  purpose: PaymentPurpose;
  environment: "STAGE" | "PRODUCTION";
  beneficiary_id: string;
  beneficiary: Beneficiary;
  expense_id: number;
  total_cents: number;
  paid_cents: number;
  reserved_cents: number;
  remaining_cents: number;
  available_cents: number;
  overpaid_cents: number;
  status: "DRAFT" | "APPROVED" | "CANCELLED";
  version: number;
  due_date: string;
  justification: string;
  expense: { description: string | null; classification: string | null; expense_date: string };
  receipts: PayableReceipt[];
  allocations: {
    amount_cents: number;
    payment: { id: string; status: TransferStatus; attempts: number; payment_date: string };
  }[];
  audit?: FinancialAudit[];
};
export type BankPayment = {
  id: string;
  purpose: PaymentPurpose;
  environment: "STAGE" | "PRODUCTION";
  beneficiary_id: string;
  beneficiary_name: string;
  amount_cents: number;
  payment_date: string;
  status: TransferStatus;
  version: number;
  attempts: number;
  remote_id: string | null;
  last_error: string | null;
  completed_at: string | null;
  refunded_at: string | null;
  destination: { bank_code: string; branch_number: string; account_number: string; holder_document: string };
  allocations: { payable_id: string; amount_cents: number }[];
  payables: Payable[];
  audit: FinancialAudit[];
};
