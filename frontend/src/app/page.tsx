"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ArrowUp,
  ChevronDown,
  FileText,
  FlaskConical,
  Layers,
  Link2,
  PackagePlus,
  Palette,
  Sparkles,
  Store as StoreIcon,
  Zap,
} from "lucide-react";
import { SiFacebook, SiInstagram, SiMercadopago, SiWhatsapp } from "react-icons/si";
import { PaymentIcon } from "react-svg-credit-card-payment-icons";
import { toast } from "sonner";
import { apiFetch, type AgentJob, type Store } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { OnboardingStudioPreview } from "@/components/onboarding-studio-preview";
import { AplyfyLogo } from "@/components/aplyfy-logo";

type PromptChipId = "full_store" | "product_page" | "presell" | "bundle";
type TemplateCategory = "all" | "editorial" | "boutique" | "showcase" | "catalog";

const HERO_HEADLINES = [
  { lead: "¿Qué quieres", accent: "vender hoy?" },
  { lead: "Convierte un enlace en", accent: "tu tienda." },
  { lead: "Lanza tu próximo", accent: "producto ganador." },
  { lead: "Vende más por", accent: "WhatsApp." },
];

const HERO_SUBTITLES = [
  "Pega un enlace de producto y en segundos tendrás tu landing, paleta de colores real y checkout listo para Facebook, Instagram y WhatsApp.",
  "Ideal para dropshippers validando nichos rápido y marcas con catálogo propio que cobran por WhatsApp y Mercado Pago.",
  "Nuestra IA extrae tus fotos HD, detecta los colores reales de tu producto y redacta beneficios, packs y reseñas en español.",
  "Pega 1 enlace para una página dedicada o hasta 15 enlaces para lanzar una tienda completa con carrito deslizable.",
];

const TYPEWRITER_PROMPTS = [
  "https://es.aliexpress.com/item/1005006821445123.html — Escurridor minimalista 2 niveles...",
  "Crea una tienda completa con 4 gadgets de hogar y combos Pack x2 y Pack x3...",
  "Landing de alta conversión para mi marca de skincare con cobro por WhatsApp...",
  "https://es.aliexpress.com/item/1005007412988310.html $89900 — Enfoque para Meta Ads...",
];

const PROMPT_CHIPS: Array<{
  id: PromptChipId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  placeholder: string;
}> = [
  {
    id: "full_store",
    label: "Tienda completa",
    icon: StoreIcon,
    placeholder:
      "Pega varios enlaces de producto (uno por línea) para crear tu tienda completa con catálogo y carrito...",
  },
  {
    id: "product_page",
    label: "Página de producto",
    icon: FileText,
    placeholder:
      "Pega un enlace de producto de AliExpress y nuestra IA diseña tu landing lista para vender...",
  },
  {
    id: "presell",
    label: "Pre-venta",
    icon: Sparkles,
    placeholder:
      "Pega tu enlace para generar una página enfocada en historia, problema, solución y reseñas...",
  },
  {
    id: "bundle",
    label: "Pack con descuento",
    icon: PackagePlus,
    placeholder:
      "Pega tu enlace para crear una tienda optimizada con combos Pack x2 y Pack x3...",
  },
];

const QUICK_SUGGESTIONS = [
  {
    label: "Tienda de hogar minimalista",
    icon: StoreIcon,
    text: "https://es.aliexpress.com/item/1005006821445123.html — Estilo editorial limpio con combos por volumen",
  },
  {
    label: "Landing producto viral",
    icon: Zap,
    text: "https://es.aliexpress.com/item/1005007412988310.html — Enfoque de conversión directa para Facebook e Instagram",
  },
  {
    label: "Catálogo multi-producto",
    icon: Layers,
    text: "Crear tienda unificada con 4 productos de cocina y carrito deslizable para WhatsApp y Mercado Pago",
  },
  {
    label: "Probar nuevo ángulo",
    icon: FlaskConical,
    text: "Generar versión alternativa enfocada en ahorro de tiempo y envío rápido en LATAM",
  },
];

