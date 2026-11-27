import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { Leaf, Loader2, ShieldCheck, Store } from "lucide-react";
import { toast } from "sonner";

import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ProductReviews } from "@/components/product-reviews";
import { getProductBySlug } from "@/lib/marketplace.functions";
import { startOrderCheckout, confirmOrderPayment, getDeliveryQuote } from "@/lib/orders.functions";
import {
  COMMISSION_RATE,
  ECO_LABELS,
  ESCROW_DAYS,
  PROVINCES,
  commissionBreakdown,
  formatRands,
} from "@/lib/eco";

export const Route = createFileRoute("/product/$slug")({
  head: ({ params }) => {
    const name = params.slug.replace(/-/g, " ");
    const title = `${name} — Rooted eco marketplace`;
    const description = `Buy ${name} from a verified South African eco seller on Rooted. Payment is protected by a ${ESCROW_DAYS}-day escrow window.`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "product" },
        { name: "twitter:card", content: "summary_large_image" },
      ],
    };
  },
  component: ProductPage,
});

function ProductPage() {
  const { slug } = Route.useParams();
  const router = useRouter();
  const [quantity, setQuantity] = useState(1);
  const [busy, setBusy] = useState(false);
  const [quoteBusy, setQuoteBusy] = useState(false);
  const [activeImage, setActiveImage] = useState(0);
  const [deliveryAddress, setDeliveryAddress] = useState({
    streetAddress: "",
    suburb: "",
    city: "",
    postalCode: "",
    province: "",
  });
  const [delivery, setDelivery] = useState<Awaited<ReturnType<typeof getDeliveryQuote>> | null>(null);

  const checkout = useServerFn(startOrderCheckout);
  const confirm = useServerFn(confirmOrderPayment);
  const fetchDeliveryQuote = useServerFn(getDeliveryQuote);

  const { data, isLoading } = useQuery({
    queryKey: ["product", slug],
    queryFn: () => getProductBySlug({ data: { slug } }),
  });

  // Paystack redirects back with ?reference=... — confirm so escrow starts now.
  useEffect(() => {
    const reference = new URLSearchParams(window.location.search).get("reference");
    if (!reference) return;
    confirm({ data: { reference } })
      .then((result) => {
        if (result.paid) {
          toast.success(
            `Payment received. The seller's share is held in escrow for ${ESCROW_DAYS} days.`,
          );
        } else {
          toast.error("We could not confirm that payment yet.");
        }
      })
      .catch(() => toast.error("We could not confirm that payment yet."))
      .finally(() => {
        window.history.replaceState({}, "", window.location.pathname);
        void router.invalidate();
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const product = data?.product ?? null;
  const store = data?.store ?? null;
  const split = product ? commissionBreakdown(product.price_cents * quantity) : null;
  const hasSize = Boolean(
    product?.weight_kg && product?.length_cm && product?.width_cm && product?.height_cm,
  );

  async function getQuote() {
    setQuoteBusy(true);
    try {
      const result = await fetchDeliveryQuote({
        data: { productSlug: slug, quantity, deliveryAddress },
      });
      setDelivery(result);
    } catch (error) {
      setDelivery(null);
      toast.error(error instanceof Error ? error.message : "Could not get a Courier Guy price.");
    } finally {
      setQuoteBusy(false);
    }
  }

  async function buyNow() {
    if (!delivery) {
      toast.error("Get a live Courier Guy price before paying.");
      return;
    }
    setBusy(true);
    try {
      const result = await checkout({
        data: {
          productSlug: slug,
          quantity,
          returnUrl: window.location.origin + `/product/${slug}`,
          deliveryAddress,
          expectedDeliveryCents: delivery.deliveryCents,
        },
      });
      if (result.quoteChanged) {
        setDelivery({
          deliveryCents: result.deliveryCents,
          serviceName: result.serviceName,
          quoteReference: result.quoteReference,
        });
        toast.error("The courier price changed. Review the new price, then press pay again.");
        return;
      }
      if (result.gatewayConfigured && result.authorizationUrl) {
        window.location.href = result.authorizationUrl;
        return;
      }
      toast.error("Card payments aren't switched on yet — the payment key is still missing.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Checkout failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-4 py-10">
        {isLoading ? (
          <p className="text-muted-foreground">Loading listing…</p>
        ) : !product ? (
          <div className="space-y-4">
            <h1 className="font-serif text-3xl">Listing not available</h1>
            <p className="text-muted-foreground">
              This listing may still be awaiting review, or it may have been removed.
            </p>
            <Link to="/" className="text-primary underline">
              Back to the marketplace
            </Link>
          </div>
        ) : (
          <div className="grid gap-10 md:grid-cols-2">
            <div className="space-y-3">
              <div className="aspect-square overflow-hidden rounded-3xl border border-border bg-muted">
                {product.images?.[activeImage] ? (
                  <img
                    src={product.images[activeImage]}
                    alt={`${product.title} — photo ${activeImage + 1}`}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-muted-foreground">
                    <Leaf className="h-10 w-10" />
                  </div>
                )}
              </div>
              {(product.images?.length ?? 0) > 1 ? (
                <div className="grid grid-cols-5 gap-2">
                  {product.images.map((src, index) => (
                    <button
                      key={src}
                      type="button"
                      aria-label={`Show photo ${index + 1}`}
                      onClick={() => setActiveImage(index)}
                      className={`aspect-square overflow-hidden rounded-xl border-2 ${
                        index === activeImage ? "border-primary" : "border-transparent opacity-70 hover:opacity-100"
                      }`}
                    >
                      <img src={src} alt="" className="h-full w-full object-cover" loading="lazy" />
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            <div className="space-y-5">
              <h1 className="font-serif text-4xl leading-tight">{product.title}</h1>
              {store ? (
                <Link
                  to="/store/$slug"
                  params={{ slug: store.slug }}
                  className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
                >
                  <Store className="h-4 w-4" /> {store.store_name}
                </Link>
              ) : null}
              <p className="text-3xl font-semibold">{formatRands(product.price_cents)}</p>
              {product.description ? (
                <p className="text-muted-foreground">{product.description}</p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                {(product.eco_attributes ?? []).map((attribute) => (
                  <Badge key={attribute} variant="secondary">
                    {ECO_LABELS[attribute] ?? attribute}
                  </Badge>
                ))}
              </div>

              <div className="flex items-center gap-3">
                <label htmlFor="qty" className="text-sm text-muted-foreground">
                  Quantity
                </label>
                <input
                  id="qty"
                  type="number"
                  min={1}
                  max={Math.max(1, product.stock)}
                  value={quantity}
                  onChange={(event) => {
                    setQuantity(Math.max(1, Number(event.target.value) || 1));
                    setDelivery(null);
                  }}
                  className="w-20 rounded-md border border-input bg-background px-3 py-2"
                />
                <span className="text-sm text-muted-foreground">{product.stock} in stock</span>
              </div>

              <section className="space-y-3 border-t border-border pt-5">
                <h2 className="font-medium">Delivery address</h2>
                <form
                  className="space-y-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void getQuote();
                  }}
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block text-sm sm:col-span-2">
                      <span className="font-medium">Street address</span>
                      <input required autoComplete="street-address" value={deliveryAddress.streetAddress} onChange={(event) => { setDeliveryAddress({ ...deliveryAddress, streetAddress: event.target.value }); setDelivery(null); }} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2" />
                    </label>
                    <label className="block text-sm">
                      <span className="font-medium">Suburb</span>
                      <input required autoComplete="address-level3" value={deliveryAddress.suburb} onChange={(event) => { setDeliveryAddress({ ...deliveryAddress, suburb: event.target.value }); setDelivery(null); }} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2" />
                    </label>
                    <label className="block text-sm">
                      <span className="font-medium">City</span>
                      <input required autoComplete="address-level2" value={deliveryAddress.city} onChange={(event) => { setDeliveryAddress({ ...deliveryAddress, city: event.target.value }); setDelivery(null); }} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2" />
                    </label>
                    <label className="block text-sm">
                      <span className="font-medium">Province</span>
                      <select required autoComplete="address-level1" value={deliveryAddress.province} onChange={(event) => { setDeliveryAddress({ ...deliveryAddress, province: event.target.value }); setDelivery(null); }} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2">
                        <option value="">Select province</option>
                        {PROVINCES.map((province) => <option key={province} value={province}>{province}</option>)}
                      </select>
                    </label>
                    <label className="block text-sm">
                      <span className="font-medium">Postal code</span>
                      <input required autoComplete="postal-code" value={deliveryAddress.postalCode} onChange={(event) => { setDeliveryAddress({ ...deliveryAddress, postalCode: event.target.value }); setDelivery(null); }} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2" />
                    </label>
                  </div>
                  <Button type="submit" disabled={quoteBusy || !hasSize} variant="outline">
                    {quoteBusy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                    {quoteBusy ? "Getting price…" : delivery ? "Refresh courier price" : "Get courier price"}
                  </Button>
                </form>
              </section>

              <div className="rounded-2xl border border-border bg-card p-4 text-sm">
                <div className="flex justify-between"><span>Items</span><span>{formatRands(product.price_cents * quantity)}</span></div>
                <div className="flex justify-between">
                  <span>{delivery?.serviceName ?? "Delivery (The Courier Guy)"}</span>
                  <span>{delivery ? formatRands(delivery.deliveryCents) : "Not available"}</span>
                </div>
                {!delivery && hasSize ? <p className="mt-1 text-xs text-muted-foreground">Enter your delivery address and request a live price.</p> : null}
              </div>

              <Button onClick={buyNow} disabled={busy || product.stock < 1 || !delivery} size="lg">
                {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                {product.stock < 1
                  ? "Sold out"
                  : !hasSize
                    ? "Delivery size missing"
                    : !delivery
                      ? "Get delivery price first"
                      : `Pay ${formatRands(product.price_cents * quantity + delivery.deliveryCents)}`}
              </Button>

              {split ? (
                <div className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">
                  <p className="flex items-center gap-2 font-medium text-foreground">
                    <ShieldCheck className="h-4 w-4 text-primary" /> Protected payment
                  </p>
                  <ul className="mt-2 space-y-1">
                    <li>
                      Marketplace commission ({Math.round(COMMISSION_RATE * 100)}%):{" "}
                      {formatRands(split.commissionCents)}
                    </li>
                    <li>
                      Seller share held in escrow: {formatRands(split.payoutCents)}, released{" "}
                      {ESCROW_DAYS} days after payment
                    </li>
                  </ul>
                </div>
              ) : null}
            </div>
          </div>
        )}
        {product ? <ProductReviews productId={product.id} /> : null}
      </main>
    </div>
  );
}
