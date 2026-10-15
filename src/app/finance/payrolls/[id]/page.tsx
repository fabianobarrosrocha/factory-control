"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import FinancePageHeader from "@/components/banking/FinancePageHeader";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import BankingNotice from "@/components/banking/BankingNotice";
import { bankingRequest, bankDate, bankTime, kindLabels, money, statusLabels } from "@/services/banking";
import { BankingOverview, Payroll } from "@/types/banking";

const auditLabels: Record<string, string> = {
  PAYROLL_CREATED: "Folha criada",
  PAYROLL_REVISED_AND_PAUSED: "Folha revisada e pausada",
  PAYROLL_SETTINGS_UPDATED: "Configuração de envio alterada",
  PAYROLL_AUTO_RELEASED: "Envio automático liberado",
  PAYROLL_RELEASED: "Envio liberado pelo administrador",
  TRANSFER_SUBMISSION_STARTED: "Tentativa de envio iniciada",
  TRANSFER_SUBMISSION_RESULT: "Resultado da tentativa registrado",
  TRANSFER_BANK_STATUS: "Situação confirmada com a Cora",
  TRANSFER_RESPONSE_MISMATCH: "Divergência no retorno da Cora",
  TRANSFER_CANCELLED_LOCALLY: "Instrução cancelada na plataforma",
  TRANSFER_RETRY_REQUESTED: "Nova tentativa solicitada",
  TRANSFER_LEASE_EXPIRED: "Envio interrompido; resultado a conferir",
  PAYROLL_PAUSED_BY_VALIDATION: "Folha pausada por alteração no cadastro",
  PAYROLL_EXPIRED: "Folha pausada por data vencida",
  PAYROLL_SYNC_REQUESTED: "Consulta à Cora solicitada"
};

