"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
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
  ShoppingBag,
  Sparkles,
  Star,
  Truck,
  X,
} from "lucide-react";
import { formatPrice, type LandingPageDetail, type PageSection } from "@/lib/api";
import { resolveTheme } from "@/lib/theme";
import { CollectionCatalogSection, type CatalogItem } from "@/components/collection-catalog-section";
import { StoreFooterBar } from "@/components/store-footer-bar";
import { FlagshipTechRenderer } from "@/components/flagship-tech-renderer";
import { ShowroomRenderer } from "@/components/showroom-renderer";

interface ProductLandingRendererProps {
  page: LandingPageDetail;
  previewMode?: boolean;
  onNavigateToStore?: () => void;
}

interface RichReview {
  author_name: string;
  rating: number;
  comment: string;
  country?: string;
  sku_info?: string;
  eval_date?: string;
  images?: string[];
}

function Stars({ value, size = "h-3.5 w-3.5" }: { value: number; size?: string }) {
  const full = Math.round(value || 0);
  return (
    <div className="flex items-center gap-0.5">
      {Array.from({ length: 5 }).map((_, i) => (
        <Star
          key={i}
          className={`${size} ${
            i < full ? "fill-zinc-950 text-zinc-950" : "fill-zinc-200 text-zinc-200"
          }`}
        />
      ))}
    </div>
  );
}

export function ProductLandingRenderer(props: ProductLandingRendererProps) {
  const isCollection = props.page.theme_config?.page_mode === "collection";
  const archetype = String(props.page.theme_config?.design_archetype || "");
  if (!isCollection) {
    if (archetype === "flagship_tech") {
      return (
        <FlagshipTechRenderer
          page={props.page}
          previewMode={props.previewMode}
          onNavigateToStore={props.onNavigateToStore}
        />
      );
    }
    if (archetype === "showroom_ticket") {
      return <ShowroomRenderer page={props.page} previewMode={props.previewMode} />;
    }
  }
  return <DefaultProductLandingRenderer {...props} />;
}

