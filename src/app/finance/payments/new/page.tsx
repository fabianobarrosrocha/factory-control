"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import FinancePageHeader from "@/components/banking/FinancePageHeader";
import { PaymentError, useBankingResource } from "@/components/banking/PaymentShared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Payable, PaymentPurpose } from "@/types/bank-payments";
import { bankingRequest, localBankTime, money, parseCents } from "@/services/banking";

export default function NewPaymentPage({ searchParams }: { searchParams: { purpose?: string; beneficiary?: string } }) {
  const router = useRouter();
  const resource = useBankingResource<Payable[]>("payables");
  const [id] = useState(() => crypto.randomUUID());
  const [purpose, setPurpose] = useState<PaymentPurpose>(
    searchParams.purpose === "REIMBURSEMENT" ? "REIMBURSEMENT" : "SUPPLIER"
  );
  const [beneficiaryId, setBeneficiaryId] = useState(searchParams.beneficiary ?? "");
  const [date, setDate] = useState(localBankTime().slice(0, 10));
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const eligible =
    resource.data?.filter(
      (row) => row.status === "APPROVED" && row.purpose === purpose && row.available_cents > 0 && row.beneficiary.active
    ) ?? [];
  const beneficiaries = Array.from(new Map(eligible.map((row) => [row.beneficiary_id, row.beneficiary])).values());
  const rows = eligible.filter((row) => row.beneficiary_id === beneficiaryId);
  const chosen = rows.filter((row) => selected[row.id]);
  const total = chosen.reduce((sum, row) => sum + (parseCents(amounts[row.id] ?? "") ?? 0), 0);
  async function save(event: FormEvent) {
    event.preventDefault();
    setError("");
    const items = chosen.map((row) => ({ payable_id: row.id, amount_cents: parseCents(amounts[row.id] ?? "") }));
    if (
      !items.length ||
      items.some(
        (item) =>
          !item.amount_cents ||
          item.amount_cents > (rows.find((row) => row.id === item.payable_id)?.available_cents ?? 0)
      )
    ) {
      setError("Selecione despesas e informe valores positivos dentro do saldo disponível.");
      return;
    }
    setBusy(true);
    try {
      await bankingRequest("payments", "POST", { id, payment_date: date, items });
      router.push(`/finance/payments/${id}`);
    } catch (error) {
      setError((error as Error).message);
      setBusy(false);
    }
  }
  return (
    <>
      <FinancePageHeader
        title="Preparar TED"
        description="Selecione despesas do mesmo favorecido e defina o valor de cada parcela."
        backHref="/finance/payments"
      />
      <PaymentError message={error || resource.error} />
      <form onSubmit={save}>
        <section className="finance-card">
          <h2>1. Favorecido e data</h2>
          <div className="finance-grid">
            <label className="finance-field">
              Finalidade
              <select
                value={purpose}
                onChange={(event) => {
                  setPurpose(event.target.value as PaymentPurpose);
                  setBeneficiaryId("");
                  setSelected({});
                }}
              >
                <option value="SUPPLIER">Fornecedor</option>
                <option value="REIMBURSEMENT">Reembolso</option>
              </select>
            </label>
            <label className="finance-field">
              Favorecido
              <select
                required
                value={beneficiaryId}
                onChange={(event) => {
                  setBeneficiaryId(event.target.value);
                  setSelected({});
                }}
              >
                <option value="">Selecione</option>
                {beneficiaries.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="finance-field">
              Data solicitada para pagamento
              <Input
                required
                type="date"
                min={localBankTime().slice(0, 10)}
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            </label>
          </div>
          <p className="finance-muted mt-3">
            Horários no fuso de São Paulo. A TED depende da aprovação no aplicativo Cora e das condições de
            processamento do banco.
          </p>
        </section>
        <section className="finance-card">
          <h2>2. Despesas e valores a pagar</h2>
          <div className="finance-table-wrap">
            <table className="finance-table">
              <thead>
                <tr>
                  <th>Incluir</th>
                  <th>Despesa</th>
                  <th>Total</th>
                  <th>Já pago</th>
                  <th>Disponível</th>
                  <th>Valor desta TED (R$)</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Incluir despesa ${row.expense_id}`}
                        checked={!!selected[row.id]}
                        onChange={(event) => {
                          setSelected({ ...selected, [row.id]: event.target.checked });
                          setAmounts({
                            ...amounts,
                            [row.id]: amounts[row.id] ?? (row.available_cents / 100).toFixed(2).replace(".", ",")
                          });
                        }}
                      />
                    </td>
                    <td>
                      <Link href={`/finance/payables/${row.id}`} className="finance-link">
                        {row.expense.description || `Despesa #${row.expense_id}`}
                      </Link>
                    </td>
                    <td>{money(row.total_cents)}</td>
                    <td>{money(row.paid_cents)}</td>
                    <td>{money(row.available_cents)}</td>
                    <td>
                      <Input
                        className="!w-36"
                        aria-label={`Valor da despesa ${row.expense_id}`}
                        inputMode="decimal"
                        required={!!selected[row.id]}
                        disabled={!selected[row.id]}
                        placeholder="0,00"
                        value={amounts[row.id] ?? ""}
                        onChange={(event) => setAmounts({ ...amounts, [row.id]: event.target.value })}
                      />
                    </td>
                  </tr>
                ))}
                {!rows.length && (
                  <tr>
                    <td colSpan={6}>
                      {resource.loading
                        ? "Carregando despesas…"
                        : beneficiaryId
                          ? "Nenhuma despesa aprovada com saldo disponível para este favorecido."
                          : "Selecione um favorecido com solicitações aprovadas. Você também pode cadastrar e aprovar uma nova solicitação."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="finance-row finance-between mt-5">
            <p>
              Total desta TED: <strong>{money(total)}</strong>
            </p>
            <Button type="submit" disabled={busy || !chosen.length}>
              {busy ? "Preparando…" : "Reservar valores e revisar TED"}
            </Button>
          </div>
          <p className="finance-muted mt-3">
            Preparar reserva o saldo e cria um rascunho. O envio será liberado na próxima tela, após sua conferência.
          </p>
        </section>
      </form>
    </>
  );
}
