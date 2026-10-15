"use client";
import { useState, useEffect } from "react";
import Link from "next/link";

import "./Order.css";
import axios from "axios";
import Aside from "@/components/Aside";
import Spinner from "@/components/Spinner";
import { useRouter } from "next/navigation";
import { Row } from "@tanstack/react-table";
import Modal from "@/components/Modal/Modal";
import { MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Order } from "@/types/order.types";
import DynamicTable from "@/components/DynamicTable";
import { DataRow, TableColumn } from "@/models/TableColumn";
import { getProductSku } from "@/utils/product-label";
import { FACTORY_ORDER_STATUS } from "@/config/factory-order-status";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";

import Header from "@/components/Header";

const formatBRL = (value: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);

export default function Page() {
  const [data, setData] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const resp = await axios.get("/api/orders");
        setData(resp.data);
      } catch (err) {
        console.error(err);
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, []);

  const router = useRouter();

  const columns = [
    {
      header: "Id",
      accessorKey: "id",
      sortable: true
    },
    {
      header: "Data",
      accessorKey: "date",
      sortable: true,
      cell: ({ row }: { row: Row<DataRow> }) => {
        const date = new Date(row.getValue("date"));
        return (
          <>
            {date.toLocaleDateString("pt-BR", {
              day: "2-digit",
              month: "2-digit",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit"
            })}
          </>
        );
      }
    },
    {
      header: "Cliente",
      accessorKey: "customer.name",
      sortable: true,
      cell: ({ row }: { row: Row<DataRow> }) => {
        const order = row.original as unknown as Order;
        return (
          <div className="flex flex-col">
            <span>{order.customer?.name ?? "—"}</span>
            {order.customer?.store_name && (
              <span className="text-xs text-muted-foreground">{order.customer.store_name}</span>
            )}
          </div>
        );
      }
    },
    {
      id: "produtos",
      header: "Produtos",
      cell: ({ row }: { row: Row<DataRow> }) => {
        const items = (row.original as unknown as Order).products ?? [];
        if (items.length === 0) return <span className="text-muted-foreground">—</span>;
        const shown = items.slice(0, 2);
        return (
          <div className="flex flex-col gap-0.5">
            {shown.map((it, i) => (
              <span key={i} className="whitespace-nowrap">
                {it.quantity}× {it.product ? getProductSku(it.product) : `produto #${it.product_id}`}
              </span>
            ))}
            {items.length > 2 && <span className="text-xs text-muted-foreground">+{items.length - 2} item(ns)</span>}
          </div>
        );
      }
    },
    {
      id: "status",
      header: "Status",
      cell: ({ row }: { row: Row<DataRow> }) => {
        const order = row.original as unknown as Order;
        const status = order.status;
        const meta = FACTORY_ORDER_STATUS[Number(status)] ?? {
          label: `Status ${status ?? "?"}`,
          className: "bg-gray-100 text-gray-800"
        };
        return (
          <div>
            <span
              className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${meta.className}`}
            >
              {meta.label}
            </span>
            {order.financePurchase && (
              <p className="text-xs text-muted-foreground mt-1">
                {order.financePurchase.status === "APPROVED"
                  ? "Compra com saldo autorizada"
                  : "Aguardando análise financeira"}
              </p>
            )}
          </div>
        );
      }
    },
    {
      header: "Valor final",
      accessorKey: "final_price",
      sortable: true,
      cell: ({ row }: { row: Row<DataRow> }) => (
        <span className="whitespace-nowrap">{formatBRL(Number(row.getValue("final_price")) || 0)}</span>
      )
    },
    {
      id: "actions",
      enableHiding: false,
      cell: ({ row }: { row: Row<DataRow> }) => {
        const order = row.original as unknown as Order;
        return (
          // O clique na linha navega para o detalhe — o menu não pode borbulhar.
          <div onClick={(event) => event.stopPropagation()}>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="h-8 w-8 p-0">
                  <span className="sr-only">Open menu</span>
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>Ver mais</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="cursor-pointer"
                  onClick={() => router.push(`/receive/orders/${order.id}`)}
                  onPointerLeave={(event) => event.preventDefault()}
                  onPointerMove={(event) => event.preventDefault()}
                >
                  Ver detalhes do pedido
                </DropdownMenuItem>
                {order.financePurchase ? (
                  <DropdownMenuItem asChild>
                    <Link href={`/finance/approvals/${order.financePurchase.id}`}>Ver autorização financeira</Link>
                  </DropdownMenuItem>
                ) : (
                  <>
                    <DropdownMenuItem
                      className="cursor-pointer"
                      onSelect={(event) => event.preventDefault()}
                      onPointerLeave={(event) => event.preventDefault()}
                      onPointerMove={(event) => event.preventDefault()}
                    >
                      <Modal
                        typeModal="EDIT"
                        typeRegister="Order"
                        nameModal="pedido"
                        rowData={row.original}
                        idRowData={order.id}
                      />
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="cursor-pointer"
                      onSelect={(event) => event.preventDefault()}
                      onPointerLeave={(event) => event.preventDefault()}
                      onPointerMove={(event) => event.preventDefault()}
                    >
                      <Modal typeModal="DELETE" typeRegister="Order" nameModal="pedido" idRowData={order.id} />
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        );
      }
    }
  ];

  const arrayFilterFieldsByAcessorKey = columns.reduce((acc: TableColumn<DataRow>[], column) => {
    if (column.accessorKey && column.header) {
      acc.push({ header: column.header, accessorKey: column.accessorKey });
    }
    return acc;
  }, []);

  return (
    <>
      {isLoading && (
        <div className="fullscreen-spinner">
          <Spinner visible={true} color="default" message="Loading Page..." />
        </div>
      )}
      <div className="page-layout">
        <nav className="aside-layout">
          <Aside />
        </nav>
        <main className="main-layout">
          <Header title="Pedidos" />
          <DynamicTable
            isLoadingSpinner={isLoading}
            columns={columns}
            data={data}
            filterFields={arrayFilterFieldsByAcessorKey}
            typeRegister="Order"
            onRowClick={(rowData) => router.push(`/receive/orders/${(rowData as unknown as Order).id}`)}
          />
        </main>
      </div>
    </>
  );
}
