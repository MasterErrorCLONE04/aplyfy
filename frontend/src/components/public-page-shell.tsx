"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Check, CreditCard, ExternalLink, Loader2, MessageCircle, PackageSearch, X } from "lucide-react";
import { toast } from "sonner";
import { apiFetch, formatPrice, type LandingPageDetail, type OrderItem } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export type CheckoutChannel = "whatsapp" | "mercadopago";
export type OnSelectCheckout = (
  channel: CheckoutChannel,
  variant: string,
  qty: number,
  applyBundleDiscount?: boolean,
  customTotal?: number
) => void;

interface CheckoutResult {
  order: OrderItem;
  whatsapp_url?: string | null;
  mercadopago_url?: string | null;
}

interface PublicPageShellProps {
  storeSlug: string;
  productSlug: string;
  isPreview: boolean;
  children: (page: LandingPageDetail, onSelectCheckout: OnSelectCheckout) => React.ReactNode;
}

/**
 * Loads a public product page, tracks analytics events and owns the checkout modal.
 * Shared by the storefront (/tienda) and the long-form sales landing (/landing).
 */
export function PublicPageShell({
  storeSlug,
  productSlug,
  isPreview,
  children,
}: PublicPageShellProps) {
  const [page, setPage] = useState<LandingPageDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFoundErr, setNotFoundErr] = useState<string | null>(null);
  const [animateBuild, setAnimateBuild] = useState(false);

  useEffect(() => {
    if (!isPreview || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("animateBuild") === "1") {
      setAnimateBuild(true);
    }
  }, [isPreview]);

  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [channel, setChannel] = useState<CheckoutChannel>("whatsapp");
  const [variant, setVariant] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [applyBundle, setApplyBundle] = useState(false);
  const [overrideTotal, setOverrideTotal] = useState<number | null>(null);

  const [buyerName, setBuyerName] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");
  const [buyerEmail, setBuyerEmail] = useState("");
  const [shippingCity, setShippingCity] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [shippingNotes, setShippingNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [completedCheckout, setCompletedCheckout] = useState<CheckoutResult | null>(null);

  const basePath = `/public/tienda/${storeSlug}/${productSlug}`;

  useEffect(() => {
    if (!isPreview || typeof window === "undefined") return;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type === "APLYFY_LIVE_PREVIEW" && event.data.page) {
        setPage(event.data.page as LandingPageDetail);
        setLoading(false);
        setNotFoundErr(null);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [isPreview]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const data = await apiFetch<LandingPageDetail>(
          `${basePath}${isPreview ? "?preview=true" : ""}`,
          {},
          false
        );
        if (cancelled) return;
        setPage(data);

        if (!isPreview) {
          void apiFetch(
            `${basePath}/events`,
            {
              method: "POST",
              body: JSON.stringify({
                event_type: "page_view",
                referrer: typeof document !== "undefined" ? document.referrer : "",
              }),
            },
            false
          ).catch(() => {});
        }
      } catch (err) {
        if (!cancelled) {
          setNotFoundErr(err instanceof Error ? err.message : "Página no disponible");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [basePath, isPreview]);

  const handleOpenCheckout: OnSelectCheckout = (
    nextChannel,
    selectedVariant,
    qty,
    bundleFlag = false,
    customTotal
  ) => {
    setChannel(nextChannel);
    setVariant(selectedVariant);
    setQuantity(qty);
    setApplyBundle(bundleFlag);
    setOverrideTotal(typeof customTotal === "number" ? customTotal : null);
    setCompletedCheckout(null);
    setCheckoutOpen(true);

    if (!isPreview) {
      void apiFetch(
        `${basePath}/events`,
        {
          method: "POST",
          body: JSON.stringify({
            event_type:
              nextChannel === "whatsapp" ? "cta_whatsapp_click" : "cta_mercadopago_click",
          }),
        },
        false
      ).catch(() => {});
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch<CheckoutResult>(
        `${basePath}/checkout${isPreview ? "?preview=true" : ""}`,
        {
          method: "POST",
          body: JSON.stringify({
            buyer_name: buyerName,
            buyer_phone: buyerPhone,
            buyer_email: buyerEmail || undefined,
            shipping_city: shippingCity || undefined,
            shipping_address: shippingAddress || undefined,
            shipping_notes: shippingNotes || undefined,
            variant_selected: variant,
            quantity,
            checkout_channel: channel,
            apply_bundle_discount: applyBundle,
          }),
        },
        false
      );
      setCompletedCheckout(res);
      toast.success(`Orden ${res.order.order_number} confirmada`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo registrar el pedido");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <Loader2 className="h-6 w-6 animate-spin text-zinc-900" />
      </div>
    );
  }

  if (notFoundErr || !page) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAFAFA] px-4 text-center">
        <h1 className="text-xl font-bold text-zinc-950">Página no disponible</h1>
        <p className="mt-2 max-w-md text-xs text-zinc-500">
          {notFoundErr || "Esta tienda aún se encuentra en modo borrador."}
        </p>
      </div>
    );
  }

  const displayTotalAmount =
    overrideTotal !== null ? overrideTotal : page.product.sale_price * quantity;
  const formattedTotal = formatPrice(displayTotalAmount, page.product.currency);

  return (
    <div className={animateBuild ? "aplyfy-live-assemble" : undefined}>
      {children(page, handleOpenCheckout)}

      {checkoutOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-zinc-950/50 p-3 backdrop-blur-xs sm:p-4">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-zinc-200 bg-white shadow-2xl">
            <div className="flex items-start justify-between border-b border-zinc-100 px-6 py-4">
              <div>
                <h3 className="text-sm font-bold text-zinc-950">
                  {completedCheckout ? "Pedido registrado" : "Datos de envío y contacto"}
                </h3>
                <p className="mt-0.5 text-xs text-zinc-500">
                  {quantity}× {variant} ·{" "}
                  <strong className="text-zinc-900">{formattedTotal}</strong>
                </p>
              </div>
              <button
                type="button"
                aria-label="Cerrar"
                onClick={() => setCheckoutOpen(false)}
                className="rounded-lg p-1 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {completedCheckout ? (
              <div className="space-y-5 p-6 text-center">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-zinc-950 text-white">
                  <Check className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-mono text-[10px] text-zinc-400">
                    Código de seguimiento
                  </div>
                  <div className="mt-1 font-mono text-2xl font-bold text-zinc-950">
                    {completedCheckout.order.order_number}
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-zinc-500">
                    Tu solicitud fue recibida por <strong>{page.store.name}</strong>. Finaliza en un
                    clic:
                  </p>
                </div>

                <div className="space-y-2.5">
                  {completedCheckout.mercadopago_url && (
                    <a
                      href={completedCheckout.mercadopago_url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white px-5 text-xs font-semibold text-zinc-950 transition hover:bg-zinc-50"
                    >
                      <CreditCard className="h-4 w-4 text-sky-600" />
                      Continuar al pago en Mercado Pago
                      <ExternalLink className="h-3.5 w-3.5 text-zinc-400" />
                    </a>
                  )}
                  {completedCheckout.whatsapp_url && (
                    <a
                      href={completedCheckout.whatsapp_url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-zinc-950 px-5 text-xs font-semibold text-white transition hover:bg-zinc-800"
                    >
                      <MessageCircle className="h-4 w-4 text-emerald-400" />
                      Confirmar por WhatsApp con el vendedor
                      <ExternalLink className="h-3.5 w-3.5 text-zinc-400" />
                    </a>
                  )}
                  <Link
                    href={`/pedido/${completedCheckout.order.order_number}`}
                    className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100"
                  >
                    <PackageSearch className="h-4 w-4 text-zinc-500" />
                    Ver página de seguimiento de mi pedido
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmitOrder} className="space-y-3.5 p-6">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-xs text-zinc-600">Nombre completo *</Label>
                    <Input
                      required
                      className="h-9 rounded-xl border-zinc-200 text-xs"
                      placeholder="Ana Martínez"
                      value={buyerName}
                      onChange={(e) => setBuyerName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-zinc-600">WhatsApp *</Label>
                    <Input
                      required
                      className="h-9 rounded-xl border-zinc-200 text-xs"
                      placeholder="+57 300 123 4567"
                      value={buyerPhone}
                      onChange={(e) => setBuyerPhone(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-xs text-zinc-600">Ciudad</Label>
                    <Input
                      className="h-9 rounded-xl border-zinc-200 text-xs"
                      placeholder="Bogotá / CDMX"
                      value={shippingCity}
                      onChange={(e) => setShippingCity(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-zinc-600">Correo (opcional)</Label>
                    <Input
                      type="email"
                      className="h-9 rounded-xl border-zinc-200 text-xs"
                      placeholder="ana@correo.com"
                      value={buyerEmail}
                      onChange={(e) => setBuyerEmail(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs text-zinc-600">Dirección de entrega</Label>
                  <Input
                    className="h-9 rounded-xl border-zinc-200 text-xs"
                    placeholder="Calle, número, apartamento o barrio"
                    value={shippingAddress}
                    onChange={(e) => setShippingAddress(e.target.value)}
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs text-zinc-600">Indicaciones opcionales</Label>
                  <Textarea
                    rows={2}
                    className="rounded-xl border-zinc-200 text-xs"
                    placeholder="Referencias de entrega..."
                    value={shippingNotes}
                    onChange={(e) => setShippingNotes(e.target.value)}
                  />
                </div>

                <Button
                  type="submit"
                  disabled={submitting}
                  className="mt-1 h-11 w-full rounded-xl bg-zinc-950 text-xs font-semibold text-white hover:bg-zinc-800"
                >
                  {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  {channel === "mercadopago"
                    ? `Confirmar orden e ir a Mercado Pago (${formattedTotal})`
                    : `Confirmar orden y abrir WhatsApp (${formattedTotal})`}
                </Button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
