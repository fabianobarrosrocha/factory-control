"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";

import { Factory, XCircle } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { MarketplaceOrder } from "@/types/marketplace.types";
import { BalanceApproval } from "@/types/customer-finance";
import { customerFinanceRequest } from "@/services/customer-finance";
import { money } from "@/services/banking";
import { registerOrderInFactory, updateMarketplaceOrderStatus } from "./actions";
import { CANCELLABLE_STATUSES, NEXT_STATUS, ORDER_STATUS_LABELS, ORDER_STATUS_STYLES, formatBRL } from "./order-status";

const formatCep = (cep: string) => (cep.length === 8 ? `${cep.slice(0, 5)}-${cep.slice(5)}` : cep);

interface OrderDetailsDialogProps {
  order: MarketplaceOrder;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdated: () => void;
}

const OrderDetailsDialog: React.FC<OrderDetailsDialogProps> = ({ order, open, onOpenChange, onUpdated }) => {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const address = order.customer_addresses;
  const [balanceApproval, setBalanceApproval] = useState<BalanceApproval | null>(null);
  const [balanceError, setBalanceError] = useState("");
  const usesBalance = order.payment_method === "account_balance";
  useEffect(() => {
    let active = true;
    setBalanceApproval(null);
    setBalanceError("");
    if (usesBalance && order.balance_purchase_id) {
      void customerFinanceRequest<BalanceApproval>(`approvals/${order.balance_purchase_id}`)
        .then((data) => {
          if (active) setBalanceApproval(data);
        })
        .catch((error: Error) => {
          if (active) setBalanceError(error.message);
        });
    }
    return () => {
      active = false;
    };
  }, [usesBalance, order.balance_purchase_id, order.status, order.balance_debt_cents]);

  const balanceApproved = balanceApproval?.status === "APPROVED" && balanceApproval.external_order_id === order.id;
  const canRegister =
    (usesBalance
      ? balanceApproved && order.balance_environment === "PRODUCTION"
      : ["paid", "pending"].includes(order.status)) && !order.factory_order_id;
  const nextTransition = !usesBalance || balanceApproved ? NEXT_STATUS[order.status] : undefined;
  const canCancel = !usesBalance && CANCELLABLE_STATUSES.includes(order.status);

  const handleRegister = async () => {
    setBusy(true);
    const result = await registerOrderInFactory(order.id);
    setBusy(false);
    if (!result.ok) {
      toast({ variant: "destructive", title: "Erro ao registrar na fábrica", description: result.error });
      return;
    }
    toast({ title: "Pedido registrado na fábrica." });
    onUpdated();
  };

  const handleTransition = async (nextStatus: string, successMessage: string) => {
    setBusy(true);
    const result = await updateMarketplaceOrderStatus(order.id, nextStatus);
    setBusy(false);
    if (!result.ok) {
      toast({ variant: "destructive", title: "Erro ao atualizar status", description: result.error });
      return;
    }
    toast({ title: successMessage });
    onUpdated();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3">
            Pedido #{order.id.slice(0, 8)}
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                ORDER_STATUS_STYLES[order.status] ?? "bg-gray-100 text-gray-800"
              }`}
            >
              {ORDER_STATUS_LABELS[order.status] ?? order.status}
            </span>
          </DialogTitle>
        </DialogHeader>

        <div className="grid gap-5 py-2 text-sm">
          {usesBalance && (
            <section className="rounded-md border bg-muted/30 p-4 space-y-2">
              <h3 className="font-semibold">Pagamento com saldo na conta</h3>
              <p>
                {balanceError ||
                  (balanceApproval
                    ? balanceApproval.status === "PENDING"
                      ? "Aguardando aprovação da Pontalti. Este pedido não pode seguir para produção ou envio."
                      : balanceApproval.status === "APPROVED"
                        ? "Compra autorizada. O valor financiado permanece como dívida do cliente."
                        : "Esta solicitação de pagamento não autoriza a continuidade do pedido."
                    : "Conferindo autorização financeira…")}
              </p>
              {balanceApproval && (
                <p>
                  {balanceApproval.status === "APPROVED" ? (
                    <>
                      Saldo aplicado: {money(balanceApproval.cash_applied_cents)} · Dívida deste pedido:{" "}
                      {money(Math.max(0, balanceApproval.amount_cents - balanceApproval.cash_applied_cents))}
                    </>
                  ) : (
                    <>
                      Reservado para este pedido: {money(balanceApproval.reserved_cents)} · Saldo previsto na
                      solicitação: {money(balanceApproval.projected_balance_cents)}
                    </>
                  )}
                </p>
              )}
              {order.balance_environment === "STAGE" && <p className="font-medium">Ambiente de testes</p>}
              {order.balance_purchase_id && (
                <Link href={`/finance/approvals/${order.balance_purchase_id}`} className="text-primary underline">
                  Ver análise e decisão financeira
                </Link>
              )}
            </section>
          )}
          <section>
            <h3 className="font-semibold text-muted-foreground uppercase text-xs tracking-wider">Cliente</h3>
            <div className="mt-2 space-y-0.5">
              <p className="font-medium">{order.customers?.full_name ?? "—"}</p>
              {order.customer_email && <p>{order.customer_email}</p>}
              {order.customers?.phone && <p>Telefone: {order.customers.phone}</p>}
              {order.customers?.cpf && <p>CPF: {order.customers.cpf}</p>}
            </div>
          </section>

          <section>
            <h3 className="font-semibold text-muted-foreground uppercase text-xs tracking-wider">
              Endereço de entrega
            </h3>
            {address ? (
              <div className="mt-2 space-y-0.5">
                <p>
                  {address.street}, {address.number}
                  {address.complement ? ` — ${address.complement}` : ""}
                </p>
                <p>
                  {address.neighborhood} · {address.city}/{address.state} · CEP {formatCep(address.zip_code)}
                </p>
              </div>
            ) : (
              <p className="mt-2 text-muted-foreground">Endereço não encontrado.</p>
            )}
          </section>

          <section>
            <h3 className="font-semibold text-muted-foreground uppercase text-xs tracking-wider">Itens</h3>
            <table className="mt-2 w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                  <th className="py-2">Produto</th>
                  <th className="py-2">SKU</th>
                  <th className="py-2 text-right">Qtd</th>
                  <th className="py-2 text-right">Unitário</th>
                  <th className="py-2 text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody>
                {order.order_items.map((item, idx) => (
                  <tr key={idx} className="border-b last:border-0">
                    <td className="py-2">
                      {item.product_marketplace_config?.display_title ?? (
                        <Badge variant="outline">Produto removido da loja</Badge>
                      )}
                    </td>
                    <td className="py-2 font-mono text-xs">{item.product_marketplace_config?.factory_sku ?? "—"}</td>
                    <td className="py-2 text-right">{item.quantity}</td>
                    <td className="py-2 text-right">{formatBRL(Number(item.unit_price))}</td>
                    <td className="py-2 text-right font-medium">
                      {formatBRL(Number(item.unit_price) * item.quantity)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={4} className="py-2 text-right font-semibold">
                    Total
                  </td>
                  <td className="py-2 text-right font-bold">{formatBRL(Number(order.total))}</td>
                </tr>
              </tfoot>
            </table>
          </section>

          {order.notes && (
            <section>
              <h3 className="font-semibold text-muted-foreground uppercase text-xs tracking-wider">
                Observações do cliente
              </h3>
              <p className="mt-2 whitespace-pre-line rounded-md bg-muted px-3 py-2">{order.notes}</p>
            </section>
          )}

          <section className="text-xs text-muted-foreground">
            Criado em {new Date(order.created_at).toLocaleString("pt-BR")}
            {order.factory_order_id && <> · Pedido na fábrica: #{order.factory_order_id}</>}
          </section>
        </div>

        <DialogFooter className="gap-2 sm:justify-between">
          <div>
            {canCancel && (
              <Button
                variant="outline"
                disabled={busy}
                className="text-red-600 hover:text-red-700"
                onClick={() => handleTransition("cancelled", "Pedido cancelado.")}
              >
                <XCircle className="h-4 w-4 mr-2" />
                Cancelar pedido
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            {canRegister && (
              <Button disabled={busy} onClick={handleRegister}>
                <Factory className="h-4 w-4 mr-2" />
                {busy ? "Registrando…" : "Registrar na fábrica"}
              </Button>
            )}
            {nextTransition && (
              <Button
                disabled={busy}
                onClick={() =>
                  handleTransition(
                    nextTransition.status,
                    `Status atualizado: ${ORDER_STATUS_LABELS[nextTransition.status]}.`
                  )
                }
              >
                {busy ? "Atualizando…" : nextTransition.label}
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default OrderDetailsDialog;
