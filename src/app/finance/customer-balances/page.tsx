"use client";

import Link from "next/link";
import { useState } from "react";
import FinancePageHeader from "@/components/banking/FinancePageHeader";
import { PaymentError } from "@/components/banking/PaymentShared";
import { FinanceEnvironmentSelect, useCustomerFinance } from "@/components/customer-finance/CustomerFinanceShared";
import CustomerDepositReview from "@/components/customer-finance/CustomerDepositReview";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { money } from "@/services/banking";
import { CustomerFinanceEnvironment, CustomerFinanceSummary } from "@/types/customer-finance";

export default function CustomerBalancesPage() {
  const [environment, setEnvironment] = useState<CustomerFinanceEnvironment>("PRODUCTION");
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<"CUSTOMERS" | "DEPOSITS">("CUSTOMERS");
  const resource = useCustomerFinance<CustomerFinanceSummary[]>(`customers?environment=${environment}`);
  const rows = (resource.data ?? []).filter((row) =>
    `${row.customer_id} ${row.name}`.toLowerCase().includes(search.toLowerCase())
  );
  return (
    <>
      <FinancePageHeader
        title="Saldos de clientes"
        description="Depósitos confirmados, compras e dívidas no mesmo cadastro financeiro do cliente."
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/finance/approvals">Aprovações de pedidos</Link>
            </Button>
            <Button variant="outline" disabled={resource.loading} onClick={() => void resource.reload()}>
              Atualizar
            </Button>
          </>
        }
      />
      <div className="finance-row items-end mt-5">
        <FinanceEnvironmentSelect value={environment} onChange={setEnvironment} />
        {tab === "CUSTOMERS" && (
          <label className="finance-field max-w-sm flex-1">
            Buscar cliente
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Nome ou número do cadastro"
            />
          </label>
        )}
      </div>
      {environment === "STAGE" && (
        <p className="finance-notice finance-warning">Saldos de testes, separados dos valores reais de produção.</p>
      )}
      <PaymentError message={resource.error} />
      <div className="finance-row mt-5" role="group" aria-label="Área do saldo de clientes">
        <Button
          variant={tab === "CUSTOMERS" ? "default" : "outline"}
          aria-pressed={tab === "CUSTOMERS"}
          onClick={() => setTab("CUSTOMERS")}
        >
          Saldos dos clientes
        </Button>
        <Button
          variant={tab === "DEPOSITS" ? "default" : "outline"}
          aria-pressed={tab === "DEPOSITS"}
          onClick={() => setTab("DEPOSITS")}
        >
          Depósitos e conferência
        </Button>
      </div>
      {tab === "DEPOSITS" ? (
        <CustomerDepositReview
          key={environment}
          environment={environment}
          onChange={() => {
            void resource.reload();
          }}
        />
      ) : (
        <section className="finance-card">
          <h2>Clientes cadastrados</h2>
          <div className="finance-table-wrap">
            <table className="finance-table">
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th>Saldo na conta</th>
                  <th>Reservado</th>
                  <th>Disponível</th>
                  <th>Dívida atual</th>
                  <th>Limite (referência)</th>
                  <th>Histórico</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.customer_id}>
                    <td>
                      <Link className="finance-link" href={`/register/customers/${row.customer_id}`}>
                        {row.name}
                      </Link>
                      <small>Cliente #{row.customer_id}</small>
                    </td>
                    <td className={row.balance_cents < 0 ? "text-red-700" : ""}>{money(row.balance_cents)}</td>
                    <td>{money(row.reserved_cents)}</td>
                    <td>{money(row.available_cents)}</td>
                    <td>{money(row.debts_cents)}</td>
                    <td>{money(row.credit_limit_cents)}</td>
                    <td>
                      <Link
                        className="finance-link"
                        href={`/finance/customer-balances/${row.customer_id}?environment=${environment}`}
                      >
                        Ver movimentos
                      </Link>
                    </td>
                  </tr>
                ))}
                {!rows.length && (
                  <tr>
                    <td colSpan={7}>{resource.loading ? "Carregando clientes…" : "Nenhum cliente encontrado."}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="finance-muted mt-3">
            Saldo negativo representa dívida. O limite não é dinheiro depositado e compras que deixem saldo negativo
            exigem aprovação.
          </p>
        </section>
      )}
    </>
  );
}
