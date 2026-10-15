"use server";

import { randomUUID } from "crypto";
import { auth } from "@/auth";
import { getSupabaseAdmin, supabaseErrorMessage } from "@/lib/supabase-admin";
import { MarketplaceConfig, MarketplaceConfigInput } from "@/types/marketplace.types";

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

async function requireAdmin(): Promise<string | null> {
  const session = await auth();
  if (!session?.user) return "Sessão expirada — faça login novamente.";
  if (session.user.access_level !== "administrator") {
    return "Apenas administradores podem gerenciar a loja online.";
  }
  return null;
}

function friendlyError(error: { code?: string; message: string }): string {
  if (error.code === "23505" && error.message.includes("seo_slug")) {
    return "Já existe um produto na loja com esse slug. Escolha outro.";
  }
  return supabaseErrorMessage(error);
}

export async function getMarketplaceConfigs(): Promise<ActionResult<MarketplaceConfig[]>> {
  const denied = await requireAdmin();
  if (denied) return { ok: false, error: denied };
  try {
    const { data, error } = await getSupabaseAdmin()
      .from("product_marketplace_config")
      .select("*, product_images(*)")
      .order("display_order", { ascending: true })
      .retry(false)
      .abortSignal(AbortSignal.timeout(10_000));
    if (error) return { ok: false, error: friendlyError(error) };
    return { ok: true, data: (data ?? []) as MarketplaceConfig[] };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? friendlyError(e) : "Erro inesperado."
    };
  }
}

export async function upsertMarketplaceConfig(input: MarketplaceConfigInput): Promise<ActionResult<MarketplaceConfig>> {
  const denied = await requireAdmin();
  if (denied) return { ok: false, error: denied };
  try {
    const { data, error } = await getSupabaseAdmin()
      .from("product_marketplace_config")
      .upsert(
        {
          factory_product_id: input.factory_product_id,
          factory_sku: input.factory_sku,
          is_visible: input.is_visible,
          display_title: input.display_title,
          display_description: input.display_description ?? null,
          display_price: input.display_price,
          category: input.category ?? null,
          seo_slug: input.seo_slug ?? null
        },
        { onConflict: "factory_product_id" }
      )
      .select("*, product_images(*)")
      .single();
    if (error) return { ok: false, error: friendlyError(error) };
    return { ok: true, data: data as MarketplaceConfig };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Erro inesperado."
    };
  }
}

export async function setProductVisibility(configId: string, isVisible: boolean): Promise<ActionResult> {
  const denied = await requireAdmin();
  if (denied) return { ok: false, error: denied };
  try {
    const { error } = await getSupabaseAdmin()
      .from("product_marketplace_config")
      .update({ is_visible: isVisible })
      .eq("id", configId);
    if (error) return { ok: false, error: friendlyError(error) };
    return { ok: true, data: undefined };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Erro inesperado."
    };
  }
}

export async function uploadProductImages(configId: string, formData: FormData): Promise<ActionResult> {
  const denied = await requireAdmin();
  if (denied) return { ok: false, error: denied };
  try {
    const files = formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
    if (files.length === 0) return { ok: false, error: "Nenhum arquivo selecionado." };

    const supabase = getSupabaseAdmin();

    const { data: existing, error: existingError } = await supabase
      .from("product_images")
      .select("id, display_order, is_primary")
      .eq("marketplace_config_id", configId);
    if (existingError) return { ok: false, error: friendlyError(existingError) };

    let nextOrder = existing?.length ? Math.max(...existing.map((i) => i.display_order)) + 1 : 0;
    let hasPrimary = existing?.some((i) => i.is_primary) ?? false;

    for (const file of files) {
      const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
      const storagePath = `products/${randomUUID()}.${ext}`;
      const buffer = Buffer.from(await file.arrayBuffer());

      const { error: uploadError } = await supabase.storage.from("product-images").upload(storagePath, buffer, {
        contentType: file.type || "image/jpeg"
      });
      if (uploadError) return { ok: false, error: uploadError.message };

      const { error: insertError } = await supabase.from("product_images").insert({
        marketplace_config_id: configId,
        storage_path: storagePath,
        is_primary: !hasPrimary,
        display_order: nextOrder
      });
      if (insertError) return { ok: false, error: friendlyError(insertError) };

      hasPrimary = true;
      nextOrder += 1;
    }
    return { ok: true, data: undefined };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Erro inesperado."
    };
  }
}

export async function deleteProductImage(imageId: string, storagePath: string): Promise<ActionResult> {
  const denied = await requireAdmin();
  if (denied) return { ok: false, error: denied };
  try {
    const supabase = getSupabaseAdmin();
    const { error: storageError } = await supabase.storage.from("product-images").remove([storagePath]);
    if (storageError) return { ok: false, error: storageError.message };
    const { error } = await supabase.from("product_images").delete().eq("id", imageId);
    if (error) return { ok: false, error: friendlyError(error) };
    return { ok: true, data: undefined };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Erro inesperado."
    };
  }
}

export async function setPrimaryImage(configId: string, imageId: string): Promise<ActionResult> {
  const denied = await requireAdmin();
  if (denied) return { ok: false, error: denied };
  try {
    const supabase = getSupabaseAdmin();
    const { error: clearError } = await supabase
      .from("product_images")
      .update({ is_primary: false })
      .eq("marketplace_config_id", configId);
    if (clearError) return { ok: false, error: friendlyError(clearError) };
    const { error } = await supabase.from("product_images").update({ is_primary: true }).eq("id", imageId);
    if (error) return { ok: false, error: friendlyError(error) };
    return { ok: true, data: undefined };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Erro inesperado."
    };
  }
}
