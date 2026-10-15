"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";

import VMasker from "vanilla-masker";
import Aside from "@/components/Aside";
import Header from "@/components/Header";
import { ArrowLeft, ArrowRight, MoreVertical } from "lucide-react";
import { useRouter } from "next/navigation";
import Modal from "@/components/Modal/Modal";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { Order, OrderProduct } from "@/types/order.types";
import { Separator } from "@/components/ui/separator";
import { getProductLabel, getProductSku } from "@/utils/product-label";
import { updateFactoryOrderStatus } from "@/app/receive/orders/actions";
import {
  FACTORY_ORDER_STATUS,
  factoryOrderStatusLabel,
  nextFactoryOrderStatus,
  previousFactoryOrderStatus
} from "@/config/factory-order-status";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";

const formatBRL = (value: number | null | undefined) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(value) || 0);

const formatDate = (value: string | Date | null | undefined, withTime = false) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return withTime ? date.toLocaleString("pt-BR") : date.toLocaleDateString("pt-BR");
};

const PRODUCTION_STATUS: Record<number, { label: string; className: string }> = {
  1: { label: "Planejamento", className: "bg-amber-100 text-amber-800" },
  2: { label: "Em produção", className: "bg-indigo-100 text-indigo-800" },
  3: { label: "Concluído", className: "bg-emerald-100 text-emerald-800" }
};

const MATERIAL_DISPONIBILITY: Record<number, string> = {
  1: "Disponível",
  2: "Parcial",
  3: "Indisponível"
};

const PRODUCTION_PRIORITY: Record<number, string> = {
  1: "Urgente",
  2: "Alta",
  3: "Normal",
  4: "Baixa"
};

const DELIVERY_STATUS: Record<number, { label: string; className: string }> = {
  1: { label: "Em planejamento", className: "bg-amber-100 text-amber-800" },
  2: { label: "Em rota", className: "bg-violet-100 text-violet-800" },
  3: { label: "Entregue", className: "bg-emerald-100 text-emerald-800" }
};

