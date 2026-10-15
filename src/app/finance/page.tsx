"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import FinancePageHeader from "@/components/banking/FinancePageHeader";
import BankingNotice from "@/components/banking/BankingNotice";
import { bankingRequest, bankTime, localBankTime, money } from "@/services/banking";
import { BankingOverview, BankStatement } from "@/types/banking";

export default function FinancePage() {
  const [context, setContext] = useState<BankingOverview | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [account, setAccount] = useState<{ agency: string; accountNumber: string; accountDigit: string } | null>(null);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [statement, setStatement] = useState<BankStatement | null>(null);
  const [start, setStart] = useState(() => `${localBankTime().slice(0, 7)}-01`);
  const [end, setEnd] = useState(() => localBankTime().slice(0, 10));
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setBusy(true);
    setError("");
    setBalance(null);
    setAccount(null);
    setCheckedAt(null);
    try {
      const overview = await bankingRequest<BankingOverview>("overview");
      setContext(overview);
      if (overview.configured) {
        const [balanceResult, accountResult] = await Promise.all([
          bankingRequest<{ balance_cents: number }>("balance"),
          bankingRequest<{ agency: string; accountNumber: string; accountDigit: string }>("account")
        ]);
        setBalance(balanceResult.balance_cents);
        setAccount(accountResult);
        setCheckedAt(new Date().toISOString());
      }
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function loadStatement(nextPage: number, event?: FormEvent) {
    event?.preventDefault();
    setBusy(true);
    setError("");
    try {
      const query = new URLSearchParams({ start, end, page: String(nextPage) });
      setStatement(await bankingRequest<BankStatement>(`statement?${query}`));
      setPage(nextPage);
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const pending =
    context?.counts
      .filter((item) => ["INITIATED", "SCHEDULED"].includes(item.status))
      .reduce((sum, item) => sum + item._count, 0) ?? 0;
  const attention =
    context?.counts
      .filter((item) => ["UNKNOWN", "FAILED", "REJECTED"].includes(item.status))
      .reduce((sum, item) => sum + item._count, 0) ?? 0;
  return (
    <>
      <FinancePageHeader
        title="Conta Cora"
        description="Saldo, movimentações e acompanhamento dos pagamentos."
        actions={
          <Button variant="outline" onClick={load} disabled={busy}>
            {busy ? "Atualizando…" : "Atualizar saldo"}
          </Button>
        }
      />
      <BankingNotice context={context} />
      {error && (
        <p role="alert" className="finance-notice finance-error">
          {error}
        </p>
      )}
      <div className="finance-grid finance-summary-grid">
        <section className="finance-card">
          <p className="finance-muted">Saldo informado pela Cora</p>
          <p className="finance-amount">{balance === null ? "—" : money(balance)}</p>
          <small className="finance-muted">
            {context?.environment === "PRODUCTION" ? "Conta de produção" : "Conta de testes"}
          </small>
          {account && (
            <p className="finance-muted">
              Ag. {account.agency} · Conta {account.accountNumber}-{account.accountDigit}
            </p>
          )}
          {checkedAt && <p className="finance-muted">Consultado em {bankTime(checkedAt)}</p>}
        </section>
        <section className="finance-card">
          <p className="finance-muted">Aguardando aprovação ou execução</p>
          <p className="finance-amount">{pending}</p>
          <Link className="finance-link" href="/finance/payrolls">
            Acompanhar folhas
          </Link>
          <p className="mt-2">
            <Link className="finance-link" href="/finance/payments">
              Pagamentos e reembolsos
            </Link>
          </p>
        </section>
        <section className="finance-card">
          <p className="finance-muted">Pagamentos que precisam de atenção</p>
          <p className="finance-amount">{attention}</p>
          <p className="finance-muted">Falhas, recusas ou resultado a conferir.</p>
        </section>
      </div>
      <section className="finance-card">
        <h2>Extrato bancário</h2>
        <p className="finance-muted">Consulte até 90 dias por vez. A consulta não altera os lançamentos em Gastos.</p>
        <form onSubmit={(event) => loadStatement(1, event)} className="finance-row mt-4">
          <label className="finance-field">
            De
            <Input
              type="date"
              required
              value={start}
              onChange={(event) => {
                setStart(event.target.value);
                setStatement(null);
              }}
            />
          </label>
          <label className="finance-field">
            Até
            <Input
              type="date"
              required
              value={end}
              min={start}
              onChange={(event) => {
                setEnd(event.target.value);
                setStatement(null);
              }}
            />
          </label>
          <Button disabled={busy || !context?.configured} type="submit" className="self-end">
            Consultar extrato
          </Button>
        </form>
        {statement && (
          <>
            <div className="finance-row finance-between my-5">
              <p className="finance-muted">Saldo inicial: {money(statement.start.balance)}</p>
              <p className="finance-muted">Saldo final: {money(statement.end.balance)}</p>
            </div>
            <div className="finance-table-wrap">
              <table className="finance-table">
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Descrição</th>
                    <th>Contraparte</th>
                    <th>Valor</th>
                  </tr>
                </thead>
                <tbody>
                  {statement.entries.map((entry) => (
                    <tr key={entry.id}>
                      <td>{bankTime(entry.createdAt)}</td>
                      <td>{entry.transaction.description || entry.transaction.type}</td>
                      <td>{entry.transaction.counterParty?.name || "—"}</td>
                      <td className={entry.type === "DEBIT" ? "text-rose-700" : "text-emerald-700"}>
                        {entry.type === "DEBIT" ? "−" : "+"}
                        {money(entry.amount)}
                      </td>
                    </tr>
                  ))}
                  {!statement.entries.length && (
                    <tr>
                      <td colSpan={4}>Nenhuma movimentação encontrada neste período.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="finance-row mt-4">
              <Button variant="outline" disabled={busy || page <= 1} onClick={() => loadStatement(page - 1)}>
                Anterior
              </Button>
              <span>Página {page}</span>
              <Button variant="outline" disabled={busy || !statement.has_more} onClick={() => loadStatement(page + 1)}>
                Próxima
              </Button>
            </div>
          </>
        )}
      </section>
    </>
  );
}
