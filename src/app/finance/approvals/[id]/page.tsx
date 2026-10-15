"use client";

import Link from "next/link";
import { useState } from "react";
import FinancePageHeader from "@/components/banking/FinancePageHeader";
import { PaymentError } from "@/components/banking/PaymentShared";
import {
  ApprovalStatus,
  CustomerBalanceCards,
  useCustomerFinance
} from "@/components/customer-finance/CustomerFinanceShared";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { bankTime, money } from "@/services/banking";
import { CustomerFinanceError, customerFinanceRequest } from "@/services/customer-finance";
import { BalanceApproval } from "@/types/customer-finance";
import { registerOrderInFactory } from "@/app/marketplace/pedidos/actions";

const auditLabels: Record<string, string> = {
  CUSTOMER_PURCHASE_REQUESTED: "Compra solicitada",
  CUSTOMER_PURCHASE_APPROVED: "Compra aprovada pela Pontalti",
  CUSTOMER_PURCHASE_REJECTED: "Compra recusada",
  CUSTOMER_PURCHASE_CANCELLED: "Compra cancelada e saldo devolvido",
  CUSTOMER_PURCHASE_FUNDED: "Compra confirmada com saldo suficiente",
  CUSTOMER_PURCHASE_REGISTERED: "Pedido registrado na fábrica",
  PURCHASE_REQUESTED: "Compra solicitada",
  PURCHASE_APPROVED: "Compra aprovada pela Pontalti",
  PURCHASE_REJECTED: "Compra recusada",
  PURCHASE_CANCELLED: "Compra cancelada",
  PURCHASE_AUTO_APPROVED: "Compra confirmada com saldo suficiente",
  ORDER_LINKED: "Pedido registrado na fábrica",
  CUSTOMER_PURCHASE_REQUESTED: "Compra solicitada",
  CUSTOMER_PURCHASE_APPROVED: "Compra aprovada pela Pontalti",
  CUSTOMER_PURCHASE_REJECTED: "Compra recusada",
  CUSTOMER_PURCHASE_CANCELLED: "Compra cancelada",
  CUSTOMER_PURCHASE_FUNDED: "Compra confirmada com saldo suficiente",
  CUSTOMER_PURCHASE_CONSENT_RENEWED: "Cliente confirmou as condições atualizadas",
  CUSTOMER_PURCHASE_REGISTERED: "Pedido registrado na fábrica",
  CUSTOMER_DEPOSIT_ALLOCATED: "Depósito utilizado para abater a dívida",
  CUSTOMER_EMPTY_ADDRESS_COMPLETED: "Endereço de entrega registrado"
};

