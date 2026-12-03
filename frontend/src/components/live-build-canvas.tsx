"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  CreditCard,
  MessageCircle,
  Palette,
  ShieldCheck,
  Sparkles,
  Star,
  Truck,
} from "lucide-react";
import { formatPrice } from "@/lib/api";

interface LiveBuildCanvasProps {
  /** Backend real readiness flag: false while API/job is still running, true once real data is ready */
  backendReady: boolean;
  activeStepLabel: string;
  storeName?: string;
  previewTitle?: string;
  previewSubtitle?: string;
  previewImages?: string[];
  previewPrice?: number;
  previewComparePrice?: number;
  previewCurrency?: string;
  accentColor?: string;
  primaryFg?: string;
  /** Called once the full 0% -> 100% choreographed construction animation finishes */
  onSequenceComplete?: () => void;
  /** Reports the visual progress (0-100) upward so the left checklist stays 100% synchronized! */
  onVisualProgress?: (pct: number) => void;
}

const CURSOR_STAGES = [
  { min: 0, x: 46, y: 7, label: "Creando cabecera" },
  { min: 16, x: 24, y: 34, label: "Insertando fotos HD" },
  { min: 36, x: 62, y: 26, label: "Escribiendo titular" },
  { min: 56, x: 64, y: 54, label: "Armando combos Pack" },
  { min: 74, x: 64, y: 74, label: "Conectando WhatsApp y MP" },
  { min: 88, x: 48, y: 88, label: "Aplicando toques finales" },
];

