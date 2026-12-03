"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  MessageCircle,
  Minus,
  Plus,
  ShieldCheck,
  Star,
  Truck,
  X,
} from "lucide-react";
import { formatPrice, type LandingPageDetail, type PageSection } from "@/lib/api";
import { resolveTheme } from "@/lib/theme";
import { CollectionCatalogSection, type CatalogItem } from "@/components/collection-catalog-section";
import { StoreFooterBar } from "@/components/store-footer-bar";
import type { OnSelectCheckout } from "@/components/public-page-shell";

interface StorefrontRendererProps {
  page: LandingPageDetail;
  previewMode?: boolean;
  onSelectCheckout?: OnSelectCheckout;
}

interface RichReviewItem {
  author_name: string;
  rating: number;
  comment: string;
  country?: string;
  sku_info?: string;
  eval_date?: string;
  images?: string[];
}

export function StorefrontRenderer({
  page,
  previewMode = false,
  onSelectCheckout,
}: StorefrontRendererProps) {
  const theme = resolveTheme(page.theme_config);
  const isBoutique = theme.layoutVariant === "boutique";
  const isShowcase = theme.layoutVariant === "showcase";
  const cardRadius = isBoutique ? "rounded-3xl" : "rounded-2xl";
  const btnRadius = isBoutique ? "rounded-full" : "rounded-xl";
  const variants = page.product.variants_json?.length
    ? page.product.variants_json
    : ["Edición Estándar"];
  const [selectedVariant, setSelectedVariant] = useState<string>(String(variants[0]));
  const [quantity, setQuantity] = useState<number>(1);
  const [activeImageIdx, setActiveImageIdx] = useState<number>(0);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [showAllGallery, setShowAllGallery] = useState<boolean>(false);
  const [showAllReviews, setShowAllReviews] = useState<boolean>(false);
  const [onlyPhotoReviews, setOnlyPhotoReviews] = useState<boolean>(false);
  const [starFilter, setStarFilter] = useState<number | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const bundlesEnabled = page.theme_config?.bundles_enabled !== false;
  const bundles: Array<{ qty: number; discount_pct: number; label: string; tag?: string }> =
    Array.isArray(page.theme_config?.bundles) && page.theme_config.bundles.length > 0
      ? page.theme_config.bundles
      : [
          { qty: 1, discount_pct: 0, label: "1 unidad" },
          { qty: 2, discount_pct: 15, label: "Pack x2 unidades", tag: "Más elegido" },
          { qty: 3, discount_pct: 25, label: "Pack x3 · Envío prioritario", tag: "Mejor ahorro" },
        ];

  const activeBundle = bundlesEnabled
    ? [...bundles].reverse().find((b) => quantity >= b.qty) || bundles[0]
    : null;
  const activeBundleDiscount = activeBundle ? activeBundle.discount_pct : 0;
  const effectiveUnitPrice =
    Math.round(page.product.sale_price * (1 - activeBundleDiscount / 100) * 100) / 100;
  const effectiveTotalPrice = Math.round(effectiveUnitPrice * quantity * 100) / 100;

  const waPhoneClean = (page.whatsapp_override || page.store.whatsapp_number || "").replace(
    /[^\d]/g,
    ""
  );
  const quickWaHref = `https://wa.me/${waPhoneClean}?text=${encodeURIComponent(
    `Hola ${page.store.name}, tengo una consulta sobre "${page.title}".`
  )}`;

  const visibleSections: PageSection[] = [...(page.sections || [])]
    .filter((s) => s.is_visible)
    .sort((a, b) => a.position - b.position);

  const isCollection =
    page.theme_config?.page_mode === "collection" ||
    visibleSections.some(
      (s) => s.section_type === "catalog" && Array.isArray(s.content?.items) && s.content.items.length > 0
    );

  const gallerySection = visibleSections.find((s) => s.section_type === "gallery");
  const reviewsSection = page.sections.find((s) => s.section_type === "reviews");
  const reviewImageSet = new Set<string>(
    Array.isArray(reviewsSection?.content?.items)
      ? (reviewsSection.content.items as RichReviewItem[]).flatMap((r) => r.images || [])
      : []
  );
  const rawGalleryImages: string[] =
    (gallerySection?.content?.images?.length ?? 0) > 0
      ? (gallerySection?.content?.images as string[])
      : page.product.assets?.map((a) => a.url) || [];
  const filteredGallery = rawGalleryImages.filter((u) => !reviewImageSet.has(u));
  const allImages: string[] = filteredGallery.length > 0 ? filteredGallery : rawGalleryImages;

  const mpLink =
    page.store.mp_connected ||
    page.mercadopago_payment_link ||
    page.store.mercadopago_default_link;
  const discountPct =
    page.product.compare_at_price && page.product.compare_at_price > page.product.sale_price
      ? Math.round(
          ((page.product.compare_at_price - page.product.sale_price) /
            page.product.compare_at_price) *
            100
        )
      : null;

  const triggerCta = (channel: "whatsapp" | "mercadopago") => {
    if (onSelectCheckout) {
      onSelectCheckout(
        channel,
        selectedVariant,
        quantity,
        bundlesEnabled && activeBundleDiscount > 0,
        effectiveTotalPrice
      );
    }
  };

  const handleSelectVariant = (variantValue: string, variantIdx: number) => {
    setSelectedVariant(variantValue);
    const mappedUrl = page.theme_config?.variant_images?.[variantValue];
    if (mappedUrl) {
      const foundIdx = allImages.findIndex((u) => u === mappedUrl);
      if (foundIdx >= 0) {
        setActiveImageIdx(foundIdx);
        return;
      }
    }
    if (allImages.length > 1) {
      setActiveImageIdx(variantIdx % allImages.length);
    }
  };

  return (
    <div
      className="min-h-full w-full overflow-x-hidden text-zinc-950 font-sans selection:bg-zinc-900 selection:text-white"
      style={{ backgroundColor: isBoutique ? theme.surface : "#ffffff" }}
    >
      {/* Top Announcement Bar */}
      {previewMode ? (
        <div
          className="px-4 py-2 text-center font-mono text-[11px] font-medium truncate"
          style={{ backgroundColor: theme.primary, color: theme.primaryFg }}
        >
          Vista previa · {page.status === "published" ? "Publicada" : "Borrador"}
        </div>
      ) : (
        <div
          className="border-b px-4 py-2 text-center text-[11px] font-medium tracking-wide"
          style={
            isShowcase
              ? { backgroundColor: theme.primary, color: theme.primaryFg, borderColor: theme.primary }
              : {
                  backgroundColor: theme.surface,
                  color: theme.badgeText,
                  borderColor: theme.surfaceBorder,
                }
          }
        >
          Compra verificada directamente con <strong>{page.store.name}</strong> · Atención personalizada
        </div>
      )}

      {/* Minimalist Sticky Store Header */}
      <header
        className="sticky top-0 z-20 border-b bg-white/95 backdrop-blur-xl"
        style={{ borderColor: theme.surfaceBorder }}
      >
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-2 px-3 sm:h-15 sm:px-6">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Link
              href={`/landing/${page.store.slug}/${page.slug}${
                previewMode || page.status === "draft" ? "?preview=1" : ""
              }`}
              title="Volver a la presentación"
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-zinc-200 px-2 text-xs font-medium text-zinc-600 transition hover:bg-zinc-50 hover:text-zinc-950 sm:px-2.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Presentación</span>
            </Link>
            <div className="flex min-w-0 items-center gap-2">
              <span className="truncate text-lg font-black tracking-tighter text-zinc-950">
                {page.store.name}
              </span>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <span className="hidden items-center gap-1.5 text-xs text-zinc-500 sm:inline-flex">
              <ShieldCheck className="h-3.5 w-3.5" style={{ color: theme.accent }} />
              Pedido protegido
            </span>
            <button
              type="button"
              onClick={() => triggerCta("whatsapp")}
              className={`${btnRadius} px-3 py-1.5 text-xs font-semibold transition hover:opacity-90 cursor-pointer sm:px-3.5`}
              style={{ backgroundColor: theme.primary, color: theme.primaryFg }}
            >
              Comprar
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1440px] space-y-12 px-4 py-6 sm:space-y-20 sm:px-6 sm:py-14">
        {visibleSections.map((sec, idx) => {
          if (sec.section_type === "catalog" && Array.isArray(sec.content?.items)) {
            return (
              <CollectionCatalogSection
                key={idx}
                title={sec.content?.title || "Catálogo de la colección"}
                subtitle={sec.content?.subtitle}
                items={sec.content.items as CatalogItem[]}
                theme={theme}
                currency={page.product.currency}
                mode="storefront"
                mpAvailable={Boolean(mpLink)}
                onSelectCheckout={onSelectCheckout}
              />
            );
          }

          if (sec.section_type === "hero" && isCollection) {
            return (
              <section
                key={idx}
                className={`${cardRadius} border p-6 sm:p-10`}
                style={{
                  backgroundColor: isShowcase ? theme.primary : "#ffffff",
                  color: isShowcase ? theme.primaryFg : "#09090b",
                  borderColor: isShowcase ? theme.primary : theme.surfaceBorder,
                }}
              >
                <div className="max-w-3xl space-y-4">
                  {sec.content?.badge && (
                    <span
                      className="inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-semibold"
                      style={
                        isShowcase
                          ? {
                              backgroundColor: "rgba(255,255,255,0.14)",
                              borderColor: "rgba(255,255,255,0.28)",
                              color: theme.primaryFg,
                            }
                          : {
                              backgroundColor: theme.badgeBg,
                              color: theme.badgeText,
                              borderColor: theme.surfaceBorder,
                            }
                      }
                    >
                      {sec.content.badge}
                    </span>
                  )}
                  <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                    {sec.content?.headline || page.title}
                  </h1>
                  <p className={`text-sm leading-relaxed sm:text-base ${isShowcase ? "opacity-85" : "text-zinc-500"}`}>
                    {sec.content?.subheadline || page.subtitle}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <a
                      href="#catalogo"
                      className={`inline-flex h-10 items-center justify-center gap-2 ${btnRadius} px-5 text-xs font-semibold transition hover:opacity-90`}
                      style={
                        isShowcase
                          ? { backgroundColor: "#ffffff", color: "#09090b" }
                          : { backgroundColor: theme.primary, color: theme.primaryFg }
                      }
                    >
                      Explorar productos
                    </a>
                    <span className={`font-mono text-xs ${isShowcase ? "opacity-80" : "text-zinc-500"}`}>
                      Desde {formatPrice(page.product.sale_price, page.product.currency)}
                    </span>
                  </div>
                </div>
              </section>
            );
          }

          if (sec.section_type === "hero") {
            return (
              <section key={idx} className="grid gap-7 lg:grid-cols-12 lg:items-start lg:gap-10">
                {/* Left Column: High-Impact Editorial Gallery */}
                <div className="min-w-0 lg:col-span-7 space-y-3">
                  <div
                    className={`group relative aspect-square w-full overflow-hidden ${cardRadius} border bg-white ${
                      isShowcase ? "shadow-xl" : "shadow-2xs"
                    }`}
                    style={{ borderColor: theme.surfaceBorder }}
                  >
                    {allImages[activeImageIdx] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={allImages[activeImageIdx]}
                        alt={page.title}
                        onClick={() => setLightboxUrl(allImages[activeImageIdx])}
                        className="h-full w-full cursor-zoom-in object-cover transition duration-500"
                      />
                    ) : null}

                    {allImages.length > 1 && (
                      <>
                        <button
                          type="button"
                          aria-label="Imagen anterior"
                          onClick={() =>
                            setActiveImageIdx((i) => (i - 1 + allImages.length) % allImages.length)
                          }
                          className="absolute top-1/2 left-2.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-zinc-200/80 bg-white/90 text-zinc-900 shadow-xs backdrop-blur transition sm:left-3 sm:h-9 sm:w-9 sm:opacity-0 sm:group-hover:opacity-100 cursor-pointer"
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          aria-label="Imagen siguiente"
                          onClick={() =>
                            setActiveImageIdx((i) => (i + 1) % allImages.length)
                          }
                          className="absolute top-1/2 right-2.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-zinc-200/80 bg-white/90 text-zinc-900 shadow-xs backdrop-blur transition sm:right-3 sm:h-9 sm:w-9 sm:opacity-0 sm:group-hover:opacity-100 cursor-pointer"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </button>
                        <div className="absolute right-2.5 bottom-2.5 rounded-full bg-zinc-950/75 px-2.5 py-0.5 font-mono text-[10px] font-medium text-white backdrop-blur sm:right-3 sm:bottom-3">
                          {activeImageIdx + 1} / {allImages.length}
                        </div>
                      </>
                    )}
                  </div>

                  {allImages.length > 1 && (
                    <div className="flex w-full gap-2 overflow-x-auto pb-1.5">
                      {allImages.map((img, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setActiveImageIdx(i)}
                          className={`h-14 w-14 shrink-0 overflow-hidden rounded-xl border-2 transition cursor-pointer sm:h-16 sm:w-16 ${
                            activeImageIdx === i ? "opacity-100" : "border-zinc-200 opacity-60 hover:opacity-95"
                          }`}
                          style={
                            activeImageIdx === i ? { borderColor: theme.primary } : undefined
                          }
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={img} alt="" className="h-full w-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Right Column: Sticky Minimalist Buy Box */}
                <div
                  className={`min-w-0 lg:col-span-5 lg:sticky lg:top-24 space-y-5 sm:space-y-6 ${
                    isBoutique || isShowcase
                      ? `${cardRadius} border bg-white p-5 sm:p-6 shadow-xs`
                      : ""
                  }`}
                  style={
                    isBoutique || isShowcase ? { borderColor: theme.surfaceBorder } : undefined
                  }
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {sec.content?.badge && (
                        <span
                          className="inline-flex items-center rounded-full border px-3 py-0.5 text-[11px] font-semibold"
                          style={{
                            backgroundColor: theme.badgeBg,
                            color: theme.badgeText,
                            borderColor: theme.surfaceBorder,
                          }}
                        >
                          {sec.content.badge}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-zinc-600">
                        <Star
                          className="h-3.5 w-3.5"
                          style={{ fill: theme.accent, color: theme.accent }}
                        />
                        {page.product.rating || 4.8}
                        {page.product.review_count > 0 && (
                          <span className="text-zinc-400">
                            ({page.product.review_count.toLocaleString("es-CO")})
                          </span>
                        )}
                      </span>
                    </div>

                    <h1 className="text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl sm:leading-tight">
                      {sec.content?.headline || page.title}
                    </h1>

                    <p className="text-sm leading-relaxed text-zinc-500">
                      {sec.content?.subheadline || page.subtitle}
                    </p>
                  </div>

                  {/* Price Block */}
                  <div className="border-y border-zinc-100 py-4">
                    <div className="flex flex-wrap items-baseline gap-3">
                      <span className="font-mono text-2xl font-bold tracking-tight text-zinc-950 tabular-nums sm:text-3xl">
                        {formatPrice(page.product.sale_price, page.product.currency)}
                      </span>
                      {page.product.compare_at_price &&
                        page.product.compare_at_price > page.product.sale_price && (
                          <>
                            <span className="font-mono text-sm text-zinc-400 line-through tabular-nums">
                              {formatPrice(page.product.compare_at_price, page.product.currency)}
                            </span>
                            {discountPct && (
                              <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-700">
                                Ahorras {discountPct}%
                              </span>
                            )}
                          </>
                        )}
                    </div>
                  </div>

                  {/* Interactive Pill Variant Selector */}
                  <div className="space-y-4">
                    <div>
                      <div className="mb-2 flex items-center justify-between text-xs">
                        <span className="font-medium text-zinc-700">Presentación</span>
                        <span className="text-zinc-400 truncate max-w-[200px]">{selectedVariant}</span>
                      </div>
                      <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto pr-1">
                        {variants.map((v, i) => {
                          const val = String(v);
                          const active = selectedVariant === val;
                          return (
                            <button
                              key={i}
                              type="button"
                              onClick={() => handleSelectVariant(val, i)}
                              className={`${btnRadius} border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                                active
                                  ? "shadow-2xs"
                                  : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400"
                              }`}
                              style={
                                active
                                  ? {
                                      backgroundColor: theme.primary,
                                      borderColor: theme.primary,
                                      color: theme.primaryFg,
                                    }
                                  : undefined
                              }
                            >
                              {val}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Volume Bundles */}
                    {bundlesEnabled && (
                      <div className="space-y-2">
                        <div className="text-xs font-medium text-zinc-700">
                          Combos con descuento por volumen
                        </div>
                        <div className="space-y-2">
                          {bundles.map((b) => {
                            const selected = quantity === b.qty;
                            const bundleTotal =
                              Math.round(
                                page.product.sale_price * (1 - b.discount_pct / 100) * b.qty * 100
                              ) / 100;
                            const regularTotal = page.product.sale_price * b.qty;
                            return (
                              <button
                                key={b.qty}
                                type="button"
                                onClick={() => setQuantity(b.qty)}
                                className="flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition cursor-pointer"
                                style={
                                  selected
                                    ? {
                                        borderColor: theme.primary,
                                        backgroundColor: theme.surface,
                                        boxShadow: `0 0 0 1px ${theme.primary}`,
                                      }
                                    : { borderColor: "#e4e4e7", backgroundColor: "#ffffff" }
                                }
                              >
                                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                                  <span
                                    className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border"
                                    style={
                                      selected
                                        ? {
                                            borderColor: theme.primary,
                                            backgroundColor: theme.primary,
                                            color: theme.primaryFg,
                                          }
                                        : { borderColor: "#d4d4d8" }
                                    }
                                  >
                                    {selected && <Check className="h-2.5 w-2.5" />}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-zinc-950">
                                      <span className="truncate">{b.label}</span>
                                      {b.tag && (
                                        <span className="shrink-0 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                                          {b.tag}
                                        </span>
                                      )}
                                    </div>
                                    {b.discount_pct > 0 && (
                                      <div className="text-[11px] text-zinc-500">
                                        Ahorras {b.discount_pct}% en tu pedido
                                      </div>
                                    )}
                                  </div>
                                </div>
                                <div className="shrink-0 text-right font-mono tabular-nums">
                                  <div className="text-xs font-bold text-zinc-950">
                                    {formatPrice(bundleTotal, page.product.currency)}
                                  </div>
                                  {b.discount_pct > 0 && (
                                    <div className="text-[10px] text-zinc-400 line-through">
                                      {formatPrice(regularTotal, page.product.currency)}
                                    </div>
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Tactile Quantity Stepper */}
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-zinc-700">Cantidad</span>
                      <div className="inline-flex items-center rounded-xl border border-zinc-200 bg-white p-0.5">
                        <button
                          type="button"
                          aria-label="Disminuir cantidad"
                          onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-100 cursor-pointer"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-9 text-center font-mono text-xs font-semibold tabular-nums">
                          {quantity}
                        </span>
                        <button
                          type="button"
                          aria-label="Aumentar cantidad"
                          onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-100 cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Primary Conversion CTAs */}
                  <div className="space-y-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => triggerCta("whatsapp")}
                      className={`flex h-12 w-full items-center justify-center gap-2 ${btnRadius} px-5 text-sm font-semibold shadow-sm transition hover:opacity-90 cursor-pointer`}
                      style={{ backgroundColor: theme.primary, color: theme.primaryFg }}
                    >
                      <MessageCircle className="h-4 w-4" />
                      {sec.content?.cta_primary_text || "Pedir ahora por WhatsApp"}
                    </button>

                    {mpLink && (
                      <button
                        type="button"
                        onClick={() => triggerCta("mercadopago")}
                        className={`flex h-11 w-full items-center justify-center gap-2 ${btnRadius} border border-zinc-200 bg-white px-5 text-xs font-semibold text-zinc-900 transition hover:bg-zinc-50 cursor-pointer`}
                      >
                        <CreditCard className="h-4 w-4 text-sky-600" />
                        {sec.content?.cta_secondary_text || "Pagar con link de Mercado Pago"}
                      </button>
                    )}
                  </div>

                  {/* Highlight Bullets & Shipping */}
                  <div
                    className={`space-y-3 ${cardRadius} border p-4`}
                    style={{
                      backgroundColor: theme.surface,
                      borderColor: theme.surfaceBorder,
                    }}
                  >
                    {Array.isArray(sec.content?.highlight_bullets) && (
                      <ul className="space-y-2 text-xs text-zinc-700">
                        {sec.content.highlight_bullets.map((b: string, bi: number) => (
                          <li key={bi} className="flex items-center gap-2">
                            <Check className="h-3.5 w-3.5 shrink-0" style={{ color: theme.primary }} />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {page.product.shipping_info && (
                      <div
                        className="flex items-center gap-2 border-t pt-3 text-xs text-zinc-600"
                        style={{ borderColor: theme.surfaceBorder }}
                      >
                        <Truck className="h-3.5 w-3.5 shrink-0" style={{ color: theme.primary }} />
                        <span>{page.product.shipping_info}</span>
                      </div>
                    )}
                  </div>
                </div>
              </section>
            );
          }

          if (sec.section_type === "gallery" && allImages.length > 1) {
            const shownGallery = showAllGallery ? allImages : allImages.slice(0, 8);
            return (
              <section key={idx} className="border-t border-zinc-100 pt-16 space-y-6">
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <p className="font-mono text-[11px] text-zinc-400">
                      Detalle visual · {allImages.length} fotografías
                    </p>
                    <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-zinc-950">
                      {sec.content?.title || "Galería completa del producto"}
                    </h2>
                  </div>
                  {allImages.length > 8 && (
                    <button
                      type="button"
                      onClick={() => setShowAllGallery((v) => !v)}
                      className="rounded-xl border border-zinc-200 px-3.5 py-1.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 cursor-pointer"
                    >
                      {showAllGallery
                        ? "Mostrar menos"
                        : `Ver las ${allImages.length} fotos`}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {shownGallery.map((imgUrl, gIdx) => (
                    <button
                      key={gIdx}
                      type="button"
                      onClick={() => setLightboxUrl(imgUrl)}
                      className="group aspect-square overflow-hidden rounded-2xl border border-zinc-200/70 bg-zinc-100 cursor-zoom-in"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={imgUrl}
                        alt={`${page.title} - foto ${gIdx + 1}`}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                    </button>
                  ))}
                </div>
              </section>
            );
          }

          if (sec.section_type === "problem_solution") {
            const featureImg = allImages[1] || allImages[0];
            return (
              <section key={idx} className="pt-8">
                <div className="grid items-center gap-8 rounded-3xl bg-[#F5F5F5] p-6 sm:p-10 lg:grid-cols-12 lg:gap-12">
                  {featureImg && (
                    <div className="min-w-0 lg:col-span-5">
                      <div className="aspect-[4/3] overflow-hidden rounded-2xl bg-white">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={featureImg}
                          alt={page.title}
                          className="h-full w-full object-cover"
                        />
                      </div>
                    </div>
                  )}
                  <div className={`min-w-0 space-y-5 ${featureImg ? "lg:col-span-7" : "lg:col-span-12"}`}>
                    <h2 className="text-2xl font-bold leading-tight tracking-tight text-zinc-950 sm:text-3xl">
                      {sec.content?.title || "Diseñado para superar lo convencional"}
                    </h2>
                    <p className="text-sm leading-relaxed text-zinc-700 sm:text-base">
                      {sec.content?.solution_text}
                    </p>
                    {sec.content?.problem_text && (
                      <div
                        className="border-l-2 pl-4 text-xs leading-relaxed text-zinc-500 sm:text-sm"
                        style={{ borderColor: theme.primary }}
                      >
                        {sec.content.problem_text}
                      </div>
                    )}
                  </div>
                </div>
              </section>
            );
          }

          if (sec.section_type === "benefits") {
            const items = sec.content?.items || [];
            return (
              <section key={idx} className="pt-8 space-y-10">
                <div className="max-w-2xl space-y-2">
                  <h2 className="text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl">
                    {sec.content?.title || "Lo que lo hace diferente"}
                  </h2>
                  {sec.content?.subtitle && (
                    <p className="text-sm text-zinc-500 sm:text-base">{sec.content.subtitle}</p>
                  )}
                </div>

                <div className="grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
                  {items.map(
                    (item: { title: string; description: string }, itemIdx: number) => (
                      <div
                        key={itemIdx}
                        className="min-w-0 border-t border-zinc-200 pt-5 space-y-2"
                      >
                        <h3 className="text-base font-bold tracking-tight text-zinc-950">
                          {item.title}
                        </h3>
                        <p className="text-sm leading-relaxed text-zinc-500">
                          {item.description}
                        </p>
                      </div>
                    )
                  )}
                </div>
              </section>
            );
          }

          if (sec.section_type === "specifications") {
            const rawSpecs: Array<{ label: string; value: string }> =
              sec.content?.items || page.product.specs_json || [];
            const specs = rawSpecs.filter((sp) => {
              const txt = `${sp.label || ""} ${sp.value || ""}`.toLowerCase();
              return !/(aliexpress|temu|shein|mercadolibre|mercado libre|origen catálogo)/.test(txt);
            });
            if (specs.length === 0) return null;
            return (
              <section key={idx} className="border-t border-zinc-200 pt-12">
                <div className="grid gap-8 lg:grid-cols-12">
                  <div className="min-w-0 lg:col-span-4">
                    <h2 className="text-2xl font-bold tracking-tight text-zinc-950">
                      {sec.content?.title || "Especificaciones"}
                    </h2>
                  </div>
                  <div className="min-w-0 lg:col-span-8 divide-y divide-zinc-200 border-t border-zinc-200 lg:border-t-0">
                    {specs.map((sp: { label: string; value: string }, sIdx: number) => (
                      <div
                        key={sIdx}
                        className="grid grid-cols-1 gap-1 py-4 text-sm sm:grid-cols-3 sm:gap-4"
                      >
                        <span className="text-zinc-500">{sp.label}</span>
                        <span className="font-semibold text-zinc-950 sm:col-span-2">{sp.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            );
          }

          if (sec.section_type === "reviews") {
            const sellerAdded: RichReviewItem[] = (page.product.reviews || [])
              .filter((r) => r.is_permitted && r.source_type === "seller_verified")
              .map((r) => ({
                author_name: r.author_name,
                rating: r.rating,
                comment: r.comment,
              }));

            const sectionItems: RichReviewItem[] = Array.isArray(sec.content?.items)
              ? sec.content.items
              : (page.product.reviews || [])
                  .filter((r) => r.is_permitted)
                  .map((r) => ({
                    author_name: r.author_name,
                    rating: r.rating,
                    comment: r.comment,
                  }));

            const allReviews: RichReviewItem[] = [...sellerAdded, ...sectionItems];
            const photoReviewsCount = allReviews.filter(
              (r) => r.images && r.images.length > 0
            ).length;
            const filteredReviews = allReviews.filter((r) => {
              if (onlyPhotoReviews && !(r.images && r.images.length > 0)) return false;
              if (starFilter !== null && Math.round(r.rating || 5) !== starFilter) return false;
              return true;
            });
            const displayedReviews = showAllReviews
              ? filteredReviews
              : filteredReviews.slice(0, 9);

            return (
              <section key={idx} className="border-t border-zinc-100 pt-16 space-y-8">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="font-mono text-[11px] text-zinc-400">
                      Opiniones verificadas
                    </p>
                    <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-zinc-950">
                      {sec.content?.title || "Comentarios de compradores"}
                    </h2>
                    {sec.content?.disclaimer && (
                      <p className="mt-1 text-xs text-zinc-400">{sec.content.disclaimer}</p>
                    )}
                  </div>
                  <div className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-zinc-50 px-4 py-1.5 text-xs font-bold text-zinc-950">
                    <Star className="h-3.5 w-3.5 fill-zinc-950 text-zinc-950" />
                    <span>{sec.content?.average_rating || page.product.rating || 4.8} / 5.0</span>
                    {(sec.content?.total_reviews || page.product.review_count) > 0 && (
                      <span className="font-normal text-zinc-500">
                        ·{" "}
                        {Number(
                          sec.content?.total_reviews || page.product.review_count
                        ).toLocaleString("es-CO")}{" "}
                        calificaciones
                      </span>
                    )}
                  </div>
                </div>

                {/* Star Distribution & Photo Filter Bar */}
                {allReviews.length > 0 && (
                  <div className="grid gap-4 rounded-2xl border border-zinc-200/80 bg-zinc-50/50 p-4 sm:p-5 md:grid-cols-12 md:items-center">
                    <div className="min-w-0 space-y-1.5 md:col-span-7">
                      {[5, 4, 3, 2, 1].map((starNum) => {
                        const count = allReviews.filter(
                          (r) => Math.round(r.rating || 5) === starNum
                        ).length;
                        const pct = Math.round((count / allReviews.length) * 100);
                        const isSelected = starFilter === starNum;
                        return (
                          <button
                            key={starNum}
                            type="button"
                            onClick={() =>
                              setStarFilter((cur) => (cur === starNum ? null : starNum))
                            }
                            className="flex w-full items-center gap-3 rounded-lg px-2 py-0.5 text-xs transition cursor-pointer"
                            style={
                              isSelected
                                ? { backgroundColor: theme.primary, color: theme.primaryFg }
                                : undefined
                            }
                          >
                            <span className="w-8 font-mono font-semibold">{starNum}★</span>
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-200/80">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${pct}%`,
                                  backgroundColor: isSelected ? theme.primaryFg : theme.primary,
                                }}
                              />
                            </div>
                            <span className="w-10 text-right font-mono text-[11px] opacity-75">
                              {count}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 md:col-span-5 md:justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setOnlyPhotoReviews(false);
                          setStarFilter(null);
                        }}
                        className="rounded-xl border px-3 py-1.5 text-xs font-medium transition cursor-pointer"
                        style={
                          !onlyPhotoReviews && starFilter === null
                            ? {
                                backgroundColor: theme.primary,
                                borderColor: theme.primary,
                                color: theme.primaryFg,
                              }
                            : { borderColor: "#e4e4e7", backgroundColor: "#ffffff", color: "#3f3f46" }
                        }
                      >
                        Todas ({allReviews.length})
                      </button>
                      {photoReviewsCount > 0 && (
                        <button
                          type="button"
                          onClick={() => setOnlyPhotoReviews((v) => !v)}
                          className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition cursor-pointer"
                          style={
                            onlyPhotoReviews
                              ? {
                                  backgroundColor: theme.primary,
                                  borderColor: theme.primary,
                                  color: theme.primaryFg,
                                }
                              : { borderColor: "#e4e4e7", backgroundColor: "#ffffff", color: "#3f3f46" }
                          }
                        >
                          <Camera className="h-3.5 w-3.5" />
                          Solo con fotos ({photoReviewsCount})
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {displayedReviews.map((rev, rIdx) => (
                    <div
                      key={rIdx}
                      className="flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl border border-zinc-200/80 bg-white p-4 sm:p-5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-0.5 text-zinc-950">
                            {Array.from({ length: Math.round(rev.rating || 5) }).map((_, i) => (
                              <Star key={i} className="h-3 w-3 fill-zinc-950" />
                            ))}
                          </div>
                          {rev.eval_date && (
                            <span className="shrink-0 font-mono text-[10px] text-zinc-400">
                              {rev.eval_date}
                            </span>
                          )}
                        </div>

                        {rev.sku_info && (
                          <div className="mt-2 truncate font-mono text-[10px] text-zinc-400">
                            {rev.sku_info}
                          </div>
                        )}

                        <p className="mt-3 text-sm leading-relaxed text-zinc-600 break-words [overflow-wrap:anywhere]">
                          &ldquo;{rev.comment}&rdquo;
                        </p>

                        {rev.images && rev.images.length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {rev.images.slice(0, 4).map((rImg, ri) => (
                              <button
                                key={ri}
                                type="button"
                                onClick={() => setLightboxUrl(rImg)}
                                className="h-14 w-14 overflow-hidden rounded-lg border border-zinc-200 bg-zinc-100 cursor-zoom-in"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={rImg}
                                  alt="Foto real del comprador"
                                  className="h-full w-full object-cover transition hover:scale-105"
                                />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="mt-4 flex items-center justify-between gap-2 border-t border-zinc-100 pt-3 text-xs">
                        <span className="min-w-0 truncate font-semibold text-zinc-900">
                          {rev.author_name}
                        </span>
                        <span className="shrink-0 text-[10px] text-emerald-600 font-medium">
                          Compra verificada
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {filteredReviews.length > 9 && (
                  <div className="text-center">
                    <button
                      type="button"
                      onClick={() => setShowAllReviews((v) => !v)}
                      className="inline-flex h-10 items-center gap-2 rounded-xl border border-zinc-200 bg-white px-5 text-xs font-semibold text-zinc-900 transition hover:bg-zinc-50 cursor-pointer"
                    >
                      {showAllReviews
                        ? "Mostrar resumen compacto"
                        : `Ver las ${filteredReviews.length} reseñas`}
                    </button>
                  </div>
                )}
              </section>
            );
          }

          if (sec.section_type === "faq") {
            const faqs = sec.content?.items || [];
            return (
              <section key={idx} className="border-t border-zinc-100 pt-10 sm:pt-16">
                <div className="grid gap-6 lg:grid-cols-12 lg:gap-8">
                  <div className="min-w-0 lg:col-span-4">
                    <p className="font-mono text-[11px] text-zinc-400">
                      Soporte
                    </p>
                    <h2 className="mt-1.5 text-xl font-bold tracking-tight text-zinc-950 sm:text-2xl">
                      {sec.content?.title || "Preguntas frecuentes"}
                    </h2>
                    <p className="mt-2 text-sm text-zinc-500">
                      ¿Tienes otra consulta? Escríbenos directamente por WhatsApp.
                    </p>
                  </div>

                  <div className="min-w-0 lg:col-span-8 divide-y divide-zinc-200/70 rounded-2xl border border-zinc-200/80 bg-white">
                    {faqs.map((f: { question: string; answer: string }, fIdx: number) => {
                      const isOpen = openFaqIdx === fIdx;
                      return (
                        <div key={fIdx} className="px-6 py-4">
                          <button
                            type="button"
                            onClick={() => setOpenFaqIdx(isOpen ? null : fIdx)}
                            className="flex w-full items-center justify-between gap-4 text-left text-sm font-semibold text-zinc-950 cursor-pointer"
                          >
                            <span>{f.question}</span>
                            <ChevronDown
                              className={`h-4 w-4 shrink-0 text-zinc-400 transition ${
                                isOpen ? "rotate-180 text-zinc-950" : ""
                              }`}
                            />
                          </button>
                          {isOpen && (
                            <p className="mt-2.5 text-sm leading-relaxed text-zinc-500">
                              {f.answer}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>
            );
          }

          if (sec.section_type === "cta_pricing") {
            return (
              <section
                key={idx}
                className="rounded-3xl px-6 py-12 text-center sm:px-12"
                style={{ backgroundColor: theme.primary, color: theme.primaryFg }}
              >
                <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                  {sec.content?.title || "Reserva tu pedido en menos de un minuto"}
                </h2>
                <p className="mx-auto mt-2.5 max-w-lg text-sm opacity-80">
                  {sec.content?.subtitle}
                </p>
                <div className="mt-7 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                  <button
                    type="button"
                    onClick={() => triggerCta("whatsapp")}
                    className={`inline-flex h-11 w-full items-center justify-center gap-2 ${btnRadius} bg-white px-5 text-xs font-bold text-zinc-950 transition hover:bg-zinc-100 cursor-pointer sm:w-auto sm:px-6`}
                  >
                    <MessageCircle className="h-4 w-4 text-emerald-600" />
                    Pedir por WhatsApp ·{" "}
                    {formatPrice(effectiveTotalPrice, page.product.currency)}
                  </button>
                  {mpLink && (
                    <button
                      type="button"
                      onClick={() => triggerCta("mercadopago")}
                      className={`inline-flex h-11 w-full items-center justify-center gap-2 ${btnRadius} border border-current/25 bg-white/10 px-5 text-xs font-semibold transition hover:bg-white/15 cursor-pointer sm:w-auto sm:px-6`}
                    >
                      <CreditCard className="h-4 w-4" />
                      Pagar con Mercado Pago
                    </button>
                  )}
                </div>
              </section>
            );
          }

          return null;
        })}
      </div>

      {/* Fullscreen Image Lightbox */}
      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/85 p-4 backdrop-blur-xs cursor-zoom-out"
        >
          <button
            type="button"
            aria-label="Cerrar imagen"
            onClick={() => setLightboxUrl(null)}
            className="absolute top-4 right-4 rounded-full bg-white/15 p-2 text-white hover:bg-white/25 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightboxUrl}
            alt="Vista ampliada"
            className="max-h-[88vh] max-w-[92vw] rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}

      {/* Floating Quick-Question WhatsApp Button */}
      {!previewMode && waPhoneClean && (
        <a
          href={quickWaHref}
          target="_blank"
          rel="noreferrer"
          className="fixed right-5 bottom-5 z-40 inline-flex items-center gap-2 rounded-full border border-white/20 px-4 py-2.5 text-xs font-semibold shadow-lg transition hover:opacity-90"
          style={{ backgroundColor: theme.primary, color: theme.primaryFg }}
        >
          <MessageCircle className="h-4 w-4" />
          <span>¿Dudas? Escríbenos</span>
        </a>
      )}

      {/* Monumental Store Footer */}
      <footer className="mt-10 border-t border-zinc-200 bg-white">
        <div className="mx-auto max-w-[1440px] px-4 py-12 text-center sm:px-6 space-y-4">
          <div className="text-3xl font-black tracking-tighter text-zinc-950 sm:text-5xl">
            {page.store.name}
          </div>
          <p className="text-xs text-zinc-500">
            Compra directa con <strong className="text-zinc-800">{page.store.name}</strong> · Envío coordinado y atención personalizada
          </p>
        </div>
        <StoreFooterBar
          storeName={page.store.name}
          currency={page.product.currency}
        />
      </footer>
    </div>
  );
}
