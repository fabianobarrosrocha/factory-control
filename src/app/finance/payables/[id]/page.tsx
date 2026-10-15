"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import FinancePageHeader from "@/components/banking/FinancePageHeader";
import {
  PaymentAudit,
  PaymentError,
  PaymentStatus,
  purposeLabels,
  useBankingResource
} from "@/components/banking/PaymentShared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Beneficiary, Payable, PayableReceipt } from "@/types/bank-payments";
import { bankingRequest, bankDate, money, parseCents } from "@/services/banking";

export default function PayablePage({ params }: { params: { id: string } }) {
  const resource = useBankingResource<Payable>(`payables/${params.id}`);
  const beneficiaries = useBankingResource<Beneficiary[]>("beneficiaries");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [editing, setEditing] = useState<{
    beneficiary_id: string;
    amount: string;
    description: string;
    classification: string;
    expense_date: string;
    due_date: string;
    justification: string;
  } | null>(null);
  const row = resource.data;
  async function action(name: "approve" | "cancel") {
    if (!row) return;
    setBusy(true);
    setError("");
    try {
      resource.setData(await bankingRequest<Payable>(`payables/${row.id}/${name}`, "POST", { version: row.version }));
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function revise(event: FormEvent) {
    event.preventDefault();
    if (!row || !editing) return;
    const amount_cents = parseCents(editing.amount);
    if (!amount_cents) {
      setError("Informe um valor positivo com até duas casas decimais.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      resource.setData(
        await bankingRequest<Payable>(`payables/${row.id}`, "PATCH", {
          version: row.version,
          beneficiary_id: editing.beneficiary_id,
          due_date: editing.due_date,
          justification: editing.justification.trim(),
          expense: {
            amount_cents,
            description: editing.description.trim(),
            classification: editing.classification.trim(),
            expense_date: editing.expense_date
          }
        })
      );
      setEditing(null);
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function removeReceipt(receipt: PayableReceipt) {
    if (!row) return;
    setBusy(true);
    setError("");
    try {
      resource.setData(
        await bankingRequest<Payable>(`payables/${row.id}/receipts/${receipt.id}/remove`, "POST", {
          version: row.version
        })
      );
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function upload(event: FormEvent) {
    event.preventDefault();
    if (!file || !row) return;
    if (file.size > 2000000) {
      setError("O comprovante deve ter até 2 MB.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const content = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1]);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      await bankingRequest(`payables/${row.id}/receipts`, "POST", {
        name: file.name,
        mime: file.type,
        content_base64: content
      });
      setFile(null);
      await resource.reload();
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function download(receipt: PayableReceipt) {
    setBusy(true);
    setError("");
    try {
      const data = await bankingRequest<{ name: string; mime: string; content_base64: string }>(
        `payables/${params.id}/receipts/${receipt.id}`
      );
      const bytes = Uint8Array.from(atob(data.content_base64), (character) => character.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: data.mime }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = data.name;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (!row)
    return (
      <>
        <FinancePageHeader title="Solicitação" backHref="/finance/payments" />
        <PaymentError message={resource.error} />
        <p role="status">{resource.loading ? "Carregando solicitação…" : "Solicitação indisponível."}</p>
      </>
    );
  return (
    <>
      <FinancePageHeader
        title={`${purposeLabels[row.purpose]} · Despesa #${row.expense_id}`}
        description={row.expense.description || "Solicitação de pagamento"}
        backHref="/finance/payments"
        actions={
          <>
            {row.status === "APPROVED" && row.available_cents > 0 && (
              <Button asChild>
                <Link href={`/finance/payments/new?purpose=${row.purpose}&beneficiary=${row.beneficiary_id}`}>
                  Preparar pagamento parcial ou integral
                </Link>
              </Button>
            )}
            <Button variant="outline" disabled={busy || resource.loading} onClick={() => void resource.reload()}>
              Atualizar
            </Button>
          </>
        }
      />
      <PaymentError message={error || resource.error} />
      {row.environment === "STAGE" && <p className="finance-notice">Simulação em ambiente de testes.</p>}
      {row.overpaid_cents > 0 && (
        <p role="alert" className="finance-notice finance-error">
          Foi confirmado um valor acima do total desta despesa. Confira o histórico e o banco antes de qualquer novo
          pagamento.
        </p>
      )}
      <div className="finance-grid finance-summary-grid">
        {[
          { label: "Valor da despesa", value: row.total_cents },
          { label: "Pago", value: row.paid_cents },
          { label: "Reservado", value: row.reserved_cents },
          { label: "Disponível para pagar", value: row.available_cents }
        ].map((card) => (
          <section className="finance-card" key={card.label}>
            <p className="finance-muted">{card.label}</p>
            <p className="finance-amount">{money(card.value)}</p>
          </section>
        ))}
      </div>
      <section className="finance-card">
        <h2>Conferência da solicitação</h2>
        <div className="finance-grid">
          <div>
            <p className="finance-muted">Favorecido</p>
            <p>{row.beneficiary.name}</p>
            <p className="finance-muted">
              {row.beneficiary.document_type} {row.beneficiary.holder_document}
            </p>
            <p className="finance-muted">
              Banco {row.beneficiary.bank_code} · Ag. {row.beneficiary.branch_number} · Conta{" "}
              {row.beneficiary.account_number}
            </p>
          </div>
          <div>
            <p className="finance-muted">Vencimento</p>
            <p>{bankDate(row.due_date)}</p>
            <p className="finance-muted mt-3">Situação</p>
            <p>
              {row.status === "DRAFT"
                ? "Em análise"
                : row.status === "CANCELLED"
                  ? "Cancelada"
                  : "Aprovada para pagamento"}
            </p>
          </div>
          <div>
            <p className="finance-muted">Despesa de origem</p>
            <Link href={`/spent/expenses/${row.expense_id}`} className="finance-link">
              Ver gasto #{row.expense_id}
            </Link>
            <p className="finance-muted mt-3">{row.expense.classification}</p>
          </div>
        </div>
        <p className="finance-muted mt-4">Justificativa</p>
        <p className="text-sm whitespace-pre-wrap">{row.justification}</p>
        <div className="finance-row mt-5">
          {!row.paid_cents && !row.reserved_cents && row.allocations.every((item) => !item.payment.attempts) && (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                setError("");
                setEditing({
                  beneficiary_id: row.beneficiary_id,
                  amount: (row.total_cents / 100).toFixed(2).replace(".", ","),
                  description: row.expense.description ?? "",
                  classification: row.expense.classification ?? "",
                  expense_date: row.expense.expense_date.slice(0, 10),
                  due_date: row.due_date.slice(0, 10),
                  justification: row.justification
                });
              }}
            >
              Revisar solicitação
            </Button>
          )}
          {row.status !== "APPROVED" && (
            <Button
              disabled={busy || (row.purpose === "REIMBURSEMENT" && !row.receipts.length)}
              onClick={() => void action("approve")}
            >
              Aprovar solicitação
            </Button>
          )}
          {row.status !== "CANCELLED" && (
            <Button
              variant="outline"
              disabled={busy || row.paid_cents > 0 || row.reserved_cents > 0}
              onClick={() => void action("cancel")}
            >
              Cancelar solicitação
            </Button>
          )}
        </div>
        <p className="finance-muted mt-3">
          A aprovação desta solicitação não envia dinheiro. Prepare e confira a TED na próxima etapa.
        </p>
      </section>
      <section className="finance-card">
        <h2>Comprovantes da despesa</h2>
        <p className="finance-muted">
          PDF, JPG ou PNG de até 2 MB por arquivo, com até três arquivos. O reembolso exige comprovante antes da
          aprovação.
        </p>
        <div className="finance-row mt-4">
          {row.receipts.map((receipt) => (
            <div className="finance-row" key={receipt.id}>
              <Button variant="outline" disabled={busy} onClick={() => void download(receipt)}>
                Baixar {receipt.name}
              </Button>
              {row.status === "DRAFT" && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={() => void removeReceipt(receipt)}
                  aria-label={`Remover ${receipt.name}`}
                >
                  Remover
                </Button>
              )}
            </div>
          ))}
        </div>
        {row.status === "DRAFT" && row.receipts.length < 3 && (
          <form onSubmit={upload} className="finance-row mt-4">
            <label className="finance-field">
              Selecionar comprovante
              <Input
                key={row.receipts.length}
                type="file"
                required
                accept="application/pdf,image/jpeg,image/png"
                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              />
            </label>
            <Button type="submit" disabled={busy || !file} className="self-end">
              {busy ? "Enviando…" : "Anexar comprovante"}
            </Button>
          </form>
        )}
      </section>
      <section className="finance-card">
        <h2>Parcelas e pagamentos vinculados</h2>
        <div className="finance-table-wrap">
          <table className="finance-table">
            <thead>
              <tr>
                <th>Data solicitada</th>
                <th>Valor desta despesa</th>
                <th>Situação</th>
                <th>Pagamento</th>
              </tr>
            </thead>
            <tbody>
              {row.allocations.map((item) => (
                <tr key={item.payment.id}>
                  <td>{bankDate(item.payment.payment_date)}</td>
                  <td>{money(item.amount_cents)}</td>
                  <td>
                    <PaymentStatus status={item.payment.status} />
                  </td>
                  <td>
                    <Link className="finance-link" href={`/finance/payments/${item.payment.id}`}>
                      Abrir TED
                    </Link>
                  </td>
                </tr>
              ))}
              {!row.allocations.length && (
                <tr>
                  <td colSpan={4}>Nenhum pagamento preparado para esta despesa.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="finance-muted mt-3">
          Saldo ainda devido: {money(row.remaining_cents)}. A reserva só vira valor pago após confirmação bancária.
        </p>
      </section>
      <PaymentAudit events={row.audit} />
      <Dialog
        open={!!editing}
        onOpenChange={(value) => {
          if (!busy && !value) setEditing(null);
        }}
      >
        <DialogContent className="finance-dialog max-h-[90dvh] overflow-y-auto">
          <DialogTitle>Revisar solicitação</DialogTitle>
          <DialogDescription>
            A revisão atualiza a despesa original e exige uma nova aprovação antes do pagamento.
          </DialogDescription>
          {editing && (
            <form onSubmit={revise} className="grid gap-4">
              <PaymentError message={error || beneficiaries.error} />
              <label className="finance-field">
                Favorecido
                <select
                  required
                  value={editing.beneficiary_id}
                  onChange={(event) => setEditing({ ...editing, beneficiary_id: event.target.value })}
                >
                  {beneficiaries.data
                    ?.filter(
                      (item) =>
                        item.active && (row.purpose === "REIMBURSEMENT" || item.vendor_id === row.beneficiary.vendor_id)
                    )
                    .map((item) => (
                      <option value={item.id} key={item.id}>
                        {item.name}
                      </option>
                    ))}
                </select>
              </label>
              <label className="finance-field">
                Valor total (R$)
                <Input
                  required
                  inputMode="decimal"
                  value={editing.amount}
                  onChange={(event) => setEditing({ ...editing, amount: event.target.value })}
                />
              </label>
              <label className="finance-field">
                Descrição
                <Input
                  required
                  minLength={2}
                  maxLength={150}
                  value={editing.description}
                  onChange={(event) => setEditing({ ...editing, description: event.target.value })}
                />
              </label>
              <label className="finance-field">
                Classificação
                <Input
                  required
                  maxLength={50}
                  value={editing.classification}
                  onChange={(event) => setEditing({ ...editing, classification: event.target.value })}
                />
              </label>
              <div className="finance-grid">
                <label className="finance-field">
                  Data da despesa
                  <Input
                    type="date"
                    required
                    value={editing.expense_date}
                    onChange={(event) => setEditing({ ...editing, expense_date: event.target.value })}
                  />
                </label>
                <label className="finance-field">
                  Vencimento
                  <Input
                    type="date"
                    required
                    value={editing.due_date}
                    onChange={(event) => setEditing({ ...editing, due_date: event.target.value })}
                  />
                </label>
              </div>
              <label className="finance-field">
                Justificativa
                <textarea
                  className="finance-textarea"
                  required
                  minLength={3}
                  maxLength={1000}
                  value={editing.justification}
                  onChange={(event) => setEditing({ ...editing, justification: event.target.value })}
                />
              </label>
              <Button type="submit" disabled={busy}>
                {busy ? "Salvando…" : "Salvar e voltar à análise"}
              </Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