const StatusBadge = ({ label, className }: { label: string; className: string }) => (
  <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${className}`}>{label}</span>
);

const Field = ({ title, data }: { title: string; data: React.ReactNode }) => (
  <div className="flex flex-col gap-0.5">
    <span className="text-xs text-muted-foreground">{title}</span>
    <span>{data ?? "—"}</span>
  </div>
);

const maskDocument = (cpf?: string | null, cnpj?: string | null) => {
  if (cpf) return `CPF ${VMasker.toPattern(cpf, "999.999.999-99")}`;
  if (cnpj) return `CNPJ ${VMasker.toPattern(cnpj, "99.999.999/9999-99")}`;
  return "—";
};

const maskPhone = (value?: string | null) => {
  if (!value) return null;
  const digits = value.replace(/\D/g, "");
  return VMasker.toPattern(digits, digits.length === 11 ? "(99) 99999-9999" : "(99) 9999-9999");
};

export default function Page({ params }: { params: { id: string } }) {
  const [order, setOrder] = useState<Order>();
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  const router = useRouter();
  const { toast } = useToast();

  const fetchOrder = useCallback(async () => {
    const response = await fetch(`/api/orders/${params.id}`);
    const data = await response.json();
    if (data && data.id) setOrder(data);
  }, [params.id]);

  useEffect(() => {
    fetchOrder();
  }, [fetchOrder]);

  const changeStatus = async (nextStatus: number) => {
    if (!order || isUpdatingStatus) return;
    setIsUpdatingStatus(true);
    try {
      // Server action: PATCH na fábrica + espelha na loja online (com notificações).
      const result = await updateFactoryOrderStatus(order.id, nextStatus);
      if (!result.ok) throw new Error(result.error);
      await fetchOrder();
      toast({
        title: "Status atualizado",
        description: `Pedido #${order.id} agora está "${factoryOrderStatusLabel(nextStatus)}".`
      });
    } catch (err) {
      console.error(err);
      toast({
        variant: "destructive",
        title: "Erro ao atualizar o status",
        description: err instanceof Error ? err.message : "Tente novamente em instantes."
      });
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const statusMeta = FACTORY_ORDER_STATUS[Number(order?.status)] ?? {
    label: `Status ${order?.status ?? "?"}`,
    className: "bg-gray-100 text-gray-800"
  };
  const nextStatus = order ? nextFactoryOrderStatus(order.status) : null;
  const previousStatus = order ? previousFactoryOrderStatus(order.status) : null;
  const financeAuthorized = !order?.financePurchase || order.financePurchase.status === "APPROVED";
  const isCancelled = Number(order?.status) === 5;

  const items: OrderProduct[] = order?.products ?? [];
  const subtotal = items.reduce((s, it) => s + (Number(it.unit_price) || 0) * (Number(it.quantity) || 0), 0);
  const totalQuantity = items.reduce((s, it) => s + (Number(it.quantity) || 0), 0);
  const totalPaid = (order?.payments ?? []).reduce((s, p) => s + (Number(p.amount_paid) || 0), 0);
  const customer = order?.customer;
  const address = customer?.address;

  return (
    <div className="page-layout">
      <nav className="aside-layout">
        <Aside />
      </nav>
      <main className="main-layout">
        <div className="grid px-20 pb-4 gap-4">
          <Header title="Informações do Pedido" backTo="/receive/orders" />
          {order && (
            <div>
              <Card className="overflow-hidden">
                <CardHeader className="flex flex-row items-start bg-muted/50">
                  <div className="grid gap-2">
                    <CardTitle className="group flex items-center gap-3 text-lg">
                      Pedido #{order.id}
                      <StatusBadge label={statusMeta.label} className={statusMeta.className} />
                    </CardTitle>
                    <CardDescription>
                      <span className="text-xs text-muted-foreground">
                        Data do pedido: {formatDate(order.date, true)} · Registrado em{" "}
                        {formatDate(order.created_at, true)}
                      </span>
                    </CardDescription>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {previousStatus !== null && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isUpdatingStatus || !financeAuthorized}
                          onClick={() => changeStatus(previousStatus)}
                        >
                          <ArrowLeft className="mr-1 h-3.5 w-3.5" />
                          Voltar para {factoryOrderStatusLabel(previousStatus)}
                        </Button>
                      )}
                      {nextStatus !== null && (
                        <Button
                          type="button"
                          size="sm"
                          disabled={isUpdatingStatus || !financeAuthorized}
                          onClick={() => changeStatus(nextStatus)}
                        >
                          Avançar para {factoryOrderStatusLabel(nextStatus)}
                          <ArrowRight className="ml-1 h-3.5 w-3.5" />
                        </Button>
                      )}
                      {isCancelled ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isUpdatingStatus || !financeAuthorized}
                          onClick={() => changeStatus(1)}
                        >
                          Reabrir pedido
                        </Button>
                      ) : (
                        Number(order.status) !== 4 &&
                        !order.financePurchase && (
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="text-destructive hover:text-destructive"
                                disabled={isUpdatingStatus}
                              >
                                Cancelar pedido
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Cancelar o pedido #{order.id}?</AlertDialogTitle>
                                <AlertDialogDescription>
                                  O pedido de {customer?.name ?? "cliente"} no valor de {formatBRL(order.final_price)}{" "}
                                  será marcado como <strong>Cancelado</strong>
                                  {order.customer?.store_name === "Marketplace"
                                    ? ", o status será espelhado na loja online e o cliente será notificado no WhatsApp."
                                    : "."}{" "}
                                  Dá para reabrir depois pelo botão &quot;Reabrir pedido&quot;.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Voltar</AlertDialogCancel>
                                <AlertDialogAction
                                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                  onClick={() => changeStatus(5)}
                                >
                                  Cancelar pedido
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        )
                      )}
                    </div>
                  </div>
                  <div className="ml-auto flex items-center gap-1">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button size="icon" variant="outline" className="h-8 w-8">
                          <MoreVertical className="h-3.5 w-3.5" />
                          <span className="sr-only">More</span>
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {order.financePurchase ? (
                          <DropdownMenuItem asChild>
                            <Link href={`/finance/approvals/${order.financePurchase.id}`}>
                              Ver autorização financeira
                            </Link>
                          </DropdownMenuItem>
                        ) : (
                          <>
                            <DropdownMenuItem className="cursor-pointer" onSelect={(event) => event.preventDefault()}>
                              <Modal
                                typeModal="EDIT"
                                typeRegister="Order"
                                nameModal="pedido"
                                rowData={order}
                                idRowData={order.id}
                              />
                            </DropdownMenuItem>
                            <DropdownMenuItem className="cursor-pointer" onSelect={(event) => event.preventDefault()}>
                              <Modal
                                typeModal="DELETE"
                                typeRegister="Order"
                                nameModal="pedido"
                                rowData={order}
                                idRowData={order.id}
                                onDelete={() => {
                                  router.push("/receive/orders");
                                }}
                              />
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </CardHeader>
                <CardContent className="p-6 text-sm">
                  {order.financePurchase && (
                    <section className="rounded-md border bg-muted/30 p-4 mb-5 space-y-3">
                      <h2 className="font-semibold">Compra com saldo na conta</h2>
                      <p>
                        {financeAuthorized
                          ? "A continuidade deste pedido foi autorizada. A parte financiada permanece como dívida e não é um pagamento recebido."
                          : "A autorização financeira deste pedido não está válida. A continuidade para produção e envio está bloqueada."}
                      </p>
                      <p>
                        Saldo aplicado: {formatBRL(order.financePurchase.cash_applied_cents / 100)} · Parte a prazo na
                        aprovação:{" "}
                        {formatBRL(
                          (order.financePurchase.amount_cents - order.financePurchase.cash_applied_cents) / 100
                        )}
                      </p>
                      <Link className="text-primary underline" href={`/finance/approvals/${order.financePurchase.id}`}>
                        Ver autorização e histórico financeiro
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        Alterações de valor, exclusão e cancelamento precisam considerar o saldo utilizado e a fase do
                        pedido, preservando o histórico financeiro.
                      </p>
                    </section>
                  )}
                  <div className="grid gap-3">
                    <div className="font-semibold">Resumo</div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      <Field
                        title="Valor final"
                        data={<span className="font-semibold">{formatBRL(order.final_price)}</span>}
                      />
                      <Field title="Desconto" data={formatBRL(order.discount)} />
                      <Field title="Itens" data={`${totalQuantity} unidade(s) em ${items.length} produto(s)`} />
                      <Field title="Total pago" data={`${formatBRL(totalPaid)} de ${formatBRL(order.final_price)}`} />
                    </div>
                  </div>

                  <Separator className="my-4" />

                  <div className="grid gap-3">
                    <div className="font-semibold">Cliente</div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      <Field title="Nome" data={customer?.name ?? "—"} />
                      <Field title="Loja" data={customer?.store_name || "—"} />
                      <Field title="Documento" data={maskDocument(customer?.cpf, customer?.cnpj)} />
                      <Field title="ID do cliente" data={`#${customer?.id ?? order.customer_id}`} />
                      <Field
                        title="Telefones"
                        data={
                          [maskPhone(customer?.phone), maskPhone(customer?.cel_number)].filter(Boolean).join(" · ") ||
                          "—"
                        }
                      />
                      <Field title="Email" data={customer?.email || "—"} />
                      <Field
                        title="Endereço"
                        data={
                          address
                            ? `${address.public_place}, ${address.address_number}${
                                address.complement ? ` (${address.complement})` : ""
                              } — ${address.neighborhood}, ${address.city}/${address.state} · CEP ${address.zip_code}`
                            : "—"
                        }
                      />
                    </div>
                  </div>

                  <Separator className="my-4" />

                  <div className="grid gap-3">
                    <div className="font-semibold">Produtos</div>
                    {items.length === 0 ? (
                      <p className="text-muted-foreground">Nenhum item registrado neste pedido.</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b text-left text-xs text-muted-foreground">
                              <th className="py-2 pr-4 font-medium">SKU</th>
                              <th className="py-2 pr-4 font-medium">Produto</th>
                              <th className="py-2 pr-4 font-medium">Qtd.</th>
                              <th className="py-2 pr-4 font-medium">Preço unitário</th>
                              <th className="py-2 pr-4 font-medium">Preço registrado</th>
                              <th className="py-2 font-medium text-right">Subtotal</th>
                            </tr>
                          </thead>
                          <tbody>
                            {items.map((item, index) => (
                              <tr key={index} className="border-b last:border-0">
                                <td className="py-2 pr-4 whitespace-nowrap font-mono text-xs">
                                  {item.product ? getProductSku(item.product) : `#${item.product_id}`}
                                </td>
                                <td className="py-2 pr-4">
                                  {item.product ? getProductLabel(item.product) : "Produto removido"}
                                </td>
                                <td className="py-2 pr-4">{item.quantity}</td>
                                <td className="py-2 pr-4 whitespace-nowrap">{formatBRL(item.unit_price)}</td>
                                <td className="py-2 pr-4 whitespace-nowrap">
                                  {item.registered_price != null ? formatBRL(item.registered_price) : "—"}
                                </td>
                                <td className="py-2 whitespace-nowrap text-right">
                                  {formatBRL((Number(item.unit_price) || 0) * (Number(item.quantity) || 0))}
                                </td>
                              </tr>
                            ))}
                            <tr>
                              <td colSpan={5} className="py-2 pr-4 text-right text-muted-foreground">
                                Soma dos itens
                              </td>
                              <td className="py-2 text-right font-semibold whitespace-nowrap">{formatBRL(subtotal)}</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  <Separator className="my-4" />

                  <div className="grid gap-3">
                    <div className="font-semibold">Acompanhamento</div>
                    <div className="grid md:grid-cols-2 gap-6">
                      <div className="grid gap-2">
                        <div className="text-xs font-medium text-muted-foreground uppercase">Produção</div>
                        {(order.productionControl ?? []).length === 0 ? (
                          <p className="text-muted-foreground">Sem registro de produção.</p>
                        ) : (
                          (order.productionControl ?? []).map((pc) => (
                            <div key={pc.id} className="rounded-md border p-3 grid gap-2">
                              <div className="flex items-center gap-2">
                                <StatusBadge
                                  label={PRODUCTION_STATUS[pc.status]?.label ?? `Status ${pc.status}`}
                                  className={PRODUCTION_STATUS[pc.status]?.className ?? "bg-gray-100 text-gray-800"}
                                />
                                <span className="text-xs text-muted-foreground">
                                  Prioridade: {PRODUCTION_PRIORITY[pc.production_priority] ?? pc.production_priority} ·
                                  Materiais:{" "}
                                  {MATERIAL_DISPONIBILITY[pc.material_disponibility] ?? pc.material_disponibility}
                                </span>
                              </div>
                              <div className="grid grid-cols-2 gap-2 text-xs">
                                <Field title="Início estimado" data={formatDate(pc.estimated_start_date)} />
                                <Field title="Fim estimado" data={formatDate(pc.estimated_end_date)} />
                                <Field title="Início real" data={formatDate(pc.actual_start_date)} />
                                <Field title="Fim real" data={formatDate(pc.actual_end_date)} />
                              </div>
                              {pc.observations && (
                                <p className="text-xs text-muted-foreground">Obs.: {pc.observations}</p>
                              )}
                            </div>
                          ))
                        )}
                      </div>

                      <div className="grid gap-2 content-start">
                        <div className="text-xs font-medium text-muted-foreground uppercase">Entrega</div>
                        {(order.deliveries ?? []).length === 0 ? (
                          <p className="text-muted-foreground">Sem registro de entrega.</p>
                        ) : (
                          (order.deliveries ?? []).map((delivery) => (
                            <div
                              key={delivery.id}
                              className="rounded-md border p-3 flex items-center justify-between gap-2"
                            >
                              <StatusBadge
                                label={DELIVERY_STATUS[delivery.status]?.label ?? `Status ${delivery.status}`}
                                className={DELIVERY_STATUS[delivery.status]?.className ?? "bg-gray-100 text-gray-800"}
                              />
                              <span className="text-xs text-muted-foreground">
                                Data: {formatDate(delivery.delivery_date)}
                              </span>
                            </div>
                          ))
                        )}

                        <div className="text-xs font-medium text-muted-foreground uppercase mt-4">Pagamentos</div>
                        {(order.payments ?? []).length === 0 ? (
                          <p className="text-muted-foreground">Nenhum pagamento registrado.</p>
                        ) : (
                          (order.payments ?? []).map((payment) => (
                            <div
                              key={payment.id}
                              className="rounded-md border p-3 flex items-center justify-between gap-2 text-xs"
                            >
                              <span className="font-medium">{formatBRL(payment.amount_paid)}</span>
                              <span className="text-muted-foreground">{payment.payment_method}</span>
                              <span className="text-muted-foreground">Restante: {formatBRL(payment.remaining)}</span>
                              <span className="text-muted-foreground">{formatDate(payment.date)}</span>
                            </div>
                          ))
                        )}

                        <div className="text-xs font-medium text-muted-foreground uppercase mt-4">Nota fiscal</div>
                        {!order.invoice ? (
                          <p className="text-muted-foreground">Nenhuma nota fiscal vinculada.</p>
                        ) : (
                          <div className="rounded-md border p-3 grid grid-cols-2 gap-2 text-xs">
                            <Field title="Número" data={order.invoice.number} />
                            <Field title="Status" data={order.invoice.status} />
                            <Field title="Tipo" data={order.invoice.type} />
                            <Field title="Emissão" data={formatDate(order.invoice.issue_date)} />
                            {order.invoice.recipient && <Field title="Destinatário" data={order.invoice.recipient} />}
                            {order.invoice.note && <Field title="Observações" data={order.invoice.note} />}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </CardContent>
                <CardFooter className="flex flex-row items-center border-t bg-muted/50 px-6 py-3">
                  <div className="text-xs text-muted-foreground">
                    Última atualização:{" "}
                    <time dateTime={new Date(order.updated_at).toString()}>
                      {new Date(order.updated_at).toLocaleString()}
                    </time>
                  </div>
                </CardFooter>
              </Card>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
