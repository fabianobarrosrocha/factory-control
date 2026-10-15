"use client";

import { useCallback, useEffect, useState } from "react";
import { bankingRequest, bankTime, statusLabels } from "@/services/banking";
import { TransferStatus } from "@/types/banking";
import { FinancialAudit, PaymentPurpose } from "@/types/bank-payments";

export const purposeLabels: Record<PaymentPurpose, string> = { SUPPLIER: "Fornecedor", REIMBURSEMENT: "Reembolso" };

export function useBankingResource<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const reload = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setData(await bankingRequest<T>(path));
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setLoading(false);
    }
  }, [path]);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { data, setData, error, loading, reload };
}

export function PaymentError({ message }: { message?: string }) {
  return message ? (
    <p role="alert" className="finance-notice finance-error">
      {message}
    </p>
  ) : null;
}
export function PaymentStatus({ status }: { status: TransferStatus }) {
  return (
    <span className="finance-badge" data-status={status}>
      {statusLabels[status]}
    </span>
  );
}
const auditLabels: Record<string, string> = {
  BENEFICIARY_SAVED: "Cadastro bancário atualizado",
  PAYABLE_CREATED: "Solicitação registrada",
  PAYABLE_APPROVED: "Solicitação aprovada",
  PAYABLE_REVISED: "Solicitação revisada e devolvida à análise",
  PAYABLE_RECEIPT_REMOVED: "Comprovante removido antes da aprovação",
  PAYABLE_CANCELLED: "Solicitação cancelada",
  PAYABLE_RECEIPT_ADDED: "Comprovante anexado",
  PAYMENT_PREPARED: "Pagamento preparado e saldo reservado",
  PAYMENT_RELEASE: "Envio liberado",
  PAYMENT_CANCEL: "Pagamento cancelado e reserva liberada",
  PAYMENT_RETRY: "Nova tentativa solicitada",
  PAYMENT_SUBMISSION_STARTED: "Envio iniciado",
  PAYMENT_SUBMISSION_RESULT: "Resultado do envio registrado",
  PAYMENT_BANK_STATUS: "Situação confirmada com a Cora",
  PAYMENT_VALIDATION_FAILED: "Cadastro ou data exigem revisão",
  PAYMENT_RESPONSE_MISMATCH: "Retorno bancário exige conferência",
  PAYMENT_LEASE_EXPIRED: "Envio interrompido; aguardando conferência",
  PAYMENT_SYNC_REQUESTED: "Consulta à Cora solicitada"
};
export function PaymentAudit({ events }: { events?: FinancialAudit[] }) {
  return (
    <section className="finance-card">
      <h2>Histórico de atividades</h2>
      <p className="finance-muted mb-3">Últimas 100 atividades deste registro.</p>
      {events?.length ? (
        events.map((event) => (
          <p key={event.id} className="text-sm mb-3">
            <strong>{auditLabels[event.action] ?? event.action}</strong>
            <span className="finance-muted">
              {" "}
              · {event.user?.name ?? "Sistema"} · {bankTime(event.created_at)}
            </span>
          </p>
        ))
      ) : (
        <p className="finance-muted">Nenhuma atividade registrada.</p>
      )}
    </section>
  );
}