const TEMPLATES: Array<{
  id: string;
  title: string;
  author: string;
  category: Exclude<TemplateCategory, "all">;
  categoryLabel: string;
  stats: string;
  bg: string;
  accent: string;
  dark?: boolean;
  headline: string;
  price: string;
  tag: string;
}> = [
  {
    id: "editorial-home",
    title: "Editorial Minimalista · Hogar",
    author: "Aplyfy Studio",
    category: "editorial",
    categoryLabel: "Editorial",
    stats: "Ideal para 1 producto",
    bg: "bg-[#F8F7F4]",
    accent: "#18181B",
    headline: "Organizador de Cocina 2 Niveles",
    price: "$89.900 COP",
    tag: "Paleta automática",
  },
  {
    id: "boutique-skincare",
    title: "Boutique Cálida · Belleza",
    author: "Aplyfy Studio",
    category: "boutique",
    categoryLabel: "Boutique",
    stats: "Con Pack x2 y x3",
    bg: "bg-[#FBF6F0]",
    accent: "#5C3D2E",
    headline: "Sérum Facial Vitamina C Pura",
    price: "$64.900 COP",
    tag: "Alta conversión",
  },
  {
    id: "showcase-tech",
    title: "Showcase Nocturno · Gadgets",
    author: "Aplyfy Studio",
    category: "showcase",
    categoryLabel: "Showcase",
    stats: "Para tráfico Meta Ads",
    bg: "bg-[#111215]",
    accent: "#2563EB",
    dark: true,
    headline: "Mini Impresora 3D Portátil Pro",
    price: "$349.000 COP",
    tag: "Modo oscuro",
  },
  {
    id: "catalog-collection",
    title: "Catálogo Multi-Producto + Carrito",
    author: "Aplyfy Studio",
    category: "catalog",
    categoryLabel: "Catálogo",
    stats: "Hasta 15 enlaces en 1 página",
    bg: "bg-[#F4F5F7]",
    accent: "#0F172A",
    headline: "Colección Esenciales de Escritorio",
    price: "Desde $49.900 COP",
    tag: "Carrito lateral",
  },
  {
    id: "editorial-fitness",
    title: "Landing Conversión · Fitness",
    author: "Aplyfy Studio",
    category: "editorial",
    categoryLabel: "Editorial",
    stats: "Reseñas verificadas + FAQ",
    bg: "bg-[#F3F7F5]",
    accent: "#14532D",
    headline: "Entrenador Ajustable de Agarre",
    price: "$54.900 COP",
    tag: "Checkout directo",
  },
  {
    id: "boutique-pets",
    title: "Tienda Express · Mascotas",
    author: "Aplyfy Studio",
    category: "boutique",
    categoryLabel: "Boutique",
    stats: "WhatsApp + Mercado Pago",
    bg: "bg-[#FFF8F3]",
    accent: "#9A3412",
    headline: "Fuente Automática Silenciosa",
    price: "$119.000 COP",
    tag: "Listo en 30s",
  },
];

const FAQS = [
  {
    q: "¿Cómo funciona la creación desde un enlace?",
    a: "Solo pegas 1 enlace de producto (o varios para una tienda completa). Nuestros agentes extraen fotos, detalles y reseñas, detectan los colores reales de las imágenes y ensamblan una página lista para vender.",
  },
  {
    q: "¿Puedo editar los precios, fotos y textos después?",
    a: "Sí. Todo se abre en nuestro Studio a pantalla completa donde puedes cambiar moneda, precios, descuentos por pack, galería de fotos, colores y regenerar cualquier sección con IA.",
  },
  {
    q: "¿Cómo cobran mis clientes en Latinoamérica?",
    a: "Cada tienda se conecta directamente con tu número de WhatsApp para pedidos conversacionales y con tu cuenta de Mercado Pago (Checkout Pro) para pagos con tarjeta, PSE y billeteras.",
  },
  {
    q: "¿Sirve tanto para dropshipping como para productos físicos propios?",
    a: "Sí. Puedes lanzar productos rápidamente desde enlaces para validar nichos o centralizar tu catálogo propio en una tienda limpia lista para recibir tráfico de Facebook, Instagram y WhatsApp.",
  },
];

