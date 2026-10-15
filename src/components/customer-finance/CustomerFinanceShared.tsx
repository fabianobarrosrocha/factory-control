"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { customerFinanceRequest } from "@/services/customer-finance";
import { money } from "@/services/banking";
import { BalanceApprovalStatus, CustomerFinanceEnvironment, CustomerFinanceSummary } from "@/types/customer-finance";

export const approvalLabels: Record<BalanceApprovalStatus, string> = {
  PENDING: "Aguardando aprovação",
  APPROVED: "Aprovado",
  REJECTED: "Recusado",
  CANCELLED: "Cancelado"
};

export function useCustomerFinance<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const revision = useRef(0);
  const reload = useCallback(async () => {
    const current = ++revision.current;
    setLoading(true);
    setError("");
    try {
      const result = await customerFinanceRequest<T>(path);
      if (revision.current === current) setData(result);
      return result;
    } catch (error) {
      if (revision.current === current) setError((error as Error).message);
      return null;
    } finally {
      if (revision.current === current) setLoading(false);
    }
  }, [path]);
  useEffect(() => {
    setData(null);
    void reload();
    return () => {
      revision.current += 1;
    };
  }, [reload]);
  return { data, setData, loading, error, reload };
}

export function FinanceEnvironmentSelect({
  value,
  onChange,
  disabled
}: {
  value: CustomerFinanceEnvironment;
  onChange: (value: CustomerFinanceEnvironment) => void;
  disabled?: boolean;
}) {
  return (
    <label className="finance-field max-w-64">
      Ambiente dos pedidos
      <select
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value as CustomerFinanceEnvironment)}
      >
        <option value="PRODUCTION">Produção · Valores reais</option>
        <option value="STAGE">Stage · Testes</option>
      </select>
    </label>
  );
}

export function ApprovalStatus({ status }: { status: BalanceApprovalStatus }) {
  return (
    <span className="finance-badge" data-status={status}>
      {approvalLabels[status]}
    </span>
  );
}

export function CustomerBalanceCards({ summary }: { summary: CustomerFinanceSummary }) {
  return (
    <div className="finance-grid finance-summary-grid">
      {[
        { label: "Saldo na conta", value: summary.balance_cents },
        { label: "Reservado em pedidos", value: summary.reserved_cents },
        { label: "Saldo disponível", value: summary.available_cents },
        { label: "Dívida atual", value: summary.debts_cents },
        { label: "Limite de crédito (referência)", value: summary.credit_limit_cents }
      ].map((item) => (
        <section className="finance-card" key={item.label}>
          <p className="finance-muted">{item.label}</p>
          <p className={`finance-amount ${item.value < 0 ? "text-red-700" : ""}`}>{money(item.value)}</p>
        </section>
      ))}
    </div>
  );
}
