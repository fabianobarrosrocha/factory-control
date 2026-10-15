"use client";

import Link from "next/link";
import { useState } from "react";
import { PaymentError } from "@/components/banking/PaymentShared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { bankDate, bankTime, money } from "@/services/banking";
import { CustomerFinanceError, customerFinanceRequest } from "@/services/customer-finance";
import { CustomerBankEntry, CustomerDeposit, CustomerFinanceEnvironment } from "@/types/customer-finance";
import { useCustomerFinance } from "./CustomerFinanceShared";

const depositLabels: Record<CustomerDeposit["status"], string> = {
  PENDING: "Aguardando conferência",
  OPEN: "Boleto em aberto",
  UNKNOWN: "Conferir resultado",
  CREDITED: "Creditado",
  REJECTED: "Recusado"
};

export default function CustomerDepositReview({
  environment,
  onChange
}: {
  environment: CustomerFinanceEnvironment;
  onChange: () => void;
}) {
  const deposits = useCustomerFinance<CustomerDeposit[]>(`deposits?environment=${environment}`);
  const entries = useCustomerFinance<CustomerBankEntry[]>(`bank-entries?environment=${environment}`);
  const [status, setStatus] = useState("PENDING");
  const [start, setStart] = useState(() => `${new Date().toISOString().slice(0, 7)}-01`);
  const [end, setEnd] = useState(() => new Date().toISOString().slice(0, 10));
  const [review, setReview] = useState<CustomerDeposit | null>(null);
  const [decision, setDecision] = useState<"confirm" | "reject">("confirm");
  const [selectedEntry, setSelectedEntry] = useState("");
  const [reason, setReason] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const rows = (deposits.data ?? []).filter(
    (row) => status === "ALL" || row.status === status || (status === "PENDING" && row.status === "UNKNOWN")
  );
  const eligible = (entries.data ?? []).filter(
    (entry) =>
      entry.environment === environment &&
      entry.type === "CREDIT" &&
      entry.amount_cents === review?.amount_cents &&
      !!entry.authenticated_at &&
      entry.transaction_type === "TRANSFER"
  );
  const entry = eligible.find((candidate) => candidate.id === selectedEntry);

  async function syncEntries() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await customerFinanceRequest<{ imported: number; environment: CustomerFinanceEnvironment }>(
        "bank-entries/sync",
        "POST",
        { start, end }
      );
      setNotice(
        `${result.imported} entrada(s) importada(s) do extrato autenticado da Cora no ambiente ${
          result.environment === "PRODUCTION" ? "de produção" : "de testes"
        }.`
      );
      await entries.reload();
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function decide() {
    if (!review || !reason.trim() || (decision === "confirm" && (!entry || !acknowledged))) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await customerFinanceRequest(`deposits/${review.id}/${decision}`, "POST", {
        version: review.version,
        reason: reason.trim(),
        ...(decision === "confirm" ? { bank_entry_id: selectedEntry } : {})
      });
      setReview(null);
      setAcknowledged(false);
      setNotice(
        decision === "confirm"
          ? "Recebimento confirmado com a Cora e vinculado ao cliente uma única vez. O crédito abate a dívida e libera o saldo excedente."
          : "Solicitação recusada. Nenhum crédito foi adicionado ao cliente."
      );
      await Promise.all([deposits.reload(), entries.reload()]);
      onChange();
    } catch (error) {
      if (error instanceof CustomerFinanceError && error.status === 409) {
        setReview(null);
        setAcknowledged(false);
        await Promise.all([deposits.reload(), entries.reload()]);
        setError("A solicitação ou a entrada bancária mudou. Confira os registros atualizados e revise novamente.");
      } else setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <section className="finance-card">
        <h2>Conferir recebimentos na Cora</h2>
        <p className="finance-muted mb-4">
          Importe as entradas do período para conferir depósitos informados no WhatsApp. A confirmação exige uma entrada
          real, autenticada e ainda não utilizada; foto ou texto do cliente não libera saldo.
        </p>
        <div className="finance-row items-end">
          <label className="finance-field">
            De
            <Input type="date" value={start} onChange={(event) => setStart(event.target.value)} disabled={busy} />
          </label>
          <label className="finance-field">
            Até
            <Input
              type="date"
              value={end}
              min={start}
              onChange={(event) => setEnd(event.target.value)}
              disabled={busy}
            />
          </label>
          <Button
            disabled={busy || !start || !end || start > end || environment !== "PRODUCTION"}
            onClick={() => void syncEntries()}
          >
            {busy ? "Consultando…" : "Sincronizar extrato Cora"}
          </Button>
          <Button
            variant="outline"
            disabled={busy || deposits.loading || entries.loading}
            onClick={() => {
              void deposits.reload();
              void entries.reload();
            }}
          >
            Atualizar solicitações
          </Button>
        </div>
        {environment === "STAGE" && (
          <p className="finance-notice">
            A importação consulta o banco de produção. Os depósitos de teste são conferidos apenas contra entradas
            autenticadas do próprio ambiente de testes.
          </p>
        )}
        <PaymentError message={error || deposits.error || entries.error} />
        {notice && (
          <p role="status" className="finance-notice">
            {notice}
          </p>
        )}
      </section>
      <section className="finance-card">
        <div className="finance-row finance-between mb-4">
          <h2 className="!mb-0">Depósitos de clientes</h2>
          <label className="finance-field min-w-48">
            Situação
            <select value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="PENDING">Pendentes de conferência</option>
              <option value="OPEN">Boletos em aberto</option>
              <option value="CREDITED">Creditados</option>
              <option value="REJECTED">Recusados</option>
              <option value="ALL">Todos</option>
            </select>
          </label>
        </div>
        <div className="finance-table-wrap">
          <table className="finance-table">
            <thead>
              <tr>
                <th>Cliente e solicitação</th>
                <th>Valor informado</th>
                <th>Data do depósito</th>
                <th>Forma</th>
                <th>Situação</th>
                <th>Conferência</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <Link className="finance-link" href={`/register/customers/${row.customer_id}`}>
                      {row.customer?.name ?? `Cliente #${row.customer_id}`}
                    </Link>
                    <small>
                      #{row.id.slice(0, 8)} · {bankTime(row.created_at)}
                    </small>
                    {row.reference && (
                      <small className="max-w-72 break-words">Informado pelo cliente: {row.reference}</small>
                    )}
                  </td>
                  <td>{money(row.amount_cents)}</td>
                  <td>{row.deposited_at ? bankDate(row.deposited_at) : "—"}</td>
                  <td>{row.kind === "BOLETO" ? "Boleto individual" : "Depósito informado"}</td>
                  <td>
                    {depositLabels[row.status]}
                    {row.reason && <small className="max-w-72 break-words">{row.reason}</small>}
                  </td>
                  <td>
                    {row.kind === "BANK_CLAIM" && ["PENDING", "UNKNOWN"].includes(row.status) ? (
                      <Button
                        variant="outline"
                        disabled={busy}
                        onClick={() => {
                          setReview(row);
                          setDecision("confirm");
                          setReason("");
                          setAcknowledged(false);
                          setSelectedEntry("");
                          setError("");
                        }}
                      >
                        Conferir depósito
                      </Button>
                    ) : row.status === "CREDITED" ? (
                      <Link
                        className="finance-link"
                        href={`/finance/customer-balances/${row.customer_id}?environment=${environment}`}
                      >
                        Ver crédito
                      </Link>
                    ) : row.kind === "BOLETO" ? (
                      <span className="finance-muted">Confirmação automática na Cora</span>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
              {!rows.length && (
                <tr>
                  <td colSpan={6}>
                    {deposits.loading ? "Carregando depósitos…" : "Nenhuma solicitação nesta situação e ambiente."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      <Dialog
        open={!!review}
        onOpenChange={(open) => {
          if (!busy && !open) setReview(null);
        }}
      >
        <DialogContent className="finance-dialog max-h-[90vh] overflow-y-auto">
          <DialogTitle>Conferir depósito do cliente</DialogTitle>
          <DialogDescription>
            Vincule o recebimento autenticado ao cliente correto. Uma entrada bancária pode gerar crédito uma única vez.
          </DialogDescription>
          <p>
            <strong>{review?.customer?.name ?? `Cliente #${review?.customer_id}`}</strong> ·{" "}
            {money(review?.amount_cents ?? 0)}
          </p>
          <p className="text-sm">
            Data informada: {review?.deposited_at ? bankDate(review.deposited_at) : "Não informada"}
          </p>
          {review?.reference && <p className="text-sm whitespace-pre-wrap">Referência informada: {review.reference}</p>}
          <label className="finance-field">
            Decisão
            <select
              disabled={busy}
              value={decision}
              onChange={(event) => {
                setDecision(event.target.value as "confirm" | "reject");
                setAcknowledged(false);
              }}
            >
              <option value="confirm">Vincular recebimento e creditar cliente</option>
              <option value="reject">Recusar solicitação</option>
            </select>
          </label>
          {decision === "confirm" && (
            <>
              <label className="finance-field">
                Transferência de mesmo valor no extrato autenticado
                <select
                  disabled={busy}
                  value={selectedEntry}
                  onChange={(event) => {
                    setSelectedEntry(event.target.value);
                    setAcknowledged(false);
                  }}
                >
                  <option value="">Selecione uma entrada bancária</option>
                  {eligible.map((candidate) => (
                    <option key={candidate.id} value={candidate.id}>
                      {bankDate(candidate.occurred_at)} · {money(candidate.amount_cents)} ·{" "}
                      {candidate.counterparty_name ?? "Sem nome informado pelo banco"} ·{" "}
                      {candidate.remote_id.slice(-10)}
                    </option>
                  ))}
                </select>
              </label>
              {!eligible.length && (
                <p className="finance-notice finance-warning">
                  Não há transferência autenticada disponível deste valor. Sincronize o extrato do período e confira a
                  conta recebedora antes de prosseguir.
                </p>
              )}
              {entry && (
                <div className="rounded-md border p-4 text-sm space-y-2">
                  <p>
                    <strong>Dados retornados pelo banco</strong>
                  </p>
                  <p>
                    Recebido em {bankTime(entry.occurred_at)} · {money(entry.amount_cents)}
                  </p>
                  <p>Pagador: {entry.counterparty_name ?? "Não informado"}</p>
                  <p>CPF/CNPJ do pagador: {entry.counterparty_document ?? "Não informado"}</p>
                  <p>Tipo: {entry.transaction_type ?? "Crédito"}</p>
                  {entry.description && <p className="whitespace-pre-wrap">{entry.description}</p>}
                  <p className="text-xs text-muted-foreground break-all">
                    Identificador bancário: {entry.remote_id}
                    <br />
                    Consulta autenticada em {bankTime(entry.authenticated_at)}
                  </p>
                </div>
              )}
              <p className="finance-notice finance-warning">
                Confira nome, documento, valor e data. Se o pagamento veio de terceiro ou não identifica o depositante,
                registre como confirmou a relação com este cliente. Sem evidência suficiente, mantenha a solicitação
                pendente.
              </p>
            </>
          )}
          <label className="finance-field">
            Justificativa da conferência
            <textarea
              className="finance-textarea"
              value={reason}
              maxLength={1000}
              disabled={busy}
              onChange={(event) => setReason(event.target.value)}
            />
          </label>
          {decision === "confirm" && (
            <label className="finance-check">
              <input
                type="checkbox"
                checked={acknowledged}
                disabled={busy || !entry}
                onChange={(event) => setAcknowledged(event.target.checked)}
              />
              Conferi que este recebimento pertence ao cliente e autorizei o vínculo com esta entrada bancária.
            </label>
          )}
          <PaymentError message={error} />
          <Button
            disabled={busy || reason.trim().length < 3 || (decision === "confirm" && (!entry || !acknowledged))}
            onClick={() => void decide()}
          >
            {busy ? "Conferindo na Cora…" : decision === "confirm" ? "Confirmar vínculo e crédito" : "Confirmar recusa"}
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}
