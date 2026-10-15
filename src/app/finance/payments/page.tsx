"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import FinancePageHeader from "@/components/banking/FinancePageHeader";
import { PaymentError, PaymentStatus, useBankingResource } from "@/components/banking/PaymentShared";
import { BankPayment, Payable, PaymentPurpose } from "@/types/bank-payments";
import { bankDate, money } from "@/services/banking";

export default function PaymentsPage() {
  const [purpose, setPurpose] = useState<PaymentPurpose>("SUPPLIER");
  const obligations = useBankingResource<Payable[]>("payables");
  const payments = useBankingResource<BankPayment[]>("payments");
  const rows = obligations.data?.filter((row) => row.purpose === purpose) ?? [];
  const transfers = payments.data?.filter((row) => row.purpose === purpose) ?? [];
  const approved = rows.filter((row) => row.status === "APPROVED");
  return (
    <>
      <FinancePageHeader
        title="Pagamentos"
        description="Organize despesas, reembolsos e pagamentos parciais pela Cora."
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/finance/payments/beneficiaries">Favorecidos</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/finance/payables/new?purpose=${purpose}`}>Nova solicitação</Link>
            </Button>
            <Button asChild>
              <Link href={`/finance/payments/new?purpose=${purpose}`}>Preparar TED</Link>
            </Button>
          </>
        }
      />
      <div className="finance-row mt-4" role="group" aria-label="Finalidade dos pagamentos">
        <Button
          variant={purpose === "SUPPLIER" ? "default" : "outline"}
          aria-pressed={purpose === "SUPPLIER"}
          onClick={() => setPurpose("SUPPLIER")}
        >
          Fornecedores
        </Button>
        <Button
          variant={purpose === "REIMBURSEMENT" ? "default" : "outline"}
          aria-pressed={purpose === "REIMBURSEMENT"}
          onClick={() => setPurpose("REIMBURSEMENT")}
        >
          Reembolsos
        </Button>
        <Button
          variant="ghost"
          disabled={obligations.loading || payments.loading}
          onClick={() => {
            void obligations.reload();
            void payments.reload();
          }}
        >
          Atualizar
        </Button>
      </div>
      <PaymentError message={obligations.error || payments.error} />
      <div className="finance-grid finance-summary-grid">
        {[
          { label: "Saldo aprovado a pagar", amount: approved.reduce((sum, row) => sum + row.remaining_cents, 0) },
          { label: "Reservado em pagamentos", amount: rows.reduce((sum, row) => sum + row.reserved_cents, 0) },
          { label: "Total pago", amount: rows.reduce((sum, row) => sum + row.paid_cents, 0) }
        ].map((card) => (
          <section className="finance-card" key={card.label}>
            <p className="finance-muted">{card.label}</p>
            <p className="finance-amount">{money(card.amount)}</p>
          </section>
        ))}
      </div>
      <p className="finance-muted mt-3">
        Saldos das solicitações listadas. Valores reservados incluem rascunhos e instruções pendentes de confirmação.
      </p>
      <section className="finance-card">
        <h2>Solicitações e despesas</h2>
        <div className="finance-table-wrap">
          <table className="finance-table">
            <thead>
              <tr>
                <th>Despesa e favorecido</th>
                <th>Vencimento</th>
                <th>Total</th>
                <th>Pago</th>
                <th>Reservado</th>
                <th>Disponível</th>
                <th>Situação</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <Link className="finance-link" href={`/finance/payables/${row.id}`}>
                      {row.expense.description || `Despesa #${row.expense_id}`}
                    </Link>
                    <small>{row.beneficiary.name}</small>
                    {row.environment === "STAGE" && <small>Simulação</small>}
                  </td>
                  <td>{bankDate(row.due_date)}</td>
                  <td>{money(row.total_cents)}</td>
                  <td>{money(row.paid_cents)}</td>
                  <td>{money(row.reserved_cents)}</td>
                  <td>{money(row.available_cents)}</td>
                  <td>
                    {row.status === "DRAFT"
                      ? "Em análise"
                      : row.status === "CANCELLED"
                        ? "Cancelada"
                        : row.overpaid_cents
                          ? "Conferir pagamento excedente"
                          : row.remaining_cents === 0
                            ? "Paga"
                            : row.paid_cents
                              ? "Parcialmente paga"
                              : "A pagar"}
                  </td>
                </tr>
              ))}
              {!rows.length && (
                <tr>
                  <td colSpan={7}>
                    {obligations.loading
                      ? "Carregando solicitações…"
                      : "Nenhuma solicitação nesta categoria. Registre uma nova solicitação para começar."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="finance-muted mt-3">Até 250 solicitações mais recentes da conta conectada.</p>
      </section>
      <section className="finance-card">
        <h2>Transferências TED</h2>
        <div className="finance-table-wrap">
          <table className="finance-table">
            <thead>
              <tr>
                <th>Favorecido</th>
                <th>Data solicitada</th>
                <th>Valor</th>
                <th>Situação</th>
                <th>Pagamento</th>
              </tr>
            </thead>
            <tbody>
              {transfers.map((row) => (
                <tr key={row.id}>
                  <td>{row.beneficiary_name}</td>
                  <td>{bankDate(row.payment_date)}</td>
                  <td>{money(row.amount_cents)}</td>
                  <td>
                    <PaymentStatus status={row.status} />
                  </td>
                  <td>
                    <Link href={`/finance/payments/${row.id}`} className="finance-link">
                      Abrir pagamento
                    </Link>
                  </td>
                </tr>
              ))}
              {!transfers.length && (
                <tr>
                  <td colSpan={5}>
                    {payments.loading ? "Carregando pagamentos…" : "Nenhuma TED preparada nesta categoria."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="finance-muted mt-3">
          Até 150 pagamentos mais recentes. A aprovação das transferências é feita no aplicativo Cora.
        </p>
      </section>
    </>
  );
}
