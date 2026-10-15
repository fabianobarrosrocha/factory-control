"use client";

import Link from "next/link";
import { useState } from "react";
import FinancePageHeader from "@/components/banking/FinancePageHeader";
import {
  PaymentAudit,
  PaymentError,
  PaymentStatus,
  purposeLabels,
  useBankingResource
} from "@/components/banking/PaymentShared";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { BankPayment } from "@/types/bank-payments";
import { bankingRequest, bankDate, bankTime, money } from "@/services/banking";

export default function PaymentPage({ params }: { params: { id: string } }) {
  const resource = useBankingResource<BankPayment>(`payments/${params.id}`);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const row = resource.data;
  async function action(name: "release" | "cancel" | "retry" | "sync") {
    if (!row) return;
    setBusy(true);
    setError("");
    try {
      if (name === "sync") {
        const result = await bankingRequest<{ payment: BankPayment; warnings: string[] }>(
          `payments/${row.id}/sync`,
          "POST"
        );
        resource.setData(result.payment);
        setError(result.warnings.join(" "));
      } else {
        resource.setData(
          await bankingRequest<BankPayment>(`payments/${row.id}/${name}`, "POST", { version: row.version })
        );
      }
      setConfirm(false);
      setAcknowledged(false);
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (!row)
    return (
      <>
        <FinancePageHeader title="Pagamento TED" backHref="/finance/payments" />
        <PaymentError message={resource.error} />
        <p role="status">{resource.loading ? "Carregando pagamento…" : "Pagamento indisponível."}</p>
      </>
    );
  return (
    <>
      <FinancePageHeader
        title={`${purposeLabels[row.purpose]} · TED`}
        description={row.beneficiary_name}
        backHref="/finance/payments"
        actions={<PaymentStatus status={row.status} />}
      />
      <PaymentError message={error || resource.error || row.last_error || ""} />
      <section className="finance-card">
        <div className="finance-row finance-between">
          <div>
            <p className="finance-muted">Total da transferência</p>
            <p className="finance-amount">{money(row.amount_cents)}</p>
          </div>
          <div>
            <p className="finance-muted">Data solicitada para pagamento</p>
            <p>{bankDate(row.payment_date)}</p>
            <p className="finance-muted">
              {row.environment === "PRODUCTION" ? "Dinheiro real · Produção" : "Simulação · Testes"}
            </p>
          </div>
        </div>
        <div className="finance-grid mt-5">
          <div>
            <p className="finance-muted">Favorecido</p>
            <p>{row.beneficiary_name}</p>
            <p className="finance-muted">CPF/CNPJ {row.destination.holder_document}</p>
          </div>
          <div>
            <p className="finance-muted">Conta de destino</p>
            <p>
              Banco {row.destination.bank_code} · Agência {row.destination.branch_number}
            </p>
            <p>Conta {row.destination.account_number}</p>
          </div>
        </div>
        <p className="finance-notice">
          A aprovação nesta tela libera o envio para a Cora. Depois, aprove a transferência no aplicativo do banco. O
          saldo só será considerado pago após confirmação bancária.
        </p>
        <div className="finance-row mt-5">
          {(row.status === "DRAFT" || row.status === "FAILED") && (
            <Button
              disabled={busy}
              onClick={() => {
                setConfirm(true);
                setAcknowledged(false);
              }}
            >
              {row.status === "FAILED" ? "Revisar nova tentativa" : "Revisar e enviar à Cora"}
            </Button>
          )}
          {["DRAFT", "QUEUED", "FAILED"].includes(row.status) && (
            <Button variant="outline" disabled={busy} onClick={() => void action("cancel")}>
              Cancelar e liberar reserva
            </Button>
          )}
          {row.attempts > 0 && (
            <Button variant="outline" disabled={busy} onClick={() => void action("sync")}>
              Consultar resultado na Cora
            </Button>
          )}
          <Button variant="ghost" disabled={busy || resource.loading} onClick={() => void resource.reload()}>
            Atualizar tela
          </Button>
        </div>
        {row.status === "UNKNOWN" && (
          <p className="finance-notice finance-warning">
            O resultado exige conferência. Os valores permanecem reservados e esta instrução não pode ser reenviada ou
            cancelada localmente.
          </p>
        )}
        {row.remote_id && <p className="finance-muted mt-4">Referência Cora: {row.remote_id}</p>}
        {row.completed_at && <p className="finance-muted mt-2">Pagamento confirmado em {bankTime(row.completed_at)}</p>}
        {row.refunded_at && (
          <p className="finance-muted mt-2">
            Estorno confirmado em {bankTime(row.refunded_at)}. Os valores retornaram ao saldo das despesas.
          </p>
        )}
      </section>
      <section className="finance-card">
        <h2>Distribuição entre despesas</h2>
        <div className="finance-table-wrap">
          <table className="finance-table">
            <thead>
              <tr>
                <th>Despesa</th>
                <th>Valor aplicado nesta TED</th>
                <th>Total já pago</th>
                <th>Saldo ainda devido</th>
              </tr>
            </thead>
            <tbody>
              {row.allocations.map((item) => {
                const payable = row.payables.find((candidate) => candidate.id === item.payable_id);
                return (
                  <tr key={item.payable_id}>
                    <td>
                      <Link className="finance-link" href={`/finance/payables/${item.payable_id}`}>
                        {payable?.expense.description || `Despesa #${payable?.expense_id}`}
                      </Link>
                    </td>
                    <td>{money(item.amount_cents)}</td>
                    <td>{money(payable?.paid_cents ?? 0)}</td>
                    <td>{money(payable?.remaining_cents ?? 0)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="finance-muted mt-3">
          A quitação fica vinculada ao gasto original. Esta TED não cria outra despesa pelo mesmo valor.
        </p>
      </section>
      <PaymentAudit events={row.audit} />
      <Dialog
        open={confirm}
        onOpenChange={(value) => {
          if (!busy) setConfirm(value);
        }}
      >
        <DialogContent className="finance-dialog">
          <DialogTitle>Conferir e liberar TED</DialogTitle>
          <DialogDescription>Confira o favorecido e os valores antes de autorizar o envio ao banco.</DialogDescription>
          <p>
            <strong>{row.beneficiary_name}</strong>
          </p>
          <p>
            {money(row.amount_cents)} · {bankDate(row.payment_date)}
          </p>
          <p className="finance-muted">
            Banco {row.destination.bank_code} · Conta {row.destination.account_number}
          </p>
          <p className="finance-notice">
            {row.environment === "PRODUCTION"
              ? "Esta transferência movimentará dinheiro real após a aprovação no aplicativo Cora."
              : "Esta transferência será enviada ao ambiente de testes."}
          </p>
          <label className="finance-check">
            <input type="checkbox" checked={acknowledged} onChange={(event) => setAcknowledged(event.target.checked)} />
            Conferi o favorecido, a conta, o valor e a data.
          </label>
          <Button
            disabled={busy || !acknowledged}
            onClick={() => void action(row.status === "FAILED" ? "retry" : "release")}
          >
            {busy ? "Liberando…" : "Autorizar envio à Cora"}
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}
