"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import "../Marketplace.css";
import { Eye } from "lucide-react";
import { Row } from "@tanstack/react-table";
import Aside from "@/components/Aside";
import Header from "@/components/Header";
import DynamicTable from "@/components/DynamicTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { DataRow, TableColumn } from "@/models/TableColumn";
import { withMarketplaceTimeout } from "@/lib/marketplace-request";
import { MarketplaceOrder } from "@/types/marketplace.types";
import OrderDetailsDialog from "./OrderDetailsDialog";
import { getMarketplaceOrders } from "./actions";
import { ACTIONABLE_STATUSES, ORDER_STATUS_LABELS, ORDER_STATUS_STYLES, formatBRL } from "./order-status";

const POLL_INTERVAL_MS = 20_000;

export default function Page() {
  const { toast } = useToast();
  const [orders, setOrders] = useState<MarketplaceOrder[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("todos");
  const [detailsOrderId, setDetailsOrderId] = useState<string | null>(null);
  const knownIdsRef = useRef<Set<string> | null>(null);
  const requestRef = useRef(0);
  const fetchingRef = useRef(false);

  const fetchOrders = useCallback(
    async (silent: boolean) => {
      if (fetchingRef.current) return;
      fetchingRef.current = true;
      const requestId = ++requestRef.current;
      if (!silent) {
        setIsLoading(true);
        setLoadError(null);
      }
      try {
        const result = await withMarketplaceTimeout(getMarketplaceOrders());
        if (requestId !== requestRef.current) return;
        if (!result.ok) throw new Error(result.error);
        // Notifica pedidos novos que chegaram desde a última checagem.
        if (knownIdsRef.current) {
          const fresh = result.data.filter((o) => !knownIdsRef.current!.has(o.id));
          if (fresh.length > 0) {
            toast({
              title: fresh.length === 1 ? "Novo pedido na loja!" : `${fresh.length} novos pedidos na loja!`,
              description: fresh
                .map(
                  (o) => `#${o.id.slice(0, 8)} — ${o.customers?.full_name ?? "cliente"} (${formatBRL(Number(o.total))})`
                )
                .join(" · ")
            });
          }
        }
        knownIdsRef.current = new Set(result.data.map((o) => o.id));
        setOrders(result.data);
        setLoadError(null);
      } catch (error) {
        if (requestId !== requestRef.current) return;
        setLoadError(error instanceof Error ? error.message : "Não foi possível carregar os pedidos da loja.");
      } finally {
        if (requestId === requestRef.current) {
          fetchingRef.current = false;
          setIsLoading(false);
        }
      }
    },
    [toast]
  );

  useEffect(() => {
    void fetchOrders(false);
    const interval = setInterval(() => void fetchOrders(true), POLL_INTERVAL_MS);
    return () => {
      clearInterval(interval);
      requestRef.current += 1;
      fetchingRef.current = false;
    };
  }, [fetchOrders]);

  const actionableCount = orders.filter((o) => ACTIONABLE_STATUSES.includes(o.status)).length;

  const statusOptions = useMemo(() => {
    const present = Array.from(new Set(orders.map((o) => o.status)));
    return ["todos", ...present];
  }, [orders]);

  const filtered = statusFilter === "todos" ? orders : orders.filter((o) => o.status === statusFilter);

  const detailsOrder = orders.find((o) => o.id === detailsOrderId) ?? null;

  const columns = [
    {
      header: "Pedido",
      accessorKey: "id",
      sortable: false,
      cell: ({ row }: { row: Row<DataRow> }) => (
        <span className="font-mono text-xs">#{(row.original as unknown as MarketplaceOrder).id.slice(0, 8)}</span>
      )
    },
    {
      header: "Data",
      accessorKey: "created_at",
      sortable: true,
      cell: ({ row }: { row: Row<DataRow> }) => (
        <span>{new Date((row.original as unknown as MarketplaceOrder).created_at).toLocaleString("pt-BR")}</span>
      )
    },
    {
      header: "Cliente",
      accessorKey: "customers.full_name",
      sortable: false,
      cell: ({ row }: { row: Row<DataRow> }) => {
        const o = row.original as unknown as MarketplaceOrder;
        return (
          <div>
            <p>{o.customers?.full_name ?? "—"}</p>
            {o.customer_email && <p className="text-xs text-muted-foreground">{o.customer_email}</p>}
          </div>
        );
      }
    },
    {
      header: "Itens",
      accessorKey: "order_items",
      sortable: false,
      cell: ({ row }: { row: Row<DataRow> }) => {
        const o = row.original as unknown as MarketplaceOrder;
        const count = o.order_items.reduce((acc, i) => acc + i.quantity, 0);
        return <span>{count}</span>;
      }
    },
    {
      header: "Total",
      accessorKey: "total",
      sortable: true,
      cell: ({ row }: { row: Row<DataRow> }) => (
        <span className="font-medium">{formatBRL(Number((row.original as unknown as MarketplaceOrder).total))}</span>
      )
    },
    {
      header: "Status",
      accessorKey: "status",
      sortable: true,
      cell: ({ row }: { row: Row<DataRow> }) => {
        const o = row.original as unknown as MarketplaceOrder;
        return (
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              ORDER_STATUS_STYLES[o.status] ?? "bg-gray-100 text-gray-800"
            }`}
          >
            {ORDER_STATUS_LABELS[o.status] ?? o.status}
          </span>
        );
      }
    },
    {
      header: "Fábrica",
      accessorKey: "factory_order_id",
      sortable: false,
      cell: ({ row }: { row: Row<DataRow> }) => {
        const o = row.original as unknown as MarketplaceOrder;
        return o.factory_order_id ? (
          <span className="font-mono text-xs">#{o.factory_order_id}</span>
        ) : (
          <span className="text-muted-foreground">—</span>
        );
      }
    },
    {
      id: "actions",
      enableHiding: false,
      cell: ({ row }: { row: Row<DataRow> }) => (
        <Button
          variant="outline"
          size="sm"
          onClick={() => setDetailsOrderId((row.original as unknown as MarketplaceOrder).id)}
        >
          <Eye className="h-4 w-4 mr-2" />
          Ver detalhes
        </Button>
      )
    }
  ];

  const filterFields = [{ header: "Status", accessorKey: "status" }] as TableColumn<DataRow>[];

  return (
    <>
      <div className="page-layout">
        <nav className="aside-layout">
          <Aside />
        </nav>
        <main className="main-layout">
          <Header title="Loja Online — Pedidos" />
          <div className="px-6 pb-8">
            {loadError && (
              <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4 space-y-3">
                <p className="font-medium">Não foi possível atualizar os pedidos da loja.</p>
                <p className="text-sm">{loadError}</p>
                <Button variant="outline" onClick={() => void fetchOrders(false)}>
                  Tentar novamente
                </Button>
              </div>
            )}
            <div aria-busy={isLoading} aria-label="Pedidos da loja" hidden={!!loadError}>
              <div className="mb-4 flex flex-wrap items-center gap-2">
                {statusOptions.map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStatusFilter(status)}
                    className={`rounded-full border px-3 py-1 text-sm font-medium transition-colors ${
                      statusFilter === status
                        ? "border-slate-800 bg-slate-800 text-white"
                        : "border-slate-200 bg-white text-slate-700 hover:border-slate-400"
                    }`}
                  >
                    {status === "todos" ? "Todos" : ORDER_STATUS_LABELS[status] ?? status}
                  </button>
                ))}
                <div className="ml-auto flex items-center gap-2 text-sm text-muted-foreground">
                  {actionableCount > 0 && (
                    <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100">
                      {actionableCount} aguardando ação
                    </Badge>
                  )}
                  <span>Atualiza a cada {POLL_INTERVAL_MS / 1000}s</span>
                </div>
              </div>
              <DynamicTable
                isLoadingSpinner={isLoading}
                columns={columns}
                data={filtered as unknown as Partial<DataRow>[]}
                filterFields={filterFields}
              />
            </div>
          </div>
        </main>
      </div>
      {detailsOrder && (
        <OrderDetailsDialog
          order={detailsOrder}
          open={detailsOrder !== null}
          onOpenChange={(open) => !open && setDetailsOrderId(null)}
          onUpdated={() => fetchOrders(true)}
        />
      )}
    </>
  );
}
