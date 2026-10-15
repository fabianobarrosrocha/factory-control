"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import FinancePageHeader from "@/components/banking/FinancePageHeader";
import { PaymentError } from "@/components/banking/PaymentShared";
import {
  CustomerBalanceCards,
  FinanceEnvironmentSelect,
  useCustomerFinance
} from "@/components/customer-finance/CustomerFinanceShared";
import { Button } from "@/components/ui/button";
import { bankTime, money } from "@/services/banking";
import {
  CustomerFinanceEnvironment,
  CustomerFinanceStatementEntry,
  CustomerFinanceSummary
} from "@/types/customer-finance";

const movementLabels: Record<string, string> = {
  DEPOSIT: "Depósito confirmado",
  DEPOSIT_CREDIT: "Depósito confirmado",
  PURCHASE: "Compra com saldo",
  PURCHASE_DEBIT: "Compra com saldo",
  REFUND: "Devolução ao saldo",
  PURCHASE_REFUND: "Devolução ao saldo",
  ADJUSTMENT: "Ajuste financeiro",
  OPENING: "Saldo inicial"
};

export default function CustomerBalancePage({ params }: { params: { id: string } }) {
  const [environment, setEnvironment] = useState<CustomerFinanceEnvironment>("PRODUCTION");
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("environment") === "STAGE") setEnvironment("STAGE");
  }, []);
  const summary = useCustomerFinance<CustomerFinanceSummary>(
    `customers/${params.id}/summary?environment=${environment}`
  );
  const statement = useCustomerFinance<CustomerFinanceStatementEntry[]>(
    `customers/${params.id}/statement?environment=${environment}`
  );
  return (
    <>
      <FinancePageHeader
        title="Saldo do cliente"
        description={summary.data?.name ?? `Cliente #${params.id}`}
        backHref="/finance/customer-balances"
        actions={
          <>
            <Button asChild variant="outline">
              <Link href={`/register/customers/${params.id}`}>Cadastro do cliente</Link>
            </Button>
            <Button
              variant="outline"
              disabled={summary.loading || statement.loading}
              onClick={() => {
                void summary.reload();
                void statement.reload();
              }}
            >
              Atualizar
            </Button>
          </>
        }
      />
      <div className="mt-5">
        <FinanceEnvironmentSelect value={environment} onChange={setEnvironment} />
      </div>
      {environment === "STAGE" && (
        <p className="finance-notice finance-warning">
          Ambiente de testes. Estes movimentos não alteram os valores de produção.
        </p>
      )}
      <PaymentError message={summary.error || statement.error} />
      {summary.data && <CustomerBalanceCards summary={summary.data} />}
      <p className="finance-notice">
        Este saldo usa o cadastro financeiro existente. Depósitos confirmados abatem a dívida e o excedente fica
        disponível para novas compras. Aprovar crédito não registra dinheiro recebido.
      </p>
      <section className="finance-card">
        <h2>Movimentações do cliente</h2>
        <div className="finance-table-wrap">
          <table className="finance-table">
            <thead>
              <tr>
                <th>Data</th>
                <th>Movimentação</th>
                <th>Valor</th>
                <th>Origem</th>
              </tr>
            </thead>
            <tbody>
              {(statement.data ?? []).map((entry) => (
                <tr key={entry.id}>
                  <td>{bankTime(entry.created_at)}</td>
                  <td>
                    {movementLabels[entry.kind] ?? entry.kind}
                    {entry.description && <small>{entry.description}</small>}
                  </td>
                  <td className={entry.amount_cents < 0 ? "text-red-700" : ""}>{money(entry.amount_cents)}</td>
                  <td>
                    {entry.purchase_id ? (
                      <Link className="finance-link" href={`/finance/approvals/${entry.purchase_id}`}>
                        Ver pedido
                      </Link>
                    ) : entry.deposit_id ? (
                      `Depósito #${entry.deposit_id.slice(0, 8)}`
                    ) : entry.payment_id ? (
                      `Pagamento #${entry.payment_id}`
                    ) : (
                      "Cadastro financeiro"
                    )}
                  </td>
                </tr>
              ))}
              {!statement.data?.length && (
                <tr>
                  <td colSpan={4}>
                    {statement.loading ? "Carregando movimentos…" : "Nenhum movimento neste ambiente."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
