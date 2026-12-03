"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  CalendarCheck,
  Check,
  CreditCard,
  MessageCircle,
  Minus,
  Plus,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { formatPrice, type LandingPageDetail } from "@/lib/api";
import { resolveTheme } from "@/lib/theme";
import { StoreFooterBar } from "@/components/store-footer-bar";
import type { OnSelectCheckout } from "@/components/public-page-shell";

interface ShowroomRendererProps {
  page: LandingPageDetail;
  previewMode?: boolean;
  onSelectCheckout?: OnSelectCheckout;
}

export function ShowroomRenderer({
  page,
  onSelectCheckout,
}: ShowroomRendererProps) {
  const theme = resolveTheme(page.theme_config);
  const { product, store } = page;

  const images = useMemo(() => {
    const gallerySec = page.sections.find((s) => s.section_type === "gallery");
    const fromSec: string[] = Array.isArray(gallerySec?.content?.images)
      ? gallerySec.content.images
      : [];
    const fromAssets = (product.assets || []).map((a) => a.url);
    return Array.from(new Set([...fromAssets, ...fromSec])).filter(Boolean);
  }, [page.sections, product.assets]);

  const variants =
    product.variants_json && product.variants_json.length > 0
      ? product.variants_json
      : ["Versión Estándar"];

  const [activeImg, setActiveImg] = useState(0);
  const [selectedVariant, setSelectedVariant] = useState(variants[0]);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const heroSec = page.sections.find((s) => s.section_type === "hero");
  const specsSec = page.sections.find((s) => s.section_type === "specifications");
  const faqSec = page.sections.find((s) => s.section_type === "faq");
  const benefitsSec = page.sections.find((s) => s.section_type === "benefits");

  const specHighlights: string[] = Array.isArray(page.theme_config?.spec_highlights) &&
    page.theme_config.spec_highlights.length > 0
      ? page.theme_config.spec_highlights.slice(0, 3)
      : ["Entrega certificada", "Asesoría personalizada", "Garantía oficial"];

  const bentoFeatures: Array<{ eyebrow?: string; title: string; description: string }> =
    Array.isArray(page.theme_config?.bento_features) &&
    page.theme_config.bento_features.length > 0
      ? page.theme_config.bento_features
      : (benefitsSec?.content?.items || []).slice(0, 4).map((b: { title: string; description: string }, i: number) => ({
          eyebrow: `Atributo 0${i + 1}`,
          title: b.title,
          description: b.description,
        }));

  const specs: Array<{ label: string; value: string }> = (
    Array.isArray(specsSec?.content?.items) ? specsSec.content.items : product.specs_json || []
  ).filter(
    (sp: { label: string; value: string }) =>
      !["aliexpress", "temu", "shein", "origen catálogo"].some((bad) =>
        `${sp.label} ${sp.value}`.toLowerCase().includes(bad)
      )
  );

  const faqs: Array<{ question: string; answer: string }> = Array.isArray(faqSec?.content?.items)
    ? faqSec.content.items
    : [];

  const mpAvailable = Boolean(page.mercadopago_payment_link || store.mp_connected);
  const waClean = (page.whatsapp_override || store.whatsapp_number || "").replace(/[^\d]/g, "");

  const handleAdvisor = (channel: "whatsapp" | "mercadopago") => {
    if (onSelectCheckout) {
      onSelectCheckout(channel, selectedVariant, 1, false, product.sale_price);
      return;
    }
    if (channel === "whatsapp" && waClean) {
      const msg = encodeURIComponent(
        `Hola ${store.name}, deseo cotizar / recibir asesoría personalizada sobre ${page.title} (${selectedVariant}).`
      );
      window.open(`https://wa.me/${waClean}?text=${msg}`, "_blank", "noopener,noreferrer");
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0C0F] text-white">
      {/* Sleek Dark Showroom Navbar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0B0C0F]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-15 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <span className="text-sm font-black tracking-tight text-white">{store.name}</span>
            <span className="h-4 w-px bg-white/15" />
            <span className="truncate text-xs text-zinc-400">Showroom Oficial</span>
          </div>
          <button
            type="button"
            onClick={() => handleAdvisor("whatsapp")}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-4 text-xs font-bold text-zinc-950 transition hover:bg-zinc-200 cursor-pointer"
          >
            Cotizar ahora
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Immersive Showroom Hero */}
      <section className="mx-auto max-w-[1440px] px-4 py-14 sm:px-8 lg:py-20">
        <div className="grid items-center gap-10 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-zinc-300">
              <Sparkles className="h-3 w-3" />
              Presentación oficial
            </span>

            <h1 className="text-4xl font-bold leading-[1.06] tracking-tight text-white sm:text-5xl">
              {heroSec?.content?.headline || page.title}
            </h1>

            <p className="text-base leading-relaxed text-zinc-400">
              {heroSec?.content?.subheadline || page.subtitle}
            </p>

            {/* 3 Key Highlights */}
            <div className="grid grid-cols-3 gap-3 border-y border-white/10 py-4">
              {specHighlights.map((item, idx) => (
                <div key={idx} className="text-xs font-semibold text-zinc-200">
                  {item}
                </div>
              ))}
            </div>

            <div className="space-y-3 pt-1">
              <div className="text-xs text-zinc-400">Desde</div>
              <div className="text-3xl font-bold tracking-tight text-white tabular-nums">
                {formatPrice(product.sale_price, product.currency)}
              </div>

              {variants.length > 1 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {variants.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setSelectedVariant(v)}
                      className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                        selectedVariant === v
                          ? "border-white bg-white text-zinc-950"
                          : "border-white/15 bg-white/5 text-zinc-300 hover:border-white/30"
                      }`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => handleAdvisor("whatsapp")}
                  className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-xs font-bold text-zinc-950 transition hover:bg-zinc-200 cursor-pointer"
                >
                  <MessageCircle className="h-4 w-4 text-emerald-600" />
                  Hablar con un asesor por WhatsApp
                </button>
                {mpAvailable && (
                  <button
                    type="button"
                    onClick={() => handleAdvisor("mercadopago")}
                    className="inline-flex h-12 items-center gap-2 rounded-full border border-white/20 bg-white/5 px-5 text-xs font-semibold text-white transition hover:bg-white/10 cursor-pointer"
                  >
                    <CreditCard className="h-4 w-4" />
                    Reservar online
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Panoramic Showcase Image */}
          <div className="lg:col-span-7">
            <div className="overflow-hidden rounded-3xl border border-white/10 bg-zinc-900">
              {images[activeImg] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={images[activeImg]}
                  alt={page.title}
                  className="aspect-[16/10] w-full object-cover"
                />
              ) : (
                <div className="flex aspect-[16/10] items-center justify-center text-sm text-zinc-500">
                  Vista principal del showroom
                </div>
              )}
            </div>

            {images.length > 1 && (
              <div className="mt-3 flex gap-2.5 overflow-x-auto pb-1">
                {images.slice(0, 6).map((src, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setActiveImg(i)}
                    className={`h-16 w-24 shrink-0 overflow-hidden rounded-xl border-2 transition cursor-pointer ${
                      activeImg === i
                        ? "border-white opacity-100"
                        : "border-transparent opacity-55 hover:opacity-100"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Bento Highlights */}
      {bentoFeatures.length > 0 && (
        <section className="border-t border-white/10 bg-[#111216] py-16">
          <div className="mx-auto max-w-[1440px] px-4 sm:px-8">
            <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Detalles y equipamiento
            </h2>
            <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
              {bentoFeatures.map((f, i) => (
                <div
                  key={i}
                  className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 space-y-2"
                >
                  <span className="text-[11px] font-semibold text-zinc-400">
                    {f.eyebrow || `0${i + 1}`}
                  </span>
                  <h3 className="text-base font-bold text-white">{f.title}</h3>
                  <p className="text-xs leading-relaxed text-zinc-400">{f.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Deep Technical Specifications */}
      {specs.length > 0 && (
        <section className="border-t border-white/10 bg-[#0B0C0F] py-16">
          <div className="mx-auto grid max-w-[1440px] gap-10 px-4 sm:px-8 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <p className="text-xs font-semibold text-zinc-500">Ficha técnica</p>
              <h2 className="mt-1.5 text-2xl font-bold text-white">Especificaciones completas</h2>
            </div>
            <div className="divide-y divide-white/10 lg:col-span-8">
              {specs.map((sp, i) => (
                <div key={i} className="grid gap-1 py-4 text-sm sm:grid-cols-3 sm:gap-4">
                  <span className="text-zinc-400">{sp.label}</span>
                  <span className="font-semibold text-white sm:col-span-2">{sp.value}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Direct Advisor Consultation Card */}
      <section className="border-t border-white/10 bg-white py-16 text-zinc-950">
        <div className="mx-auto max-w-4xl px-4 sm:px-8">
          <div className="rounded-3xl border border-zinc-200 bg-[#FAF9F7] p-8 text-center sm:p-12 space-y-5">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-950 text-white">
              <CalendarCheck className="h-5 w-5" />
            </div>
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Recibe cotización y disponibilidad inmediata
            </h2>
            <p className="mx-auto max-w-lg text-sm text-zinc-500">
              Un asesor de {store.name} te compartirá opciones de entrega, garantía y medios de pago directo por WhatsApp.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => handleAdvisor("whatsapp")}
                className="inline-flex h-12 items-center gap-2 rounded-full px-7 text-xs font-bold shadow-sm transition hover:opacity-90 cursor-pointer"
                style={{ backgroundColor: theme.primary, color: theme.primaryFg }}
              >
                <MessageCircle className="h-4 w-4" />
                Solicitar asesoría por WhatsApp
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-5 pt-2 text-xs text-zinc-500">
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                Respuesta en minutos
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                Respaldo oficial de {store.name}
              </span>
            </div>
          </div>

          {faqs.length > 0 && (
            <div className="mt-14 divide-y divide-zinc-200 border-y border-zinc-200">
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
          )}
        </div>
      </section>

      <footer className="bg-white text-zinc-950">
        <StoreFooterBar storeName={store.name} currency={product.currency} />
      </footer>
    </div>
  );
}