export default function BalanceApprovalPage({ params }: { params: { id: string } }) {
  const resource = useCustomerFinance<BalanceApproval>(`approvals/${params.id}`);
  const [preview, setPreview] = useState<BalanceApproval | null>(null);
  const [decision, setDecision] = useState<"approve" | "reject" | "cancel">("approve");
  const [reason, setReason] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const row = resource.data;

  async function review(action: "approve" | "reject" | "cancel") {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const fresh = await customerFinanceRequest<BalanceApproval>(`approvals/${params.id}`);
      resource.setData(fresh);
      if (
        action === "cancel"
          ? !["PENDING", "APPROVED"].includes(fresh.status) || !!fresh.core_order_id
          : fresh.status !== "PENDING"
      )
        throw new Error("Este pedido já recebeu uma decisão. Confira a situação atualizada.");
      setPreview(fresh);
      setDecision(action);
      setReason("");
      setAcknowledged(false);
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function decide() {
    if (!preview || !reason.trim()) return;
    setBusy(true);
    setError("");
    try {
      const result = await customerFinanceRequest<BalanceApproval>(`approvals/${preview.id}/${decision}`, "POST", {
        version: preview.version,
        ...(decision === "approve" ? { account_revision: preview.summary.account_revision } : {}),
        reason: reason.trim()
      });
      resource.setData(result);
      setPreview(null);
      setAcknowledged(false);
      setNotice("Decisão registrada. A loja e o WhatsApp serão atualizados automaticamente.");
      await resource.reload();
    } catch (error) {
      if (error instanceof CustomerFinanceError && error.status === 409) {
        setPreview(null);
        setAcknowledged(false);
        await resource.reload();
        setError(
          "O saldo, o pedido ou a decisão mudou durante a análise. Confira os valores atualizados e revise novamente."
        );
      } else setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function register() {
    if (!row) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await registerOrderInFactory(row.external_order_id);
      if (!result.ok) throw new Error(result.error);
      setNotice("Pedido registrado na fábrica. O uso do saldo e a dívida permanecem vinculados ao mesmo pedido.");
      await resource.reload();
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!row)
    return (
      <>
        <FinancePageHeader title="Análise do pedido" backHref="/finance/approvals" />
        <PaymentError message={resource.error} />
        <p role="status">{resource.loading ? "Carregando solicitação…" : "Solicitação indisponível."}</p>
      </>
    );
  const currentProjected = row.summary.available_cents + row.reserved_cents - row.amount_cents;
  const additionalDebt =
    Math.max(0, -currentProjected) - Math.max(0, -(row.summary.available_cents + row.reserved_cents));
  const exceedsConsent =
    Number.isFinite(row.consented_projected_balance_cents) && currentProjected < row.consented_projected_balance_cents;

  return (
    <>
      <FinancePageHeader
        title={`Pedido #${row.external_order_id.slice(0, 8)}`}
        description={row.customer.name}
        backHref="/finance/approvals"
        actions={
          <>
            <ApprovalStatus status={row.status} />
            <Button variant="outline" disabled={busy || resource.loading} onClick={() => void resource.reload()}>
              Atualizar análise
            </Button>
          </>
        }
      />
      <PaymentError message={error || resource.error} />
      {notice && (
        <p role="status" className="finance-notice">
          {notice}
        </p>
      )}
      {row.environment === "STAGE" && (
        <p className="finance-notice finance-warning">
          Solicitação de teste. Os valores estão separados dos saldos de produção.
        </p>
      )}
      <CustomerBalanceCards summary={row.summary} />
      <section className="finance-card">
        <div className="finance-row finance-between">
          <h2>Condições desta compra</h2>
          <Link
            className="finance-link"
            href={`/finance/customer-balances/${row.customer_id}?environment=${row.environment}`}
          >
            Ver histórico financeiro do cliente
          </Link>
        </div>
        <div className="finance-grid">
          <div>
            <p className="finance-muted">Total do pedido</p>
            <p className="finance-amount">{money(row.amount_cents)}</p>
          </div>
          <div>
            <p className="finance-muted">Reservado para este pedido</p>
            <p className="finance-amount">{money(row.reserved_cents)}</p>
          </div>
          <div>
            <p className="finance-muted">
              {row.status === "PENDING" ? "Saldo previsto após aprovar" : "Saldo previsto na solicitação"}
            </p>
            <p
              className={`finance-amount ${
                (row.status === "PENDING" ? currentProjected : row.projected_balance_cents) < 0 ? "text-red-700" : ""
              }`}
            >
              {money(row.status === "PENDING" ? currentProjected : row.projected_balance_cents)}
            </p>
          </div>
          {row.status === "PENDING" && (
            <div>
              <p className="finance-muted">Dívida adicional prevista</p>
              <p className="finance-amount">{money(Math.max(0, additionalDebt))}</p>
            </div>
          )}
          {Number.isFinite(row.consented_projected_balance_cents) && (
            <div>
              <p className="finance-muted">Dívida máxima aceita pelo cliente</p>
              <p className="finance-amount">{money(Math.max(0, -row.consented_projected_balance_cents))}</p>
            </div>
          )}
        </div>
        <p className="finance-notice finance-warning">
          {row.status === "PENDING"
            ? "Este pedido aguarda aprovação da Pontalti e não pode seguir para produção ou envio. O saldo negativo é uma previsão até a decisão."
            : row.status === "APPROVED"
              ? "A compra foi autorizada. A parte financiada é dívida do cliente e não representa dinheiro recebido."
              : "A solicitação não autoriza produção ou envio. As reservas deste pedido são liberadas ao encerrar a solicitação."}
        </p>
        {row.status === "PENDING" && exceedsConsent && (
          <p role="alert" className="finance-notice finance-error">
            O saldo atual deixaria uma dívida maior que a aceita pelo cliente. Peça uma nova confirmação das condições
            antes de aprovar a compra.
          </p>
        )}
        <div className="finance-row mt-5">
          {row.status === "PENDING" && (
            <>
              <Button disabled={busy || resource.loading || exceedsConsent} onClick={() => void review("approve")}>
                {busy ? "Atualizando análise…" : "Revisar e aprovar"}
              </Button>
              <Button variant="outline" disabled={busy || resource.loading} onClick={() => void review("reject")}>
                Recusar pedido
              </Button>
            </>
          )}
          {row.status === "APPROVED" && !row.core_order_id && row.environment === "PRODUCTION" && (
            <Button disabled={busy} onClick={() => void register()}>
              {busy ? "Registrando…" : "Registrar na fábrica"}
            </Button>
          )}
          {row.status === "APPROVED" && row.environment === "STAGE" && (
            <p className="finance-muted">
              A decisão de teste foi registrada. Pedidos de teste não são enviados para a fábrica de produção.
            </p>
          )}
          {["PENDING", "APPROVED"].includes(row.status) && !row.core_order_id && (
            <Button variant="outline" disabled={busy || resource.loading} onClick={() => void review("cancel")}>
              Cancelar compra e liberar saldo
            </Button>
          )}
          {row.core_order_id && (
            <Button asChild variant="outline">
              <Link href={`/receive/orders/${row.core_order_id}`}>Pedido na fábrica #{row.core_order_id}</Link>
            </Button>
          )}
          <Button asChild variant="outline">
            <Link href={`/register/customers/${row.customer_id}`}>Cadastro do cliente</Link>
          </Button>
        </div>
        {row.reason && (
          <p className="mt-4 text-sm whitespace-pre-wrap">
            <strong>Justificativa:</strong> {row.reason}
          </p>
        )}
        {row.status === "APPROVED" && row.core_order_id && (
          <p className="finance-muted mt-4">
            Este pedido já foi registrado na fábrica. O cancelamento financeiro por esta tela fica bloqueado; a reversão
            deve considerar a fase de produção, os valores usados e a dívida do mesmo pedido.
          </p>
        )}
        <p className="finance-muted mt-4">
          Solicitado em {bankTime(row.created_at)}
          {row.reviewed_at ? ` · Decisão em ${bankTime(row.reviewed_at)}` : ""}
        </p>
      </section>
      <section className="finance-card">
        <h2>Produtos do pedido</h2>
        <div className="finance-table-wrap">
          <table className="finance-table">
            <thead>
              <tr>
                <th>Produto</th>
                <th>Quantidade</th>
                <th>Preço unitário</th>
                <th>Subtotal</th>
              </tr>
            </thead>
            <tbody>
              {row.order_snapshot.items.map((item, index) => (
                <tr key={`${item.product_id ?? index}-${index}`}>
                  <td>{item.name}</td>
                  <td>{item.quantity}</td>
                  <td>{money(item.unit_price_cents)}</td>
                  <td>{money(item.quantity * item.unit_price_cents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="finance-card">
        <h2>Histórico da solicitação</h2>
        {row.audit?.length ? (
          row.audit.map((event) => (
            <div key={event.id} className="mb-4 text-sm">
              <p>
                <strong>{auditLabels[event.action] ?? event.action}</strong>
                <span className="finance-muted">
                  {" "}
                  · {bankTime(event.created_at)} · {event.user_id ? `Usuário #${event.user_id}` : "Sistema"}
                </span>
              </p>
              {event.reason && <p className="finance-muted whitespace-pre-wrap">{event.reason}</p>}
            </div>
          ))
        ) : (
          <p className="finance-muted">Nenhuma atividade registrada.</p>
        )}
      </section>
      <Dialog
        open={!!preview}
        onOpenChange={(open) => {
          if (!busy && !open) setPreview(null);
        }}
      >
        <DialogContent className="finance-dialog max-h-[90vh] overflow-y-auto">
          <DialogTitle>
            {decision === "approve"
              ? "Autorizar compra com saldo na conta"
              : decision === "cancel"
                ? "Cancelar compra com saldo"
                : "Recusar solicitação de compra"}
          </DialogTitle>
          <DialogDescription>
            {decision === "approve"
              ? "Confira os valores recalculados. Esta decisão autoriza a continuidade do pedido e pode aumentar a dívida do cliente."
              : decision === "cancel"
                ? "O pedido será cancelado. As reservas e os valores já aplicados serão devolvidos ao saldo uma única vez, sem criar um novo recebimento."
                : "O pedido não seguirá com esta solicitação de pagamento. Informe o motivo da decisão."}
          </DialogDescription>
          {preview && (
            <>
              <p>
                <strong>{preview.customer.name}</strong> · Total {money(preview.amount_cents)}
              </p>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="finance-muted">Saldo disponível atual</p>
                  <strong>{money(preview.summary.available_cents)}</strong>
                </div>
                <div>
                  <p className="finance-muted">Dívida atual</p>
                  <strong>{money(preview.summary.debts_cents)}</strong>
                </div>
                {decision === "approve" && (
                  <div>
                    <p className="finance-muted">Saldo após aprovar este pedido</p>
                    <strong className="text-red-700">
                      {money(preview.summary.available_cents + preview.reserved_cents - preview.amount_cents)}
                    </strong>
                  </div>
                )}
                <div>
                  <p className="finance-muted">Limite de crédito (referência)</p>
                  <strong>{money(preview.summary.credit_limit_cents)}</strong>
                </div>
              </div>
            </>
          )}
          <label className="finance-field">
            Justificativa da decisão
            <textarea
              className="finance-textarea"
              value={reason}
              disabled={busy}
              maxLength={1000}
              onChange={(event) => setReason(event.target.value)}
            />
          </label>
          {decision === "approve" && (
            <label className="finance-check">
              <input
                type="checkbox"
                checked={acknowledged}
                disabled={busy}
                onChange={(event) => setAcknowledged(event.target.checked)}
              />
              Conferi o saldo, a dívida atual e o valor deste pedido e autorizo sua continuidade nestas condições.
            </label>
          )}
          <PaymentError message={error} />
          <Button
            disabled={busy || reason.trim().length < 3 || (decision === "approve" && !acknowledged)}
            onClick={() => void decide()}
          >
            {busy
              ? "Registrando decisão…"
              : decision === "approve"
                ? "Confirmar aprovação"
                : decision === "cancel"
                  ? "Confirmar cancelamento"
                  : "Confirmar recusa"}
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}
