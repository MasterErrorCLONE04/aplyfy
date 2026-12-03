"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUp,
  ArrowUpRight,
  Calendar,
  FileEdit,
  FileText,
  FlaskConical,
  Layers,
  Link2,
  Loader2,
  PackagePlus,
  Plus,
  Sparkles,
  Store as StoreIcon,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  apiFetch,
  formatPrice,
  type AgentJob,
  type DashboardMetrics,
  type LandingPageListItem,
  type Store,
} from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Input } from "@/components/ui/input";

type QuickMode = "full_store" | "product_page" | "presell" | "angle" | "bundle";

const DASHBOARD_HEADLINES = [
  { lead: "Construyamos algo", accent: "increíble." },
  { lead: "Lanza tu próxima", accent: "página ganadora." },
  { lead: "Convierte un enlace en", accent: "ventas hoy." },
  { lead: "Vende más por", accent: "WhatsApp." },
];

const DASHBOARD_TYPEWRITER = [
  "https://es.aliexpress.com/item/1005006821445123.html $89900 — Página lista para vender...",
  "Pega varios enlaces (uno por línea) para armar una tienda completa con carrito...",
  "https://es.aliexpress.com/item/1005007412988310.html — Combos Pack x2 y Pack x3...",
  "Prueba un nuevo ángulo de conversión directa para tus campañas de anuncios...",
];

const QUICK_MODES: Array<{
  id: QuickMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  placeholder: string;
  tone: string;
  layoutVariant: string;
}> = [
  {
    id: "full_store",
    label: "Tienda completa",
    icon: StoreIcon,
    placeholder:
      "Prueba: Pega varios enlaces de productos (uno por línea) para construir tu tienda completa en una sola página...",
    tone: "premium_minimalista",
    layoutVariant: "auto",
  },
  {
    id: "product_page",
    label: "Página de producto",
    icon: FileText,
    placeholder:
      "Prueba: Pega el enlace de un producto de AliExpress (y opcionalmente tu precio, ej. $89900)...",
    tone: "premium_minimalista",
    layoutVariant: "editorial",
  },
  {
    id: "presell",
    label: "Pre-venta",
    icon: Sparkles,
    placeholder:
      "Prueba: Pega el enlace del producto para crear una landing enfocada en historia, problema y solución...",
    tone: "cercano_latam",
    layoutVariant: "editorial",
  },
  {
    id: "angle",
    label: "Probar ángulo",
    icon: FlaskConical,
    placeholder:
      "Prueba: Pega el enlace del producto para generar un nuevo enfoque de conversión directa para anuncios...",
    tone: "conversion_directa",
    layoutVariant: "showcase",
  },
  {
    id: "bundle",
    label: "Pack con descuento",
    icon: PackagePlus,
    placeholder:
      "Prueba: Pega el enlace del producto para crear una página optimizada con combos Pack x2 y Pack x3...",
    tone: "conversion_directa",
    layoutVariant: "boutique",
  },
];

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Buenos días";
  if (hour < 19) return "Buenas tardes";
  return "Buenas noches";
}

