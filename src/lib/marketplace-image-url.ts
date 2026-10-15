// URL pública de uma imagem do bucket `product-images` do Supabase Storage.
export const getProductImageUrl = (storagePath: string) =>
  `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/product-images/${storagePath}`;
