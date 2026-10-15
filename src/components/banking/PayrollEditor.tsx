"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import FinancePageHeader from "./FinancePageHeader";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import BankingNotice from "./BankingNotice";
import EmployeeAccountDialog from "./EmployeeAccountDialog";
import { bankingRequest, bankDate, kindLabels, localBankTime, money, parseCents } from "@/services/banking";
import { BankEmployee, BankingOverview, Payroll, PayrollInput, PayrollKind } from "@/types/banking";

export default function PayrollEditor({ editId }: { editId?: string }) {
  const router = useRouter();
  const [employees, setEmployees] = useState<BankEmployee[]>([]);
  const [context, setContext] = useState<BankingOverview | null>(null);
  const [selected, setSelected] = useState<Record<number, boolean>>({});
  const [amounts, setAmounts] = useState<Record<number, string>>({});
  const [editingAccount, setEditingAccount] = useState<BankEmployee | null>(null);
  const [id, setId] = useState("");
  const [version, setVersion] = useState<number>();
  const [competence, setCompetence] = useState(() => localBankTime().slice(0, 7));
  const [kind, setKind] = useState<PayrollKind>("SALARY");
  const [paymentDate, setPaymentDate] = useState(() => localBankTime().slice(0, 10));
  const [submitAt, setSubmitAt] = useState(() => localBankTime());
  const [automatic, setAutomatic] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [review, setReview] = useState<PayrollInput | null>(null);
  const loadEmployees = useCallback(async () => {
    setEmployees(await bankingRequest<BankEmployee[]>("employees"));
  }, []);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [people, overview, run] = await Promise.all([
          bankingRequest<BankEmployee[]>("employees"),
          bankingRequest<BankingOverview>("overview"),
          editId ? bankingRequest<Payroll>(`payrolls/${editId}`) : Promise.resolve(null)
        ]);
        if (!active) return;
        setEmployees(people);
        setContext(overview);
        setId(editId ?? crypto.randomUUID());
        if (run) {
          setVersion(run.version);
          setCompetence(run.competence);
          setKind(run.kind);
          setPaymentDate(run.payment_date.slice(0, 10));
          setSubmitAt(localBankTime(run.submit_at));
          setAutomatic(run.auto_submit_to_cora);
          setSelected(
            Object.fromEntries(run.transfers.map((transfer) => [transfer.employee_id, transfer.status !== "CANCELLED"]))
          );
          setAmounts(
            Object.fromEntries(
              run.transfers.map((transfer) => [
                transfer.employee_id,
                (transfer.amount_cents / 100).toFixed(2).replace(".", ",")
              ])
            )
          );
          if (
            run.transfers.some((transfer) => transfer.attempts > 0 || !["DRAFT", "CANCELLED"].includes(transfer.status))
          ) {
            throw new Error(
              "Esta folha já teve tentativa de envio ou possui itens na fila e não pode ser revisada aqui."
            );
          }
        }
        setReady(true);
      } catch (error) {
        if (active) setError((error as Error).message);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [editId]);

  const chosen = employees.filter((employee) => selected[employee.id]);
  const total = chosen.reduce((sum, employee) => sum + (parseCents(amounts[employee.id] ?? "") ?? 0), 0);
  function prepare(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (!chosen.length) {
      setError("Selecione pelo menos um funcionário.");
      return;
    }
    const invalid = chosen.find(
      (employee) => !employee.bank_account || !employee.cpf_valid || !parseCents(amounts[employee.id] ?? "")
    );
    if (invalid) {
      setError(`Confira a conta, o CPF e o valor líquido de ${invalid.name}.`);
      return;
    }
    if (paymentDate < localBankTime().slice(0, 10) || submitAt.slice(0, 10) > paymentDate) {
      setError("O pagamento deve ser hoje ou depois, e o envio deve ocorrer até a data de pagamento.");
      return;
    }
    setReview({
      id,
      version,
      competence,
      kind,
      payment_date: paymentDate,
      submit_at_local: submitAt,
      auto_submit_to_cora: automatic,
      items: chosen.map((employee) => ({
        employee_id: employee.id,
        amount_cents: parseCents(amounts[employee.id])!
      }))
    });
  }
  async function save() {
    if (!review) return;
    setBusy(true);
    setError("");
    try {
      const result = await bankingRequest<Payroll>(
        editId ? `payrolls/${editId}` : "payrolls",
        editId ? "PUT" : "POST",
        review
      );
      router.push(`/finance/payrolls/${result.id}`);
    } catch (error) {
      setError((error as Error).message);
      setReview(null);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <FinancePageHeader
        title={editId ? "Revisar folha" : "Preparar folha"}
        description="Uma folha por categoria e competência. Horários no fuso de São Paulo."
        backHref={editId ? `/finance/payrolls/${editId}` : "/finance/payrolls"}
      />
      <BankingNotice context={context} />
      {error && (
        <p role="alert" className="finance-notice finance-error">
          {error}
        </p>
      )}
      {!ready ? (
        <p className="mt-5">{error ? "Não foi possível abrir o formulário." : "Carregando funcionários…"}</p>
      ) : (
        <form onSubmit={prepare}>
          <section className="finance-card">
            <h2>1. Datas e forma de envio</h2>
            <div className="finance-grid">
              <label className="finance-field">
                Competência
                <Input
                  type="month"
                  required
                  value={competence}
                  onChange={(event) => setCompetence(event.target.value)}
                />
              </label>
              <label className="finance-field">
                Categoria
                <select value={kind} onChange={(event) => setKind(event.target.value as PayrollKind)}>
                  {Object.entries(kindLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="finance-field">
                Data do pagamento
                <Input
                  type="date"
                  required
                  min={localBankTime().slice(0, 10)}
                  value={paymentDate}
                  onChange={(event) => setPaymentDate(event.target.value)}
                />
              </label>
              <label className="finance-field">
                Envio planejado à Cora
                <Input
                  type="datetime-local"
                  required
                  value={submitAt}
                  onChange={(event) => setSubmitAt(event.target.value)}
                />
              </label>
            </div>
            <label className="finance-check">
              <input type="checkbox" checked={automatic} onChange={(event) => setAutomatic(event.target.checked)} />
              <span>
                <strong>Enviar automaticamente à Cora</strong>
                <br />
                {automatic
                  ? "A plataforma enviará os valores no horário planejado, enquanto o processador estiver ativo."
                  : "Um administrador precisará liberar a folha na plataforma. O horário planejado serve como referência."}
              </span>
            </label>
            <p className="finance-notice">
              Programe o envio com antecedência para aprovar as transferências no aplicativo Cora. A opção automática
              não substitui essa aprovação.
            </p>
          </section>
          <section className="finance-card">
            <h2>2. Funcionários e valores líquidos</h2>
            <p className="finance-muted mb-4">
              Informe o valor a transferir após os descontos, em reais (ex.: 2500,00). O salário do cadastro é apenas
              uma referência.
            </p>
            <div className="finance-table-wrap">
              <table className="finance-table">
                <thead>
                  <tr>
                    <th>Incluir</th>
                    <th>Funcionário</th>
                    <th>Conta bancária</th>
                    <th>Valor líquido (R$)</th>
                  </tr>
                </thead>
                <tbody>
                  {employees.map((employee) => (
                    <tr key={employee.id}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`Incluir ${employee.name}`}
                          checked={!!selected[employee.id]}
                          disabled={!!employee.dismissal_date && employee.dismissal_date.slice(0, 10) <= paymentDate}
                          onChange={(event) =>
                            setSelected({
                              ...selected,
                              [employee.id]: event.target.checked
                            })
                          }
                        />
                      </td>
                      <td>
                        {employee.name}
                        <small>
                          CPF {employee.cpf_masked}
                          {!employee.cpf_valid && " · CPF inválido"}
                        </small>
                        <small>
                          Salário cadastrado:{" "}
                          {employee.salary == null ? "Não informado" : money(Math.round(employee.salary * 100))}
                        </small>
                        {employee.dismissal_date && <small>Desligamento: {bankDate(employee.dismissal_date)}</small>}
                      </td>
                      <td>
                        {employee.bank_account
                          ? `${employee.bank_account.bank_code} · ${employee.bank_account.account_number}`
                          : "Conta não cadastrada"}
                        <br />
                        <button type="button" className="finance-link mt-2" onClick={() => setEditingAccount(employee)}>
                          {employee.bank_account ? "Editar conta" : "Cadastrar conta"}
                        </button>
                      </td>
                      <td>
                        <Input
                          aria-label={`Valor líquido de ${employee.name}`}
                          inputMode="decimal"
                          className="!w-36"
                          placeholder="0,00"
                          disabled={!selected[employee.id]}
                          required={!!selected[employee.id]}
                          value={amounts[employee.id] ?? ""}
                          onChange={(event) =>
                            setAmounts({
                              ...amounts,
                              [employee.id]: event.target.value
                            })
                          }
                        />
                      </td>
                    </tr>
                  ))}
                  {!employees.length && (
                    <tr>
                      <td colSpan={4}>Cadastre os funcionários antes de preparar uma folha.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
          <section className="finance-card finance-row finance-between">
            <div>
              <p className="finance-muted">{chosen.length} funcionário(s) selecionado(s)</p>
              <p className="finance-amount">{money(total)}</p>
            </div>
            <Button type="submit" disabled={busy || !context?.configured || !chosen.length}>
              Revisar e confirmar
            </Button>
          </section>
        </form>
      )}
      <EmployeeAccountDialog
        employee={editingAccount}
        onClose={() => setEditingAccount(null)}
        onSaved={loadEmployees}
      />
      <Dialog
        open={!!review}
        onOpenChange={(open) => {
          if (!open && !busy) setReview(null);
        }}
      >
        <DialogContent className="finance-dialog">
          <DialogTitle>Confirmar {editId ? "revisão da" : "nova"} folha</DialogTitle>
          <DialogDescription>
            {kindLabels[kind]} · {competence} · Pagamento em {bankDate(paymentDate)}.
          </DialogDescription>
          <p>
            {chosen.length} funcionário(s) · <strong>{money(total)}</strong>
          </p>
          <p>
            {editId
              ? "A revisão ficará pausada para sua conferência. Retome a folha quando estiver pronta."
              : automatic
                ? `O envio será automático a partir de ${submitAt.replace(
                    "T",
                    " "
                  )} (São Paulo), inclusive se esse horário já tiver passado.`
                : "A folha ficará preparada, aguardando sua liberação manual."}
          </p>
          <p className="text-sm text-slate-600">
            Confira os valores e as contas. A Cora ainda exigirá aprovação no aplicativo.
          </p>
          <div className="flex gap-3">
            <Button disabled={busy} onClick={save}>
              {busy
                ? "Salvando…"
                : editId
                  ? "Salvar revisão pausada"
                  : automatic
                    ? "Criar com envio automático"
                    : "Criar folha manual"}
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => setReview(null)}>
              Voltar
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
