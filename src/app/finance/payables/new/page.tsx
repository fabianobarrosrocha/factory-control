"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import FinancePageHeader from "@/components/banking/FinancePageHeader";
import { PaymentError, useBankingResource } from "@/components/banking/PaymentShared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Beneficiary, ExpenseChoice, PaymentPurpose } from "@/types/bank-payments";
import { bankingRequest, localBankTime, money, parseCents } from "@/services/banking";

export default function NewPayablePage({ searchParams }: { searchParams: { purpose?: string } }) {
  const router = useRouter();
  const [id] = useState(() => crypto.randomUUID());
  const [purpose, setPurpose] = useState<PaymentPurpose>(
    searchParams.purpose === "REIMBURSEMENT" ? "REIMBURSEMENT" : "SUPPLIER"
  );
  const beneficiaries = useBankingResource<Beneficiary[]>("beneficiaries");
  const expenses = useBankingResource<ExpenseChoice[]>("payables/expenses");
  const [beneficiaryId, setBeneficiaryId] = useState("");
  const [origin, setOrigin] = useState("new");
  const [expenseId, setExpenseId] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [classification, setClassification] = useState("");
  const [expenseDate, setExpenseDate] = useState(localBankTime().slice(0, 10));
  const [dueDate, setDueDate] = useState(localBankTime().slice(0, 10));
  const [justification, setJustification] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const target = beneficiaries.data?.find((row) => row.id === beneficiaryId);
  const eligible =
    expenses.data?.filter(
      (row) =>
        row.requires_reimbursement === (purpose === "REIMBURSEMENT") &&
        (purpose === "REIMBURSEMENT" || row.actor.vendor_id === target?.vendor_id)
    ) ?? [];
  async function save(event: FormEvent) {
    event.preventDefault();
    setError("");
    const cents = parseCents(amount);
    if (origin === "new" && !cents) {
      setError("Informe um valor positivo com até duas casas decimais.");
      return;
    }
    setBusy(true);
    try {
      await bankingRequest("payables", "POST", {
        id,
        purpose,
        beneficiary_id: beneficiaryId,
        due_date: dueDate,
        justification: justification.trim(),
        ...(origin === "existing"
          ? { expense_id: Number(expenseId) }
          : {
              expense: {
                amount_cents: cents,
                description: description.trim(),
                classification: classification.trim(),
                expense_date: expenseDate
              }
            })
      });
      router.push(`/finance/payables/${id}`);
    } catch (error) {
      setError((error as Error).message);
      setBusy(false);
    }
  }
  return (
    <>
      <FinancePageHeader
        title="Nova solicitação"
        description="Registre uma despesa a pagar ou um valor a reembolsar."
        backHref="/finance/payments"
      />
      <PaymentError message={error || beneficiaries.error || expenses.error} />
      <form onSubmit={save}>
        <section className="finance-card">
          <h2>1. Finalidade e favorecido</h2>
          <div className="finance-grid">
            <label className="finance-field">
              Finalidade
              <select
                value={purpose}
                onChange={(event) => {
                  setPurpose(event.target.value as PaymentPurpose);
                  setBeneficiaryId("");
                  setExpenseId("");
                }}
              >
                <option value="SUPPLIER">Pagamento a fornecedor</option>
                <option value="REIMBURSEMENT">Reembolso</option>
              </select>
            </label>
            <label className="finance-field">
              Quem receberá o dinheiro
              <select
                required
                value={beneficiaryId}
                onChange={(event) => {
                  setBeneficiaryId(event.target.value);
                  setExpenseId("");
                }}
              >
                <option value="">Selecione o favorecido</option>
                {beneficiaries.data
                  ?.filter((row) => row.active && (purpose === "REIMBURSEMENT" || row.vendor_id))
                  .map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.name}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          <p className="finance-muted mt-3">
            {purpose === "REIMBURSEMENT"
              ? "Selecione quem adiantou o dinheiro, mesmo que o fornecedor da compra seja outro."
              : "O favorecido deve estar vinculado ao fornecedor cadastrado."}{" "}
            <Link href="/finance/payments/beneficiaries" className="finance-link">
              Cadastrar favorecido
            </Link>
          </p>
        </section>
        <section className="finance-card">
          <h2>2. Despesa de origem</h2>
          <label className="finance-field">
            Origem
            <select value={origin} onChange={(event) => setOrigin(event.target.value)}>
              <option value="new">Registrar uma nova despesa</option>
              <option value="existing">Vincular uma despesa de Gastos</option>
            </select>
          </label>
          {origin === "existing" ? (
            <>
              <label className="finance-field mt-4">
                Despesa ainda não quitada
                <select required value={expenseId} onChange={(event) => setExpenseId(event.target.value)}>
                  <option value="">Selecione</option>
                  {eligible.map((row) => (
                    <option key={row.id} value={row.id}>
                      #{row.id} · {row.description || row.classification || "Despesa"} ·{" "}
                      {money(Math.round(Number(row.amount) * 100))}
                    </option>
                  ))}
                </select>
              </label>
              <p className="finance-muted mt-3">
                Vincule somente valores ainda não pagos ou reembolsados. Pagamentos antigos feitos fora deste fluxo não
                são identificados automaticamente.
              </p>
            </>
          ) : (
            <div className="finance-grid mt-4">
              <label className="finance-field">
                Valor total da despesa (R$)
                <Input
                  required
                  inputMode="decimal"
                  value={amount}
                  placeholder="Ex.: 1000,00"
                  onChange={(event) => setAmount(event.target.value)}
                />
              </label>
              <label className="finance-field">
                Data da despesa
                <Input
                  type="date"
                  required
                  value={expenseDate}
                  onChange={(event) => setExpenseDate(event.target.value)}
                />
              </label>
              <label className="finance-field">
                Descrição
                <Input
                  required
                  minLength={2}
                  maxLength={150}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                />
              </label>
              <label className="finance-field">
                Classificação
                <Input
                  required
                  maxLength={50}
                  value={classification}
                  placeholder="Ex.: Material de produção"
                  onChange={(event) => setClassification(event.target.value)}
                />
              </label>
            </div>
          )}
        </section>
        <section className="finance-card">
          <h2>3. Vencimento e justificativa</h2>
          <div className="finance-grid">
            <label className="finance-field">
              Vencimento
              <Input type="date" required value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
            </label>
            <label className="finance-field">
              Justificativa
              <textarea
                className="finance-textarea"
                required
                minLength={3}
                maxLength={1000}
                value={justification}
                onChange={(event) => setJustification(event.target.value)}
              />
            </label>
          </div>
          <p className="finance-muted mt-3">
            A solicitação ficará em análise.{" "}
            {purpose === "REIMBURSEMENT"
              ? "Após salvar, anexe o comprovante para aprovar o reembolso."
              : "Confira os dados e aprove a solicitação antes de preparar a TED."}
          </p>
          <Button type="submit" disabled={busy || beneficiaries.loading} className="mt-4">
            {busy ? "Salvando…" : "Salvar solicitação"}
          </Button>
        </section>
      </form>
    </>
  );
}
