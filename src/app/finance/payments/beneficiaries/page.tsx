"use client";

import { FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import FinancePageHeader from "@/components/banking/FinancePageHeader";
import { PaymentError, useBankingResource } from "@/components/banking/PaymentShared";
import { Beneficiary, BeneficiaryReferences } from "@/types/bank-payments";
import { bankingRequest } from "@/services/banking";

const emptyForm = () => ({
  name: "",
  document: "",
  document_type: "CPF",
  bank_code: "",
  branch_number: "",
  account_number: "",
  account_type: "CHECKING",
  employee_id: null as number | null,
  vendor_id: null as number | null,
  active: true,
  version: 0
});

export default function BeneficiariesPage() {
  const records = useBankingResource<Beneficiary[]>("beneficiaries");
  const references = useBankingResource<BeneficiaryReferences>("beneficiaries/references");
  const [open, setOpen] = useState(false);
  const [id, setId] = useState<string | null>(null);
  const [origin, setOrigin] = useState("other");
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function edit(row?: Beneficiary) {
    setError("");
    if (!row) {
      setId(null);
      setForm(emptyForm());
      setOrigin("other");
      setOpen(true);
      return;
    }
    setBusy(true);
    try {
      const detail = await bankingRequest<Beneficiary>(`beneficiaries/${row.id}`);
      setId(detail.id);
      const employee = references.data?.employees.find((item) => item.id === detail.employee_id);
      const vendor = references.data?.vendors.find((item) => item.id === detail.vendor_id);
      setForm({
        ...emptyForm(),
        ...detail,
        name: employee?.name ?? vendor?.name ?? detail.name,
        document: (employee?.cpf ?? vendor?.cnpj ?? detail.document ?? "").replace(/\D/g, "")
      });
      setOrigin(detail.employee_id ? "employee" : detail.vendor_id ? "vendor" : "other");
      setOpen(true);
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function selectRecord(value: string) {
    const selectedId = Number(value);
    if (origin === "employee") {
      const employee = references.data?.employees.find((row) => row.id === selectedId);
      if (employee)
        setForm({
          ...form,
          name: employee.name,
          document: employee.cpf.replace(/\D/g, ""),
          document_type: "CPF",
          employee_id: employee.id,
          vendor_id: null,
          ...(employee.bankAccount ?? {}),
          version: form.version
        });
    } else {
      const vendor = references.data?.vendors.find((row) => row.id === selectedId);
      if (vendor)
        setForm({
          ...form,
          name: vendor.name,
          document: vendor.cnpj.replace(/\D/g, ""),
          document_type: "CNPJ",
          vendor_id: vendor.id,
          employee_id: null
        });
    }
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const body = {
        name: form.name.trim(),
        document: form.document.replace(/\D/g, ""),
        document_type: form.document_type,
        bank_code: form.bank_code,
        branch_number: form.branch_number,
        account_number: form.account_number,
        account_type: form.account_type,
        employee_id: form.employee_id,
        vendor_id: form.vendor_id,
        active: form.active,
        version: form.version
      };
      await bankingRequest(id ? `beneficiaries/${id}` : "beneficiaries", id ? "PUT" : "POST", body);
      setOpen(false);
      await records.reload();
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const linked = origin !== "other";
  return (
    <>
      <FinancePageHeader
        title="Favorecidos"
        description="Contas bancárias de fornecedores, funcionários e outras pessoas ou empresas."
        backHref="/finance/payments"
        actions={
          <Button onClick={() => void edit()} disabled={busy}>
            Novo favorecido
          </Button>
        }
      />
      {!open && <PaymentError message={error || records.error || references.error} />}
      <section className="finance-table-section">
        <div className="finance-table-wrap">
          <table className="finance-table">
            <thead>
              <tr>
                <th>Favorecido</th>
                <th>Vínculo</th>
                <th>Conta bancária</th>
                <th>Situação</th>
                <th>Cadastro</th>
              </tr>
            </thead>
            <tbody>
              {records.data?.map((row) => (
                <tr key={row.id}>
                  <td>
                    {row.name}
                    <small>
                      {row.document_type} {row.holder_document}
                    </small>
                  </td>
                  <td>{row.vendor_id ? "Fornecedor" : row.employee_id ? "Funcionário" : "Outro favorecido"}</td>
                  <td>
                    {row.bank_code} · Ag. {row.branch_number} · {row.account_number}
                  </td>
                  <td>{row.active ? "Ativo" : "Inativo"}</td>
                  <td>
                    <Button variant="ghost" size="sm" disabled={busy} onClick={() => void edit(row)}>
                      Editar conta
                    </Button>
                  </td>
                </tr>
              ))}
              {!records.data?.length && (
                <tr>
                  <td colSpan={5}>
                    {records.loading
                      ? "Carregando favorecidos…"
                      : "Cadastre o primeiro favorecido para preparar pagamentos."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (!busy) setOpen(value);
        }}
      >
        <DialogContent className="finance-dialog max-h-[90dvh] overflow-y-auto">
          <DialogTitle>{id ? "Editar favorecido" : "Novo favorecido"}</DialogTitle>
          <DialogDescription>
            A conta deve pertencer ao CPF ou CNPJ informado. Alterações exigem preparar novamente os pagamentos ainda
            não enviados.
          </DialogDescription>
          <form onSubmit={save} className="grid gap-4">
            <PaymentError message={error} />
            <label className="finance-field">
              Cadastro de origem
              <select
                value={origin}
                disabled={!!id}
                onChange={(event) => {
                  setOrigin(event.target.value);
                  setForm(emptyForm());
                }}
              >
                <option value="other">Outra pessoa ou empresa</option>
                <option value="employee">Funcionário cadastrado</option>
                <option value="vendor">Fornecedor cadastrado</option>
              </select>
            </label>
            {linked && (
              <label className="finance-field">
                {origin === "employee" ? "Funcionário" : "Fornecedor"}
                <select
                  required
                  disabled={!!id}
                  value={String(form.employee_id ?? form.vendor_id ?? "")}
                  onChange={(event) => selectRecord(event.target.value)}
                >
                  <option value="">Selecione</option>
                  {(origin === "employee" ? references.data?.employees : references.data?.vendors)?.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="finance-field">
              Nome do titular
              <Input
                required
                maxLength={150}
                readOnly={linked}
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
              />
            </label>
            <div className="finance-grid">
              <label className="finance-field">
                Documento
                <select
                  disabled={linked}
                  value={form.document_type}
                  onChange={(event) => setForm({ ...form, document_type: event.target.value })}
                >
                  <option value="CPF">CPF</option>
                  <option value="CNPJ">CNPJ</option>
                </select>
              </label>
              <label className="finance-field">
                Número do documento
                <Input
                  required
                  inputMode="numeric"
                  readOnly={linked}
                  maxLength={18}
                  value={form.document}
                  onChange={(event) => setForm({ ...form, document: event.target.value })}
                />
              </label>
            </div>
            <div className="finance-grid">
              <label className="finance-field">
                Código do banco
                <Input
                  required
                  inputMode="numeric"
                  pattern="[0-9]{3}"
                  maxLength={3}
                  placeholder="Ex.: 260"
                  value={form.bank_code}
                  onChange={(event) => setForm({ ...form, bank_code: event.target.value })}
                />
              </label>
              <label className="finance-field">
                Agência, sem dígito
                <Input
                  required
                  inputMode="numeric"
                  pattern="[0-9]{1,4}"
                  maxLength={4}
                  value={form.branch_number}
                  onChange={(event) => setForm({ ...form, branch_number: event.target.value })}
                />
              </label>
            </div>
            <label className="finance-field">
              Conta com dígito, somente números
              <Input
                required
                inputMode="numeric"
                pattern="[0-9]{1,13}"
                maxLength={13}
                value={form.account_number}
                onChange={(event) => setForm({ ...form, account_number: event.target.value })}
              />
            </label>
            <label className="finance-field">
              Tipo de conta
              <select
                value={form.account_type}
                onChange={(event) => setForm({ ...form, account_type: event.target.value })}
              >
                <option value="CHECKING">Corrente</option>
                <option value="SAVINGS">Poupança</option>
                <option value="PAYMENT">Pagamento</option>
              </select>
            </label>
            <label className="finance-check">
              <input
                type="checkbox"
                checked={form.active}
                onChange={(event) => setForm({ ...form, active: event.target.checked })}
              />
              Favorecido ativo
            </label>
            <Button type="submit" disabled={busy}>
              {busy ? "Salvando…" : "Salvar favorecido"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
