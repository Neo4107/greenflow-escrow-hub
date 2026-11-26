import type { CourierAddress, CourierParcel } from "./courier";
import { parseCourierRate } from "./courier";
import { createPublicSupabase } from "./public-supabase.server";

export async function quoteProductDelivery({
  productSlug,
  quantity,
  deliveryAddress,
  apiKey,
  providerId,
}: {
  productSlug: string;
  quantity: number;
  deliveryAddress: CourierAddress;
  apiKey: string;
  providerId: string;
}) {
  const publicDb = createPublicSupabase();
  const { data: product } = await publicDb
    .from("products")
    .select("id, title, price_cents, stock, seller_id, weight_kg, length_cm, width_cm, height_cm")
    .eq("slug", productSlug)
    .maybeSingle();
  if (!product) throw new Error("This product is not available for purchase.");
  if (product.stock < quantity) throw new Error("Not enough stock available.");
  if (!product.weight_kg || !product.length_cm || !product.width_cm || !product.height_cm) {
    throw new Error("This listing is missing its parcel size, so delivery can't be priced yet.");
  }

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: pickup } = await supabaseAdmin
    .from("seller_pickup_addresses")
    .select("street_address, suburb, city, postal_code, province")
    .eq("seller_id", product.seller_id)
    .maybeSingle();
  if (!pickup) throw new Error("This seller hasn't added pickup details yet.");
  if (!apiKey || !providerId) {
    throw new Error("Courier Guy live pricing is not configured yet.");
  }

  const address = (input: CourierAddress) => ({
    street_address: input.streetAddress,
    local_area: input.suburb,
    city: input.city,
    zone: input.province,
    country: "ZA",
    code: input.postalCode,
  });
  const parcel: CourierParcel = {
    description: product.title,
    weightKg: Number(product.weight_kg),
    lengthCm: Number(product.length_cm),
    widthCm: Number(product.width_cm),
    heightCm: Number(product.height_cm),
  };

  const response = await fetch("https://api.shiplogic.com/v2/rates", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      provider_id: providerId,
      collection_address: address({
        streetAddress: pickup.street_address,
        suburb: pickup.suburb,
        city: pickup.city,
        postalCode: pickup.postal_code,
        province: pickup.province,
      }),
      delivery_address: address(deliveryAddress),
      parcels: Array.from({ length: quantity }, () => ({
        parcel_description: parcel.description,
        submitted_length_cm: parcel.lengthCm,
        submitted_width_cm: parcel.widthCm,
        submitted_height_cm: parcel.heightCm,
        submitted_weight_kg: parcel.weightKg,
      })),
      declared_value: (product.price_cents * quantity) / 100,
    }),
    signal: AbortSignal.timeout(20000),
  });

  if (!response.ok) {
    console.error(`Courier Guy rate request failed [${response.status}]`);
    throw new Error("The Courier Guy couldn't price this route. Check both addresses and your courier account.");
  }

  const payload: unknown = await response.json();
  const quote = parseCourierRate(payload);
  if (!quote) throw new Error("The Courier Guy has no available delivery price for this route.");
  return { product, quote };
}