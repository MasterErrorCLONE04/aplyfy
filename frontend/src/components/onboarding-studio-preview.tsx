"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CreditCard,
  Eye,
  Link2,
  Loader2,
  Lock,
  MessageCircle,
  Monitor,
  Palette,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
  Truck,
} from "lucide-react";
import { toast } from "sonner";
import { apiFetch, formatPrice, type AgentJob, type Store, type User } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StitchRevealOverlay } from "@/components/stitch-reveal-overlay";

interface OnboardingStudioPreviewProps {
  promptText: string;
  selectedMode: "full_store" | "product_page" | "presell" | "bundle";
  onBack: () => void;
}

interface ExtractedPreviewData {
  title: string;
  description: string;
  images: string[];
  variants: string[];
  specs?: Array<{ label: string; value: string }>;
  reviews?: Array<{ author_name: string; rating: number; comment: string; images?: string[] }>;
  rating: number;
  review_count: number;
  sale_price: number;
  compare_at_price: number;
  currency: string;
  palette: {
    primary: string;
    primary_fg: string;
    accent: string;
    surface: string;
    surface_border?: string;
    badge_bg?: string;
    badge_text?: string;
    extracted_swatches?: string[];
  };
}

const ONBOARDING_STEPS = [
  { id: "analyze", label: "Extrayendo producto, fotos y reseñas", targetPct: 28 },
  { id: "copy", label: "Redactando copy, beneficios y packs", targetPct: 58 },
  { id: "design", label: "Detectando paleta de colores real", targetPct: 82 },
  { id: "checkout", label: "Preparando checkout WhatsApp y Mercado Pago", targetPct: 100 },
];

const MODE_META = {
  full_store: { tone: "premium_minimalista", layoutVariant: "auto" },
  product_page: { tone: "premium_minimalista", layoutVariant: "editorial" },
  presell: { tone: "cercano_latam", layoutVariant: "editorial" },
  bundle: { tone: "conversion_directa", layoutVariant: "boutique" },
};