function DefaultProductLandingRenderer({
  page,
  previewMode = false,
  onNavigateToStore,
}: ProductLandingRendererProps) {
  const theme = resolveTheme(page.theme_config);
  const isBoutique = theme.layoutVariant === "boutique";
  const product = page.product;
  const storeProductHref = `/tienda/${page.store.slug}/${page.slug}${
    previewMode || page.status === "draft" ? "?preview=1" : ""
  }`;

  const findVisible = (type: string): PageSection | undefined =>
    page.sections.find((s) => s.section_type === type && s.is_visible);

  const heroContent = page.sections.find((s) => s.section_type === "hero")?.content || {};
  const catalogSec = findVisible("catalog");
  const problemSec = findVisible("problem_solution");
  const benefitsSec = findVisible("benefits");
  const specsSec = findVisible("specifications");
  const reviewsSec = findVisible("reviews");
  const faqSec = findVisible("faq");
  const gallerySec = page.sections.find((s) => s.section_type === "gallery");

  // Product gallery only (review photos stay strictly in reviews)
  const productImages: string[] = useMemo(() => {
    const revSet = new Set<string>(
      Array.isArray(reviewsSec?.content?.items)
        ? (reviewsSec.content.items as RichReview[]).flatMap((r) => r.images || [])
        : []
    );
    const fromGallery = (gallerySec?.content?.images as string[] | undefined) || [];
    const base = fromGallery.length > 0 ? fromGallery : product.assets.map((a) => a.url);
    const cleaned = base.filter((u) => !revSet.has(u));
    return cleaned.length > 0 ? cleaned : base;
  }, [gallerySec, product.assets, reviewsSec]);

  const img = (i: number): string | undefined =>
    productImages.length > 0 ? productImages[i % productImages.length] : undefined;

  const reviews: RichReview[] = useMemo(() => {
    const sellerVerified: RichReview[] = product.reviews
      .filter((r) => r.is_permitted && r.source_type === "seller_verified")
      .map((r) => ({ author_name: r.author_name, rating: r.rating, comment: r.comment }));
    const fromSection: RichReview[] = Array.isArray(reviewsSec?.content?.items)
      ? (reviewsSec.content.items as RichReview[])
      : product.reviews
          .filter((r) => r.is_permitted && r.source_type !== "seller_verified")
          .map((r) => ({ author_name: r.author_name, rating: r.rating, comment: r.comment }));
    return [...sellerVerified, ...fromSection];
  }, [product.reviews, reviewsSec]);

  const customerPhotos: string[] = useMemo(
    () => Array.from(new Set(reviews.flatMap((r) => r.images || []))),
    [reviews]
  );

  const avgRating = Number(reviewsSec?.content?.average_rating || product.rating || 4.8);
  const totalReviews = Number(reviewsSec?.content?.total_reviews || product.review_count || 0);
  const positiveRate: number | null = reviewsSec?.content?.positive_rate ?? null;

  const announcements = [
    product.shipping_info || "Envío coordinado a todo el país · Atención directa",
    `Pago protegido con WhatsApp y Mercado Pago en ${page.store.name}`,
    "Descuentos por volumen disponibles al elegir 2 o más unidades",
  ];
  const [announceIdx, setAnnounceIdx] = useState(0);
  const [galleryTab, setGalleryTab] = useState<"destacados" | "angulos">("destacados");
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [showAllReviews, setShowAllReviews] = useState(false);
  const [onlyPhotoReviews, setOnlyPhotoReviews] = useState(false);
  const [starFilter, setStarFilter] = useState<number | null>(null);
  const [showStickyBar, setShowStickyBar] = useState(false);

  const waPhoneClean = (page.whatsapp_override || page.store.whatsapp_number || "").replace(
    /[^\d]/g,
    ""
  );
  const quickWaHref = `https://wa.me/${waPhoneClean}?text=${encodeURIComponent(
    `Hola ${page.store.name}, tengo una pregunta sobre "${page.title}".`
  )}`;

  useEffect(() => {
    if (previewMode) return;
    const onScroll = () => setShowStickyBar(window.scrollY > 680);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [previewMode]);

  const price = product.sale_price;
  const comparePrice =
    product.compare_at_price && product.compare_at_price > price ? product.compare_at_price : null;
  const discountPct = comparePrice ? Math.round(((comparePrice - price) / comparePrice) * 100) : 0;

  const headline: string = heroContent.headline || page.title;
  const subheadline: string = heroContent.subheadline || page.subtitle || "";
  const benefits: Array<{ title: string; description: string }> =
    benefitsSec?.content?.items || [];
  const rawSpecs: Array<{ label: string; value: string }> =
    specsSec?.content?.items || product.specs_json || [];
  const specs = rawSpecs.filter((sp) => {
    const txt = `${sp.label || ""} ${sp.value || ""}`.toLowerCase();
    return !/(aliexpress|temu|shein|mercadolibre|mercado libre|origen catálogo)/.test(txt);
  });
  const faqs: Array<{ question: string; answer: string }> = faqSec?.content?.items || [];
  const photoReviewsCount = reviews.filter((r) => r.images && r.images.length > 0).length;
  const filteredReviews = reviews.filter((r) => {
    if (onlyPhotoReviews && !(r.images && r.images.length > 0)) return false;
    if (starFilter !== null && Math.round(r.rating || 5) !== starFilter) return false;
    return true;
  });
  const displayedReviews = showAllReviews ? filteredReviews : filteredReviews.slice(0, 6);

  const StoreActionLink = ({
    children,
    className,
    style,
  }: {
    children: React.ReactNode;
    className: string;
    style?: React.CSSProperties;
  }) => {
    if (onNavigateToStore) {
      return (
        <button type="button" onClick={onNavigateToStore} className={className} style={style}>
          {children}
        </button>
      );
    }
    return (
      <Link href={storeProductHref} className={className} style={style}>
        {children}
      </Link>
    );
  };

  // 3 editorial visual story cards (Waterdrop "Water · Drop · Enjoy" rhythm)
  const storyCards = [
    {
      label: benefits[0]?.title || "Diseño pensado para durar",
      image: img(1) || img(0),
    },
    {
      label: benefits[1]?.title || "Detalles de alta precisión",
      image: img(2) || img(0),
    },
    {
      label: benefits[2]?.title || "Listo para disfrutar",
      image: img(3) || img(0),
    },
  ];

  // Community mosaic photos (prefer real buyer photos, fallback cleanly)
  const mosaicPhotos = customerPhotos.length >= 4 ? customerPhotos.slice(0, 7) : [];

  return (
    <div className="min-h-full w-full overflow-x-hidden bg-white font-sans text-zinc-950 selection:bg-zinc-900 selection:text-white">
      {/* Waterdrop-style Announcement Bar with subtle arrows */}
      <div
        className="border-b px-3 py-2 text-[11px] font-medium sm:px-6"
        style={{
          backgroundColor: theme.badgeBg,
          color: theme.badgeText,
          borderColor: theme.surfaceBorder,
        }}
      >
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-2">
          <button
            type="button"
            aria-label="Anuncio anterior"
            onClick={() =>
              setAnnounceIdx((i) => (i - 1 + announcements.length) % announcements.length)
            }
            className="p-0.5 opacity-60 transition hover:opacity-100 cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <span className="truncate text-center">
            {previewMode
              ? `Vista previa · Presentación (${
                  page.status === "published" ? "Publicada" : "Borrador"
                })`
              : announcements[announceIdx]}
          </span>
          <button
            type="button"
            aria-label="Siguiente anuncio"
            onClick={() => setAnnounceIdx((i) => (i + 1) % announcements.length)}
            className="p-0.5 opacity-60 transition hover:opacity-100 cursor-pointer"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Ultra-Clean Editorial Navbar */}
      <header className="sticky top-0 z-30 border-b border-zinc-100 bg-white/95 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-4 px-4 sm:h-16 sm:px-6">
          <div className="flex min-w-0 items-center gap-8">
            <span className="truncate text-lg font-black tracking-tighter text-zinc-950 sm:text-xl">
              {page.store.name}
            </span>
            <nav className="hidden items-center gap-6 text-xs font-medium text-zinc-600 md:flex">
              <a href="#destacados" className="transition hover:text-zinc-950">
                Destacados
              </a>
              {benefits.length > 0 && (
                <a href="#beneficios" className="transition hover:text-zinc-950">
                  Beneficios
                </a>
              )}
              {reviews.length > 0 && (
                <a href="#opiniones" className="transition hover:text-zinc-950">
                  Opiniones
                </a>
              )}
              {faqs.length > 0 && (
                <a href="#preguntas" className="transition hover:text-zinc-950">
                  Ayuda
                </a>
              )}
            </nav>
          </div>

          <StoreActionLink
            className="inline-flex h-9 shrink-0 items-center gap-2 rounded-full px-4 text-xs font-semibold transition hover:opacity-90 cursor-pointer"
            style={{ backgroundColor: theme.primary, color: theme.primaryFg }}
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            <span>Ir a la tienda</span>
          </StoreActionLink>
        </div>
      </header>

      {/* HERO — Clean Editorial Brand Layout */}
      <section
        className="w-full border-b border-zinc-100"
        style={{ backgroundColor: isBoutique ? theme.surface : "#ffffff" }}
      >
        <div className="mx-auto grid max-w-[1440px] items-center gap-10 px-4 py-10 sm:px-8 sm:py-14 lg:grid-cols-12 lg:gap-14 lg:py-20">
          {/* Left: Crisp Editorial Typography & Direct Actions */}
          <div className="min-w-0 space-y-6 lg:col-span-6">
            <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-600">
              <div className="inline-flex items-center gap-1.5">
                <Stars value={avgRating} size="h-3.5 w-3.5" />
                <span className="font-semibold text-zinc-950">{avgRating.toFixed(1)}</span>
                {totalReviews > 0 && (
                  <span className="text-zinc-400">
                    ({totalReviews.toLocaleString("es-CO")} opiniones)
                  </span>
                )}
              </div>
              {heroContent.badge && (
                <>
                  <span className="text-zinc-300">·</span>
                  <span className="font-medium text-zinc-500">{heroContent.badge}</span>
                </>
              )}
            </div>

            <h1 className="text-3xl font-bold leading-[1.08] tracking-tight text-zinc-950 break-words sm:text-5xl lg:text-[3.25rem]">
              {headline}
            </h1>

            {subheadline && (
              <p className="max-w-xl text-base leading-relaxed text-zinc-500 sm:text-lg">
                {subheadline}
              </p>
            )}

            {/* Clean Direct Price Line (no heavy box) */}
            <div className="flex flex-wrap items-baseline gap-3 pt-1">
              <span className="font-mono text-3xl font-bold tracking-tight text-zinc-950 tabular-nums sm:text-4xl">
                {formatPrice(price, product.currency)}
              </span>
              {comparePrice && (
                <>
                  <span className="font-mono text-base text-zinc-400 line-through tabular-nums">
                    {formatPrice(comparePrice, product.currency)}
                  </span>
                  <span
                    className="rounded-full px-2.5 py-0.5 text-xs font-semibold"
                    style={{ backgroundColor: theme.badgeBg, color: theme.badgeText }}
                  >
                    Ahorras {discountPct}%
                  </span>
                </>
              )}
            </div>

            {/* Clean Pill CTAs */}
            <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center">
              <StoreActionLink
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full px-8 text-sm font-semibold transition hover:opacity-90 cursor-pointer"
                style={{ backgroundColor: theme.primary, color: theme.primaryFg }}
              >
                <span>Comprar ahora</span>
                <ArrowRight className="h-4 w-4" />
              </StoreActionLink>
              <a
                href="#destacados"
                className="inline-flex h-12 items-center justify-center rounded-full border border-zinc-300 bg-white px-7 text-sm font-semibold text-zinc-900 transition hover:border-zinc-950"
              >
                Ver detalles
              </a>
            </div>

            {/* Subtle Trust Line */}
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-zinc-100 pt-5 text-xs text-zinc-500">
              <span className="inline-flex items-center gap-1.5">
                <Truck className="h-4 w-4 text-zinc-800" /> Envío a todo el país
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-zinc-800" /> Compra protegida
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CreditCard className="h-4 w-4 text-zinc-800" /> Mercado Pago y WhatsApp
              </span>
            </div>
          </div>

          {/* Right: Clean Studio Product Hero Photo */}
          <div className="min-w-0 lg:col-span-6">
            <button
              type="button"
              onClick={() => img(0) && setLightbox(img(0) || null)}
              className="block aspect-[5/4] w-full overflow-hidden rounded-3xl bg-[#F5F5F5] cursor-zoom-in"
            >
              {img(0) && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={img(0)}
                  alt={headline}
                  className="h-full w-full object-cover transition duration-500 hover:scale-103"
                />
              )}
            </button>
          </div>
        </div>
      </section>

      {/* MULTI-PRODUCT COLLECTION OR EDITORIAL STUDIO PRODUCT STRIP */}
      <section id="destacados" className="mx-auto max-w-[1440px] px-4 py-14 sm:px-6 sm:py-20">
        {catalogSec && Array.isArray(catalogSec.content?.items) && catalogSec.content.items.length > 0 ? (
          <CollectionCatalogSection
            title={catalogSec.content?.title || "Selección destacada"}
            subtitle={catalogSec.content?.subtitle}
            items={catalogSec.content.items as CatalogItem[]}
            theme={theme}
            currency={product.currency}
            mode="landing"
            onNavigateToStore={onNavigateToStore}
            storeHref={storeProductHref}
          />
        ) : productImages.length >= 2 ? (
          <div className="space-y-8">
            {/* Waterdrop-style Underlined Editorial Tabs */}
            <div className="flex flex-wrap items-baseline justify-between gap-4">
              <div className="flex items-center gap-6 text-lg sm:text-2xl">
                <button
                  type="button"
                  onClick={() => setGalleryTab("destacados")}
                  className={`pb-1 font-bold tracking-tight transition cursor-pointer ${
                    galleryTab === "destacados"
                      ? "border-b-2 border-zinc-950 text-zinc-950"
                      : "text-zinc-400 hover:text-zinc-700"
                  }`}
                >
                  Vistas destacadas
                </button>
                <button
                  type="button"
                  onClick={() => setGalleryTab("angulos")}
                  className={`pb-1 font-bold tracking-tight transition cursor-pointer ${
                    galleryTab === "angulos"
                      ? "border-b-2 border-zinc-950 text-zinc-950"
                      : "text-zinc-400 hover:text-zinc-700"
                  }`}
                >
                  Galería completa ({productImages.length})
                </button>
              </div>
              <StoreActionLink className="text-xs font-semibold text-zinc-950 underline underline-offset-4 hover:opacity-70 cursor-pointer">
                Ver todo en tienda
              </StoreActionLink>
            </div>

            {/* Clean Visual-Only Gallery Grid (no fake duplicate product cards) */}
            <div className="grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-4">
              {(galleryTab === "destacados"
                ? productImages.slice(0, 4)
                : productImages.slice(0, 12)
              ).map((src, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setLightbox(src)}
                  className="group relative aspect-square w-full overflow-hidden rounded-2xl bg-[#F5F5F5] cursor-zoom-in"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={src}
                    alt={`${headline} - vista ${i + 1}`}
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      {/* WATERDROP 3-STEP VISUAL STORY ("Water · Drop · Enjoy" layout) */}
      <section className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6 sm:py-16">
        <h2 className="max-w-3xl text-2xl font-bold leading-tight tracking-tight text-zinc-950 sm:text-4xl">
          {benefitsSec?.content?.title ||
            "Diseñado con materiales seleccionados para elevar tu experiencia diaria."}
        </h2>

        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          {storyCards.map((card, i) => (
            <div key={i} className="min-w-0 space-y-3">
              <div className="aspect-[4/5] overflow-hidden rounded-2xl bg-[#F5F5F5]">
                {card.image && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={card.image}
                    alt={card.label}
                    className="h-full w-full object-cover transition duration-500 hover:scale-103"
                  />
                )}
              </div>
              <div className="text-sm font-bold text-zinc-950 sm:text-base">{card.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* PROBLEM / SOLUTION + BENEFITS CLEAN EDITORIAL LOOKBOOK */}
      {(problemSec || benefits.length > 0) && (
        <section id="beneficios" className="mx-auto max-w-[1440px] px-4 py-14 sm:px-6 sm:py-20 space-y-16">
          {problemSec && (
            <div className="grid items-center gap-8 rounded-3xl bg-[#F5F5F5] p-6 sm:p-10 lg:grid-cols-12 lg:gap-12">
              <div className="min-w-0 lg:col-span-6">
                <div className="aspect-[5/4] overflow-hidden rounded-2xl bg-white">
                  {img(2) && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={img(2)} alt="" className="h-full w-full object-cover" />
                  )}
                </div>
              </div>
              <div className="min-w-0 space-y-5 lg:col-span-6">
                <h2 className="text-2xl font-bold leading-tight tracking-tight text-zinc-950 sm:text-3xl">
                  {problemSec.content?.title || "La diferencia se nota desde el primer uso"}
                </h2>
                <p className="text-sm leading-relaxed text-zinc-700 sm:text-base">
                  {problemSec.content?.solution_text}
                </p>
                {problemSec.content?.problem_text && (
                  <div
                    className="border-l-2 pl-4 text-xs leading-relaxed text-zinc-500 sm:text-sm"
                    style={{ borderColor: theme.primary }}
                  >
                    {problemSec.content.problem_text}
                  </div>
                )}
              </div>
            </div>
          )}

          {benefits.length > 0 && (
            <div className="grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
              {benefits.slice(0, 4).map((b, i) => (
                <div
                  key={i}
                  className="min-w-0 border-t border-zinc-200 pt-5 space-y-2"
                >
                  <h3 className="text-base font-bold tracking-tight text-zinc-950">{b.title}</h3>
                  <p className="text-sm leading-relaxed text-zinc-500">
                    {b.description}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* SPECS & COMPARISON */}
      {specs.length > 0 && (
        <section className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6 sm:py-16">
          <div className="grid gap-8 lg:grid-cols-12">
            <div className="min-w-0 lg:col-span-4">
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                {specsSec?.content?.title || "Especificaciones"}
              </h2>
              <p className="mt-2 text-sm text-zinc-500">
                Detalles técnicos verificados para que compres con total claridad.
              </p>
            </div>
            <div className="min-w-0 lg:col-span-8">
              <dl className="divide-y divide-zinc-200 border-t border-zinc-200 lg:border-t-0">
                {specs.map((s, i) => (
                  <div
                    key={i}
                    className="grid grid-cols-1 gap-1 py-4 text-xs sm:grid-cols-5 sm:gap-4 sm:text-sm"
                  >
                    <dt className="text-zinc-500 sm:col-span-2">{s.label}</dt>
                    <dd className="font-semibold text-zinc-950 break-words sm:col-span-3">
                      {s.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </section>
      )}

      {/* WATERDROP COMMUNITY & REVIEWS ("Over X happy customers" + Staggered Mosaic) */}
      {reviewsSec && reviews.length > 0 && (
        <section id="opiniones" className="mx-auto max-w-[1440px] px-4 py-16 sm:px-6 sm:py-24 space-y-12">
          <div className="mx-auto max-w-xl text-center space-y-3">
            <div className="flex justify-center">
              <Stars value={avgRating} size="h-4 w-4" />
            </div>
            <h2 className="text-3xl font-black tracking-tight text-zinc-950 sm:text-4xl">
              {totalReviews > 0
                ? `Más de ${totalReviews.toLocaleString("es-CO")} compradores satisfechos`
                : reviewsSec.content?.title || "Lo que opinan nuestros clientes"}
            </h2>
            <p className="text-sm text-zinc-500">
              Calificación promedio de {avgRating.toFixed(1)}/5 estrellas
              {positiveRate ? ` · ${Math.round(positiveRate)}% de valoraciones positivas.` : "."}
            </p>
            <div className="pt-2">
              <StoreActionLink className="inline-flex h-10 items-center justify-center rounded-full border border-zinc-950 px-6 text-xs font-semibold text-zinc-950 transition hover:bg-zinc-950 hover:text-white cursor-pointer">
                Explorar en la tienda
              </StoreActionLink>
            </div>
          </div>

          {/* Staggered Real Buyer Photos Mosaic (Waterdrop image 7 vibe) */}
          {mosaicPhotos.length >= 4 && (
            <div className="grid grid-cols-2 items-center gap-3 sm:grid-cols-4 lg:grid-cols-7">
              {mosaicPhotos.map((src, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setLightbox(src)}
                  className={`overflow-hidden rounded-2xl bg-[#F5F5F5] cursor-zoom-in ${
                    i % 2 === 1 ? "sm:translate-y-4" : ""
                  } ${i === 3 ? "aspect-[3/4]" : "aspect-square"}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={src}
                    alt="Foto real de cliente"
                    className="h-full w-full object-cover transition duration-500 hover:scale-105"
                  />
                </button>
              ))}
            </div>
          )}

          {/* Filter Pills */}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-4">
            <button
              type="button"
              onClick={() => {
                setOnlyPhotoReviews(false);
                setStarFilter(null);
              }}
              className="rounded-full border px-4 py-1.5 text-xs font-semibold transition cursor-pointer"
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
              Todas ({reviews.length})
            </button>
            {photoReviewsCount > 0 && (
              <button
                type="button"
                onClick={() => setOnlyPhotoReviews((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-semibold transition cursor-pointer"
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
                Con fotos ({photoReviewsCount})
              </button>
            )}
            {[5, 4].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStarFilter((c) => (c === st ? null : st))}
                className="rounded-full border px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer"
                style={
                  starFilter === st
                    ? {
                        backgroundColor: theme.primary,
                        borderColor: theme.primary,
                        color: theme.primaryFg,
                      }
                    : { borderColor: "#e4e4e7", backgroundColor: "#ffffff", color: "#3f3f46" }
                }
              >
                {st}★
              </button>
            ))}
          </div>

          {/* Reviews Grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {displayedReviews.map((r, i) => (
              <article
                key={i}
                className="flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl bg-[#F5F5F5] p-4 sm:p-5 space-y-4"
              >
                <div className="min-w-0 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <Stars value={r.rating} size="h-3 w-3" />
                    {r.eval_date && (
                      <span className="shrink-0 font-mono text-[10px] text-zinc-400">
                        {r.eval_date}
                      </span>
                    )}
                  </div>
                  <p className="text-sm leading-relaxed text-zinc-700 break-words [overflow-wrap:anywhere]">
                    &ldquo;{r.comment}&rdquo;
                  </p>
                  {r.images && r.images.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {r.images.slice(0, 4).map((src, j) => (
                        <button
                          key={j}
                          type="button"
                          onClick={() => setLightbox(src)}
                          className="h-14 w-14 overflow-hidden rounded-xl bg-white cursor-zoom-in"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={src} alt="" className="h-full w-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between border-t border-zinc-200/70 pt-3 text-xs">
                  <span className="truncate font-bold text-zinc-900">{r.author_name}</span>
                  <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-medium text-emerald-700">
                    <Check className="h-3 w-3" /> Verificada
                  </span>
                </div>
              </article>
            ))}
          </div>

          {filteredReviews.length > 6 && (
            <div className="text-center">
              <button
                type="button"
                onClick={() => setShowAllReviews((v) => !v)}
                className="inline-flex h-10 items-center gap-2 rounded-full border border-zinc-300 bg-white px-6 text-xs font-semibold text-zinc-900 transition hover:bg-zinc-50 cursor-pointer"
              >
                {showAllReviews
                  ? "Ver menos opiniones"
                  : `Ver las ${filteredReviews.length} opiniones`}
                <ChevronDown
                  className={`h-3.5 w-3.5 transition ${showAllReviews ? "rotate-180" : ""}`}
                />
              </button>
            </div>
          )}
        </section>
      )}

      {/* FAQ */}
      {faqs.length > 0 && (
        <section id="preguntas" className="mx-auto max-w-3xl px-4 py-14 sm:px-6 sm:py-20">
          <h2 className="text-center text-2xl font-bold tracking-tight sm:text-3xl">
            {faqSec?.content?.title || "Preguntas frecuentes"}
          </h2>
          <div className="mt-8 divide-y divide-zinc-200 border-y border-zinc-200">
            {faqs.map((f, i) => {
              const open = openFaq === i;
              return (
                <div key={i} className="py-4">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(open ? null : i)}
                    className="flex w-full items-center justify-between gap-4 text-left text-sm font-semibold text-zinc-950 cursor-pointer"
                  >
                    <span>{f.question}</span>
                    {open ? (
                      <Minus className="h-4 w-4 shrink-0 text-zinc-500" />
                    ) : (
                      <Plus className="h-4 w-4 shrink-0 text-zinc-500" />
                    )}
                  </button>
                  {open && (
                    <p className="mt-2.5 text-sm leading-relaxed text-zinc-500">{f.answer}</p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* WATERDROP MONUMENTAL FOOTER */}
      <footer className="mt-12 border-t border-zinc-200 bg-white">
        <div className="mx-auto max-w-[1440px] px-4 pt-14 pb-10 sm:px-6">
          {/* Giant Centered Brand Wordmark */}
          <div className="text-center">
            <div className="text-4xl font-black tracking-tighter text-zinc-950 sm:text-7xl">
              {page.store.name}
            </div>
          </div>

          <div className="mt-12 grid gap-10 md:grid-cols-12">
            <div className="grid grid-cols-2 gap-6 text-xs text-zinc-600 sm:grid-cols-3 md:col-span-8">
              <div className="space-y-2.5">
                <div className="font-bold text-zinc-950">Sobre {page.store.name}</div>
                <ul className="space-y-2">
                  <li>
                    <a href="#destacados" className="hover:text-zinc-950">
                      Destacados
                    </a>
                  </li>
                  <li>
                    <a href="#beneficios" className="hover:text-zinc-950">
                      Beneficios
                    </a>
                  </li>
                  <li>
                    <a href="#opiniones" className="hover:text-zinc-950">
                      Opiniones
                    </a>
                  </li>
                </ul>
              </div>
              <div className="space-y-2.5">
                <div className="font-bold text-zinc-950">Compra segura</div>
                <ul className="space-y-2">
                  <li>Envío coordinado</li>
                  <li>Garantía de entrega</li>
                  <li>Pago protegido</li>
                </ul>
              </div>
              <div className="space-y-2.5">
                <div className="font-bold text-zinc-950">Ayuda</div>
                <ul className="space-y-2">
                  <li>
                    <a href="#preguntas" className="hover:text-zinc-950">
                      Preguntas frecuentes
                    </a>
                  </li>
                  {waPhoneClean && (
                    <li>
                      <a
                        href={quickWaHref}
                        target="_blank"
                        rel="noreferrer"
                        className="hover:text-zinc-950"
                      >
                        Soporte por WhatsApp
                      </a>
                    </li>
                  )}
                </ul>
              </div>
            </div>

            {/* Bordered Side Card (Waterdrop style) */}
            <div className="rounded-2xl border border-zinc-900 p-5 space-y-3 md:col-span-4">
              <div className="text-sm font-bold text-zinc-950">
                ¿Listo para hacer tu pedido?
              </div>
              <p className="text-xs leading-relaxed text-zinc-500">
                Pasa a nuestra tienda para elegir tu variante, aprovechar combos y pagar con Mercado Pago o WhatsApp.
              </p>
              <StoreActionLink
                className="flex h-10 w-full items-center justify-center gap-2 rounded-full text-xs font-bold transition hover:opacity-90 cursor-pointer"
                style={{ backgroundColor: theme.primary, color: theme.primaryFg }}
              >
                <span>Ir a la tienda</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </StoreActionLink>
            </div>
          </div>
        </div>

        {/* Bottom Payment & Region Strip */}
        <StoreFooterBar
          storeName={page.store.name}
          currency={product.currency}
        />
      </footer>

      {/* Floating Quick-Question WhatsApp Button */}
      {!previewMode && waPhoneClean && (
        <a
          href={quickWaHref}
          target="_blank"
          rel="noreferrer"
          className={`fixed right-5 z-40 inline-flex items-center gap-2 rounded-full border border-white/20 px-4 py-2.5 text-xs font-semibold shadow-lg transition-all hover:opacity-90 ${
            showStickyBar ? "bottom-20" : "bottom-5"
          }`}
          style={{ backgroundColor: theme.primary, color: theme.primaryFg }}
        >
          <MessageCircle className="h-4 w-4" />
          <span>¿Dudas? Escríbenos</span>
        </a>
      )}

      {/* Sticky bottom bar */}
      {!previewMode && (
        <div
          className={`fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200 bg-white/95 backdrop-blur-xl transition-transform duration-300 ${
            showStickyBar ? "translate-y-0" : "translate-y-full"
          }`}
        >
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-3 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              {img(0) && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={img(0)}
                  alt=""
                  className="hidden h-10 w-10 rounded-xl bg-[#F5F5F5] object-cover sm:block"
                />
              )}
              <div className="min-w-0">
                <div className="hidden truncate text-xs font-bold text-zinc-950 sm:block">
                  {page.title}
                </div>
                <div className="font-mono text-sm font-bold tabular-nums">
                  {formatPrice(price, product.currency)}
                  {comparePrice && (
                    <span className="ml-2 text-xs font-normal text-zinc-400 line-through">
                      {formatPrice(comparePrice, product.currency)}
                    </span>
                  )}
                </div>
              </div>
            </div>
            <StoreActionLink
              className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-5 text-xs font-bold transition hover:opacity-90 cursor-pointer"
              style={{ backgroundColor: theme.primary, color: theme.primaryFg }}
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              Ir a la tienda
            </StoreActionLink>
          </div>
        </div>
      )}

      {/* Lightbox */}
      {lightbox && (
        <div
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/90 p-4 backdrop-blur-xs cursor-zoom-out"
        >
          <button
            type="button"
            aria-label="Cerrar imagen"
            onClick={() => setLightbox(null)}
            className="absolute top-4 right-4 rounded-full bg-white/15 p-2 text-white hover:bg-white/25 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightbox}
            alt="Vista ampliada"
            className="max-h-[88vh] max-w-[92vw] rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