export default function DashboardHomePage() {
  const router = useRouter();
  const { user } = useAuth();

  const [stores, setStores] = useState<Store[]>([]);
  const [pages, setPages] = useState<LandingPageListItem[]>([]);
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [loadingData, setLoadingData] = useState(true);

  // Prompt Studio State
  const [selectedMode, setSelectedMode] = useState<QuickMode>("product_page");
  const [promptText, setPromptText] = useState("");
  const [promptFocused, setPromptFocused] = useState(false);
  const [selectedStoreId, setSelectedStoreId] = useState("");
  const [targetPrice, setTargetPrice] = useState("");
  const [collectionTitle, setCollectionTitle] = useState("");
  const [showOptions, setShowOptions] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Hero Motion State
  const [headlineIdx, setHeadlineIdx] = useState(0);
  const [typedText, setTypedText] = useState("");
  const [typedIdx, setTypedIdx] = useState(0);
  const [isDeletingTyped, setIsDeletingTyped] = useState(false);

  useEffect(() => {
    const hTimer = setInterval(
      () => setHeadlineIdx((i) => (i + 1) % DASHBOARD_HEADLINES.length),
      3500
    );
    return () => clearInterval(hTimer);
  }, []);

  useEffect(() => {
    if (promptText.length > 0 || promptFocused) return;
    const fullText = DASHBOARD_TYPEWRITER[typedIdx];
    const speed = isDeletingTyped ? 16 : 32;

    if (!isDeletingTyped && typedText.length === fullText.length) {
      const pause = setTimeout(() => setIsDeletingTyped(true), 1700);
      return () => clearTimeout(pause);
    }

    const timer = setTimeout(() => {
      if (!isDeletingTyped) {
        setTypedText(fullText.slice(0, typedText.length + 1));
      } else if (typedText.length > 0) {
        setTypedText(fullText.slice(0, typedText.length - 1));
      } else {
        setIsDeletingTyped(false);
        setTypedIdx((i) => (i + 1) % DASHBOARD_TYPEWRITER.length);
      }
    }, speed);

    return () => clearTimeout(timer);
  }, [typedText, isDeletingTyped, typedIdx, promptText, promptFocused]);

  // Delete dialog state
  const [deletingPageId, setDeletingPageId] = useState<string | null>(null);
  const [pageToDelete, setPageToDelete] = useState<{ id: string; title: string } | null>(null);

  const loadDashboard = useCallback(async () => {
    try {
      const [storesData, pagesData, metricsData] = await Promise.all([
        apiFetch<Store[]>("/stores"),
        apiFetch<LandingPageListItem[]>("/pages"),
        apiFetch<DashboardMetrics>("/analytics/dashboard"),
      ]);
      setStores(storesData);
      setPages(pagesData);
      setMetrics(metricsData);
      if (storesData.length > 0) {
        setSelectedStoreId((prev) => prev || storesData[0].id);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error cargando datos");
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const detectedUrls = useMemo(() => {
    const matches = promptText.match(/https?:\/\/[^\s,]+/g) || [];
    return Array.from(new Set(matches.map((u) => u.trim()))).slice(0, 15);
  }, [promptText]);

  const inlinePriceFromPrompt = useMemo(() => {
    const stripped = promptText.replace(/https?:\/\/[^\s,]+/g, " ").trim();
    const m = stripped.match(/(?:^|\s)\$?\s*([0-9][0-9.,]{1,12})(?:\s|$)/);
    if (!m) return null;
    const raw = m[1].replace(/\.(?=\d{3}(?:\D|$))/g, "").replace(",", ".");
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? num : null;
  }, [promptText]);

  const activeModeConfig =
    QUICK_MODES.find((m) => m.id === selectedMode) || QUICK_MODES[1];
  const activeStore = stores.find((s) => s.id === selectedStoreId) || stores[0];
  const defaultCurr = activeStore?.currency || "COP";

  const handleSubmitPrompt = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (submitting) return;
    if (!selectedStoreId) {
      toast.error("Primero crea una tienda en Tiendas y Pagos.");
      return;
    }
    if (detectedUrls.length === 0) {
      toast.error("Pega al menos un enlace válido (https://...) para empezar.");
      return;
    }

    setSubmitting(true);
    try {
      let job: AgentJob;
      if (detectedUrls.length > 1) {
        job = await apiFetch<AgentJob>("/jobs/import-collection", {
          method: "POST",
          body: JSON.stringify({
            store_id: selectedStoreId,
            source_urls: detectedUrls,
            collection_title: collectionTitle.trim() || undefined,
            tone: activeModeConfig.tone,
            layout_variant: activeModeConfig.layoutVariant,
            margin_percent: 45,
          }),
        });
      } else {
        const effectiveTargetPrice = targetPrice
          ? Number(targetPrice)
          : inlinePriceFromPrompt || undefined;
        job = await apiFetch<AgentJob>("/jobs/import", {
          method: "POST",
          body: JSON.stringify({
            store_id: selectedStoreId,
            source_url: detectedUrls[0],
            target_sale_price: effectiveTargetPrice,
            tone: activeModeConfig.tone,
            layout_variant: activeModeConfig.layoutVariant,
          }),
        });
      }
      router.push(`/dashboard/crear?jobId=${job.id}`);
    } catch (err) {
      setSubmitting(false);
      toast.error(err instanceof Error ? err.message : "No se pudo iniciar la generación");
    }
  };

  const confirmDeletePage = async () => {
    if (!pageToDelete) return;
    setDeletingPageId(pageToDelete.id);
    try {
      await apiFetch(`/pages/${pageToDelete.id}`, { method: "DELETE" });
      setPages((prev) => prev.filter((p) => p.id !== pageToDelete.id));
      toast.success("Página eliminada");
      setPageToDelete(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo eliminar la página");
    } finally {
      setDeletingPageId(null);
    }
  };

  const displayName = user?.full_name?.trim() || "creador";

  return (
    <div className="min-h-screen w-full bg-[#FAF9F7] bg-[radial-gradient(#e4e4e2_1px,transparent_1px)] [background-size:20px_20px]">
      {/* FIRST VIEWPORT: Airy Centered Prompt Hero + Bottom Minimal Metrics Strip */}
      <section className="mx-auto flex min-h-screen w-full max-w-5xl flex-col justify-between px-4 py-10 sm:px-8">
        {/* Centered AI Command Hero */}
        <div className="mx-auto flex w-full max-w-[720px] flex-1 flex-col items-center justify-center pt-6 pb-16">
          <p className="animate-aplyfy-fade text-xs font-medium text-zinc-500">
            {getGreeting()}, {displayName}.
          </p>
          <div className="mt-2 flex min-h-[2.75rem] items-center justify-center sm:min-h-[3.25rem]">
            <h1
              key={headlineIdx}
              className="animate-aplyfy-slide text-center text-2xl font-bold tracking-tight text-zinc-950 sm:text-[34px]"
            >
              {DASHBOARD_HEADLINES[headlineIdx].lead}{" "}
              <span className="bg-gradient-to-r from-zinc-950 via-zinc-700 to-zinc-950 bg-clip-text text-transparent">
                {DASHBOARD_HEADLINES[headlineIdx].accent}
              </span>
            </h1>
          </div>

          {/* Floating White Prompt Card with Subtle Breathing Aura */}
          <div className="relative mt-6 w-full">
            <div className="animate-aplyfy-glow pointer-events-none absolute -inset-2 rounded-3xl bg-gradient-to-r from-zinc-200/70 via-amber-100/45 to-zinc-200/70 blur-xl" />

            <form
              onSubmit={handleSubmitPrompt}
              className="relative w-full rounded-2xl border border-zinc-200/90 bg-white p-3.5 shadow-[0_14px_40px_-16px_rgba(0,0,0,0.08)] transition focus-within:border-zinc-300 focus-within:shadow-[0_18px_46px_-16px_rgba(0,0,0,0.13)]"
            >
              {/* Top Mode Chips Row */}
              <div className="flex flex-wrap items-center gap-1.5 pb-2.5">
                <span className="mr-0.5 text-[11px] font-medium text-zinc-400">
                  Empezar con:
                </span>
                {QUICK_MODES.map((m) => {
                  const Icon = m.icon;
                  const active = selectedMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedMode(m.id)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition cursor-pointer ${
                        active
                          ? "border-zinc-900 bg-zinc-950 text-white shadow-2xs"
                          : "border-zinc-200/80 bg-zinc-50/70 text-zinc-600 hover:border-zinc-300 hover:bg-zinc-100/70 hover:text-zinc-950"
                      }`}
                    >
                      <Icon className="h-3 w-3 opacity-80" />
                      {m.label}
                    </button>
                  );
                })}
              </div>

              {/* Prompt Textarea with Live Typewriter Overlay */}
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
                  disabled={submitting}
                  onFocus={() => setPromptFocused(true)}
                  onBlur={() => setPromptFocused(false)}
                  onChange={(e) => setPromptText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void handleSubmitPrompt();
                    }
                  }}
                  placeholder={promptFocused ? activeModeConfig.placeholder : ""}
                  className="relative z-10 w-full resize-none bg-transparent px-1 py-1 text-sm leading-relaxed text-zinc-900 placeholder:text-zinc-400 focus:outline-none disabled:opacity-50"
                />
              </div>

            {/* Collapsible Extra Options (Store + Price + Collection Title) */}
            {showOptions && (
              <div className="mb-2.5 mt-1 grid gap-2 rounded-xl border border-zinc-200/80 bg-zinc-50/80 p-2.5 sm:grid-cols-3">
                <select
                  aria-label="Tienda destino"
                  value={selectedStoreId}
                  onChange={(e) => setSelectedStoreId(e.target.value)}
                  className="h-8 rounded-lg border border-zinc-200 bg-white px-2 text-xs font-medium text-zinc-800"
                >
                  {stores.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.currency})
                    </option>
                  ))}
                </select>
                <Input
                  type="number"
                  min="0"
                  step="any"
                  value={targetPrice}
                  onChange={(e) => setTargetPrice(e.target.value)}
                  placeholder={`Precio en ${defaultCurr} (opcional)`}
                  className="h-8 rounded-lg border-zinc-200 bg-white text-xs"
                />
                <div className="flex items-center gap-1.5">
                  <Input
                    value={collectionTitle}
                    onChange={(e) => setCollectionTitle(e.target.value)}
                    placeholder="Título colección (opcional)"
                    className="h-8 rounded-lg border-zinc-200 bg-white text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setShowOptions(false)}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-200/60 hover:text-zinc-900 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Bottom Action Bar inside Prompt Card */}
            <div className="flex items-center justify-between gap-2 pt-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowOptions((v) => !v)}
                  title="Opciones de tienda y precio"
                  className={`flex h-8 w-8 items-center justify-center rounded-full border transition cursor-pointer ${
                    showOptions
                      ? "border-zinc-900 bg-zinc-900 text-white"
                      : "border-transparent text-zinc-500 hover:bg-zinc-100 hover:text-zinc-950"
                  }`}
                >
                  <Plus className="h-4 w-4" />
                </button>

                {activeStore && (
                  <span className="rounded-full bg-zinc-100/90 px-2.5 py-1 text-[11px] font-medium text-zinc-600">
                    {activeStore.name} · {activeStore.currency}
                  </span>
                )}

                {detectedUrls.length > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                    <Link2 className="h-3 w-3" />
                    {detectedUrls.length === 1
                      ? "1 enlace listo"
                      : `${detectedUrls.length} enlaces (tienda única)`}
                  </span>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting || detectedUrls.length === 0}
                title="Construir con IA"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-950 text-white transition duration-200 hover:scale-105 hover:bg-zinc-800 disabled:bg-zinc-100 disabled:text-zinc-400 cursor-pointer"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ArrowUp className="h-4 w-4" />
                )}
              </button>
            </div>
          </form>
          </div>
        </div>

        {/* Bottom Minimal Revenue & Metrics Strip */}
        <div className="mx-auto w-full max-w-4xl border-t border-zinc-200/70 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/dashboard/tiendas"
              className="text-xs font-medium text-zinc-600 underline decoration-zinc-300 underline-offset-4 transition hover:text-zinc-950 hover:decoration-zinc-950"
            >
              {activeStore
                ? `Configurar pagos y tienda (${activeStore.name})`
                : "Conecta tu tienda para ver tus ingresos"}
            </Link>

            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500">
              <Calendar className="h-3.5 w-3.5 text-zinc-400" />
              Últimos 30 días
            </span>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-6 sm:grid-cols-4">
            <div>
              <div className="text-xs font-medium text-zinc-500">Ingresos de tiendas IA</div>
              <div className="mt-1.5 text-xl font-bold tracking-tight text-zinc-950 tabular-nums">
                {loadingData
                  ? "—"
                  : (metrics?.total_revenue ?? 0) > 0
                    ? formatPrice(metrics?.total_revenue ?? 0, defaultCurr)
                    : "—"}
              </div>
              <div className="mt-0.5 text-[11px] text-zinc-400">
                {(metrics?.total_orders ?? 0) > 0
                  ? `${metrics?.total_orders} pedidos registrados`
                  : "Sin pedidos aún"}
              </div>
            </div>

            <div>
              <div className="text-xs font-medium text-zinc-500">Visitas totales</div>
              <div className="mt-1.5 text-xl font-bold tracking-tight text-zinc-950 tabular-nums">
                {loadingData ? "—" : (metrics?.total_views ?? 0) > 0 ? metrics?.total_views : "—"}
              </div>
              <div className="mt-0.5 text-[11px] text-zinc-400">
                {metrics?.published_pages ?? 0} de {metrics?.total_pages ?? 0} páginas activas
              </div>
            </div>

            <div>
              <div className="text-xs font-medium text-zinc-500">Interacciones CTA</div>
              <div className="mt-1.5 text-xl font-bold tracking-tight text-zinc-950 tabular-nums">
                {loadingData
                  ? "—"
                  : (metrics?.whatsapp_clicks ?? 0) + (metrics?.mercadopago_clicks ?? 0) > 0
                    ? (metrics?.whatsapp_clicks ?? 0) + (metrics?.mercadopago_clicks ?? 0)
                    : "—"}
              </div>
              <div className="mt-0.5 text-[11px] text-zinc-400">
                WhatsApp {metrics?.whatsapp_clicks ?? 0} · Mercado Pago{" "}
                {metrics?.mercadopago_clicks ?? 0}
              </div>
            </div>

            <div>
              <div className="text-xs font-medium text-zinc-500">Tasa de conversión</div>
              <div className="mt-1.5 text-xl font-bold tracking-tight text-zinc-950 tabular-nums">
                {loadingData
                  ? "—"
                  : (metrics?.conversion_rate ?? 0) > 0
                    ? `${(metrics?.conversion_rate ?? 0).toFixed(1)}%`
                    : "—"}
              </div>
              <div className="mt-0.5 text-[11px] text-zinc-400">Pedidos por visitante</div>
            </div>
          </div>
        </div>
      </section>

      {/* BELOW THE FOLD: Recent Created Pages (cleanly accessible on scroll) */}
      {pages.length > 0 && (
        <section className="mx-auto w-full max-w-4xl px-4 pt-6 pb-16 sm:px-8">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-bold tracking-tight text-zinc-900">
              Tus páginas creadas ({pages.length})
            </h2>
            <Link
              href="/dashboard/productos"
              className="text-xs font-medium text-zinc-500 transition hover:text-zinc-950"
            >
              Ver catálogo completo
            </Link>
          </div>

          <div className="divide-y divide-zinc-200/70 overflow-hidden rounded-2xl border border-zinc-200/80 bg-white">
            {pages.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition hover:bg-zinc-50/70"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  {p.thumbnail_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={p.thumbnail_url}
                      alt={p.title}
                      className="h-10 w-10 shrink-0 rounded-xl border border-zinc-100 object-cover"
                    />
                  ) : (
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-400">
                      <Layers className="h-4 w-4" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-zinc-950">{p.title}</div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                      <span className="font-semibold text-zinc-700 tabular-nums">
                        {formatPrice(p.sale_price, p.currency)}
                      </span>
                      <span>·</span>
                      <span
                        className={
                          p.status === "published" ? "text-emerald-700 font-medium" : "text-zinc-400"
                        }
                      >
                        {p.status === "published" ? "Publicada" : "Borrador"}
                      </span>
                      <span>·</span>
                      <span>{p.views_count} visitas</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <Link
                    href={`/dashboard/editor/${p.id}`}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-semibold text-zinc-800 transition hover:bg-zinc-50"
                  >
                    <FileEdit className="h-3.5 w-3.5" />
                    Abrir Studio
                  </Link>
                  <a
                    href={`/tienda/${p.store_slug}/${p.slug}${p.status === "draft" ? "?preview=1" : ""}`}
                    target="_blank"
                    rel="noreferrer"
                    title="Abrir página"
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 transition hover:bg-zinc-50 hover:text-zinc-950"
                  >
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                  <button
                    type="button"
                    disabled={deletingPageId === p.id}
                    onClick={() => setPageToDelete({ id: p.id, title: p.title })}
                    title="Eliminar página"
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-400 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                  >
                    {deletingPageId === p.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <ConfirmDialog
        open={Boolean(pageToDelete)}
        title="Eliminar página"
        description={
          pageToDelete
            ? `¿Seguro que deseas eliminar "${pageToDelete.title}"? Esta acción no se puede deshacer y la URL dejará de estar disponible.`
            : ""
        }
        confirmLabel="Eliminar página"
        destructive
        loading={Boolean(deletingPageId)}
        onCancel={() => setPageToDelete(null)}
        onConfirm={() => void confirmDeletePage()}
      />
    </div>
  );
}
