"use client";

import Link from "next/link";
import { useState } from "react";
import FinancePageHeader from "@/components/banking/FinancePageHeader";
import { PaymentError } from "@/components/banking/PaymentShared";
import {
  ApprovalStatus,
  FinanceEnvironmentSelect,
  useCustomerFinance,
  approvalLabels
} from "@/components/customer-finance/CustomerFinanceShared";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { bankTime, money } from "@/services/banking";
import { customerFinanceRequest } from "@/services/customer-finance";
import {
  BalanceApproval,
  BalanceApprovalStatus,
  CustomerFinanceEnvironment,
  CustomerFinanceLink
} from "@/types/customer-finance";

export default function ApprovalsPage() {
  const [environment, setEnvironment] = useState<CustomerFinanceEnvironment>("PRODUCTION");
  const [status, setStatus] = useState<BalanceApprovalStatus>("PENDING");
  const approvals = useCustomerFinance<BalanceApproval[]>(`approvals?status=${status}&environment=${environment}`);
  const links = useCustomerFinance<CustomerFinanceLink[]>(`links?status=PENDING&environment=${environment}`);
  const [reviewLink, setReviewLink] = useState<CustomerFinanceLink | null>(null);
  const [linkDecision, setLinkDecision] = useState<"approve" | "reject">("approve");
  const [reason, setReason] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function decideLink() {
    if (!reviewLink || !reason.trim() || (linkDecision === "approve" && !acknowledged)) return;
    setBusy(true);
    setError("");
    try {
      await customerFinanceRequest(`links/${reviewLink.id}/${linkDecision}`, "POST", {
        version: reviewLink.version,
        reason: reason.trim()
      });
      setReviewLink(null);
      await links.reload();
    } catch (error) {
      setError((error as Error).message);
      await links.reload();
      setReviewLink(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <FinancePageHeader
        title="Aprovações de pedidos"
        description="Analise compras com saldo insuficiente e autorize o vínculo dos clientes da loja."
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/finance/customer-balances">Saldos de clientes</Link>
            </Button>
            <Button
              variant="outline"
              disabled={approvals.loading || links.loading}
              onClick={() => {
                void approvals.reload();
                void links.reload();
              }}
            >
              Atualizar
            </Button>
          </>
        }
      />
      <div className="mt-5">
        <FinanceEnvironmentSelect value={environment} onChange={setEnvironment} disabled={busy} />
      </div>
      {environment === "STAGE" && (
        <p className="finance-notice finance-warning">
          Ambiente de testes. Estes valores não representam dinheiro real nem alteram o saldo de produção.
        </p>
      )}
      <p className="finance-notice">
        Pedidos que deixam o saldo negativo aguardam a decisão da Pontalti. O limite de crédito é uma referência para
        análise e não libera a compra automaticamente.
      </p>
      <PaymentError message={error || approvals.error || links.error} />
      <section className="finance-card">
        <div className="finance-row finance-between mb-4">
          <h2 className="!mb-0">Pedidos com saldo na conta</h2>
        </div>
        <div className="finance-row mb-5" role="group" aria-label="Situação da aprovação">
          {(["PENDING", "APPROVED", "REJECTED", "CANCELLED"] as BalanceApprovalStatus[]).map((value) => (
            <Button
              key={value}
              variant={value === status ? "default" : "outline"}
              aria-pressed={value === status}
              onClick={() => setStatus(value)}
            >
              {value === "PENDING"
                ? "Pendentes"
                : value === "APPROVED"
                  ? "Aprovados"
                  : value === "REJECTED"
                    ? "Recusados"
                    : "Cancelados"}
            </Button>
          ))}
        </div>
        <div className="finance-table-wrap">
          <table className="finance-table">
            <thead>
              <tr>
                <th>Pedido e cliente</th>
                <th>Solicitado em</th>
                <th>Total</th>
                <th>Saldo disponível atual</th>
                <th>Saldo após este pedido</th>
                <th>Situação</th>
                <th>Análise</th>
              </tr>
            </thead>
            <tbody>
              {(approvals.data ?? []).map((row) => (
                <tr key={row.id}>
                  <td>
                    <Link className="finance-link" href={`/finance/approvals/${row.id}`}>
                      #{row.external_order_id.slice(0, 8)}
                    </Link>
                    <small>{row.customer.name}</small>
                  </td>
                  <td>{bankTime(row.created_at)}</td>
                  <td>{money(row.amount_cents)}</td>
                  <td>{money(row.summary.available_cents)}</td>
                  <td
                    className={
                      (row.status === "PENDING"
                        ? row.summary.available_cents + row.reserved_cents - row.amount_cents
                        : row.projected_balance_cents) < 0
                        ? "text-red-700"
                        : ""
                    }
                  >
                    {money(
                      row.status === "PENDING"
                        ? row.summary.available_cents + row.reserved_cents - row.amount_cents
                        : row.projected_balance_cents
                    )}
                  </td>
                  <td>
                    <ApprovalStatus status={row.status} />
                  </td>
                  <td>
                    <Link className="finance-link" href={`/finance/approvals/${row.id}`}>
                      {row.status === "PENDING" ? "Analisar pedido" : "Ver decisão"}
                    </Link>
                  </td>
                </tr>
              ))}
              {!approvals.data?.length && (
                <tr>
                  <td colSpan={7}>
                    {approvals.loading
                      ? "Carregando pedidos…"
                      : `Nenhum pedido ${approvalLabels[status].toLowerCase()} neste ambiente.`}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="finance-muted mt-3">A análise detalhada recalcula saldo, reservas e dívida antes da decisão.</p>
      </section>
      <section className="finance-card">
        <h2>Vínculos de clientes aguardando conferência</h2>
        <p className="finance-muted mb-4">
          Confira a identidade por um canal conhecido antes de associar a conta da loja ao cliente cadastrado. O CPF
          informado na loja, sozinho, não comprova essa identidade.
        </p>
        <div className="finance-table-wrap">
          <table className="finance-table">
            <thead>
              <tr>
                <th>Cliente da loja</th>
                <th>Documento informado</th>
                <th>Cadastro da fábrica</th>
                <th>Solicitado em</th>
                <th>Conferência</th>
              </tr>
            </thead>
            <tbody>
              {(links.data ?? []).map((row) => (
                <tr key={row.id}>
                  <td>
                    {row.name}
                    <small>Conta {row.external_customer_id.slice(0, 8)}</small>
                  </td>
                  <td>{row.document}</td>
                  <td>
                    <Link className="finance-link" href={`/register/customers/${row.customer_id}`}>
                      Cliente #{row.customer_id}
                    </Link>
                  </td>
                  <td>{bankTime(row.created_at)}</td>
                  <td>
                    <Button
                      variant="outline"
                      onClick={() => {
                        setReviewLink(row);
                        setReason("");
                        setAcknowledged(false);
                        setLinkDecision("approve");
                        setError("");
                      }}
                    >
                      Conferir vínculo
                    </Button>
                  </td>
                </tr>
              ))}
              {!links.data?.length && (
                <tr>
                  <td colSpan={5}>
                    {links.loading ? "Carregando vínculos…" : "Nenhum vínculo pendente neste ambiente."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      <Dialog
        open={!!reviewLink}
        onOpenChange={(open) => {
          if (!busy && !open) setReviewLink(null);
        }}
      >
        <DialogContent className="finance-dialog">
          <DialogTitle>Conferir vínculo do cliente</DialogTitle>
          <DialogDescription>
            A aprovação permite consultar o saldo e solicitar compras a partir desta conta da loja.
          </DialogDescription>
          <p>
            <strong>{reviewLink?.name}</strong> · Cliente #{reviewLink?.customer_id}
          </p>
          <p className="break-all text-sm">Conta da loja: {reviewLink?.external_customer_id}</p>
          <p className="text-sm">Documento informado: {reviewLink?.document}</p>
          <label className="finance-field">
            Decisão
            <select
              value={linkDecision}
              onChange={(event) => setLinkDecision(event.target.value as "approve" | "reject")}
              disabled={busy}
            >
              <option value="approve">Aprovar vínculo</option>
              <option value="reject">Recusar vínculo</option>
            </select>
          </label>
          <label className="finance-field">
            Justificativa e como a identidade foi conferida
            <textarea
              className="finance-textarea"
              value={reason}
              maxLength={1000}
              disabled={busy}
              onChange={(event) => setReason(event.target.value)}
            />
          </label>
          {linkDecision === "approve" && (
            <label className="finance-check">
              <input
                type="checkbox"
                checked={acknowledged}
                disabled={busy}
                onChange={(event) => setAcknowledged(event.target.checked)}
              />
              Conferi que esta conta da loja pertence ao cliente da fábrica.
            </label>
          )}
          <Button
            disabled={busy || reason.trim().length < 3 || (linkDecision === "approve" && !acknowledged)}
            onClick={() => void decideLink()}
          >
            {busy ? "Salvando…" : linkDecision === "approve" ? "Confirmar vínculo" : "Confirmar recusa"}
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}
