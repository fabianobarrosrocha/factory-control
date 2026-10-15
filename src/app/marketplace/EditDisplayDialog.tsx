"use client";
import React, { useEffect, useRef, useState } from "react";

import Image from "next/image";
import { Star, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MoneyInput } from "@/components/ui/money-input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/use-toast";
import { getProductImageUrl } from "@/lib/marketplace-image-url";
import { Product, PRODUCT_TYPE_LABELS } from "@/types/product.types";
import { MarketplaceConfig } from "@/types/marketplace.types";
import {
  deleteProductImage,
  setPrimaryImage,
  uploadProductImages,
  upsertMarketplaceConfig
} from "./actions";

const CATEGORY_SUGGESTIONS = ["Bojo", "Dublado", "Promoção"];

const slugify = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");

interface EditDisplayDialogProps {
  product: Product;
  config: MarketplaceConfig | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}

const EditDisplayDialog: React.FC<EditDisplayDialogProps> = ({ product, config, open, onOpenChange, onSaved }) => {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState<number | undefined>(undefined);
  const [category, setCategory] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [isVisible, setIsVisible] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(config?.display_title ?? `${PRODUCT_TYPE_LABELS[product.type] ?? product.type} ${product.sku}`);
    setDescription(config?.display_description ?? "");
    setPrice(config ? Number(config.display_price) : undefined);
    setCategory(config?.category ?? (PRODUCT_TYPE_LABELS[product.type] ?? ""));
    setSlug(config?.seo_slug ?? "");
    setSlugEdited(Boolean(config?.seo_slug));
    setIsVisible(config?.is_visible ?? true);
  }, [open, product, config]);

  const effectiveSlug = slugEdited && slug ? slugify(slug) : slugify(title);

  const handleSave = async () => {
    if (!title.trim()) {
      toast({ variant: "destructive", title: "Informe o título de exibição." });
      return;
    }
    if (price === undefined || price <= 0) {
      toast({ variant: "destructive", title: "Informe um preço de exibição válido." });
      return;
    }
    setIsSaving(true);
    const result = await upsertMarketplaceConfig({
      factory_product_id: product.id,
      factory_sku: product.sku,
      is_visible: isVisible,
      display_title: title.trim(),
      display_description: description.trim() || null,
      display_price: price,
      category: category.trim() || null,
      seo_slug: effectiveSlug || null
    });
    setIsSaving(false);
    if (!result.ok) {
      toast({ variant: "destructive", title: "Erro ao salvar", description: result.error });
      return;
    }
    toast({ title: "Configuração da loja salva." });
    onSaved();
  };

  const handleUpload = async (files: FileList | null) => {
    if (!config || !files || files.length === 0) return;
    const formData = new FormData();
    Array.from(files).forEach((file) => formData.append("files", file));
    setIsUploading(true);
    const result = await uploadProductImages(config.id, formData);
    setIsUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (!result.ok) {
      toast({ variant: "destructive", title: "Erro no upload", description: result.error });
      return;
    }
    toast({ title: "Imagem(ns) enviada(s)." });
    onSaved();
  };

  const handleDeleteImage = async (imageId: string, storagePath: string) => {
    const result = await deleteProductImage(imageId, storagePath);
    if (!result.ok) {
      toast({ variant: "destructive", title: "Erro ao remover imagem", description: result.error });
      return;
    }
    onSaved();
  };

  const handleSetPrimary = async (imageId: string) => {
    if (!config) return;
    const result = await setPrimaryImage(config.id, imageId);
    if (!result.ok) {
      toast({ variant: "destructive", title: "Erro ao definir imagem principal", description: result.error });
      return;
    }
    onSaved();
  };

  const images = [...(config?.product_images ?? [])].sort((a, b) => a.display_order - b.display_order);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Exibição na loja — {product.sku}</DialogTitle>
          {!config && (
            <p className="text-sm text-muted-foreground bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
              Este produto ainda <strong>não está publicado</strong>. Os campos abaixo são sugestões
              iniciais — nada será gravado até você clicar em <strong>Salvar</strong>.
            </p>
          )}
        </DialogHeader>

        <div className="grid gap-4 py-2">
          <div className="grid gap-2">
            <Label htmlFor="display_title">Título na loja</Label>
            <Input id="display_title" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="display_description">Descrição</Label>
            <Textarea
              id="display_description"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Descrição exibida na página do produto"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2 content-start">
              <Label>Preço de exibição</Label>
              {/* wrapper flex: neutraliza o ml-auto/flex-1 internos do MoneyInput */}
              <div className="flex w-full">
                <MoneyInput value={price} onChange={setPrice} className="h-10 pt-2" />
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="category">Categoria</Label>
              <Input
                id="category"
                list="marketplace-categories"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />
              <datalist id="marketplace-categories">
                {CATEGORY_SUGGESTIONS.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="seo_slug">Slug (URL na loja)</Label>
            <Input
              id="seo_slug"
              value={slugEdited ? slug : effectiveSlug}
              onChange={(e) => {
                setSlug(e.target.value);
                setSlugEdited(true);
              }}
            />
            <p className="text-xs text-muted-foreground">/produtos/{effectiveSlug || "…"}</p>
          </div>

          <div className="flex items-center gap-2">
            <Checkbox
              id="is_visible"
              checked={isVisible}
              onCheckedChange={(checked) => setIsVisible(checked === true)}
            />
            <Label htmlFor="is_visible">Visível na loja</Label>
          </div>

          <div className="grid gap-2 border-t pt-4">
            <div className="flex items-center justify-between">
              <Label>Imagens</Label>
              {config ? (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={isUploading}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="h-4 w-4 mr-2" />
                  {isUploading ? "Enviando..." : "Enviar imagens"}
                </Button>
              ) : (
                <p className="text-xs text-muted-foreground">Salve a configuração para habilitar o envio de imagens.</p>
              )}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => handleUpload(e.target.files)}
            />
            {images.length > 0 && (
              <div className="grid grid-cols-4 gap-3">
                {images.map((image) => (
                  <div key={image.id} className="relative group border rounded-md overflow-hidden">
                    <Image
                      src={getProductImageUrl(image.storage_path)}
                      alt={image.alt_text ?? "Imagem do produto"}
                      width={160}
                      height={160}
                      unoptimized
                      className="h-24 w-full object-cover"
                    />
                    {image.is_primary && (
                      <span className="absolute top-1 left-1 bg-yellow-400 text-[10px] font-semibold px-1 rounded">
                        Principal
                      </span>
                    )}
                    <div className="absolute inset-0 hidden group-hover:flex items-center justify-center gap-1 bg-black/50">
                      {!image.is_primary && (
                        <Button
                          size="icon"
                          variant="secondary"
                          className="h-7 w-7"
                          title="Definir como principal"
                          onClick={() => handleSetPrimary(image.id)}
                        >
                          <Star className="h-4 w-4" />
                        </Button>
                      )}
                      <Button
                        size="icon"
                        variant="destructive"
                        className="h-7 w-7"
                        title="Remover imagem"
                        onClick={() => handleDeleteImage(image.id, image.storage_path)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
          <Button onClick={handleSave} disabled={isSaving}>
            {isSaving ? "Salvando..." : "Salvar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default EditDisplayDialog;
