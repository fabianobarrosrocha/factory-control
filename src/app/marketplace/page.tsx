"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import "./Marketplace.css";
import axios from "axios";
import { Pencil } from "lucide-react";
import { Row } from "@tanstack/react-table";
import Aside from "@/components/Aside";
import Header from "@/components/Header";
import DynamicTable from "@/components/DynamicTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/components/ui/use-toast";
import { DataRow, TableColumn } from "@/models/TableColumn";
import { withMarketplaceTimeout } from "@/lib/marketplace-request";
import { Product, PRODUCT_TYPE_LABELS } from "@/types/product.types";
import { MarketplaceConfig } from "@/types/marketplace.types";
import EditDisplayDialog from "./EditDisplayDialog";
import { getMarketplaceConfigs, setProductVisibility } from "./actions";

type MarketplaceRow = Product & { config: MarketplaceConfig | null };

const priceFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL"
});

export default function Page() {
  const { toast } = useToast();
  const [products, setProducts] = useState<Product[]>([]);
  const [configs, setConfigs] = useState<MarketplaceConfig[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const requestRef = useRef(0);

  const fetchProducts = useCallback(async () => {
    const requestId = ++requestRef.current;
    setIsLoading(true);
    setLoadError(null);
    try {
      const [productsResp, result] = await withMarketplaceTimeout(
        Promise.all([axios.get<Product[]>("/api/products", { timeout: 15_000 }), getMarketplaceConfigs()])
      );
      if (requestId !== requestRef.current) return;
      if (!result.ok) throw new Error(result.error);
      if (!Array.isArray(productsResp.data)) throw new Error("Não foi possível carregar os produtos da fábrica.");
      setProducts(productsResp.data);
      setConfigs(result.data);
    } catch (error) {
      if (requestId !== requestRef.current) return;
      setLoadError(
        axios.isAxiosError(error)
          ? "Não foi possível carregar os produtos da fábrica. Verifique a conexão e tente novamente."
          : error instanceof Error
            ? error.message
            : "Não foi possível carregar os dados da loja."
      );
    } finally {
      if (requestId === requestRef.current) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchProducts();
    return () => {
      requestRef.current += 1;
    };
  }, [fetchProducts]);

  const rows: MarketplaceRow[] = useMemo(() => {
    const configByProductId = new Map(configs.map((c) => [c.factory_product_id, c]));
    return products.map((p) => ({
      ...p,
      config: configByProductId.get(p.id) ?? null
    }));
  }, [products, configs]);

  const editingRow = rows.find((r) => r.id === editingProductId) ?? null;

  const handleToggleVisibility = async (row: MarketplaceRow, isVisible: boolean) => {
    if (!row.config) return;
    const result = await setProductVisibility(row.config.id, isVisible);
    if (!result.ok) {
      toast({
        variant: "destructive",
        title: "Erro ao alterar visibilidade",
        description: result.error
      });
      return;
    }
    void fetchProducts();
  };

  const columns = [
    { header: "SKU", accessorKey: "sku", sortable: true },
    {
      header: "Tipo",
      accessorKey: "type",
      sortable: true,
      cell: ({ row }: { row: Row<DataRow> }) => {
        const p = row.original as MarketplaceRow;
        return <span>{PRODUCT_TYPE_LABELS[p.type] ?? p.type}</span>;
      }
    },
    {
      header: "Título na loja",
      accessorKey: "config.display_title",
      sortable: false,
      cell: ({ row }: { row: Row<DataRow> }) => {
        const r = row.original as MarketplaceRow;
        return r.config ? <span>{r.config.display_title}</span> : <Badge variant="outline">Não publicado</Badge>;
      }
    },
    {
      header: "Preço de exibição",
      accessorKey: "config.display_price",
      sortable: false,
      cell: ({ row }: { row: Row<DataRow> }) => {
        const r = row.original as MarketplaceRow;
        return <span>{r.config ? priceFormatter.format(Number(r.config.display_price)) : "—"}</span>;
      }
    },
    {
      header: "Visível na loja",
      accessorKey: "config.is_visible",
      sortable: false,
      cell: ({ row }: { row: Row<DataRow> }) => {
        const r = row.original as MarketplaceRow;
        return (
          <Checkbox
            checked={r.config?.is_visible ?? false}
            disabled={!r.config}
            onCheckedChange={(checked) => handleToggleVisibility(r, checked === true)}
          />
        );
      }
    },
    {
      header: "Imagens",
      accessorKey: "config.product_images",
      sortable: false,
      cell: ({ row }: { row: Row<DataRow> }) => {
        const r = row.original as MarketplaceRow;
        return <span>{r.config?.product_images?.length ?? 0}</span>;
      }
    },
    {
      id: "actions",
      enableHiding: false,
      cell: ({ row }: { row: Row<DataRow> }) => {
        const r = row.original as MarketplaceRow;
        return (
          <Button variant="outline" size="sm" onClick={() => setEditingProductId(r.id)}>
            <Pencil className="h-4 w-4 mr-2" />
            Editar exibição
          </Button>
        );
      }
    }
  ];

  const arrayFilterFieldsByAcessorKey = [
    { header: "SKU", accessorKey: "sku" },
    { header: "Tipo", accessorKey: "type" }
  ] as TableColumn<DataRow>[];

  return (
    <>
      <div className="page-layout">
        <nav className="aside-layout">
          <Aside />
        </nav>
        <main className="main-layout">
          <Header title="Loja Online — Produtos" />
          <div className="px-6 pb-8">
            {loadError ? (
              <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 space-y-3">
                <p className="font-medium">Não foi possível carregar os produtos da loja.</p>
                <p className="text-sm">{loadError}</p>
                <Button variant="outline" onClick={() => void fetchProducts()}>
                  Tentar novamente
                </Button>
              </div>
            ) : (
              <div aria-busy={isLoading} aria-label="Produtos da loja">
                <DynamicTable
                  isLoadingSpinner={isLoading}
                  columns={columns}
                  data={rows}
                  filterFields={arrayFilterFieldsByAcessorKey}
                />
              </div>
            )}
          </div>
        </main>
      </div>
      {editingRow && (
        <EditDisplayDialog
          product={editingRow}
          config={editingRow.config}
          open={editingRow !== null}
          onOpenChange={(open) => !open && setEditingProductId(null)}
          onSaved={fetchProducts}
        />
      )}
    </>
  );
}