export default function PayrollPage({ params }: { params: { id: string } }) {
  const [run, setRun] = useState<Payroll | null>(null);
  const [context, setContext] = useState<BankingOverview | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmation, setConfirmation] = useState<{
    title: string;
    description: string;
    action: () => Promise<void>;
  } | null>(null);
  const load = useCallback(async () => {
    try {
      const [payroll, overview] = await Promise.all([
        bankingRequest<Payroll>(`payrolls/${params.id}`),
        bankingRequest<BankingOverview>("overview")
      ]);
      setRun(payroll);
      setContext(overview);
    } catch (error) {
      setError((error as Error).message);
    }
  }, [params.id]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (busy || confirmation) return;
    const timer = setInterval(() => {
      void load();
    }, 15000);
    return () => clearInterval(timer);
  }, [load, busy, confirmation]);

  async function perform(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
      setConfirmation(null);
    } catch (error) {
      setError((error as Error).message);
      setConfirmation(null);
      await load();
    } finally {
      setBusy(false);
    }
  }
  async function settings(automatic: boolean, paused: boolean) {
    if (!run) return;
    setRun(
      await bankingRequest<Payroll>(`payrolls/${run.id}`, "PATCH", {
        version: run.version,
        auto_submit_to_cora: automatic,
        paused
      })
    );
    setMessage("Configuração atualizada. Instruções já enviadas continuam sendo acompanhadas na Cora.");
  }
  if (!run) return <p role={error ? "alert" : "status"}>{error || "Carregando folha…"}</p>;
  const drafts = run.transfers.filter((transfer) => transfer.status === "DRAFT");
  const draftTotal = drafts.reduce((sum, transfer) => sum + transfer.amount_cents, 0);
  const editable = run.transfers.every(
    (transfer) => transfer.attempts === 0 && ["DRAFT", "CANCELLED"].includes(transfer.status)
  );
  const canSend = context?.configured && context?.transfersEnabled && context?.workerEnabled;
  return (
    <>
      <FinancePageHeader
        title={`${kindLabels[run.kind]} · ${run.competence.split("-").reverse().join("/")}`}
        description={`Pagamento em ${bankDate(run.payment_date)} · Horários de São Paulo`}
        backHref="/finance/payrolls"
        actions={
          <span className="finance-badge">
            {run.paused ? "Folha pausada" : run.auto_submit_to_cora ? "Envio automático" : "Liberação manual"}
          </span>
        }
      />
      <BankingNotice context={context} />
      {error && (
        <p className="finance-notice finance-error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="finance-notice" role="status">
          {message}
        </p>
      )}
      <section className="finance-card">
        <div className="finance-row finance-between">
          <div>
            <p className="finance-muted">Total preparado · {run.transfers.length} funcionário(s)</p>
            <p className="finance-amount">{money(run.total_cents)}</p>
          </div>
          <div>
            <p className="finance-muted">Envio planejado à Cora</p>
            <strong>{bankTime(run.submit_at)}</strong>
          </div>
        </div>
        <label className="finance-check">
          <input
            type="checkbox"
            checked={run.auto_submit_to_cora}
            disabled={busy}
            onChange={(event) => {
              const automatic = event.target.checked;
              setConfirmation({
                title: automatic ? "Ativar envio automático" : "Desativar envio automático",
                description: automatic
                  ? `Os itens preparados serão enviados a partir de ${bankTime(
                      run.submit_at
                    )}, enquanto a folha estiver ativa. Se o horário já passou, o próximo ciclo poderá enviá-los.`
                  : "Os itens ainda na fila voltarão à preparação. Instruções já enviadas precisam ser tratadas na Cora.",
                action: () => settings(automatic, run.paused)
              });
            }}
          />
          <span>
            <strong>Enviar automaticamente à Cora</strong>
            <br />
            {run.auto_submit_to_cora
              ? "A plataforma libera o envio no horário programado."
              : "Um administrador libera o envio nesta página."}
          </span>
        </label>
        <p className="finance-notice">
          Após o envio, aprove as transferências no aplicativo Cora. Um item só aparece como pago após confirmação
          bancária. Pausar a folha não cancela instruções já enviadas.
        </p>
        <div className="finance-row mt-5">
          <Button
            disabled={busy || run.paused || !drafts.length || !canSend}
            onClick={() =>
              setConfirmation({
                title: "Liberar envio à Cora",
                description: `${drafts.length} funcionário(s), total de ${money(
                  draftTotal
                )}, com pagamento em ${bankDate(
                  run.payment_date
                )}. As instruções serão enviadas no próximo ciclo, mesmo antes do horário planejado.`,
                action: async () => {
                  setRun(await bankingRequest<Payroll>(`payrolls/${run.id}/release`, "POST", { version: run.version }));
                  setMessage("Folha liberada. Acompanhe os itens e aprove as instruções no aplicativo Cora.");
                }
              })
            }
          >
            Liberar {drafts.length} item(ns) agora
          </Button>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() =>
              setConfirmation({
                title: run.paused ? "Retomar folha" : "Pausar folha",
                description: run.paused
                  ? "Ao retomar, o envio automático poderá ocorrer imediatamente se o horário planejado já passou."
                  : "Os itens na fila voltarão à preparação. Uma transferência cujo envio já começou pode ser concluída pelo banco.",
                action: () => settings(run.auto_submit_to_cora, !run.paused)
              })
            }
          >
            {run.paused ? "Retomar folha" : "Pausar folha"}
          </Button>
          <Button
            variant="outline"
            disabled={busy || !context?.configured}
            onClick={() =>
              perform(async () => {
                const result = await bankingRequest<{
                  payroll: Payroll;
                  warnings: string[];
                }>(`payrolls/${run.id}/sync`, "POST", {});
                setRun(result.payroll);
                setMessage(
                  result.warnings.length
                    ? `Consulta parcial: ${result.warnings.join(" ")}`
                    : "Consulta à Cora concluída. Instruções sem correspondência mantêm a situação anterior."
                );
              })
            }
          >
            {busy ? "Processando…" : "Consultar resultado na Cora"}
          </Button>
          {editable && (
            <Button asChild variant="outline">
              <Link href={`/finance/payrolls/new?edit=${run.id}`}>Revisar valores e datas</Link>
            </Button>
          )}
        </div>
      </section>
      <section className="finance-card">
        <h2>Transferências</h2>
        <div className="finance-table-wrap">
          <table className="finance-table">
            <thead>
              <tr>
                <th>Funcionário e destino</th>
                <th>Valor líquido</th>
                <th>Situação</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {run.transfers.map((transfer) => (
                <tr key={transfer.id}>
                  <td>
                    {transfer.beneficiary_name}
                    <small>
                      Banco {transfer.destination.bank_code} · Ag. {transfer.destination.branch_number} · Conta{" "}
                      {transfer.destination.account_number}
                    </small>
                    <small>CPF {transfer.destination.holder_document}</small>
                  </td>
                  <td>
                    {money(transfer.amount_cents)}
                    {transfer.expense_id && (
                      <small>
                        <Link href="/spent/expenses" className="finance-link">
                          Gasto #{transfer.expense_id}
                        </Link>
                      </small>
                    )}
                    {transfer.reversal_expense_id && <small>Estorno #{transfer.reversal_expense_id}</small>}
                  </td>
                  <td>
                    <span className="finance-badge" data-status={transfer.status}>
                      {statusLabels[transfer.status]}
                    </span>
                    {transfer.last_error && <small className="!text-rose-700 max-w-xs">{transfer.last_error}</small>}
                    {transfer.remote_id && <small className="break-all">Referência Cora: {transfer.remote_id}</small>}
                    {transfer.completed_at && <small>Confirmado em {bankTime(transfer.completed_at)}</small>}
                  </td>
                  <td>
                    <div className="flex flex-col gap-2">
                      {["DRAFT", "QUEUED", "FAILED"].includes(transfer.status) && (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busy}
                          onClick={() =>
                            setConfirmation({
                              title: "Cancelar instrução na plataforma",
                              description: `${transfer.beneficiary_name} · ${money(
                                transfer.amount_cents
                              )}. O cancelamento será aceito somente se o envio ainda não começou e não existe resultado incerto.`,
                              action: async () => {
                                setRun(
                                  await bankingRequest<Payroll>(
                                    `payrolls/${run.id}/transfers/${transfer.id}/cancel`,
                                    "POST",
                                    {}
                                  )
                                );
                              }
                            })
                          }
                        >
                          Cancelar item
                        </Button>
                      )}
                      {transfer.status === "FAILED" && (
                        <Button
                          size="sm"
                          disabled={busy || run.paused || !canSend}
                          onClick={() =>
                            setConfirmation({
                              title: "Tentar novamente",
                              description: `Será reutilizada a mesma instrução de ${money(
                                transfer.amount_cents
                              )} para ${transfer.beneficiary_name}.`,
                              action: async () => {
                                setRun(
                                  await bankingRequest<Payroll>(
                                    `payrolls/${run.id}/transfers/${transfer.id}/retry`,
                                    "POST",
                                    {}
                                  )
                                );
                              }
                            })
                          }
                        >
                          Tentar novamente
                        </Button>
                      )}
                      {transfer.status === "UNKNOWN" && (
                        <span className="finance-muted">Confira na Cora antes de criar qualquer novo pagamento.</span>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="finance-card">
        <h2>Histórico de atividades</h2>
        <p className="finance-muted mb-3">Últimas 100 atividades desta folha.</p>
        <ol className="space-y-3">
          {run.audit.map((event) => (
            <li key={event.id} className="text-sm">
              <strong>{auditLabels[event.action] ?? event.action}</strong>
              <span className="finance-muted">
                {" "}
                · {event.user?.name ?? "Sistema"} · {bankTime(event.created_at)}
              </span>
            </li>
          ))}
        </ol>
      </section>
      <Dialog
        open={!!confirmation}
        onOpenChange={(open) => {
          if (!open && !busy) setConfirmation(null);
        }}
      >
        <DialogContent className="finance-dialog">
          <DialogTitle>{confirmation?.title}</DialogTitle>
          <DialogDescription>{confirmation?.description}</DialogDescription>
          <div className="flex gap-3">
            <Button disabled={busy} onClick={() => confirmation && perform(confirmation.action)}>
              {busy ? "Processando…" : "Confirmar"}
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => setConfirmation(null)}>
              Voltar
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
