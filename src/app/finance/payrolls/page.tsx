"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import FinancePageHeader from "@/components/banking/FinancePageHeader";
import BankingNotice from "@/components/banking/BankingNotice";
import { bankingRequest, bankDate, bankTime, kindLabels, money } from "@/services/banking";
import { BankingOverview, PayrollSummary } from "@/types/banking";

export default function PayrollsPage() {
  const [runs, setRuns] = useState<PayrollSummary[]>([]);
  const [context, setContext] = useState<BankingOverview | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const load = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const [payrolls, overview] = await Promise.all([
        bankingRequest<PayrollSummary[]>("payrolls"),
        bankingRequest<BankingOverview>("overview")
      ]);
      setRuns(payrolls);
      setContext(overview);
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  return (
    <>
      <FinancePageHeader
        title="Folha de pagamentos"
        description="Prepare valores líquidos e escolha como liberar as transferências."
        actions={
          <>
            <Button variant="outline" disabled={busy} onClick={load}>
              Atualizar
            </Button>
            <Button asChild>
              <Link href="/finance/payrolls/new">Nova folha</Link>
            </Button>
          </>
        }
      />
      <BankingNotice context={context} />
      <p className="finance-notice">
        O envio automático libera as instruções no horário escolhido. A aprovação das transferências continua no
        aplicativo Cora.
      </p>
      {error && (
        <p role="alert" className="finance-notice finance-error">
          {error}
        </p>
      )}
      <section className="finance-table-section">
        <div className="finance-table-wrap">
          <table className="finance-table">
            <thead>
              <tr>
                <th>Competência</th>
                <th>Pagamento</th>
                <th>Envio à Cora</th>
                <th>Total líquido</th>
                <th>Andamento</th>
                <th>Folha</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((run) => (
                <tr key={run.id}>
                  <td>
                    {kindLabels[run.kind]}
                    <small>{run.competence.split("-").reverse().join("/")}</small>
                  </td>
                  <td>
                    {bankDate(run.payment_date)}
                    <small>{run.employee_count} funcionário(s)</small>
                  </td>
                  <td>
                    {run.paused ? "Pausado" : run.auto_submit_to_cora ? "Automático" : "Liberação manual"}
                    <small>{bankTime(run.submit_at)}</small>
                  </td>
                  <td>{money(run.total_cents)}</td>
                  <td>
                    {run.statuses.filter((status) => status === "COMPLETED").length} de {run.employee_count} pagos
                    {run.statuses.some((status) => ["UNKNOWN", "FAILED", "REJECTED"].includes(status)) && (
                      <small className="!text-rose-700">Há itens para conferir</small>
                    )}
                  </td>
                  <td>
                    <Link className="finance-link" href={`/finance/payrolls/${run.id}`}>
                      Abrir folha
                    </Link>
                  </td>
                </tr>
              ))}
              {!runs.length && (
                <tr>
                  <td colSpan={6}>
                    {busy
                      ? "Carregando folhas…"
                      : "Nenhuma folha criada para esta conta. Comece cadastrando as contas dos funcionários em Nova folha."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="finance-muted mt-4">Exibindo até 100 folhas mais recentes da conta conectada.</p>
      </section>
    </>
  );
}
