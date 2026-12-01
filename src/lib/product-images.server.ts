import type { SupabaseClient } from "@supabase/supabase-js";

const BUCKET = "product-images";
const TTL_SECONDS = 60 * 60 * 24; // 1 day

export function getOwnedProductImagePaths<T extends { images: string[] | null; seller_id: string }>(
  products: T[],
  ownerBySeller: ReadonlyMap<string, string>,
): string[] {
  return [
    ...new Set(
      products.flatMap((product) => {
        const ownerId = ownerBySeller.get(product.seller_id);
        if (!ownerId) return [];
        return (product.images ?? []).filter(
          (image) => !/^https?:\/\//.test(image) && image.startsWith(`${ownerId}/`),
        );
      }),
    ),
  ];
}

/**
 * Product `images` hold either full URLs (legacy) or storage paths inside the
 * private product-images bucket. Swap storage paths for signed URLs.
 */
export async function resolveProductImages<
  T extends { images: string[] | null; seller_id: string },
>(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any>,
  products: T[],
): Promise<T[]> {
  const sellerIds = [...new Set(products.map((product) => product.seller_id))];
  if (sellerIds.length === 0) return products;

  const { data: sellers, error: sellersError } = await supabase
    .from("sellers")
    .select("id, user_id")
    .in("id", sellerIds);
  const ownerBySeller = new Map(
    (sellersError ? [] : (sellers ?? [])).map((seller) => [seller.id, seller.user_id]),
  );
  const paths = getOwnedProductImagePaths(products, ownerBySeller);
  if (paths.length === 0) {
    return products.map((product) => ({
      ...product,
      images: (product.images ?? []).filter((image) => /^https?:\/\//.test(image)),
    }));
  }

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.storage.from(BUCKET).createSignedUrls(paths, TTL_SECONDS);
  const map = new Map<string, string>();
  for (const row of data ?? []) if (row.path && row.signedUrl) map.set(row.path, row.signedUrl);

  return products.map((product) => {
    const ownerId = ownerBySeller.get(product.seller_id);
    return {
      ...product,
      images: (product.images ?? []).flatMap((image) => {
        if (/^https?:\/\//.test(image)) return [image];
        if (!ownerId || !image.startsWith(`${ownerId}/`)) return [];
        const signedUrl = map.get(image);
        return signedUrl ? [signedUrl] : [];
      }),
    };
  });
}
