"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ChevronDown,
  MessageCircle,
  ShieldCheck,
  Star,
  Truck,
} from "lucide-react";
import { formatPrice, type LandingPageDetail } from "@/lib/api";
import { resolveTheme } from "@/lib/theme";
import { StoreFooterBar } from "@/components/store-footer-bar";

interface FlagshipTechRendererProps {
  page: LandingPageDetail;
  previewMode?: boolean;
  onNavigateToStore?: () => void;
}

const SWATCH_COLORS = ["#E2E8F0", "#18181B", "#C8B8A6", "#93C5FD", "#D8B4FE", "#86EFAC"];

export function FlagshipTechRenderer({
  page,
  previewMode = false,
  onNavigateToStore,
}: FlagshipTechRendererProps) {
  const theme = resolveTheme(page.theme_config);
  const { product, store } = page;

  const storeProductHref = `/tienda/${store.slug}/${page.slug}${
    previewMode || page.status === "draft" ? "?preview=1" : ""
  }`;

  const images = useMemo(() => {
    const gallerySec = page.sections.find((s) => s.section_type === "gallery");
    const reviewsSec = page.sections.find((s) => s.section_type === "reviews");
    const revSet = new Set<string>(
      Array.isArray(reviewsSec?.content?.items)
        ? (reviewsSec.content.items as Array<{ images?: string[] }>).flatMap(
            (r) => r.images || []
          )
        : []
    );
    const fromSec: string[] = Array.isArray(gallerySec?.content?.images)
      ? gallerySec.content.images
      : [];
    const fromAssets = (product.assets || []).map((a) => a.url);
    const merged = Array.from(new Set([...fromAssets, ...fromSec])).filter(Boolean);
    const clean = merged.filter((u) => !revSet.has(u));
    return clean.length > 0 ? clean : merged;
  }, [page.sections, product.assets]);

  const imgAt = (idx: number): string | undefined =>
    images.length > 0 ? images[idx % images.length] : undefined;

  const variants =
    product.variants_json && product.variants_json.length > 0
      ? product.variants_json.map(String)
      : ["Edición Estándar"];

  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const heroSection = page.sections.find((s) => s.section_type === "hero");
  const problemSection = page.sections.find((s) => s.section_type === "problem_solution");
  const benefitsSection = page.sections.find((s) => s.section_type === "benefits");
  const specsSection = page.sections.find((s) => s.section_type === "specifications");
  const reviewsSection = page.sections.find((s) => s.section_type === "reviews");
  const faqSection = page.sections.find((s) => s.section_type === "faq");

  const headline = String(heroSection?.content?.headline || page.title || product.title);

  // Split long e-commerce titles into a crisp 1-line flagship model name + 1-line tagline
  // e.g. "OPPO Pad Mini 8.8" OLED 2.5K – ColorOS 16" -> model: "OPPO Pad Mini", tagline: "8.8\" OLED 2.5K · ColorOS 16"
  const { heroModelName, heroTagline, titleSpecs } = useMemo(() => {
    const raw = headline.trim();
    const specTokenRegex =
      /\b(\d+(?:\.\d+)?\s*(?:"|''|pulgadas|MP|mAh|Hz|GB|TB|W|mm|K)|OLED|AMOLED|LTPO|5G|Wi-?Fi\s*\d?|ColorOS\s*\d*|Android\s*\d*|Snapdragon\s*[\w+]+|Dimensity\s*\d+)\b/gi;
    const foundSpecs = Array.from(
      new Set((raw.match(specTokenRegex) || []).map((s) => s.trim()))
    );

    // Try splitting on dash/pipe or before first technical spec token
    const dashParts = raw.split(/\s+[–—\-|]\s+/);
    let model = dashParts[0].trim();
    let remainder = dashParts.slice(1).join(" · ").trim();

    // If first part still contains technical specs (like 8.8" OLED 2.5K), trim model before the first spec
    const firstSpecMatch = model.match(
      /\s+(\d+(?:\.\d+)?["']|\b(?:OLED|AMOLED|2\.5K|4K|5G|120Hz|144Hz|256GB|512GB|128GB)\b)/i
    );
    if (firstSpecMatch && firstSpecMatch.index && firstSpecMatch.index >= 4) {
      const extraSpec = model.slice(firstSpecMatch.index).trim();
      model = model.slice(0, firstSpecMatch.index).trim();
      remainder = remainder ? `${extraSpec} · ${remainder}` : extraSpec;
    }

    const words = model.split(/\s+/);
    if (words.length > 4) {
      model = words.slice(0, 3).join(" ");
    }

    const fallbackSub = String(
      heroSection?.content?.subheadline ||
        page.subtitle ||
        "Diseño de precisión y rendimiento de nueva generación."
    );
    const shortSub =
      remainder && remainder.length >= 6 && remainder.length <= 68
        ? remainder
        : fallbackSub.length <= 72
          ? fallbackSub
          : fallbackSub.split(/[.,]/)[0].trim();

    return {
      heroModelName: model || raw,
      heroTagline: shortSub,
      titleSpecs: foundSpecs,
    };
  }, [headline, heroSection, page.subtitle]);

  const specHighlights: string[] = useMemo(() => {
    const bannedGeneric = (s: string) =>
      /empaque|sellado|envío|garantía|compra|calidad|atención/i.test(s);

    // Enrich bare tokens into clean descriptive phrases (like OPPO's "Dos cámaras de 200MP")
    const enrichToken = (tok: string): string => {
      const t = tok.trim();
      if (/^(?:OLED|AMOLED|LTPO)$/i.test(t)) return `Pantalla ${t}`;
      if (/^(?:2\.5K|4K|2K|FHD\+?)$/i.test(t)) return `Resolución ${t}`;
      if (/^\d+(?:\.\d+)?["']$/.test(t)) return `Formato compacto ${t}`;
      if (/^ColorOS/i.test(t)) return `Sistema ${t}`;
      if (/^Android/i.test(t)) return `Sistema ${t}`;
      if (/^\d+\s*mAh$/i.test(t)) return `Gran Batería de ${t}`;
      if (/^\d+\s*MP$/i.test(t)) return `Cámara de ${t}`;
      if (/^\d+\s*Hz$/i.test(t)) return `Fluidez ${t}`;
      return t;
    };

    const candidates: string[] = [];
    // 1. Prioritize descriptive specs from specifications section
    if (Array.isArray(specsSection?.content?.items)) {
      for (const s of specsSection.content.items as Array<{ label?: string; value?: string }>) {
        const val = String(s.value || "").trim();
        const lbl = String(s.label || "").trim();
        if (val && val.length <= 28 && !bannedGeneric(val) && !bannedGeneric(lbl)) {
          const combined = lbl && `${lbl} ${val}`.length <= 28 ? `${lbl} ${val}` : val;
          if (combined.length >= 6) candidates.push(combined);
        }
      }
    }
    // 2. Enriched real specs extracted from product title
    for (const ts of titleSpecs) {
      const enriched = enrichToken(ts);
      if (enriched.length >= 6 && enriched.length <= 30) candidates.push(enriched);
    }
    // 3. Theme spec_highlights (filtered to exclude generic filler)
    if (Array.isArray(page.theme_config?.spec_highlights)) {
      for (const item of page.theme_config.spec_highlights) {
        const str = String(item || "").trim();
        if (str && str.length >= 6 && !bannedGeneric(str)) candidates.push(str);
      }
    }
    const unique = Array.from(new Set(candidates)).slice(0, 3);
    const fallbacks = [
      "Diseño ultra delgado",
      "Rendimiento de nueva generación",
      "Acabado de precisión",
    ];
    for (const f of fallbacks) {
      if (unique.length < 3 && !unique.includes(f)) unique.push(f);
    }
    return unique.slice(0, 3);
  }, [titleSpecs, specsSection, page.theme_config]);

  const bentoFeatures: Array<{ tag?: string; title: string; description: string }> = useMemo(() => {
    const fromTheme = page.theme_config?.bento_features;
    if (Array.isArray(fromTheme) && fromTheme.length >= 4) {
      return fromTheme.slice(0, 5);
    }
    const fromBenefits = Array.isArray(benefitsSection?.content?.items)
      ? benefitsSection.content.items.map((b: { title?: string; description?: string }) => ({
          title: String(b.title || "Rendimiento superior"),
          description: String(b.description || "Pensado para ofrecer fluidez en cada detalle."),
        }))
      : [];
    const fallback = [
      {
        title: "Detalle de nivel profesional",
        description: "Acabados precisos diseñados para destacar en cada ángulo.",
      },
      {
        title: "Fluidez sin esfuerzo",
        description: "Experiencia optimizada para acompañarte todo el día.",
      },
      {
        title: "Construcción estilizada",
        description: "Materiales seleccionados que combinan ligereza y solidez.",
      },
      {
        title: "Autonomía y potencia",
        description: "Listo para rendir al máximo cuando más lo necesitas.",
      },
      {
        title: "Respaldo directo",
        description: `Atención personalizada y entrega coordinada con ${store.name}.`,
      },
    ];
    const merged = [...fromBenefits, ...fallback];
    return merged.slice(0, 5);
  }, [page.theme_config, benefitsSection, store.name]);

  const specsList: Array<{ label: string; value: string }> = Array.isArray(
    specsSection?.content?.items
  )
    ? specsSection.content.items
    : [];

  const reviewsList: Array<{
    author_name?: string;
    rating?: number;
    comment?: string;
  }> = Array.isArray(reviewsSection?.content?.items)
    ? reviewsSection.content.items
    : [];

  const faqList: Array<{ question: string; answer: string }> = Array.isArray(
    faqSection?.content?.items
  )
    ? faqSection.content.items
    : [];

  const accentColor =
    theme.primary && theme.primary.toLowerCase() !== "#111111" ? theme.primary : "#059669";

  const waNumber = (page.whatsapp_override || store.whatsapp_number || "").replace(/[^\d]/g, "");
  const waHref = waNumber
    ? `https://wa.me/${waNumber}?text=${encodeURIComponent(
        `Hola ${store.name}, quiero más información sobre ${headline} (${variants[selectedVariantIdx]}).`
      )}`
    : storeProductHref;

  const BuyButton = ({
    label = "Comprar",
    className = "",
  }: {
    label?: string;
    className?: string;
  }) =>
    onNavigateToStore ? (
      <button
        type="button"
        onClick={onNavigateToStore}
        className={className}
        style={{ backgroundColor: accentColor }}
      >
        {label}
      </button>
    ) : (
      <Link href={storeProductHref} className={className} style={{ backgroundColor: accentColor }}>
        {label}
      </Link>
    );

  // Extract a crisp short metric for the bottom-right Bento highlight (e.g. "200MP", "8000 mAh", "120Hz")
  const heroMetric = useMemo(() => {
    for (const item of specHighlights) {
      const m = item.match(/\b\d{2,5}\s?(?:mAh|MP|Hz|GB|TB|W|mm|")\b/i);
      if (m) return m[0];
    }
    for (const sp of specsList) {
      const m = `${sp.value}`.match(/\b\d{2,5}\s?(?:mAh|MP|Hz|GB|TB|W|mm|")\b/i);
      if (m) return m[0];
    }
    return null;
  }, [specHighlights, specsList]);

  const chapterTitle =
    String(problemSection?.content?.title || "").trim() || "Diseño pensado sin compromisos";
  const chapterSubtitle =
    String(problemSection?.content?.solution_text || "").trim() ||
    "Ligero, preciso y diseñado para acompañarte en cada momento.";

  return (
    <div className="min-h-screen bg-white text-zinc-950 antialiased selection:bg-zinc-950 selection:text-white">
      {/* 1A. Top Store Brand Bar (Full-Width, Like OPPO's Top Nav) */}
      <div className="w-full border-b border-zinc-100/80 bg-white">
        <div className="flex h-12 w-full items-center justify-between px-5 sm:px-10 lg:px-14">
          <div className="flex items-center gap-8">
            {onNavigateToStore ? (
              <button
                type="button"
                onClick={onNavigateToStore}
                className="text-base font-bold tracking-tight text-zinc-950 transition hover:opacity-75 cursor-pointer"
              >
                {store.name}
              </button>
            ) : (
              <Link
                href={storeProductHref}
                className="text-base font-bold tracking-tight text-zinc-950 transition hover:opacity-75"
              >
                {store.name}
              </Link>
            )}
            <nav className="hidden items-center gap-6 text-xs text-zinc-600 md:flex">
              <a href="#destacados" className="transition hover:text-zinc-950">
                Destacados
              </a>
              <a href="#diseno" className="transition hover:text-zinc-950">
                Diseño
              </a>
              {specsList.length > 0 && (
                <a href="#especificaciones" className="transition hover:text-zinc-950">
                  Especificaciones
                </a>
              )}
              {reviewsList.length > 0 && (
                <a href="#opiniones" className="transition hover:text-zinc-950">
                  Opiniones
                </a>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-5 text-xs text-zinc-600">
            {waNumber && (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden transition hover:text-zinc-950 sm:inline"
              >
                Soporte WhatsApp
              </a>
            )}
            {onNavigateToStore ? (
              <button
                type="button"
                onClick={onNavigateToStore}
                className="font-medium text-zinc-900 transition hover:opacity-75 cursor-pointer"
              >
                Ver tienda
              </button>
            ) : (
              <Link
                href={storeProductHref}
                className="font-medium text-zinc-900 transition hover:opacity-75"
              >
                Ver tienda
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* 1B. Minimalist Full-Width Sticky Product Sub-Nav */}
      <header className="sticky top-0 z-40 w-full border-b border-zinc-100 bg-white/92 backdrop-blur-md">
        <div className="flex h-12 w-full items-center justify-between px-5 sm:px-10 lg:px-14">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="truncate text-[14px] font-medium tracking-tight text-zinc-950">
              {heroModelName}
            </span>
          </div>

          <nav className="flex items-center gap-5 sm:gap-7">
            <a
              href="#destacados"
              className="hidden text-xs font-normal text-zinc-600 transition hover:text-zinc-950 md:inline"
            >
              Destacados
            </a>
            {specsList.length > 0 && (
              <a
                href="#especificaciones"
                className="hidden text-xs font-normal text-zinc-600 transition hover:text-zinc-950 sm:inline"
              >
                Especificaciones
              </a>
            )}
            <BuyButton
              label="Comprar"
              className="inline-flex items-center justify-center rounded-full px-5 py-1.5 text-xs font-medium text-white transition hover:opacity-90 cursor-pointer"
            />
          </nav>
        </div>
      </header>

      {/* 2. Pure-White Full-Viewport Edge-to-Edge Monumental Hero */}
      <section className="relative flex min-h-[calc(100vh-6rem)] w-full items-center overflow-hidden bg-white">
        <div className="grid w-full grid-cols-1 items-center gap-6 px-5 py-10 sm:px-10 lg:grid-cols-12 lg:px-14 lg:py-0">
          {/* Left Copy Column — Exact OPPO Typographic Pyramid */}
          <div className="relative z-10 flex flex-col items-center text-center lg:col-span-5 lg:pr-2">
            <h1 className="text-4xl font-medium tracking-[-0.025em] text-zinc-950 sm:text-[48px] lg:text-[52px] lg:leading-[1.08]">
              {heroModelName}
            </h1>
            <p className="mt-1.5 max-w-md text-[17px] font-normal leading-snug text-zinc-900 sm:text-[20px]">
              {heroTagline}
            </p>

            {/* Signature Short Firm Accent Rule (Narrower than the specs row below) */}
            <div
              className="my-4 h-[2.5px] w-[200px] rounded-full sm:w-[240px]"
              style={{ backgroundColor: accentColor }}
            />

            {/* Wider Single-Line 3-Spec Divider Strip */}
            <div className="flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1 text-[12.5px] font-medium text-zinc-800 sm:text-[13.5px]">
              {specHighlights.map((spec, idx) => (
                <React.Fragment key={idx}>
                  {idx > 0 && <span className="font-light text-zinc-300">|</span>}
                  <span>{spec}</span>
                </React.Fragment>
              ))}
            </div>
          </div>

          {/* Right Seamless Studio Image — Mask Applied Directly on <img> So Hard Square Edges Disappear */}
          <div className="relative flex items-center justify-center lg:col-span-7">
            {imgAt(0) ? (
              <img
                src={imgAt(0)}
                alt={heroModelName}
                className="max-h-[80vh] w-auto max-w-full object-contain"
                style={{
                  WebkitMaskImage:
                    "radial-gradient(ellipse 68% 70% at 50% 50%, black 52%, transparent 98%)",
                  maskImage:
                    "radial-gradient(ellipse 68% 70% at 50% 50%, black 52%, transparent 98%)",
                }}
              />
            ) : (
              <div className="flex aspect-square w-full max-w-[520px] items-center justify-center rounded-[32px] bg-[#F5F5F7] text-sm text-zinc-400">
                Fotografía principal
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 3. Asymmetric Bento Highlights Grid (Wide Full-Screen Proportions) */}
      <section id="destacados" className="w-full bg-white py-12 sm:py-16">
        <div className="mx-auto w-full max-w-[1520px] space-y-5 px-5 sm:px-10 lg:px-14">
          {/* Top Asymmetric Bento: 1 Tall Card Left (row-span-2) + 2 Stacked Cards Right */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Tall Left Card */}
            <div className="relative flex min-h-[480px] flex-col justify-between overflow-hidden rounded-[28px] bg-[#F5F5F7] p-7 sm:p-9 lg:col-span-6 lg:row-span-2">
              <div className="relative z-10 max-w-sm">
                <h2 className="text-2xl font-semibold tracking-tight text-zinc-950 sm:text-[28px] sm:leading-tight">
                  {bentoFeatures[0]?.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-zinc-600">
                  {bentoFeatures[0]?.description}
                </p>
              </div>
              {imgAt(1) && (
                <div className="mt-8 flex flex-1 items-end justify-center">
                  <img
                    src={imgAt(1)}
                    alt={bentoFeatures[0]?.title}
                    className="max-h-[340px] w-full rounded-2xl object-contain transition duration-500 hover:scale-[1.02]"
                  />
                </div>
              )}
              <div className="mt-5 flex items-center justify-between text-xs font-medium text-zinc-500">
                <span>Selección oficial</span>
                <span className="font-semibold tracking-wide text-zinc-800">{store.name}</span>
              </div>
            </div>

            {/* Right Top Card — Full-Bleed Editorial Photo */}
            <div className="relative flex min-h-[245px] flex-col justify-between overflow-hidden rounded-[28px] bg-zinc-900 p-7 sm:p-8 lg:col-span-6">
              {imgAt(2) && (
                <img
                  src={imgAt(2)}
                  alt={bentoFeatures[1]?.title}
                  className="absolute inset-0 h-full w-full object-cover opacity-85 transition duration-700 hover:scale-[1.03]"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/20 to-black/35" />
              <div className="relative z-10 max-w-md">
                <h3 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">
                  {bentoFeatures[1]?.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-white/85">
                  {bentoFeatures[1]?.description}
                </p>
              </div>
            </div>

            {/* Right Bottom Card — Vibrant Brand Gradient Feature Card */}
            <div
              className="relative flex min-h-[235px] flex-col justify-between overflow-hidden rounded-[28px] p-7 text-white sm:p-8 lg:col-span-6"
              style={{
                background: `linear-gradient(135deg, ${accentColor} 0%, #18181B 100%)`,
              }}
            >
              <div className="relative z-10 max-w-md">
                <h3 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">
                  {bentoFeatures[2]?.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-white/80">
                  {bentoFeatures[2]?.description}
                </p>
              </div>
              <div className="relative z-10 mt-6 flex items-end justify-between">
                <span className="text-3xl font-semibold tracking-tight text-white/95 sm:text-4xl">
                  {specHighlights[1] || "Edición Pro"}
                </span>
                <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-medium backdrop-blur-sm">
                  {store.name}
                </span>
              </div>
            </div>
          </div>

          {/* Bottom 2-Column Bento Row */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {/* Bottom Left */}
            <div className="flex min-h-[340px] flex-col justify-between overflow-hidden rounded-[28px] bg-[#F5F5F7] p-7 pb-0 sm:p-9 sm:pb-0">
              <div>
                <h3 className="text-xl font-semibold tracking-tight text-zinc-950 sm:text-2xl">
                  {bentoFeatures[3]?.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-zinc-600">
                  {bentoFeatures[3]?.description}
                </p>
              </div>
              {imgAt(3) && (
                <div className="mt-6 flex justify-center">
                  <img
                    src={imgAt(3)}
                    alt={bentoFeatures[3]?.title}
                    className="max-h-[220px] w-full rounded-t-2xl object-contain"
                  />
                </div>
              )}
            </div>

            {/* Bottom Right with Monumental Metric */}
            <div className="flex min-h-[340px] flex-col justify-between overflow-hidden rounded-[28px] bg-[#F5F5F7] p-7 pb-0 sm:p-9 sm:pb-0">
              <div>
                <h3 className="text-xl font-semibold tracking-tight text-zinc-950 sm:text-2xl">
                  {bentoFeatures[4]?.title || specHighlights[2]}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-zinc-600">
                  {bentoFeatures[4]?.description}
                </p>
              </div>
              <div className="mt-4 flex flex-col items-center">
                {heroMetric && (
                  <div
                    className="text-4xl font-semibold tracking-tight sm:text-5xl"
                    style={{ color: accentColor }}
                  >
                    {heroMetric}
                  </div>
                )}
                {imgAt(4) && (
                  <img
                    src={imgAt(4)}
                    alt={bentoFeatures[4]?.title || headline}
                    className="mt-3 max-h-[180px] w-full rounded-t-2xl object-contain"
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Minimalist Whitespace Chapter Interlude (OPPO Screenshot 3) */}
      <section id="diseno" className="bg-white py-24 sm:py-32">
        <div className="mx-auto max-w-[920px] px-5 text-center sm:px-8">
          <h2 className="mx-auto max-w-2xl text-4xl font-semibold tracking-tight text-zinc-900 sm:text-5xl lg:text-[54px] lg:leading-[1.08]">
            {chapterTitle}
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-zinc-500 sm:text-lg">
            {chapterSubtitle}
          </p>

          {imgAt(0) && (
            <div className="mx-auto mt-12 max-w-[440px] overflow-hidden rounded-[28px] bg-[#F5F5F7] p-6 shadow-xs">
              <img
                src={imgAt(selectedVariantIdx % Math.max(images.length, 1))}
                alt={chapterTitle}
                className="mx-auto max-h-[260px] w-full object-contain"
              />
            </div>
          )}
        </div>
      </section>

      {/* 5. Second Editorial Bento — Craftsmanship & Interactive Variant Pill (OPPO Screenshot 4) */}
      <section className="w-full bg-white pb-20">
        <div className="mx-auto w-full max-w-[1520px] px-5 sm:px-10 lg:px-14">
          <h2 className="mb-8 text-2xl font-semibold tracking-tight text-zinc-950 sm:text-3xl">
            Cada detalle cuenta.
          </h2>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Tall Left Detail Card */}
            <div className="flex min-h-[420px] flex-col justify-between overflow-hidden rounded-[28px] bg-[#F5F5F7] p-7 sm:p-8 lg:col-span-4 lg:row-span-2">
              <div>
                <h3 className="text-lg font-semibold text-zinc-950">Acabado refinado</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-zinc-600">
                  Suave al tacto, equilibrado en peso y pensado para durar en el uso diario.
                </p>
              </div>
              {imgAt(1) && (
                <div className="mt-6 flex flex-1 items-center justify-center">
                  <img
                    src={imgAt(1)}
                    alt="Acabado refinado"
                    className="max-h-[280px] w-full rounded-2xl object-contain"
                  />
                </div>
              )}
            </div>

            {/* Wide Editorial Lifestyle Card */}
            <div className="relative flex min-h-[260px] flex-col justify-between overflow-hidden rounded-[28px] bg-zinc-900 p-7 sm:p-8 lg:col-span-8">
              {imgAt(2) && (
                <img
                  src={imgAt(2)}
                  alt="Diseñado para acompañarte"
                  className="absolute inset-0 h-full w-full object-cover opacity-80"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/15 to-black/40" />
              <div className="relative z-10 max-w-md">
                <h3 className="text-xl font-semibold text-white sm:text-2xl">
                  Pensado para tu ritmo real
                </h3>
                <p className="mt-1.5 text-sm text-white/85">
                  Presentación cuidada y desempeño consistente en cualquier entorno.
                </p>
              </div>
            </div>

            {/* Interactive Variant Pill Card (OPPO "Azul Glaciar" Selector) */}
            <div className="relative flex min-h-[250px] flex-col justify-between overflow-hidden rounded-[28px] bg-[#F5F5F7] p-7 lg:col-span-4">
              <div>
                <h3 className="text-lg font-semibold text-zinc-950">Elige tu versión</h3>
                <p className="mt-1 text-xs leading-relaxed text-zinc-600">
                  Versiones disponibles con entrega directa desde {store.name}.
                </p>
              </div>
              <div className="relative mt-5 flex flex-col items-center">
                {imgAt(selectedVariantIdx) && (
                  <img
                    src={imgAt(selectedVariantIdx)}
                    alt={variants[selectedVariantIdx]}
                    className="max-h-[130px] w-full object-contain"
                  />
                )}
                <div className="mt-3 inline-flex flex-wrap items-center justify-center gap-2 rounded-full bg-white/95 px-3.5 py-2 shadow-md ring-1 ring-zinc-200/80 backdrop-blur-md">
                  {variants.slice(0, 4).map((v, i) => {
                    const active = selectedVariantIdx === i;
                    return (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setSelectedVariantIdx(i)}
                        className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium transition cursor-pointer ${
                          active ? "bg-zinc-950 text-white" : "text-zinc-700 hover:bg-zinc-100"
                        }`}
                      >
                        <span
                          className="h-3 w-3 rounded-full border border-black/15"
                          style={{ backgroundColor: SWATCH_COLORS[i % SWATCH_COLORS.length] }}
                        />
                        {active && <span className="max-w-[110px] truncate">{v}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Trust / Guarantee Card */}
            <div className="flex min-h-[250px] flex-col justify-between rounded-[28px] bg-[#F5F5F7] p-7 lg:col-span-4">
              <div>
                <h3 className="text-lg font-semibold text-zinc-950">Respaldo y envío</h3>
                <p className="mt-1 text-xs leading-relaxed text-zinc-600">
                  Compra protegida con confirmación directa y seguimiento paso a paso.
                </p>
              </div>
              <div className="mt-6 space-y-2.5 text-xs font-medium text-zinc-700">
                <div className="flex items-center gap-2.5 rounded-2xl bg-white px-3.5 py-2.5">
                  <Truck className="h-4 w-4 text-zinc-900" />
                  <span>Envío coordinado a todo el país</span>
                </div>
                <div className="flex items-center gap-2.5 rounded-2xl bg-white px-3.5 py-2.5">
                  <ShieldCheck className="h-4 w-4 text-zinc-900" />
                  <span>Garantía directa de {store.name}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Clean Technical Specifications */}
      {specsList.length > 0 && (
        <section id="especificaciones" className="border-t border-zinc-100 bg-[#FAFAFA] py-20">
          <div className="mx-auto max-w-[960px] px-5 sm:px-8">
            <h2 className="text-2xl font-semibold tracking-tight text-zinc-950 sm:text-3xl">
              Especificaciones técnicas
            </h2>
            <div className="mt-8 grid grid-cols-1 gap-x-10 gap-y-0 divide-y divide-zinc-200/70 sm:grid-cols-2">
              {specsList.slice(0, 12).map((sp, i) => (
                <div key={i} className="flex items-baseline justify-between gap-4 py-4">
                  <span className="text-xs font-medium text-zinc-500">{sp.label}</span>
                  <span className="text-right text-sm font-semibold text-zinc-950">{sp.value}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 7. Verified Reviews Strip */}
      {reviewsList.length > 0 && (
        <section id="opiniones" className="border-t border-zinc-100 bg-white py-16">
          <div className="mx-auto w-full max-w-[1520px] px-5 sm:px-10 lg:px-14">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-semibold tracking-tight text-zinc-950">
                Opiniones verificadas
              </h2>
              <div className="flex items-center gap-1.5 text-sm font-semibold text-zinc-900">
                <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                <span>{Number(product.rating || 4.9).toFixed(1)}</span>
              </div>
            </div>
            <div className="mt-7 grid grid-cols-1 gap-4 md:grid-cols-3">
              {reviewsList.slice(0, 3).map((r, i) => (
                <div key={i} className="rounded-[24px] bg-[#F5F5F7] p-6">
                  <div className="flex items-center gap-0.5 text-amber-400">
                    {Array.from({ length: Math.round(r.rating || 5) }).map((_, k) => (
                      <Star key={k} className="h-3.5 w-3.5 fill-current" />
                    ))}
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-zinc-700">
                    &ldquo;{r.comment}&rdquo;
                  </p>
                  <p className="mt-4 text-xs font-semibold text-zinc-950">
                    {r.author_name || "Comprador verificado"}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 8. Minimalist FAQ */}
      {faqList.length > 0 && (
        <section className="border-t border-zinc-100 bg-white py-16">
          <div className="mx-auto max-w-3xl px-5 sm:px-8">
            <h2 className="text-center text-2xl font-semibold tracking-tight text-zinc-950">
              Preguntas frecuentes
            </h2>
            <div className="mt-7 divide-y divide-zinc-200/80 border-y border-zinc-200/80">
              {faqList.slice(0, 5).map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={idx} className="py-4">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-4 text-left text-sm font-semibold text-zinc-950 cursor-pointer"
                    >
                      <span>{item.question}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-zinc-400 transition-transform ${
                          isOpen ? "rotate-180 text-zinc-900" : ""
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className="mt-2.5 text-sm leading-relaxed text-zinc-600">{item.answer}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 9. Final Clean Conversion Banner → Sends Directly to Storefront */}
      <section className="border-t border-zinc-100 bg-[#F5F5F7] py-20">
        <div className="mx-auto max-w-3xl px-5 text-center sm:px-8">
          <h2 className="text-3xl font-semibold tracking-tight text-zinc-950 sm:text-4xl">
            {heroModelName}
          </h2>
          <p className="mt-3 text-base text-zinc-600">
            Disponible ahora desde{" "}
            <span className="font-semibold text-zinc-950">
              {formatPrice(product.sale_price, product.currency)}
            </span>{" "}
            en {store.name}.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <BuyButton
              label="Ir a la tienda y comprar"
              className="inline-flex items-center justify-center gap-2 rounded-full px-8 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:opacity-90 cursor-pointer"
            />
            {waNumber && (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-full border border-zinc-300 bg-white px-6 py-3.5 text-sm font-semibold text-zinc-900 transition hover:bg-zinc-50"
              >
                <MessageCircle className="h-4 w-4" />
                Consultar por WhatsApp
              </a>
            )}
          </div>
        </div>
      </section>

      <StoreFooterBar storeName={store.name} currency={product.currency} />
    </div>
  );
}
