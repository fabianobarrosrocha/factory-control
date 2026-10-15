export type TransferStatus =
  | "DRAFT"
  | "QUEUED"
  | "SUBMITTING"
  | "INITIATED"
  | "SCHEDULED"
  | "COMPLETED"
  | "REJECTED"
  | "FAILED"
  | "UNKNOWN"
  | "CANCELLED"
  | "REFUNDED";

export type PayrollKind = "SALARY" | "ADVANCE" | "VACATION" | "BONUS";
export type BankingOverview = {
  environment: "STAGE" | "PRODUCTION";
  configured: boolean;
  transfersEnabled: boolean;
  workerEnabled: boolean;
  counts: { status: TransferStatus; _count: number }[];
};
export type EmployeeBankAccount = {
  bank_code: string;
  branch_number: string;
  account_number: string;
  account_type: "CHECKING" | "SAVINGS" | "PAYMENT";
  version: number;
};
export type BankEmployee = {
  id: number;
  name: string;
  salary: number | null;
  cpf_valid: boolean;
  cpf_masked: string;
  dismissal_date: string | null;
  bank_account: (EmployeeBankAccount & { holder_document: string }) | null;
};
export type PayrollSummary = {
  id: string;
  competence: string;
  kind: PayrollKind;
  environment: "STAGE" | "PRODUCTION";
  payment_date: string;
  submit_at: string;
  auto_submit_to_cora: boolean;
  paused: boolean;
  version: number;
  total_cents: number;
  employee_count: number;
  statuses: TransferStatus[];
};
export type PayrollTransfer = {
  id: string;
  employee_id: number;
  beneficiary_name: string;
  amount_cents: number;
  status: TransferStatus;
  attempts: number;
  remote_id: string | null;
  last_error: string | null;
  completed_at: string | null;
  expense_id: number | null;
  reversal_expense_id: number | null;
  destination: {
    bank_code: string;
    branch_number: string;
    account_number: string;
    holder_document: string;
  };
};
export type Payroll = PayrollSummary & {
  transfers: PayrollTransfer[];
  audit: {
    id: string;
    action: string;
    resource_id: string;
    created_at: string;
    user: { name: string } | null;
  }[];
};
export type PayrollInput = {
  id: string;
  version?: number;
  competence: string;
  kind: PayrollKind;
  payment_date: string;
  submit_at_local: string;
  auto_submit_to_cora: boolean;
  items: { employee_id: number; amount_cents: number }[];
};
export type BankStatement = {
  entries: {
    id: string;
    type: string;
    amount: number;
    createdAt: string;
    transaction: {
      id: string;
      type: string;
      description?: string;
      counterParty?: { name?: string };
    };
  }[];
  start: { date: string; balance: number };
  end: { date: string; balance: number };
  has_more: boolean;
};

export type BankNotification = {
  id: string;
  status: TransferStatus;
  confirmed_at: string;
  read_at: string | null;
  transfer_id: string | null;
  payment_id: string | null;
  purpose: "SUPPLIER" | "REIMBURSEMENT" | null;
  run_id: string | null;
  beneficiary_name: string;
  amount_cents: number;
  competence: string | null;
  kind: PayrollKind | null;
  environment: "STAGE" | "PRODUCTION";
};

export type BankNotificationSummary = {
  unread_count: number;
  completed_count: number;
  attention_count: number;
};

export type BankNotifications = BankNotificationSummary & {
  items: BankNotification[];
  page: number;
  page_size: number;
  total: number;
  as_of: string;
};