export default function HomePage() {
  const router = useRouter();
  const { user } = useAuth();

  const [selectedChip, setSelectedChip] = useState<PromptChipId>("product_page");
  const [promptText, setPromptText] = useState("");
  const [promptFocused, setPromptFocused] = useState(false);
  const [templateFilter, setTemplateFilter] = useState<TemplateCategory>("all");
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [onboardingActive, setOnboardingActive] = useState(false);
  const [onboardingPrompt, setOnboardingPrompt] = useState("");
  const [launchingAuthJob, setLaunchingAuthJob] = useState(false);

  // Dynamic Hero Animations State
  const [headlineIdx, setHeadlineIdx] = useState(0);
  const [subtitleIdx, setSubtitleIdx] = useState(0);
  const [typedSubtitle, setTypedSubtitle] = useState("");
  const [isDeletingSubtitle, setIsDeletingSubtitle] = useState(false);
  const [typedText, setTypedText] = useState("");
  const [typedPromptIdx, setTypedPromptIdx] = useState(0);
  const [isDeletingTyped, setIsDeletingTyped] = useState(false);

  // Rotate headline smoothly
  useEffect(() => {
    const hTimer = setInterval(
      () => setHeadlineIdx((i) => (i + 1) % HERO_HEADLINES.length),
      3500
    );
    return () => {
      clearInterval(hTimer);
    };
  }, []);

  // Typewriter effect for the rotating hero subtitle
  useEffect(() => {
    const fullSubtitle = HERO_SUBTITLES[subtitleIdx];
    const speed = isDeletingSubtitle ? 14 : 26;

    if (!isDeletingSubtitle && typedSubtitle.length === fullSubtitle.length) {
      const pauseTimer = setTimeout(() => setIsDeletingSubtitle(true), 2200);
      return () => clearTimeout(pauseTimer);
    }

    const timer = setTimeout(() => {
      if (!isDeletingSubtitle) {
        setTypedSubtitle(fullSubtitle.slice(0, typedSubtitle.length + 1));
      } else if (typedSubtitle.length > 0) {
        setTypedSubtitle(fullSubtitle.slice(0, typedSubtitle.length - 1));
      } else {
        setIsDeletingSubtitle(false);
        setSubtitleIdx((i) => (i + 1) % HERO_SUBTITLES.length);
      }
    }, speed);

    return () => clearTimeout(timer);
  }, [typedSubtitle, isDeletingSubtitle, subtitleIdx]);

  // Typewriter effect inside prompt box when empty and unfocused
  useEffect(() => {
    if (promptText.length > 0 || promptFocused) return;
    const fullText = TYPEWRITER_PROMPTS[typedPromptIdx];
    const speed = isDeletingTyped ? 18 : 34;

    const timer = setTimeout(() => {
      if (!isDeletingTyped) {
        if (typedText.length < fullText.length) {
          setTypedText(fullText.slice(0, typedText.length + 1));
        } else {
          setTimeout(() => setIsDeletingTyped(true), 1600);
        }
      } else {
        if (typedText.length > 0) {
          setTypedText(fullText.slice(0, typedText.length - 1));
        } else {
          setIsDeletingTyped(false);
          setTypedPromptIdx((i) => (i + 1) % TYPEWRITER_PROMPTS.length);
        }
      }
    }, speed);

    return () => clearTimeout(timer);
  }, [typedText, isDeletingTyped, typedPromptIdx, promptText, promptFocused]);

  const detectedUrls = useMemo(() => {
    const matches = promptText.match(/https?:\/\/[^\s,]+/g) || [];
    return Array.from(new Set(matches.map((u) => u.trim())));
  }, [promptText]);

  const activeChip =
    PROMPT_CHIPS.find((c) => c.id === selectedChip) || PROMPT_CHIPS[1];

  const filteredTemplates = useMemo(() => {
    if (templateFilter === "all") return TEMPLATES;
    return TEMPLATES.filter((t) => t.category === templateFilter);
  }, [templateFilter]);

  const handlePromptSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = promptText.trim();
    if (!cleaned) {
      toast.error("Pega un enlace de producto o describe qué quieres vender.");
      return;
    }

    // Logged-out visitor -> interactive Try-Before-Signup Onboarding Studio!
    if (!user) {
      setOnboardingPrompt(cleaned);
      setPromptText("");
      setOnboardingActive(true);
      return;
    }

    // Logged-in user -> launch real job directly if URL(s) present
    if (detectedUrls.length > 0) {
      setLaunchingAuthJob(true);
      try {
        const stores = await apiFetch<Store[]>("/stores");
        const storeId = stores[0]?.id;
        if (storeId) {
          const toneMap: Record<PromptChipId, string> = {
            full_store: "premium_minimalista",
            product_page: "premium_minimalista",
            presell: "cercano_latam",
            bundle: "conversion_directa",
          };
          const layoutMap: Record<PromptChipId, string> = {
            full_store: "auto",
            product_page: "editorial",
            presell: "editorial",
            bundle: "boutique",
          };
          const job =
            detectedUrls.length > 1
              ? await apiFetch<AgentJob>("/jobs/import-collection", {
                  method: "POST",
                  body: JSON.stringify({
                    store_id: storeId,
                    source_urls: detectedUrls.slice(0, 15),
                    tone: toneMap[selectedChip],
                    layout_variant: layoutMap[selectedChip],
                    margin_percent: 45,
                  }),
                })
              : await apiFetch<AgentJob>("/jobs/import", {
                  method: "POST",
                  body: JSON.stringify({
                    store_id: storeId,
                    source_url: detectedUrls[0],
                    tone: toneMap[selectedChip],
                    layout_variant: layoutMap[selectedChip],
                  }),
                });
          router.push(`/dashboard/crear?jobId=${job.id}`);
          return;
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "No se pudo iniciar la generación");
      } finally {
        setLaunchingAuthJob(false);
      }
    }

    if (typeof window !== "undefined") {
      window.sessionStorage.setItem("aplyfy_pending_prompt", cleaned);
    }
    router.push("/dashboard/crear");
  };

  if (onboardingActive) {
    return (
      <OnboardingStudioPreview
        promptText={onboardingPrompt}
        selectedMode={selectedChip}
        onBack={() => setOnboardingActive(false)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF9F7] bg-[radial-gradient(#e4e4e2_1px,transparent_1px)] [background-size:20px_20px] text-zinc-950">
      {/* Minimalist Top Navbar (v0 / Lovable inspired, Aplyfy identity) */}
      <header className="sticky top-0 z-40 bg-[#FAF9F7]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-15 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-7">
            <Link href="/" className="flex items-center gap-2.5">
              <AplyfyLogo className="h-5 w-auto text-zinc-950" />
              <span className="text-[15px] font-bold tracking-tight text-zinc-950">
                Aplyfy
              </span>
            </Link>

            <nav className="hidden items-center gap-5 text-[13px] font-medium text-zinc-500 md:flex">
              <a href="#plantillas" className="transition hover:text-zinc-950">
                Plantillas
              </a>
              <a href="#como-funciona" className="transition hover:text-zinc-950">
                Cómo funciona
              </a>
              <a href="#canales" className="transition hover:text-zinc-950">
                Canales LATAM
              </a>
              <a href="#preguntas" className="transition hover:text-zinc-950">
                Preguntas
              </a>
            </nav>
          </div>

          <div className="flex items-center gap-2">
            {user ? (
              <Link
                href="/dashboard"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 text-xs font-semibold text-white transition hover:bg-zinc-800"
              >
                Ir al Studio
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="inline-flex h-8 items-center rounded-lg border border-zinc-200 bg-white px-3.5 text-xs font-semibold text-zinc-800 shadow-2xs transition hover:bg-zinc-50"
                >
                  Iniciar sesión
                </Link>
                <Link
                  href="/registro"
                  className="inline-flex h-8 items-center rounded-lg bg-zinc-950 px-3.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-zinc-800"
                >
                  Empezar gratis
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* HERO: Full-Viewport Prompt-First Studio Canvas */}
      <section className="relative flex min-h-[calc(100vh-3.75rem)] flex-col justify-between">
        <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center px-4 py-12 text-center sm:px-6">
          {/* Animated Rotating Headline */}
          <div className="flex min-h-[3.25rem] items-center justify-center sm:min-h-[4rem]">
            <h1
              key={headlineIdx}
              className="animate-aplyfy-slide text-3xl font-bold tracking-tight text-zinc-950 sm:text-5xl"
            >
              {HERO_HEADLINES[headlineIdx].lead}{" "}
              <span className="bg-gradient-to-r from-zinc-950 via-zinc-700 to-zinc-950 bg-clip-text text-transparent">
                {HERO_HEADLINES[headlineIdx].accent}
              </span>
            </h1>
          </div>

          {/* Typewriter Rotating Subtitle */}
          <div className="mt-3 flex min-h-[3.5rem] max-w-xl items-center justify-center">
            <p className="text-sm leading-relaxed text-zinc-500 sm:text-base">
              <span>{typedSubtitle}</span>
              <span className="animate-aplyfy-caret ml-0.5 inline-block h-4 w-[1.5px] translate-y-0.5 bg-zinc-500 align-baseline" />
            </p>
          </div>

          {/* Interactive Aplyfy Prompt Box with Subtle Breathing Aura */}
          <div className="relative mt-8 w-full max-w-[680px]">
            <div className="animate-aplyfy-glow pointer-events-none absolute -inset-2 rounded-3xl bg-gradient-to-r from-zinc-200/70 via-amber-100/50 to-zinc-200/70 blur-xl" />

            <form
              onSubmit={handlePromptSubmit}
              className="relative w-full rounded-2xl border border-zinc-200/90 bg-white p-3.5 text-left shadow-[0_16px_44px_-16px_rgba(0,0,0,0.09)] transition focus-within:border-zinc-300 focus-within:shadow-[0_20px_50px_-16px_rgba(0,0,0,0.14)]"
            >
              {/* Mode Chips Inside Box */}
              <div className="flex flex-wrap items-center gap-1.5 pb-2.5">
                <span className="mr-0.5 text-[11px] font-medium text-zinc-400">Empezar con:</span>
                {PROMPT_CHIPS.map((chip) => {
                  const Icon = chip.icon;
                  const active = selectedChip === chip.id;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setSelectedChip(chip.id)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition cursor-pointer ${
                        active
                          ? "border-zinc-900 bg-zinc-950 text-white shadow-2xs"
                          : "border-zinc-200/80 bg-zinc-50/70 text-zinc-600 hover:border-zinc-300 hover:text-zinc-950"
                      }`}
                    >
                      <Icon className="h-3 w-3 opacity-80" />
                      {chip.label}
                    </button>
                  );
                })}
              </div>

              {/* Textarea with Live Typewriter Placeholder Overlay */}
              <div className="relative">
                {!promptText && !promptFocused && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 overflow-hidden px-1 py-1 text-sm leading-relaxed text-zinc-400"
                  >
                    <span>{typedText}</span>
                    <span className="animate-aplyfy-caret ml-0.5 inline-block h-4 w-[1.5px] translate-y-0.5 bg-zinc-700 align-baseline" />
                  </div>
                )}

                <textarea
                  rows={3}
                  value={promptText}
                  onFocus={() => setPromptFocused(true)}
                  onBlur={() => setPromptFocused(false)}
                  onChange={(e) => setPromptText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handlePromptSubmit();
                    }
                  }}
                  placeholder={promptFocused ? activeChip.placeholder : ""}
                  className="relative z-10 w-full resize-none bg-transparent px-1 py-1 text-sm leading-relaxed text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200/80 bg-zinc-50 px-2.5 py-1 text-[11px] font-semibold text-zinc-700">
                    <Sparkles className="h-3 w-3 text-zinc-900" />
                    Aplyfy IA · 6 agentes
                  </span>

                  {detectedUrls.length > 0 && (
                    <span className="animate-aplyfy-fade inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                      <Link2 className="h-3 w-3" />
                      {detectedUrls.length === 1
                        ? "1 enlace detectado"
                        : `${detectedUrls.length} enlaces detectados`}
                    </span>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={launchingAuthJob}
                  title="Construir mi tienda con IA"
                  className={`flex h-8 w-8 items-center justify-center rounded-full transition duration-200 cursor-pointer disabled:opacity-60 ${
                    promptText.trim()
                      ? "scale-105 bg-zinc-950 text-white hover:bg-zinc-800"
                      : "bg-zinc-100 text-zinc-500 hover:bg-zinc-950 hover:text-white"
                  }`}
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
              </div>
            </form>
          </div>

          {/* Quick Suggestion Pills Below Prompt Box */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            {QUICK_SUGGESTIONS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => setPromptText(item.text)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200/90 bg-white px-3 py-1.5 text-xs font-medium text-zinc-600 shadow-2xs transition duration-200 hover:-translate-y-0.5 hover:border-zinc-300 hover:text-zinc-950 hover:shadow-xs cursor-pointer"
                >
                  <Icon className="h-3.5 w-3.5 text-zinc-400" />
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Subtle bottom scroll cue */}
        <div className="flex justify-center pb-6">
          <a
            href="#plantillas"
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium text-zinc-400 transition hover:text-zinc-700"
          >
            <span>Explorar plantillas y funciones</span>
            <ChevronDown className="h-3.5 w-3.5" />
          </a>
        </div>
      </section>

      {/* TEMPLATES SHOWCASE GRID (Clean v0-style gallery with live UI cards) */}
      <section id="plantillas" className="py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold tracking-tight text-zinc-950 sm:text-2xl">
                Empieza con una plantilla
              </h2>
              <p className="mt-1 text-xs text-zinc-500 sm:text-sm">
                Cada diseño se adapta automáticamente a los colores reales de las fotos de tu producto.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "all", label: "Todas" },
                  { id: "editorial", label: "Editorial" },
                  { id: "boutique", label: "Boutique" },
                  { id: "showcase", label: "Showcase" },
                  { id: "catalog", label: "Catálogo" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTemplateFilter(tab.id)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                    templateFilter === tab.id
                      ? "border-zinc-950 bg-zinc-950 text-white"
                      : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-950"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filteredTemplates.map((tpl) => (
              <Link
                key={tpl.id}
                href={user ? "/dashboard/crear" : "/registro"}
                className="group flex flex-col gap-3"
              >
                {/* Miniature Architectural Storefront Preview */}
                <div
                  className={`relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-zinc-200/90 p-5 transition duration-200 group-hover:-translate-y-0.5 group-hover:border-zinc-300 group-hover:shadow-md ${tpl.bg}`}
                >
                  <div className="flex h-full flex-col justify-between">
                    <div className="flex items-center justify-between">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                          tpl.dark
                            ? "bg-white/10 text-zinc-200"
                            : "border border-zinc-200/80 bg-white/90 text-zinc-700"
                        }`}
                      >
                        {tpl.tag}
                      </span>
                      <div className="flex gap-1">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: tpl.accent }}
                        />
                        <span
                          className={`h-2.5 w-2.5 rounded-full ${
                            tpl.dark ? "bg-white/25" : "bg-zinc-300"
                          }`}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-12 items-end gap-3">
                      <div className="col-span-7 space-y-1.5">
                        <div
                          className={`text-sm font-bold leading-snug tracking-tight ${
                            tpl.dark ? "text-white" : "text-zinc-950"
                          }`}
                        >
                          {tpl.headline}
                        </div>
                        <div
                          className={`text-xs font-semibold tabular-nums ${
                            tpl.dark ? "text-zinc-300" : "text-zinc-600"
                          }`}
                        >
                          {tpl.price}
                        </div>
                        <div
                          className="mt-2 inline-flex rounded-full px-3 py-1 text-[10px] font-semibold text-white"
                          style={{ backgroundColor: tpl.accent }}
                        >
                          Pedir ahora
                        </div>
                      </div>

                      <div className="col-span-5">
                        <div
                          className={`aspect-square rounded-xl border ${
                            tpl.dark
                              ? "border-white/10 bg-white/5"
                              : "border-zinc-200/80 bg-white shadow-xs"
                          } flex items-center justify-center`}
                        >
                          <Palette
                            className={`h-6 w-6 ${tpl.dark ? "text-white/40" : "text-zinc-300"}`}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card Meta Footer */}
                <div className="flex items-center justify-between px-0.5">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-zinc-950 group-hover:underline">
                      {tpl.title}
                    </div>
                    <div className="text-xs text-zinc-500">
                      {tpl.categoryLabel} · {tpl.stats}
                    </div>
                  </div>
                  <span className="shrink-0 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] font-medium text-zinc-600 transition group-hover:border-zinc-900 group-hover:bg-zinc-950 group-hover:text-white">
                    Usar
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* HOW IT WORKS: 3 Clean Steps */}
      <section id="como-funciona" className="py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl">
              Del enlace a tu tienda en vivo en 3 pasos
            </h2>
            <p className="mt-2 text-sm text-zinc-500">
              Pensado tanto para dropshippers validando productos rápido como para marcas con catálogo físico en Latinoamérica.
            </p>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {[
              {
                step: "01",
                title: "Pega 1 o varios enlaces",
                desc: "Detectamos automáticamente si quieres una landing dedicada o una tienda completa con varios productos y carrito deslizable.",
              },
              {
                step: "02",
                title: "IA diseña con tu paleta real",
                desc: "Extraemos colores de las fotos, redactamos copy comercial en español, beneficios, reseñas y preguntas frecuentes.",
              },
              {
                step: "03",
                title: "Publica y cobra al instante",
                desc: "Activa tu enlace público y recibe pedidos directo en WhatsApp o cobros online con Mercado Pago desde el primer minuto.",
              },
            ].map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-2xs"
              >
                <span className="text-xs font-bold text-zinc-400 tabular-nums">{item.step}</span>
                <h3 className="mt-3 text-base font-bold tracking-tight text-zinc-950">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-500">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* LATAM CHANNELS & PAYMENTS */}
      <section id="canales" className="py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-col items-center text-center">
            <h2 className="text-xl font-bold tracking-tight text-zinc-950 sm:text-2xl">
              Conectado con los canales donde compra Latinoamérica
            </h2>
            <p className="mt-2 max-w-xl text-sm text-zinc-500">
              Unifica tu página de venta, tu catálogo y tus cobros con los medios más usados por tus compradores.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <div className="inline-flex h-11 items-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 shadow-2xs">
                <SiWhatsapp className="h-5 w-5 text-[#25D366]" />
                <span className="text-xs font-semibold text-zinc-800">WhatsApp</span>
              </div>
              <div className="inline-flex h-11 items-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 shadow-2xs">
                <SiMercadopago className="h-5 w-5 text-[#009EE3]" />
                <span className="text-xs font-semibold text-[#003087]">Mercado Pago</span>
              </div>
              <div className="inline-flex h-11 items-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 shadow-2xs">
                <SiFacebook className="h-5 w-5 text-[#1877F2]" />
                <span className="text-xs font-semibold text-zinc-800">Facebook</span>
              </div>
              <div className="inline-flex h-11 items-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 shadow-2xs">
                <SiInstagram className="h-5 w-5 text-[#E4405F]" />
                <span className="text-xs font-semibold text-zinc-800">Instagram</span>
              </div>
              <div className="inline-flex h-11 items-center rounded-xl border border-zinc-200 bg-white px-3 shadow-2xs">
                <PaymentIcon type="Visa" format="flatRounded" width={40} />
              </div>
              <div className="inline-flex h-11 items-center rounded-xl border border-zinc-200 bg-white px-3 shadow-2xs">
                <PaymentIcon type="Mastercard" format="flatRounded" width={40} />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="preguntas" className="py-16 pb-24">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <h2 className="text-center text-xl font-bold tracking-tight text-zinc-950 sm:text-2xl">
            Preguntas frecuentes
          </h2>
          <div className="mt-8 divide-y divide-zinc-200 rounded-2xl border border-zinc-200/80 bg-white px-5">
            {FAQS.map((f, i) => {
              const isOpen = openFaq === i;
              return (
                <div key={i} className="py-4">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : i)}
                    className="flex w-full items-center justify-between gap-4 text-left text-sm font-semibold text-zinc-950 cursor-pointer"
                  >
                    <span>{f.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-zinc-400 transition-transform ${
                        isOpen ? "rotate-180 text-zinc-900" : ""
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <p className="mt-2.5 text-sm leading-relaxed text-zinc-500">{f.a}</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Minimalist Architectural Footer (Distinct Dark Background) */}
      <footer className="bg-zinc-950 py-12 text-zinc-400">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 text-xs sm:px-6">
          <div className="flex items-center gap-2.5">
            <AplyfyLogo className="h-4 w-auto text-white" />
            <span className="font-bold text-white">Aplyfy</span>
            <span>· © {new Date().getFullYear()}</span>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/login" className="transition hover:text-white">
              Iniciar sesión
            </Link>
            <Link href="/registro" className="transition hover:text-white">
              Crear cuenta
            </Link>
            <Link href="/dashboard" className="transition hover:text-white">
              Studio IA
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