export function LiveBuildCanvas({
  backendReady,
  activeStepLabel,
  storeName = "Tu Tienda",
  previewTitle,
  previewSubtitle,
  previewImages = [],
  previewPrice,
  previewComparePrice,
  previewCurrency = "COP",
  accentColor = "#18181b",
  primaryFg = "#ffffff",
  onSequenceComplete,
  onVisualProgress,
}: LiveBuildCanvasProps) {
  // Always starts at 0% on a blank artboard and smoothly plays every stage!
  const [visualPct, setVisualPct] = useState(0);
  const [typedTitle, setTypedTitle] = useState("");
  const [typedDesc, setTypedDesc] = useState("");
  const completedCalledRef = useRef(false);

  // Smooth choreographed progression (~6.5s total from 0% -> 100%).
  // Holds gently at 86% if backend is still running; once backendReady=true, finishes 86% -> 100% smoothly!
  useEffect(() => {
    const timer = setInterval(() => {
      setVisualPct((cur) => {
        const cap = backendReady ? 100 : 86;
        if (cur >= cap) return cur;
        const step = backendReady && cur >= 84 ? 2 : 1.5;
        return Math.min(cap, Number((cur + step).toFixed(1)));
      });
    }, 95);
    return () => clearInterval(timer);
  }, [backendReady]);

  useEffect(() => {
    onVisualProgress?.(Math.round(visualPct));
    if (visualPct >= 100 && backendReady && !completedCalledRef.current) {
      completedCalledRef.current = true;
      const t = setTimeout(() => {
        onSequenceComplete?.();
      }, 420);
      return () => clearTimeout(t);
    }
  }, [visualPct, backendReady, onSequenceComplete, onVisualProgress]);

  const targetTitle = previewTitle || "Diseño pensado para elevar tu rutina diaria";
  const targetDesc =
    previewSubtitle ||
    `Calidad seleccionada con envío coordinado y respaldo directo de ${storeName}.`;

  // Reset typed text cleanly if real product title arrives while typing
  useEffect(() => {
    if (previewTitle && typedTitle && !previewTitle.startsWith(typedTitle)) {
      setTypedTitle("");
    }
  }, [previewTitle, typedTitle]);

  // Live typewriter for REAL headline starting at 36%
  useEffect(() => {
    if (visualPct < 36) return;
    if (typedTitle.length >= targetTitle.length) return;
    const t = setTimeout(() => {
      setTypedTitle(targetTitle.slice(0, typedTitle.length + 2));
    }, 22);
    return () => clearTimeout(t);
  }, [visualPct, typedTitle, targetTitle]);

  // Live typewriter for REAL description starting at 46%
  useEffect(() => {
    if (visualPct < 46) return;
    if (typedDesc.length >= targetDesc.length) return;
    const t = setTimeout(() => {
      setTypedDesc(targetDesc.slice(0, typedDesc.length + 3));
    }, 18);
    return () => clearTimeout(t);
  }, [visualPct, typedDesc, targetDesc]);

  const currentCursor =
    [...CURSOR_STAGES].reverse().find((s) => visualPct >= s.min) || CURSOR_STAGES[0];

  const primaryColor = visualPct >= 58 ? accentColor : "#18181b";
  const effectiveFg = visualPct >= 58 ? primaryFg : "#ffffff";
  const basePrice = previewPrice || 89900;
  const comparePrice = previewComparePrice || Math.round(basePrice * 1.25);
  const roundedPct = Math.round(visualPct);

  return (
    <div className="flex h-full w-full flex-col gap-2.5">
      {/* Artboard Top Frame Info */}
      <div className="flex items-center justify-between px-1 text-[11px] font-medium text-zinc-500">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-indigo-400 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-indigo-500" />
          </span>
          <span className="font-semibold text-zinc-700">{storeName} · Construyendo en vivo</span>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200/90 bg-white/95 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-700 shadow-2xs">
          <Sparkles className="h-3 w-3 text-indigo-500" />
          <span>{currentCursor.label}</span>
          <span className="tabular-nums text-indigo-600">{roundedPct}%</span>
        </div>
      </div>

      {/* BLANK ARTBOARD CONSTRUCTING REAL PAGE ELEMENT BY ELEMENT */}
      <div className="relative min-h-0 flex-1 overflow-hidden rounded-2xl border border-zinc-200/90 bg-white shadow-[0_24px_70px_-24px_rgba(15,23,42,0.12)]">
        {/* Subtle blueprint grid on empty artboard */}
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(#e4e4e7_1px,transparent_1px)] [background-size:24px_24px] transition-opacity duration-700"
          style={{ opacity: visualPct > 82 ? 0.1 : 0.65 }}
        />

        <div className="relative z-10 h-full w-full overflow-y-auto">
          {/* STAGE 1 (5%+): Announcement + Navbar */}
          {visualPct >= 5 ? (
            <div className="animate-aplyfy-slide">
              <div
                className="relative overflow-hidden px-4 py-2 text-center text-[11px] font-semibold transition-colors duration-700"
                style={{ backgroundColor: primaryColor, color: effectiveFg }}
              >
                <div className="animate-aplyfy-shimmer pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent" />
                <span className="relative z-10">
                  Envío coordinado a todo el país · Compra protegida
                </span>
              </div>

              <div className="flex items-center justify-between border-b border-zinc-100 bg-white/95 px-6 py-3.5">
                <span className="text-sm font-black tracking-tight text-zinc-950">{storeName}</span>
                <div className="flex items-center gap-3 text-[11px] text-zinc-500">
                  <span className="hidden sm:inline">Galería</span>
                  <span className="hidden sm:inline">Beneficios</span>
                  <span className="hidden sm:inline">Opiniones</span>
                  <span
                    className="rounded-full px-3 py-1 font-semibold transition-colors duration-700"
                    style={{ backgroundColor: primaryColor, color: effectiveFg }}
                  >
                    Comprar
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="m-5 flex h-14 items-center justify-center rounded-xl border-2 border-dashed border-indigo-300/80 bg-indigo-50/30 text-xs font-medium text-indigo-600">
              {activeStepLabel}...
            </div>
          )}

          {/* MAIN HERO GRID */}
          <div className="mx-auto grid max-w-5xl items-start gap-8 p-6 sm:p-10 md:grid-cols-12">
            {/* STAGE 2 (16%+): Left Real Product Gallery */}
            <div className="space-y-3 md:col-span-6">
              {visualPct >= 16 ? (
                <div
                  className={`animate-aplyfy-slide relative rounded-2xl p-1 transition-all duration-500 ${
                    visualPct < 36 ? "ring-2 ring-indigo-500/50 ring-offset-2" : "ring-0"
                  }`}
                >
                  {visualPct < 36 && (
                    <span className="absolute -top-3 left-3 z-20 rounded bg-indigo-600 px-1.5 py-0.5 text-[9px] font-semibold text-white shadow-xs">
                      Galería HD
                    </span>
                  )}

                  <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-[#F4F4F5]">
                    {previewImages[0] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={previewImages[0]}
                        alt={targetTitle}
                        className="animate-aplyfy-fade h-full w-full object-cover"
                      />
                    ) : (
                      <div className="animate-stitch-wave flex h-full w-full flex-col items-center justify-center gap-2.5 bg-gradient-to-br from-zinc-100 via-indigo-50/70 to-amber-50/60 p-6 text-center">
                        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white shadow-sm">
                          <Palette className="h-5 w-5 text-indigo-600" />
                        </div>
                        <span className="text-xs font-semibold text-zinc-700">
                          Renderizando fotografía principal...
                        </span>
                      </div>
                    )}

                    {visualPct < 42 && (
                      <div className="animate-aplyfy-scan pointer-events-none absolute inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-indigo-500 to-transparent shadow-[0_0_14px_rgba(99,102,241,0.7)]" />
                    )}

                    {visualPct >= 28 && (
                      <span
                        className="animate-aplyfy-fade absolute top-3 left-3 rounded-full px-2.5 py-1 text-[10px] font-semibold shadow-xs"
                        style={{ backgroundColor: primaryColor, color: effectiveFg }}
                      >
                        Ahorras 20%
                      </span>
                    )}
                  </div>

                  {/* Real Thumbnails snapping in one by one */}
                  {visualPct >= 22 && (
                    <div className="mt-3 grid grid-cols-4 gap-2.5">
                      {[0, 1, 2, 3].map((i) =>
                        visualPct >= 22 + i * 3.5 ? (
                          <div
                            key={i}
                            className="animate-aplyfy-slide relative aspect-square overflow-hidden rounded-xl border border-zinc-200/80 bg-[#F5F5F5]"
                          >
                            {previewImages[i] ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={previewImages[i]}
                                alt=""
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="animate-aplyfy-shimmer pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/75 to-transparent" />
                            )}
                          </div>
                        ) : (
                          <div
                            key={i}
                            className="aspect-square rounded-xl border border-dashed border-zinc-200"
                          />
                        )
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex aspect-square w-full items-center justify-center rounded-2xl border-2 border-dashed border-zinc-200/90 bg-zinc-50/40 text-xs text-zinc-400">
                  Espacio de galería
                </div>
              )}
            </div>

            {/* RIGHT COLUMN: Copy -> Packs -> Checkout */}
            <div className="space-y-4 md:col-span-6">
              {/* STAGE 3 (36%+): Real Headline & Price */}
              {visualPct >= 36 && (
                <div
                  className={`animate-aplyfy-slide relative space-y-3 rounded-2xl p-2 transition-all duration-500 ${
                    visualPct < 56 ? "ring-2 ring-indigo-500/50 bg-indigo-50/15" : "ring-0"
                  }`}
                >
                  {visualPct < 56 && (
                    <span className="absolute -top-3 left-3 rounded bg-indigo-600 px-1.5 py-0.5 text-[9px] font-semibold text-white shadow-xs">
                      Copy comercial IA
                    </span>
                  )}

                  <div className="flex items-center gap-2 text-xs">
                    <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-700">
                      Diseño editorial IA
                    </span>
                    <div className="flex items-center gap-0.5 text-amber-400">
                      {[0, 1, 2, 3, 4].map((i) => (
                        <Star key={i} className="h-3.5 w-3.5 fill-current" />
                      ))}
                    </div>
                    <span className="text-[11px] font-semibold text-zinc-500">4.9</span>
                  </div>

                  <h2 className="min-h-[3.5rem] text-2xl font-bold leading-tight tracking-tight text-zinc-950">
                    <span>{typedTitle}</span>
                    {typedTitle.length < targetTitle.length && (
                      <span className="animate-aplyfy-caret ml-0.5 inline-block h-5 w-[2px] translate-y-0.5 bg-indigo-600 align-baseline" />
                    )}
                  </h2>

                  {visualPct >= 46 && (
                    <p className="min-h-[2.5rem] text-sm leading-relaxed text-zinc-500">
                      {typedDesc}
                    </p>
                  )}

                  {visualPct >= 50 && (
                    <div className="animate-aplyfy-slide flex items-baseline gap-2.5 pt-1">
                      <span className="text-2xl font-bold tracking-tight text-zinc-950 tabular-nums">
                        {formatPrice(basePrice, previewCurrency)}
                      </span>
                      <span className="text-sm text-zinc-400 line-through tabular-nums">
                        {formatPrice(comparePrice, previewCurrency)}
                      </span>
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                        Oferta activa
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* STAGE 4 (56%+): Real Volume Packs */}
              {visualPct >= 56 && (
                <div
                  className={`relative space-y-2 rounded-2xl p-2 transition-all duration-500 ${
                    visualPct < 74 ? "ring-2 ring-indigo-500/50 bg-indigo-50/15" : "ring-0"
                  }`}
                >
                  {visualPct < 74 && (
                    <span className="absolute -top-3 left-3 rounded bg-indigo-600 px-1.5 py-0.5 text-[9px] font-semibold text-white shadow-xs">
                      Combos por volumen
                    </span>
                  )}

                  {[
                    {
                      label: "1 unidad",
                      tag: null,
                      sub: "Precio estándar",
                      price: basePrice,
                      at: 56,
                      active: false,
                    },
                    {
                      label: "Pack x2 unidades",
                      tag: "Más elegido",
                      sub: "Ahorras 15%",
                      price: Math.round(basePrice * 2 * 0.85),
                      at: 62,
                      active: true,
                    },
                    {
                      label: "Pack x3 · Envío prioritario",
                      tag: "Mejor ahorro",
                      sub: "Ahorras 25%",
                      price: Math.round(basePrice * 3 * 0.75),
                      at: 68,
                      active: false,
                    },
                  ].map((pack) =>
                    visualPct >= pack.at ? (
                      <div
                        key={pack.label}
                        className="animate-aplyfy-slide flex items-center justify-between rounded-xl border-2 px-3.5 py-2.5 transition-colors duration-500"
                        style={{
                          borderColor: pack.active ? primaryColor : "#e4e4e7",
                          backgroundColor: pack.active ? "#fafafa" : "#ffffff",
                        }}
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className="flex h-4 w-4 items-center justify-center rounded-full border"
                            style={
                              pack.active
                                ? {
                                    backgroundColor: primaryColor,
                                    borderColor: primaryColor,
                                    color: effectiveFg,
                                  }
                                : { borderColor: "#d4d4d8" }
                            }
                          >
                            {pack.active && <Check className="h-2.5 w-2.5" />}
                          </span>
                          <div>
                            <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-950">
                              {pack.label}
                              {pack.tag && (
                                <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                                  {pack.tag}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-zinc-400">{pack.sub}</div>
                          </div>
                        </div>
                        <span className="text-xs font-bold text-zinc-950 tabular-nums">
                          {formatPrice(pack.price, previewCurrency)}
                        </span>
                      </div>
                    ) : null
                  )}
                </div>
              )}

              {/* STAGE 5 (74%+): Checkout Buttons */}
              {visualPct >= 74 && (
                <div
                  className={`animate-aplyfy-slide relative space-y-2 rounded-2xl p-2 transition-all duration-500 ${
                    visualPct < 88 ? "ring-2 ring-indigo-500/50 bg-indigo-50/15" : "ring-0"
                  }`}
                >
                  {visualPct < 88 && (
                    <span className="absolute -top-3 left-3 rounded bg-indigo-600 px-1.5 py-0.5 text-[9px] font-semibold text-white shadow-xs">
                      Checkout directo
                    </span>
                  )}

                  <div
                    className="relative flex h-11 w-full items-center justify-center gap-2 overflow-hidden rounded-xl text-xs font-bold shadow-sm transition-colors duration-500"
                    style={{ backgroundColor: primaryColor, color: effectiveFg }}
                  >
                    <div className="animate-aplyfy-shimmer pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent" />
                    <MessageCircle className="h-4 w-4" />
                    Pedir ahora por WhatsApp · {formatPrice(basePrice, previewCurrency)}
                  </div>

                  {visualPct >= 80 && (
                    <div className="animate-aplyfy-slide flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-800">
                      <CreditCard className="h-3.5 w-3.5 text-zinc-500" />
                      Pagar online con Mercado Pago
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* STAGE 6 (84%+): Benefits Strip */}
          {visualPct >= 84 && (
            <div className="animate-aplyfy-slide mx-auto grid max-w-5xl gap-4 border-t border-zinc-100 px-6 py-6 sm:grid-cols-3 sm:px-10">
              {[
                { icon: Truck, title: "Envío coordinado", desc: "Seguimiento directo por WhatsApp" },
                { icon: ShieldCheck, title: "Compra protegida", desc: "Respaldo real de la tienda" },
                { icon: MessageCircle, title: "Atención inmediata", desc: "Asesoría personalizada" },
              ].map((b) => (
                <div key={b.title} className="flex items-start gap-2.5 rounded-xl bg-zinc-50/80 p-3">
                  <b.icon className="mt-0.5 h-4 w-4 shrink-0 text-zinc-700" />
                  <div>
                    <div className="text-xs font-bold text-zinc-900">{b.title}</div>
                    <div className="text-[11px] text-zinc-500">{b.desc}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* LIVE SYNCHRONIZED AI DESIGNER CURSOR */}
        <div
          className="pointer-events-none absolute z-30 transition-all duration-700 ease-out"
          style={{
            left: `${currentCursor.x}%`,
            top: `${currentCursor.y}%`,
          }}
        >
          <div className="flex items-start gap-1">
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5 drop-shadow-[0_4px_10px_rgba(79,70,229,0.45)]"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M4 3.5L19.5 10.8L12.6 12.9L9.8 19.8L4 3.5Z"
                fill="#4f46e5"
                stroke="#ffffff"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
            </svg>
            <span className="mt-3 whitespace-nowrap rounded-full bg-indigo-600 px-2.5 py-0.5 text-[10px] font-semibold text-white shadow-md">
              Aplyfy IA · {currentCursor.label}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