export function OnboardingStudioPreview({
  promptText,
  selectedMode,
  onBack,
}: OnboardingStudioPreviewProps) {
  const router = useRouter();
  const { loginWithToken } = useAuth();

  const [progress, setProgress] = useState(0);
  const [previewData, setPreviewData] = useState<ExtractedPreviewData | null>(null);
  const [extractionFinished, setExtractionFinished] = useState(false);
  const [sequenceComplete, setSequenceComplete] = useState(false);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [selectedPack, setSelectedPack] = useState<1 | 2 | 3>(1);
  const [selectedVariant, setSelectedVariant] = useState(0);
  const [deviceMode, setDeviceMode] = useState<"desktop" | "mobile">("desktop");

  const [showAuthGate, setShowAuthGate] = useState(false);
  const [authMode, setAuthMode] = useState<"register" | "login">("register");

  // Auth form fields
  const [fullName, setFullName] = useState("");
  const [storeName, setStoreName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const detectedUrls = useMemo(() => {
    const matches = promptText.match(/https?:\/\/[^\s,]+/g) || [];
    return Array.from(new Set(matches.map((u) => u.trim()))).slice(0, 15);
  }, [promptText]);

  const inlinePrice = useMemo(() => {
    const stripped = promptText.replace(/https?:\/\/[^\s,]+/g, " ").trim();
    const m = stripped.match(/(?:^|\s)\$?\s*([0-9][0-9.,]{1,12})(?:\s|$)/);
    if (!m) return undefined;
    const raw = m[1].replace(/\.(?=\d{3}(?:\D|$))/g, "").replace(",", ".");
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? num : undefined;
  }, [promptText]);

  // Call real backend preview extractor when a URL is provided
  useEffect(() => {
    let cancelled = false;

    if (detectedUrls.length === 0) {
      const fallbackTimer = setTimeout(() => {
        if (cancelled) return;
        setPreviewData({
          title: promptText.slice(0, 72) || "Tu nueva tienda profesional con IA",
          description:
            "Página comercial diseñada automáticamente con beneficios claros, packs por volumen y checkout directo.",
          images: [],
          variants: ["Edición Estándar", "Pack Completo"],
          rating: 4.9,
          review_count: 142,
          sale_price: inlinePrice || 89900,
          compare_at_price: Math.round((inlinePrice || 89900) * 1.25),
          currency: "COP",
          palette: {
            primary: "#18181b",
            primary_fg: "#ffffff",
            accent: "#3f3f46",
            surface: "#f4f4f5",
            extracted_swatches: ["#18181b", "#3f3f46", "#71717a", "#e4e4e7"],
          },
        });
        setExtractionFinished(true);
      }, 2200);
      return () => {
        cancelled = true;
        clearTimeout(fallbackTimer);
      };
    }

    apiFetch<ExtractedPreviewData>(
      "/public/preview-extract",
      {
        method: "POST",
        body: JSON.stringify({
          url: detectedUrls[0],
          currency: "COP",
        }),
      },
      false
    )
      .then((data) => {
        if (cancelled) return;
        const finalPrice = inlinePrice || data.sale_price;
        setPreviewData({
          ...data,
          sale_price: finalPrice,
          compare_at_price: inlinePrice
            ? Math.round(inlinePrice * 1.25)
            : data.compare_at_price,
        });
        setExtractionFinished(true);
      })
      .catch(() => {
        if (cancelled) return;
        setExtractionFinished(true);
      });

    return () => {
      cancelled = true;
    };
  }, [detectedUrls, inlinePrice, promptText]);

  // Open the onboarding signup card smoothly right after the full construction animation finishes
  useEffect(() => {
    if (sequenceComplete && !showAuthGate) {
      const t = setTimeout(() => setShowAuthGate(true), 900);
      return () => clearTimeout(t);
    }
  }, [sequenceComplete, showAuthGate]);

  const activeStep =
    ONBOARDING_STEPS.find((s) => progress < s.targetPct) ||
    ONBOARDING_STEPS[ONBOARDING_STEPS.length - 1];

  const handleAuthAndLaunch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);

    try {
      let res: { access_token: string; user: User };
      if (authMode === "register") {
        res = await apiFetch<{ access_token: string; user: User }>(
          "/auth/register",
          {
            method: "POST",
            body: JSON.stringify({
              full_name: fullName.trim(),
              store_name: storeName.trim() || undefined,
              email: email.trim(),
              password,
            }),
          },
          false
        );
      } else {
        res = await apiFetch<{ access_token: string; user: User }>(
          "/auth/login",
          {
            method: "POST",
            body: JSON.stringify({
              email: email.trim(),
              password,
            }),
          },
          false
        );
      }

      loginWithToken(res.access_token, res.user);
      if (typeof window !== "undefined") {
        window.sessionStorage.removeItem("aplyfy_pending_prompt");
      }

      try {
        const stores = await apiFetch<Store[]>("/stores");
        const storeId = stores[0]?.id;
        if (storeId) {
          const cfg = MODE_META[selectedMode] || MODE_META.product_page;

          // Multi-URL collection -> launch collection job
          if (detectedUrls.length > 1) {
            const job = await apiFetch<AgentJob>("/jobs/import-collection", {
              method: "POST",
              body: JSON.stringify({
                store_id: storeId,
                source_urls: detectedUrls,
                tone: cfg.tone,
                layout_variant: cfg.layoutVariant,
                margin_percent: 45,
              }),
            });
            toast.success("¡Cuenta lista! Guardando tu tienda completa...");
            router.push(`/dashboard/crear?jobId=${job.id}`);
            return;
          }

          // Single product or prompt ALREADY generated in onboarding -> claim & save INSTANTLY (zero restart!)
          if (previewData) {
            const claimed = await apiFetch<{ landing_page_id: string }>(
              "/pages/claim-preview",
              {
                method: "POST",
                body: JSON.stringify({
                  store_id: storeId,
                  title: previewData.title,
                  description: previewData.description,
                  source_url: detectedUrls[0] || undefined,
                  images: previewData.images,
                  variants: previewData.variants,
                  specs: previewData.specs || [],
                  reviews: previewData.reviews || [],
                  rating: previewData.rating,
                  review_count: previewData.review_count,
                  sale_price: previewData.sale_price,
                  compare_at_price: previewData.compare_at_price,
                  currency: previewData.currency,
                  palette: previewData.palette,
                  tone: cfg.tone,
                  layout_variant: cfg.layoutVariant,
                }),
              }
            );
            toast.success("¡Tu página ya está guardada en tu Studio!");
            router.push(`/dashboard/editor/${claimed.landing_page_id}`);
            return;
          }
        }
      } catch {
        // Fall through to Studio
      }

      toast.success("¡Cuenta lista! Bienvenido a Aplyfy.");
      router.push("/dashboard/crear");
    } catch (err) {
      setSubmitting(false);
      toast.error(
        err instanceof Error
          ? err.message
          : authMode === "register"
            ? "No se pudo crear tu cuenta"
            : "Credenciales incorrectas"
      );
    }
  };

  const palette = previewData?.palette || {
    primary: "#18181b",
    primary_fg: "#ffffff",
    accent: "#3f3f46",
    surface: "#f4f4f5",
    extracted_swatches: [],
  };

  const basePrice = previewData?.sale_price || 89900;
  const packPrices = {
    1: basePrice,
    2: Math.round(basePrice * 2 * 0.85),
    3: Math.round(basePrice * 3 * 0.75),
  };

  return (
    <div className="fixed inset-0 z-50 flex h-screen w-full overflow-hidden bg-[#F7F6F3] text-zinc-950">
      {/* LEFT PANEL: Live AI Build Progress + Extracted Palette */}
      <aside className="hidden h-full w-[340px] shrink-0 flex-col border-r border-zinc-200/90 bg-white md:flex lg:w-[370px]">
        <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-zinc-100 px-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition hover:bg-zinc-50 hover:text-zinc-950 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Volver
          </button>

          <div className="flex min-w-0 items-center gap-2 rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-800">
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                progress >= 100 ? "bg-emerald-500" : "animate-pulse bg-zinc-900"
              }`}
            />
            <span className="truncate">
              {progress >= 100 ? "Vista previa lista" : activeStep.label}
            </span>
            <span className="shrink-0 font-semibold tabular-nums text-zinc-500">
              {progress}%
            </span>
          </div>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-4 py-5">
          {/* User Prompt Bubble */}
          <div className="rounded-2xl bg-zinc-950 px-3.5 py-3 text-xs leading-relaxed text-zinc-100">
            <div className="mb-1 flex items-center gap-1.5 text-[10px] font-medium text-zinc-400">
              <Link2 className="h-3 w-3" />
              Tu solicitud
            </div>
            <p className="line-clamp-3 break-words [overflow-wrap:anywhere]">
              {detectedUrls.length > 0
                ? detectedUrls.map((u) => u.split("?")[0]).join("\n")
                : promptText}
            </p>
          </div>

          <p className="text-[13px] leading-relaxed text-zinc-600">
            {progress >= 100
              ? "Extrajimos las fotos, la paleta de colores real y armamos tu página de venta. Regístrate gratis para guardarla y editarla."
              : "Estoy analizando tu producto y armando la página en vivo. Mira cómo cobra vida a la derecha."}
          </p>

          {/* Checklist Steps */}
          <div className="space-y-3">
            {ONBOARDING_STEPS.map((step, idx) => {
              const isDone = progress >= step.targetPct;
              const prevDone = idx === 0 || progress >= ONBOARDING_STEPS[idx - 1].targetPct;
              const isCurrent = !isDone && prevDone;

              return (
                <div key={step.id} className="flex items-start gap-2.5">
                  <div className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center">
                    {isDone ? (
                      <Check className="h-3.5 w-3.5 text-zinc-900" />
                    ) : isCurrent ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-900" />
                    ) : (
                      <span className="h-1.5 w-1.5 rounded-full bg-zinc-200" />
                    )}
                  </div>
                  <span
                    className={`text-[13px] leading-snug ${
                      isDone
                        ? "font-medium text-zinc-500"
                        : isCurrent
                          ? "font-semibold text-zinc-950"
                          : "text-zinc-400"
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Progress Bar */}
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-[11px] text-zinc-500">
              <span>Progreso</span>
              <span className="font-semibold tabular-nums text-zinc-900">{progress}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
              <div
                className="h-full rounded-full bg-zinc-950 transition-all duration-200"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          {/* Extracted Real Color Swatches */}
          {palette.extracted_swatches && palette.extracted_swatches.length > 0 && (
            <div className="rounded-2xl border border-zinc-200/80 bg-zinc-50/70 p-3.5 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800">
                <Palette className="h-3.5 w-3.5 text-zinc-500" />
                Paleta detectada de tus fotos
              </div>
              <div className="flex items-center gap-2">
                {palette.extracted_swatches.slice(0, 5).map((hex) => (
                  <span
                    key={hex}
                    title={hex}
                    className="h-6 w-6 rounded-full border border-white shadow-xs ring-1 ring-black/10"
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="border-t border-zinc-100 p-3.5">
          <button
            type="button"
            onClick={() => setShowAuthGate(true)}
            className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-zinc-950 text-xs font-semibold text-white transition hover:bg-zinc-800 cursor-pointer"
          >
            Crear cuenta gratis y guardar
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </aside>

      {/* RIGHT CANVAS: Real Extracted Product Preview + Onboarding Signup Gate */}
      <div className="relative flex min-w-0 flex-1 flex-col bg-[#FAF9F7] bg-[radial-gradient(#e4e4e2_1px,transparent_1px)] [background-size:20px_20px]">
        {/* Top Floating Studio Pill */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-2 px-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 md:hidden cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Volver
          </button>

          <div className="mx-auto flex items-center gap-1.5 rounded-full border border-zinc-200/90 bg-white/95 px-2.5 py-1 shadow-xs">
            <button
              type="button"
              onClick={() => setDeviceMode("desktop")}
              title="Escritorio"
              className={`flex h-7 w-7 items-center justify-center rounded-full transition cursor-pointer ${
                deviceMode === "desktop"
                  ? "bg-zinc-950 text-white"
                  : "text-zinc-500 hover:text-zinc-950"
              }`}
            >
              <Monitor className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setDeviceMode("mobile")}
              title="Móvil"
              className={`flex h-7 w-7 items-center justify-center rounded-full transition cursor-pointer ${
                deviceMode === "mobile"
                  ? "bg-zinc-950 text-white"
                  : "text-zinc-500 hover:text-zinc-950"
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" />
            </button>
            <span className="h-4 w-px bg-zinc-200" />
            <span className="max-w-[180px] sm:max-w-[260px] truncate px-1 text-xs font-medium text-zinc-600">
              {previewData?.title || "aplyfy.app/tienda/tu-marca"}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowAuthGate(true)}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-zinc-950 px-3.5 text-xs font-semibold text-white shadow-xs transition hover:bg-zinc-800 cursor-pointer"
          >
            Guardar página
          </button>
        </header>

        {/* Canvas Viewport */}
        <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden px-4 pb-4">
          <div
            className={`relative h-full overflow-y-auto rounded-2xl border border-zinc-200/90 bg-white shadow-[0_20px_60px_-20px_rgba(0,0,0,0.09)] transition-all duration-300 ${
              deviceMode === "mobile" ? "w-[390px] max-w-full" : "w-full"
            }`}
          >
            {/* Preview Top Announcement Bar */}
            <div
              className="px-4 py-2 text-center text-[11px] font-semibold"
              style={{ backgroundColor: palette.primary, color: palette.primary_fg }}
            >
              Vista previa interactiva · Envío protegido a todo el país
            </div>

            {previewData && (
              /* REAL LIVE EXTRACTED PRODUCT PREVIEW (Real DOM components animate in one by one!) */
              <main className={!sequenceComplete ? "aplyfy-live-assemble" : undefined}>
              <div
                className={`mx-auto grid max-w-5xl items-start gap-8 p-6 sm:p-10 ${
                  deviceMode === "mobile" ? "grid-cols-1" : "md:grid-cols-12"
                }`}
              >
                {/* Real Product Photo Gallery */}
                <div className={deviceMode === "mobile" ? "space-y-3" : "space-y-3 md:col-span-6"}>
                  <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-[#F5F5F5]">
                    {previewData.images[activeImageIdx] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={previewData.images[activeImageIdx]}
                        alt={previewData.title}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-zinc-400">
                        <Sparkles className="h-8 w-8" />
                        <span className="text-xs font-medium">Tu foto principal aquí</span>
                      </div>
                    )}
                    <span
                      className="absolute top-3 left-3 rounded-full px-2.5 py-1 text-[11px] font-semibold shadow-xs"
                      style={{ backgroundColor: palette.primary, color: palette.primary_fg }}
                    >
                      Ahorras 20%
                    </span>
                  </div>

                  {previewData.images.length > 1 && (
                    <div className="grid grid-cols-5 gap-2">
                      {previewData.images.slice(0, 5).map((src, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setActiveImageIdx(i)}
                          className={`aspect-square overflow-hidden rounded-xl border-2 bg-[#F5F5F5] transition cursor-pointer ${
                            activeImageIdx === i
                              ? "border-zinc-950"
                              : "border-transparent opacity-75 hover:opacity-100"
                          }`}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={src} alt="" className="h-full w-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Real Copy, Price, Variants & Packs */}
                <div className={deviceMode === "mobile" ? "space-y-4" : "space-y-4 md:col-span-6"}>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                      style={{
                        backgroundColor: palette.badge_bg || palette.surface || "#f4f4f5",
                        color: palette.badge_text || palette.primary,
                      }}
                    >
                      Diseño editorial IA
                    </span>
                    <div className="flex items-center gap-1 text-zinc-700">
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                      <span className="font-semibold">{previewData.rating}</span>
                      <span className="text-zinc-400">({previewData.review_count})</span>
                    </div>
                  </div>

                  <h1 className="text-2xl font-bold leading-tight tracking-tight text-zinc-950 sm:text-3xl">
                    {previewData.title}
                  </h1>

                  {previewData.description && (
                    <p className="text-sm leading-relaxed text-zinc-500">
                      {previewData.description}
                    </p>
                  )}

                  {/* Price */}
                  <div className="flex flex-wrap items-baseline gap-2.5 pt-1">
                    <span className="text-2xl font-bold tracking-tight text-zinc-950 tabular-nums">
                      {formatPrice(packPrices[selectedPack], previewData.currency)}
                    </span>
                    <span className="text-sm text-zinc-400 line-through tabular-nums">
                      {formatPrice(
                        Math.round(previewData.compare_at_price * selectedPack),
                        previewData.currency
                      )}
                    </span>
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                      Oferta activa
                    </span>
                  </div>

                  {/* Variants */}
                  {previewData.variants.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-xs font-medium text-zinc-500">Presentación</div>
                      <div className="flex flex-wrap gap-1.5">
                        {previewData.variants.map((v, idx) => (
                          <button
                            key={v}
                            type="button"
                            onClick={() => setSelectedVariant(idx)}
                            className="rounded-full border px-3 py-1 text-xs font-semibold transition cursor-pointer"
                            style={
                              selectedVariant === idx
                                ? {
                                    backgroundColor: palette.primary,
                                    color: palette.primary_fg,
                                    borderColor: palette.primary,
                                  }
                                : { borderColor: "#e4e4e7", color: "#3f3f46" }
                            }
                          >
                            {v}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Volume Packs */}
                  <div className="space-y-2 pt-1">
                    <div className="text-xs font-semibold text-zinc-700">
                      Combos con descuento por volumen
                    </div>
                    {(
                      [
                        { qty: 1 as const, label: "1 unidad", tag: null, sub: "Precio estándar" },
                        {
                          qty: 2 as const,
                          label: "Pack x2 unidades",
                          tag: "Más elegido",
                          sub: "Ahorras 15% en tu pedido",
                        },
                        {
                          qty: 3 as const,
                          label: "Pack x3 · Envío prioritario",
                          tag: "Mejor ahorro",
                          sub: "Ahorras 25% en tu pedido",
                        },
                      ] as const
                    ).map((pack) => {
                      const active = selectedPack === pack.qty;
                      return (
                        <button
                          key={pack.qty}
                          type="button"
                          onClick={() => setSelectedPack(pack.qty)}
                          className="flex w-full items-center justify-between rounded-xl border-2 px-3.5 py-2.5 text-left transition cursor-pointer"
                          style={{
                            borderColor: active ? palette.primary : "#e4e4e7",
                            backgroundColor: active ? `${palette.surface || "#f4f4f5"}66` : "#fff",
                          }}
                        >
                          <div>
                            <div className="flex items-center gap-2 text-xs font-bold text-zinc-950">
                              {pack.label}
                              {pack.tag && (
                                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                                  {pack.tag}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-zinc-500">{pack.sub}</div>
                          </div>
                          <span className="text-xs font-bold text-zinc-950 tabular-nums">
                            {formatPrice(packPrices[pack.qty], previewData.currency)}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* CTAs */}
                  <div className="space-y-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowAuthGate(true)}
                      className="flex h-12 w-full items-center justify-center gap-2 rounded-xl text-xs font-bold shadow-sm transition hover:opacity-95 cursor-pointer"
                      style={{ backgroundColor: palette.primary, color: palette.primary_fg }}
                    >
                      <MessageCircle className="h-4 w-4" />
                      Pedir ahora por WhatsApp ·{" "}
                      {formatPrice(packPrices[selectedPack], previewData.currency)}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAuthGate(true)}
                      className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-800 transition hover:bg-zinc-50 cursor-pointer"
                    >
                      <CreditCard className="h-3.5 w-3.5" />
                      Pagar online con Mercado Pago
                    </button>
                  </div>

                  {/* Trust line */}
                  <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px] text-zinc-500">
                    <span className="inline-flex items-center gap-1">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                      Compra protegida
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Truck className="h-3.5 w-3.5 text-zinc-600" />
                      Envío coordinado
                    </span>
                  </div>
                </div>
              </div>
              </main>
            )}
          </div>

          {!sequenceComplete && (
            <div
              className={`pointer-events-none absolute inset-y-0 pb-4 flex items-center justify-center ${
                deviceMode === "mobile" ? "w-[390px] max-w-full" : "inset-x-4"
              }`}
            >
              <StitchRevealOverlay
                readyToReveal={extractionFinished && Boolean(previewData)}
                waitingLabel={activeStep.label}
                storeName={storeName || "Tu Tienda"}
                onVisualProgress={setProgress}
                onRevealComplete={() => setSequenceComplete(true)}
              />
            </div>
          )}

          {/* ONBOARDING SIGNUP / LOGIN GATE OVERLAY (Anchored to Canvas, never scrolls away or clips in mobile mode) */}
          {showAuthGate && (
            <div className="absolute inset-0 z-30 flex items-center justify-center overflow-y-auto bg-zinc-950/25 p-4 backdrop-blur-[3px]">
              <div className="my-auto w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl">
                  <div className="mb-3 flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-emerald-600">
                      <Check className="h-3.5 w-3.5" />
                      <Check className="h-3.5 w-3.5" />
                      <Check className="h-3.5 w-3.5" />
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowAuthGate(false)}
                      className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2.5 py-1 text-[11px] font-medium text-zinc-600 transition hover:bg-zinc-200 hover:text-zinc-950 cursor-pointer"
                    >
                      <Eye className="h-3 w-3" />
                      Ver vista previa
                    </button>
                  </div>

                  <h2 className="text-xl font-bold tracking-tight text-zinc-950">
                    Tu página está lista para guardarse
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-500">
                    Crea tu cuenta gratis en 10 segundos para editar precios, fotos, textos y publicar{" "}
                    <strong className="font-semibold text-zinc-800">
                      {previewData?.title?.slice(0, 48) || "tu tienda"}
                    </strong>
                    .
                  </p>

                  {/* Mode Toggle */}
                  <div className="mt-4 grid grid-cols-2 rounded-xl bg-zinc-100 p-1">
                    <button
                      type="button"
                      onClick={() => setAuthMode("register")}
                      className={`rounded-lg py-1.5 text-xs font-semibold transition cursor-pointer ${
                        authMode === "register"
                          ? "bg-white text-zinc-950 shadow-2xs"
                          : "text-zinc-500 hover:text-zinc-900"
                      }`}
                    >
                      Crear cuenta gratis
                    </button>
                    <button
                      type="button"
                      onClick={() => setAuthMode("login")}
                      className={`rounded-lg py-1.5 text-xs font-semibold transition cursor-pointer ${
                        authMode === "login"
                          ? "bg-white text-zinc-950 shadow-2xs"
                          : "text-zinc-500 hover:text-zinc-900"
                      }`}
                    >
                      Ya tengo cuenta
                    </button>
                  </div>

                  <form onSubmit={handleAuthAndLaunch} className="mt-4 space-y-3">
                    {authMode === "register" && (
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <Label className="text-[11px] text-zinc-600">Tu nombre</Label>
                          <Input
                            required
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            placeholder="Ej. Laura Gómez"
                            className="h-9 rounded-xl text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] text-zinc-600">
                            Nombre de tu tienda
                          </Label>
                          <Input
                            value={storeName}
                            onChange={(e) => setStoreName(e.target.value)}
                            placeholder="Opcional"
                            className="h-9 rounded-xl text-xs"
                          />
                        </div>
                      </div>
                    )}

                    <div className="space-y-1">
                      <Label className="text-[11px] text-zinc-600">Correo electrónico</Label>
                      <Input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="tu@correo.com"
                        className="h-9 rounded-xl text-xs"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label className="text-[11px] text-zinc-600">Contraseña</Label>
                      <Input
                        type="password"
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Mínimo 6 caracteres"
                        className="h-9 rounded-xl text-xs"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="mt-1 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-zinc-950 text-xs font-semibold text-white shadow-sm transition hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Guardando tu página...
                        </>
                      ) : (
                        <>
                          <Lock className="h-3.5 w-3.5" />
                          {authMode === "register"
                            ? "Crear cuenta y abrir en Studio"
                            : "Iniciar sesión y abrir en Studio"}
                        </>
                      )}
                    </button>
                  </form>
                </div>
              </div>
          )}
        </div>
      </div>
    </div>
  );
}
