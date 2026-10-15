"use client";

import { FormEvent, useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { bankingRequest } from "@/services/banking";
import { BankEmployee, EmployeeBankAccount } from "@/types/banking";

const emptyAccount: EmployeeBankAccount = {
  bank_code: "",
  branch_number: "",
  account_number: "",
  account_type: "CHECKING",
  version: 0
};

export default function EmployeeAccountDialog({
  employee,
  onClose,
  onSaved
}: {
  employee: BankEmployee | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [account, setAccount] = useState(emptyAccount);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!employee) return;
    let active = true;
    setReady(false);
    setError("");
    bankingRequest<EmployeeBankAccount | null>(`employees/${employee.id}/account`)
      .then((value) => {
        if (active) {
          setAccount(value ?? emptyAccount);
          setReady(true);
        }
      })
      .catch((error: Error) => {
        if (active) setError(error.message);
      });
    return () => {
      active = false;
    };
  }, [employee]);
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!employee) return;
    setBusy(true);
    setError("");
    try {
      const { bank_code, branch_number, account_number, account_type, version } = account;
      await bankingRequest(`employees/${employee.id}/account`, "PUT", {
        bank_code,
        branch_number,
        account_number,
        account_type,
        version
      });
      await onSaved();
      onClose();
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open={!!employee}
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent className="finance-dialog">
        <DialogTitle>Conta de {employee?.name}</DialogTitle>
        <DialogDescription>
          A conta deve pertencer ao funcionário e ao CPF do cadastro. Alterações exigem revisar as folhas ainda não
          enviadas.
        </DialogDescription>
        {error && (
          <p role="alert" className="text-rose-700">
            {error}
          </p>
        )}
        {!ready ? (
          <p>Carregando conta…</p>
        ) : (
          <form onSubmit={save} className="space-y-4">
            <label className="finance-field">
              Código do banco (3 dígitos)
              <Input
                autoComplete="off"
                inputMode="numeric"
                pattern="[0-9]{3}"
                maxLength={3}
                required
                value={account.bank_code}
                onChange={(event) => setAccount({ ...account, bank_code: event.target.value })}
                placeholder="341"
              />
            </label>
            <label className="finance-field">
              Agência, sem dígito
              <Input
                autoComplete="off"
                inputMode="numeric"
                pattern="[0-9]{1,4}"
                maxLength={4}
                required
                value={account.branch_number}
                onChange={(event) => setAccount({ ...account, branch_number: event.target.value })}
              />
            </label>
            <label className="finance-field">
              Conta com dígito, somente números
              <Input
                autoComplete="off"
                inputMode="numeric"
                pattern="[0-9]{1,13}"
                maxLength={13}
                required
                value={account.account_number}
                onChange={(event) => setAccount({ ...account, account_number: event.target.value })}
              />
            </label>
            <label className="finance-field">
              Tipo de conta
              <select
                value={account.account_type}
                onChange={(event) =>
                  setAccount({
                    ...account,
                    account_type: event.target.value as EmployeeBankAccount["account_type"]
                  })
                }
              >
                <option value="CHECKING">Conta corrente</option>
                <option value="SAVINGS">Poupança</option>
                <option value="PAYMENT">Conta de pagamento</option>
              </select>
            </label>
            <Button type="submit" disabled={busy || !employee?.cpf_valid}>
              {busy ? "Salvando…" : "Salvar conta"}
            </Button>
            {!employee?.cpf_valid && (
              <p className="text-rose-700">Corrija o CPF no cadastro do funcionário antes de salvar.</p>
            )}
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
