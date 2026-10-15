"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { money } from "@/services/banking";
import { CustomerFinanceSummary } from "@/types/customer-finance";
import { useCustomerFinance } from "./CustomerFinanceShared";

function CustomerFinanceContent({ customerId }: { customerId: number }) {
  const summary = useCustomerFinance<CustomerFinanceSummary>(`customers/${customerId}/summary?environment=PRODUCTION`);
  return (
    <section className="rounded-lg border p-5 mt-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">Saldo na conta e compras</h2>
        <Button asChild variant="outline" size="sm">
          <Link href={`/finance/customer-balances/${customerId}`}>Ver histórico financeiro</Link>
        </Button>
      </div>
      {summary.error && (
        <p role="alert" className="text-sm text-red-700 mt-3">
          {summary.error}
        </p>
      )}
      {summary.data ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
          {[
            { label: "Saldo na conta", value: summary.data.balance_cents },
            { label: "Reservado", value: summary.data.reserved_cents },
            { label: "Saldo disponível", value: summary.data.available_cents },
            { label: "Dívida atual", value: summary.data.debts_cents }
          ].map((item) => (
            <div key={item.label}>
              <p className="text-xs text-muted-foreground">{item.label}</p>
              <p className={`font-semibold text-lg ${item.value < 0 ? "text-red-700" : ""}`}>{money(item.value)}</p>
            </div>
          ))}
        </div>
      ) : (
        summary.loading && (
          <p role="status" className="text-sm text-muted-foreground mt-3">
            Carregando saldo…
          </p>
        )
      )}
      <p className="text-xs text-muted-foreground mt-4">
        Valores de produção do mesmo cadastro do cliente. Compras que deixem o saldo negativo aguardam aprovação da
        Pontalti.
      </p>
    </section>
  );
}

export default function CustomerFinancePanel({ customerId }: { customerId: number }) {
  const { data: session } = useSession();
  return session?.user.access_level === "administrator" ? <CustomerFinanceContent customerId={customerId} /> : null;
}
