"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Layers,
  LayoutGrid,
  Link2,
  Loader2,
  Monitor,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Save,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Star,
  Store as StoreIcon,
  Trash2,
  Upload,
  Wand2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  apiFetch,
  formatPrice,
  getStoredToken,
  type AgentJob,
  type LandingPageDetail,
  type LandingPageListItem,
  type PageSection,
  type Store,
} from "@/lib/api";
import { buildHarmoniousPaletteFromHex } from "@/lib/theme";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { AplyfyLogo } from "@/components/aplyfy-logo";
import { StitchRevealOverlay } from "@/components/stitch-reveal-overlay";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface StudioWorkspaceProps {
  initialPageId?: string;
  initialJobId?: string;
}

const DESKTOP_VIEWPORT_WIDTH = 1280;
const MOBILE_VIEWPORT_WIDTH = 390;
const MOBILE_VIEWPORT_HEIGHT = 760;

const PIPELINE_STEPS = [
  { id: "extractor", label: "Preparando tu producto", targetPct: 20 },
  { id: "analyst", label: "Analizando oferta y precios", targetPct: 40 },
  { id: "copywriter", label: "Redactando tu copy comercial", targetPct: 60 },
  { id: "designer", label: "Armando galería, paleta y detalles", targetPct: 80 },
  { id: "validator", label: "Aplicando los toques finales", targetPct: 100 },
];

const SECTION_LABELS: Record<string, string> = {
  hero: "Hero y conversión principal",
  catalog: "Catálogo multi-producto",
  gallery: "Galería visual",
  problem_solution: "Contraste problema / solución",
  benefits: "Cuadrícula de beneficios",
  specifications: "Ficha técnica",
  reviews: "Valoraciones y testimonios",
  faq: "Preguntas frecuentes",
  cta_pricing: "Cierre comercial",
};

export function StudioWorkspace({ initialPageId, initialJobId }: StudioWorkspaceProps) {
  const router = useRouter();

  // Global studio data
  const [stores, setStores] = useState<Store[]>([]);
  const [pagesList, setPagesList] = useState<LandingPageListItem[]>([]);
  const [selectedStoreId, setSelectedStoreId] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [leftTab, setLeftTab] = useState<"assistant" | "blocks" | "settings">("assistant");

  // Active page state
  const [activePageId, setActivePageId] = useState<string | null>(initialPageId || null);
  const [page, setPage] = useState<LandingPageDetail | null>(null);
  const [loadingPage, setLoadingPage] = useState<boolean>(Boolean(initialPageId));
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [deletingPage, setDeletingPage] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [justGeneratedOverlay, setJustGeneratedOverlay] = useState(false);

  // Preview state
  const [previewFormat, setPreviewFormat] = useState<"storefront" | "landing">("storefront");
  const [deviceMode, setDeviceMode] = useState<"desktop" | "mobile">("desktop");
  const [reloadKey, setReloadKey] = useState(0);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const canvasContainerRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [canvasWidth, setCanvasWidth] = useState<number>(1280);
  const [canvasHeight, setCanvasHeight] = useState<number>(800);

  // Editor state
  const [regeneratingBlock, setRegeneratingBlock] = useState<string | null>(null);
  const [enhancingPhotoMode, setEnhancingPhotoMode] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [extractingPalette, setExtractingPalette] = useState(false);
  const [expandedSectionIdx, setExpandedSectionIdx] = useState<number | null>(0);
  const [selectedGalleryIdxs, setSelectedGalleryIdxs] = useState<number[]>([]);
  const savedSnapshotRef = useRef<string>("");
  const [imageText, setImageText] = useState("");
  const [variantsText, setVariantsText] = useState("");
  const [newRevAuthor, setNewRevAuthor] = useState("");
  const [newRevComment, setNewRevComment] = useState("");

  // AI Creation / Chat state
  const [promptText, setPromptText] = useState("");
  const [tone, setTone] = useState("premium_minimalista");
  const [layoutVariant, setLayoutVariant] = useState("auto");
  const [targetPrice, setTargetPrice] = useState("");
  const [collectionTitle, setCollectionTitle] = useState("");
  const [marginPercent, setMarginPercent] = useState("45");
  const [showOptions, setShowOptions] = useState(false);
  const [activeJob, setActiveJob] = useState<AgentJob | null>(null);
  const [displayProgress, setDisplayProgress] = useState(0);
  const [submittingJob, setSubmittingJob] = useState(false);
  const [buildSequencePlaying, setBuildSequencePlaying] = useState<boolean>(Boolean(initialJobId));
  const [animateIframeBuild, setAnimateIframeBuild] = useState<boolean>(Boolean(initialJobId));
  const [lastCompletedJobSteps, setLastCompletedJobSteps] = useState<string[]>([]);

  const isGenerating =
    submittingJob ||
    buildSequencePlaying ||
    (activeJob !== null && activeJob.status !== "completed" && activeJob.status !== "failed");

  const buildSnapshot = (p: LandingPageDetail | null, imgTxt: string, varTxt: string) =>
    p ? JSON.stringify({ p, imgTxt, varTxt }) : "";

  const isDirty = Boolean(
    page && savedSnapshotRef.current && buildSnapshot(page, imageText, variantsText) !== savedSnapshotRef.current
  );

  // Load stores and pages list
  const loadWorkspaceMeta = useCallback(async () => {
    try {
      const [storesData, pagesData] = await Promise.all([
        apiFetch<Store[]>("/stores"),
        apiFetch<LandingPageListItem[]>("/pages"),
      ]);
      setStores(storesData);
      setPagesList(pagesData);
      if (storesData.length > 0) {
        setSelectedStoreId((prev) => prev || storesData[0].id);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error cargando espacio de trabajo");
    }
  }, []);

  useEffect(() => {
    void loadWorkspaceMeta();
  }, [loadWorkspaceMeta]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (initialPageId || initialJobId) {
      window.sessionStorage.removeItem("aplyfy_pending_prompt");
      setPromptText("");
      return;
    }
    const pending = window.sessionStorage.getItem("aplyfy_pending_prompt");
    if (pending) {
      setPromptText(pending);
      window.sessionStorage.removeItem("aplyfy_pending_prompt");
    }
  }, [initialPageId, initialJobId]);

  useEffect(() => {
    if (!initialJobId) return;
    let cancelled = false;
    setSubmittingJob(true);
    setBuildSequencePlaying(true);
    setDisplayProgress(4);
    apiFetch<AgentJob>(`/jobs/${initialJobId}`)
      .then((job) => {
        if (cancelled) return;
        setActiveJob(job);
        if (job.status === "completed") {
          setSubmittingJob(false);
          if (job.landing_page_id) {
            setActivePageId(job.landing_page_id);
            if (typeof window !== "undefined") {
              window.history.replaceState(null, "", `/dashboard/editor/${job.landing_page_id}`);
            }
          }
        } else if (job.status === "failed") {
          setSubmittingJob(false);
          setBuildSequencePlaying(false);
          toast.error(job.error_message || "Falló la generación");
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSubmittingJob(false);
          setBuildSequencePlaying(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [initialJobId]);

  // Load active page detail
  const loadPageDetail = useCallback(async (id: string) => {
    setLoadingPage(true);
    try {
      const data = await apiFetch<LandingPageDetail>(`/pages/${id}`);
      const imgTxt = data.product.assets.map((a) => a.url).join("\n");
      const varTxt = (data.product.variants_json || []).join(", ");
      setPage(data);
      setImageText(imgTxt);
      setVariantsText(varTxt);
      setSelectedGalleryIdxs([]);
      savedSnapshotRef.current = buildSnapshot(data, imgTxt, varTxt);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo cargar la página");
    } finally {
      setLoadingPage(false);
    }
  }, []);

  useEffect(() => {
    if (activePageId) {
      void loadPageDetail(activePageId);
    } else {
      setPage(null);
      setLoadingPage(false);
    }
  }, [activePageId, loadPageDetail]);

  // Measure preview canvas container
  useEffect(() => {
    const el = canvasContainerRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) setCanvasWidth(rect.width);
      if (rect.height > 0) setCanvasHeight(rect.height);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0) setCanvasWidth(rect.width);
      if (rect && rect.height > 0) setCanvasHeight(rect.height);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [sidebarOpen, activePageId, isGenerating]);

  // Push live edits into iframe
  const pushLivePageToIframe = useCallback(() => {
    const win = iframeRef.current?.contentWindow;
    if (!win || !page || typeof window === "undefined") return;
    try {
      win.postMessage({ type: "APLYFY_LIVE_PREVIEW", page }, window.location.origin);
    } catch {
      // ignore cross-origin or unloading frame
    }
  }, [page]);

  useEffect(() => {
    pushLivePageToIframe();
  }, [pushLivePageToIframe]);

  // Poll active generation job
  useEffect(() => {
    if (!activeJob || activeJob.status === "completed" || activeJob.status === "failed") {
      return;
    }
    const interval = setInterval(async () => {
      try {
        const updated = await apiFetch<AgentJob>(`/jobs/${activeJob.id}`);
        setActiveJob(updated);
        if (updated.status === "completed") {
          setSubmittingJob(false);
          setLastCompletedJobSteps(PIPELINE_STEPS.map((s) => s.label));
          void loadWorkspaceMeta();
          if (updated.landing_page_id) {
            setActivePageId(updated.landing_page_id);
            setLeftTab("assistant");
            if (typeof window !== "undefined") {
              window.history.replaceState(null, "", `/dashboard/editor/${updated.landing_page_id}`);
            }
          }
        } else if (updated.status === "failed") {
          setSubmittingJob(false);
          setBuildSequencePlaying(false);
          toast.error(updated.error_message || "Falló la generación de la página");
        }
      } catch {
        // retry next tick
      }
    }, 800);

    return () => clearInterval(interval);
  }, [activeJob, loadWorkspaceMeta]);

  // URL & inline price detection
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

  const currentStoreCurrency =
    stores.find((s) => s.id === selectedStoreId)?.currency || page?.product.currency || "COP";

  // Start AI generation from prompt input
  const handleSendPrompt = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isGenerating) return;
    if (!selectedStoreId) {
      toast.error("Primero crea o selecciona una tienda en Tiendas y Pagos.");
      return;
    }
    if (detectedUrls.length === 0) {
      toast.error("Pega al menos un enlace de producto (https://...) para generar tu página.");
      return;
    }

    const urlsToProcess = [...detectedUrls];
    setPromptText("");
    setSubmittingJob(true);
    setBuildSequencePlaying(true);
    setAnimateIframeBuild(true);
    setIframeLoaded(false);
    setPage(null);
    setJustGeneratedOverlay(false);
    setDisplayProgress(4);
    setLeftTab("assistant");
    setShowOptions(false);

    try {
      let job: AgentJob;
      if (urlsToProcess.length > 1) {
        job = await apiFetch<AgentJob>("/jobs/import-collection", {
          method: "POST",
          body: JSON.stringify({
            store_id: selectedStoreId,
            source_urls: urlsToProcess,
            collection_title: collectionTitle.trim() || undefined,
            tone,
            layout_variant: layoutVariant,
            margin_percent: Number(marginPercent) || 45,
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
            source_url: urlsToProcess[0],
            target_sale_price: effectiveTargetPrice,
            tone,
            layout_variant: layoutVariant,
          }),
        });
      }
      setActiveJob(job);
    } catch (err) {
      setSubmittingJob(false);
      setBuildSequencePlaying(false);
      toast.error(err instanceof Error ? err.message : "No se pudo iniciar la generación");
    }
  };

  // Editor handlers
  const handleExtractPalette = async () => {
    if (!page) return;
    setExtractingPalette(true);
    try {
      const updated = await apiFetch<LandingPageDetail>(`/pages/${page.id}/extract-palette`, {
        method: "POST",
      });
      setPage(updated);
      toast.success("Paleta detectada desde las fotos del producto");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo detectar la paleta");
    } finally {
      setExtractingPalette(false);
    }
  };

  const applyPrimaryHex = (hex: string) => {
    if (!page) return;
    const harmonized = buildHarmoniousPaletteFromHex(hex);
    setPage({
      ...page,
      theme_config: {
        ...page.theme_config,
        ...harmonized,
      },
    });
  };

  const moveSection = (index: number, direction: -1 | 1) => {
    if (!page) return;
    const next = [...page.sections];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    const temp = next[index];
    next[index] = next[target];
    next[target] = temp;
    const reindexed = next.map((s, idx) => ({ ...s, position: idx }));
    setPage({ ...page, sections: reindexed });
  };

  const toggleSectionVisibility = (index: number) => {
    if (!page) return;
    const next = page.sections.map((s, idx) =>
      idx === index ? { ...s, is_visible: !s.is_visible } : s
    );
    setPage({ ...page, sections: next });
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const updateSectionContent = (index: number, patch: Record<string, any>) => {
    if (!page) return;
    const next: PageSection[] = page.sections.map((s, idx) =>
      idx === index ? { ...s, content: { ...s.content, ...patch } } : s
    );
    setPage({ ...page, sections: next });
  };

  const handleSave = useCallback(async () => {
    if (!page) return;
    setSaving(true);
    try {
      const imageUrls = imageText
        .split("\n")
        .map((u) => u.trim())
        .filter(Boolean);
      const variants = variantsText
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean);

      const updated = await apiFetch<LandingPageDetail>(`/pages/${page.id}`, {
        method: "PUT",
        body: JSON.stringify({
          title: page.title,
          subtitle: page.subtitle,
          slug: page.slug,
          sale_price: page.product.sale_price,
          compare_at_price: page.product.compare_at_price,
          currency: page.product.currency,
          whatsapp_override: page.whatsapp_override,
          mercadopago_payment_link: page.mercadopago_payment_link,
          theme_config: page.theme_config,
          variants,
          image_urls: imageUrls,
          sections: page.sections.map((s, idx) => ({
            section_type: s.section_type,
            position: idx,
            is_visible: s.is_visible,
            content: s.content,
          })),
        }),
      });
      const nextImgTxt = updated.product.assets.map((a) => a.url).join("\n");
      const nextVarTxt = (updated.product.variants_json || []).join(", ");
      setPage(updated);
      setImageText(nextImgTxt);
      setVariantsText(nextVarTxt);
      savedSnapshotRef.current = buildSnapshot(updated, nextImgTxt, nextVarTxt);
      setReloadKey((k) => k + 1);
      toast.success("Cambios guardados");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudieron guardar los cambios");
    } finally {
      setSaving(false);
    }
  }, [page, imageText, variantsText]);

  // Ctrl+S shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (page && !saving) void handleSave();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [page, saving, handleSave]);

  const handleTogglePublish = async (forcePublish = false) => {
    if (!page) return;
    setPublishing(true);
    try {
      const action = forcePublish
        ? "publish"
        : page.status === "published"
          ? "unpublish"
          : "publish";
      const updated = await apiFetch<LandingPageDetail>(`/pages/${page.id}/${action}`, {
        method: "POST",
      });
      setPage(updated);
      setJustGeneratedOverlay(false);
      savedSnapshotRef.current = buildSnapshot(updated, imageText, variantsText);
      void loadWorkspaceMeta();
      toast.success(
        action === "publish" ? "Página publicada y en línea" : "Página movida a borrador"
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error cambiando estado");
    } finally {
      setPublishing(false);
    }
  };

  const handleDeleteCurrentPage = async () => {
    if (!page) return;
    setDeletingPage(true);
    try {
      await apiFetch(`/pages/${page.id}`, { method: "DELETE" });
      toast.success("Página eliminada");
      setConfirmDeleteOpen(false);
      setActivePageId(null);
      setPage(null);
      void loadWorkspaceMeta();
      router.replace("/dashboard/crear");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo eliminar la página");
      setDeletingPage(false);
    }
  };

  const handleRegenerateBlock = async (sectionType: string) => {
    if (!page) return;
    setRegeneratingBlock(sectionType);
    try {
      const updated = await apiFetch<LandingPageDetail>(`/pages/${page.id}/regenerate-block`, {
        method: "POST",
        body: JSON.stringify({ section_type: sectionType }),
      });
      setPage(updated);
      toast.success("Bloque regenerado con IA");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error regenerando bloque");
    } finally {
      setRegeneratingBlock(null);
    }
  };

  const handleAddVerifiedReview = async () => {
    if (!page || !newRevAuthor.trim() || !newRevComment.trim()) {
      toast.error("Ingresa nombre y comentario");
      return;
    }
    try {
      const updated = await apiFetch<LandingPageDetail>(`/pages/${page.id}/reviews`, {
        method: "POST",
        body: JSON.stringify({
          author_name: newRevAuthor.trim(),
          rating: 5,
          comment: newRevComment.trim(),
        }),
      });
      setPage(updated);
      setNewRevAuthor("");
      setNewRevComment("");
      toast.success("Testimonio añadido");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error añadiendo testimonio");
    }
  };

  const syncGalleryUrls = (urls: string[]) => {
    setImageText(urls.join("\n"));
    if (!page) return;
    setPage({
      ...page,
      product: {
        ...page.product,
        assets: urls.map((url, idx) => ({
          id: page.product.assets[idx]?.id || `asset-${idx}`,
          url,
          alt_text: page.title,
          position: idx,
        })),
      },
    });
  };

  const handleEnhanceStudioPhoto = async (
    mode: "hero_studio" | "editorial_lifestyle" | "macro_detail",
    sourceUrl?: string
  ) => {
    if (!page) return;
    setEnhancingPhotoMode(mode);
    try {
      const res = await apiFetch<{
        url: string;
        provider: string;
        mode: string;
        images: string[];
      }>(`/pages/${page.id}/studio-photo`, {
        method: "POST",
        body: JSON.stringify({
          source_image_url: sourceUrl || undefined,
          mode,
          set_as_cover: mode === "hero_studio",
        }),
      });
      const nextImages = res.images || [];
      setImageText(nextImages.join("\n"));
      setPage((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          product: {
            ...prev.product,
            assets: nextImages.map((url, idx) => ({
              id: prev.product.assets[idx]?.id || `studio-${idx}`,
              url,
              alt_text: prev.title,
              position: idx,
            })),
          },
          sections: prev.sections.map((s) =>
            s.section_type === "gallery"
              ? { ...s, content: { ...(s.content || {}), images: nextImages } }
              : s
          ),
        };
      });
      const labelMap: Record<string, string> = {
        hero_studio: "Hero de estudio blanco",
        editorial_lifestyle: "Foto editorial lifestyle",
        macro_detail: "Toma macro de detalle",
      };
      const engineLabel =
        res.provider === "gemini"
          ? "Gemini IA"
          : res.provider === "openrouter"
            ? "IA Generativa"
            : "Estudio Local";
      toast.success(`${labelMap[mode] || "Foto"} lista (${engineLabel})`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo mejorar la foto con IA");
    } finally {
      setEnhancingPhotoMode(null);
    }
  };

  const handleUploadImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !page) return;
    setUploadingImage(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const token = getStoredToken();
      const res = await fetch("/api/v1/uploads", {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });
      if (!res.ok) throw new Error("No se pudo subir la imagen");
      const data = await res.json();
      const current = imageText.split("\n").map((u) => u.trim()).filter(Boolean);
      syncGalleryUrls([...current, data.url]);
      toast.success("Imagen subida a la galería");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error subiendo imagen");
    } finally {
      setUploadingImage(false);
      e.target.value = "";
    }
  };

  const handleSwitchPage = (newId: string) => {
    if (!newId || newId === activePageId) return;
    setJustGeneratedOverlay(false);
    setActivePageId(newId);
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", `/dashboard/editor/${newId}`);
    }
  };

  const handleStartNewPage = () => {
    setJustGeneratedOverlay(false);
    setActiveJob(null);
    setActivePageId(null);
    setPage(null);
    setLeftTab("assistant");
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", "/dashboard/crear");
    }
  };

  // Computed preview dimensions
  const pathPrefix = previewFormat === "landing" ? "landing" : "tienda";
  const previewSrc = page
    ? `/${pathPrefix}/${page.store.slug}/${page.slug}?preview=1${
        animateIframeBuild ? "&animateBuild=1" : ""
      }`
    : "";
  const publicUrl =
    page && typeof window !== "undefined"
      ? `${window.location.origin}/${pathPrefix}/${page.store.slug}/${page.slug}`
      : "";

  const isScaledDesktop = canvasWidth < DESKTOP_VIEWPORT_WIDTH;
  const desktopScale = isScaledDesktop
    ? Math.max(0.35, canvasWidth / DESKTOP_VIEWPORT_WIDTH)
    : 1;
  const scaledIframeHeight = isScaledDesktop
    ? Math.round(Math.max(600, canvasHeight) / desktopScale)
    : Math.max(600, canvasHeight);

  const mobileAvailableHeight = Math.max(420, canvasHeight - 32);
  const mobileScale = Math.min(
    1,
    (canvasWidth - 40) / (MOBILE_VIEWPORT_WIDTH + 24),
    mobileAvailableHeight / (MOBILE_VIEWPORT_HEIGHT + 24)
  );

  // Job step status
  const completedAgents = new Set(
    (activeJob?.steps_log || []).filter((s) => s.status === "completed").map((s) => s.agent)
  );
  const activeStepObj =
    PIPELINE_STEPS.find((s) => !completedAgents.has(s.id)) || PIPELINE_STEPS[PIPELINE_STEPS.length - 1];

  const galleryUrls = imageText.split("\n").map((u) => u.trim()).filter(Boolean);
  const extractedSwatches: string[] = Array.isArray(page?.theme_config?.extracted_swatches)
    ? page.theme_config.extracted_swatches
    : [];

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#F7F6F3] text-zinc-950">
      {/* LEFT PANEL: Unified AI Assistant + Editor Inspector */}
      <aside
        className={`relative z-20 flex h-full shrink-0 flex-col border-r border-zinc-200/90 bg-white transition-all duration-200 ${
          sidebarOpen ? "w-[330px] lg:w-[365px]" : "w-0 overflow-hidden border-r-0"
        }`}
      >
        {/* Top Bar of Left Panel */}
        <div className="flex h-13 shrink-0 items-center justify-between gap-2 border-b border-zinc-100 px-3.5">
          <div className="flex min-w-0 items-center gap-2">
            <Link
              href="/dashboard"
              title="Volver al dashboard"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200/80 bg-white text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-950"
            >
              <LayoutGrid className="h-4 w-4" />
            </Link>

            {isGenerating ? (
              <div className="flex min-w-0 items-center gap-2 rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-800">
                <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-zinc-900" />
                <span className="truncate">{activeStepObj.label}</span>
                <span className="shrink-0 font-semibold tabular-nums text-zinc-500">
                  {displayProgress}%
                </span>
              </div>
            ) : page ? (
              <div className="flex min-w-0 items-center gap-1.5">
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    page.status === "published" ? "bg-emerald-500" : "bg-amber-400"
                  }`}
                />
                <span className="truncate text-xs font-semibold text-zinc-900">
                  {page.status === "published" ? "Publicada" : "Borrador"}
                </span>
                {isDirty && (
                  <span className="shrink-0 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
                    Sin guardar
                  </span>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <AplyfyLogo className="h-4 w-auto text-zinc-950" />
                <span className="text-xs font-bold tracking-tight text-zinc-950">
                  Aplyfy Studio
                </span>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleStartNewPage}
            title="Crear nueva página"
            className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 text-[11px] font-medium text-zinc-700 transition hover:bg-zinc-50 hover:text-zinc-950 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Nueva
          </button>
        </div>

        {/* Mode Switcher Tabs (only when a page is loaded and not generating) */}
        {page && !isGenerating && (
          <div className="border-b border-zinc-100 px-3.5 py-2">
            <div className="grid grid-cols-3 rounded-xl bg-zinc-100/80 p-1">
              {[
                { id: "assistant", label: "Asistente" },
                { id: "blocks", label: "Bloques" },
                { id: "settings", label: "Precios" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLeftTab(tab.id as "assistant" | "blocks" | "settings")}
                  className={`rounded-lg py-1.5 text-xs font-semibold transition cursor-pointer ${
                    leftTab === tab.id
                      ? "bg-white text-zinc-950 shadow-2xs"
                      : "text-zinc-500 hover:text-zinc-900"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Scrollable Body of Left Panel */}
        <div className="flex-1 overflow-y-auto px-4 py-4">
          {isGenerating ? (
            /* STATE A: Live Step-by-Step Generation Checklist (Atlas-style) */
            <div className="space-y-5">
              <p className="text-[13px] leading-relaxed text-zinc-600">
                Estoy construyendo tu página con el diseño elegido. Mira cómo cobra vida a la derecha.
              </p>

              <div className="space-y-3">
                {PIPELINE_STEPS.map((step, idx) => {
                  const isDone =
                    completedAgents.has(step.id) || displayProgress >= step.targetPct;
                  const prevDone =
                    idx === 0 ||
                    completedAgents.has(PIPELINE_STEPS[idx - 1].id) ||
                    displayProgress >= PIPELINE_STEPS[idx - 1].targetPct;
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
                        className={`text-[13px] leading-snug transition ${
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

              <div className="space-y-1.5 pt-2">
                <div className="flex items-center justify-between text-[11px] text-zinc-500">
                  <span>Progreso total</span>
                  <span className="font-semibold tabular-nums text-zinc-900">
                    {displayProgress}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
                  <div
                    className="h-full rounded-full bg-zinc-950 transition-all duration-300"
                    style={{ width: `${displayProgress}%` }}
                  />
                </div>
              </div>
            </div>
          ) : !page ? (
            /* STATE B: Empty Create State */
            <div className="space-y-5">
              <div className="space-y-2">
                <h1 className="text-base font-bold tracking-tight text-zinc-950">
                  Crea tu página con IA
                </h1>
                <p className="text-[13px] leading-relaxed text-zinc-500">
                  Pega abajo 1 enlace de producto para crear una página dedicada, o varios enlaces (uno por línea) para armar una tienda completa en una sola página.
                </p>
              </div>

              <div className="space-y-3 rounded-2xl border border-zinc-200/80 bg-zinc-50/70 p-3.5">
                <div className="space-y-1">
                  <Label className="text-[11px] font-medium text-zinc-500">Tienda destino</Label>
                  <select
                    aria-label="Tienda destino"
                    value={selectedStoreId}
                    onChange={(e) => setSelectedStoreId(e.target.value)}
                    className="h-9 w-full rounded-xl border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-900"
                  >
                    {stores.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.currency})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px] font-medium text-zinc-500">
                    Precio de venta en {currentStoreCurrency} (opcional)
                  </Label>
                  <Input
                    type="number"
                    min="0"
                    step="any"
                    value={targetPrice}
                    onChange={(e) => setTargetPrice(e.target.value)}
                    placeholder={currentStoreCurrency === "COP" ? "Ej: 89900" : "Ej: 39.90"}
                    className="h-9 rounded-xl border-zinc-200 bg-white text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label className="text-[11px] font-medium text-zinc-500">Estilo</Label>
                    <select
                      aria-label="Plantilla visual"
                      value={layoutVariant}
                      onChange={(e) => setLayoutVariant(e.target.value)}
                      className="h-9 w-full rounded-xl border border-zinc-200 bg-white px-2 text-xs text-zinc-800"
                    >
                      <option value="auto">Automático</option>
                      <option value="editorial">Editorial</option>
                      <option value="boutique">Boutique</option>
                      <option value="showcase">Showcase</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] font-medium text-zinc-500">Tono</Label>
                    <select
                      aria-label="Tono de redacción"
                      value={tone}
                      onChange={(e) => setTone(e.target.value)}
                      className="h-9 w-full rounded-xl border border-zinc-200 bg-white px-2 text-xs text-zinc-800"
                    >
                      <option value="premium_minimalista">Minimalista</option>
                      <option value="conversion_directa">Directo</option>
                      <option value="cercano_latam">Cercano</option>
                    </select>
                  </div>
                </div>
              </div>

              {pagesList.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-medium text-zinc-400">Tus páginas recientes</p>
                  <div className="space-y-1.5">
                    {pagesList.slice(0, 5).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSwitchPage(item.id)}
                        className="flex w-full items-center gap-2.5 rounded-xl border border-zinc-200/70 bg-white p-2 text-left transition hover:border-zinc-300 hover:bg-zinc-50 cursor-pointer"
                      >
                        {item.thumbnail_url ? (
                          <img
                            src={item.thumbnail_url}
                            alt={item.title}
                            className="h-9 w-9 shrink-0 rounded-lg border border-zinc-100 object-cover"
                          />
                        ) : (
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-zinc-400">
                            <Layers className="h-4 w-4" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-semibold text-zinc-900">
                            {item.title}
                          </div>
                          <div className="text-[11px] text-zinc-500">
                            {formatPrice(item.sale_price, item.currency)} ·{" "}
                            {item.status === "published" ? "Publicada" : "Borrador"}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : leftTab === "assistant" ? (
            /* STATE C1: Assistant Tab (matches Atlas left panel when page is ready!) */
            <div className="space-y-5">
              <div className="space-y-1.5">
                <p className="text-[13px] font-medium text-zinc-900">
                  {page.status === "published"
                    ? "Tu página está publicada y recibiendo visitas."
                    : "Tu página está lista. Se guardó como borrador hasta que la publiques."}
                </p>
                {lastCompletedJobSteps.length > 0 && (
                  <div className="space-y-1.5 pt-2">
                    {lastCompletedJobSteps.map((label, idx) => (
                      <div key={idx} className="flex items-center gap-2 text-xs text-zinc-600">
                        <Check className="h-3.5 w-3.5 text-zinc-900" />
                        <span>{label}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2.5 rounded-2xl border border-zinc-200/80 bg-zinc-50/70 p-3.5 text-xs leading-relaxed text-zinc-600">
                <p className="font-semibold text-zinc-900">Antes de publicar, revisa:</p>
                <ul className="space-y-2 pl-3.5 list-disc">
                  <li>
                    <span className="font-semibold text-zinc-800">Precio y moneda:</span>{" "}
                    actualmente en{" "}
                    <span className="font-semibold text-zinc-900">
                      {formatPrice(page.product.sale_price, page.product.currency)}
                    </span>
                    .{" "}
                    <button
                      type="button"
                      onClick={() => setLeftTab("settings")}
                      className="font-semibold text-zinc-950 underline underline-offset-2 cursor-pointer"
                    >
                      Ajustar
                    </button>
                  </li>
                  <li>
                    <span className="font-semibold text-zinc-800">Galería de fotos:</span>{" "}
                    {galleryUrls.length} imágenes cargadas. Puedes fijar la portada o borrar fotos en{" "}
                    <button
                      type="button"
                      onClick={() => setLeftTab("settings")}
                      className="font-semibold text-zinc-950 underline underline-offset-2 cursor-pointer"
                    >
                      Precios y galería
                    </button>
                    .
                  </li>
                  <li>
                    <span className="font-semibold text-zinc-800">Textos y diseño:</span>{" "}
                    edita bloques, colores o regenera secciones con IA en{" "}
                    <button
                      type="button"
                      onClick={() => setLeftTab("blocks")}
                      className="font-semibold text-zinc-950 underline underline-offset-2 cursor-pointer"
                    >
                      Bloques
                    </button>
                    .
                  </li>
                </ul>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-medium text-zinc-400">Acciones rápidas con IA</p>
                <div className="grid gap-1.5">
                  <button
                    type="button"
                    disabled={enhancingPhotoMode !== null}
                    onClick={() => void handleEnhanceStudioPhoto("hero_studio")}
                    className="flex items-center justify-between rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-800 transition hover:bg-zinc-50 disabled:opacity-50 cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Sparkles className="h-3.5 w-3.5 text-zinc-500" />
                      Mejorar foto Hero con IA (estudio blanco)
                    </span>
                    {enhancingPhotoMode === "hero_studio" && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={extractingPalette}
                    onClick={() => void handleExtractPalette()}
                    className="flex items-center justify-between rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-800 transition hover:bg-zinc-50 disabled:opacity-50 cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Palette className="h-3.5 w-3.5 text-zinc-500" />
                      Detectar paleta desde las fotos
                    </span>
                    {extractingPalette && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  </button>

                  <button
                    type="button"
                    disabled={regeneratingBlock === "hero"}
                    onClick={() => void handleRegenerateBlock("hero")}
                    className="flex items-center justify-between rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-800 transition hover:bg-zinc-50 disabled:opacity-50 cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Wand2 className="h-3.5 w-3.5 text-zinc-500" />
                      Regenerar título y hero con IA
                    </span>
                    {regeneratingBlock === "hero" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  </button>

                  <button
                    type="button"
                    disabled={regeneratingBlock === "benefits"}
                    onClick={() => void handleRegenerateBlock("benefits")}
                    className="flex items-center justify-between rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-800 transition hover:bg-zinc-50 disabled:opacity-50 cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Sparkles className="h-3.5 w-3.5 text-zinc-500" />
                      Regenerar beneficios con IA
                    </span>
                    {regeneratingBlock === "benefits" && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          ) : leftTab === "blocks" ? (
            /* STATE C2: Visual Blocks & Theme Editor */
            <div className="space-y-4">
              {/* Design Archetype Selector */}
              <div className="space-y-2.5 rounded-2xl border border-zinc-200/80 bg-zinc-50/60 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-zinc-900">Arquetipo de Landing</span>
                  <span className="rounded-md bg-white px-2 py-0.5 text-[10px] font-medium text-zinc-500 ring-1 ring-zinc-200/80">
                    Solo Landing
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    {
                      id: "flagship_tech",
                      label: "Flagship Tech",
                      hint: "Apple · OPPO",
                      bundles: false,
                      layout: "editorial",
                    },
                    {
                      id: "editorial_boutique",
                      label: "Editorial",
                      hint: "Moda · Hogar",
                      bundles: true,
                      layout: "boutique",
                    },
                    {
                      id: "dtc_conversion",
                      label: "DTC Conversión",
                      hint: "Oferta · Packs",
                      bundles: true,
                      layout: "editorial",
                    },
                    {
                      id: "showroom_ticket",
                      label: "Showroom",
                      hint: "Alto valor",
                      bundles: false,
                      layout: "showcase",
                    },
                  ].map((arch) => {
                    const currentArch =
                      page.theme_config?.design_archetype || "dtc_conversion";
                    const active = currentArch === arch.id;
                    return (
                      <button
                        key={arch.id}
                        type="button"
                        onClick={() => {
                          setPreviewFormat("landing");
                          setPage({
                            ...page,
                            theme_config: {
                              ...page.theme_config,
                              design_archetype: arch.id,
                              bundles_enabled: arch.bundles,
                              layout_variant: arch.layout,
                            },
                          });
                        }}
                        className={`flex flex-col items-start rounded-xl border px-2.5 py-2 text-left transition cursor-pointer ${
                          active
                            ? "border-zinc-950 bg-zinc-950 text-white"
                            : "border-zinc-200 bg-white text-zinc-800 hover:bg-zinc-50"
                        }`}
                      >
                        <span className="text-[11px] font-semibold leading-tight">
                          {arch.label}
                        </span>
                        <span
                          className={`mt-0.5 text-[10px] leading-tight ${
                            active ? "text-zinc-300" : "text-zinc-400"
                          }`}
                        >
                          {arch.hint}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Theme Palette & Layout Variant */}
              <div className="space-y-3 rounded-2xl border border-zinc-200/80 bg-zinc-50/60 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-zinc-900">Tema y colores</span>
                  <button
                    type="button"
                    disabled={extractingPalette}
                    onClick={() => void handleExtractPalette()}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                  >
                    {extractingPalette ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Palette className="h-3 w-3" />
                    )}
                    Auto
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(extractedSwatches.length > 0
                    ? extractedSwatches
                    : ["#111111", "#1E3A5F", "#2D4A3E", "#7C2D12", "#4C1D95"]
                  ).map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      title={hex}
                      onClick={() => applyPrimaryHex(hex)}
                      className={`h-6 w-6 rounded-full border-2 transition cursor-pointer ${
                        page.theme_config?.primary === hex
                          ? "scale-110 border-zinc-950"
                          : "border-white shadow-xs"
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                  <input
                    type="color"
                    aria-label="Color principal personalizado"
                    value={page.theme_config?.primary || "#111111"}
                    onChange={(e) => applyPrimaryHex(e.target.value)}
                    className="h-6 w-6 cursor-pointer rounded-full border border-zinc-200 bg-white p-0.5"
                  />
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: "editorial", label: "Editorial" },
                    { id: "boutique", label: "Boutique" },
                    { id: "showcase", label: "Showcase" },
                  ].map((tpl) => {
                    const active = (page.theme_config?.layout_variant || "editorial") === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() =>
                          setPage({
                            ...page,
                            theme_config: { ...page.theme_config, layout_variant: tpl.id },
                          })
                        }
                        className={`rounded-lg border py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                          active
                            ? "border-zinc-950 bg-zinc-950 text-white"
                            : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
                        }`}
                      >
                        {tpl.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Collapsible Section Accordions */}
              <div className="space-y-2">
                {page.sections.map((sec, idx) => {
                  const isOpen = expandedSectionIdx === idx;
                  return (
                    <div
                      key={`${sec.section_type}-${idx}`}
                      className={`rounded-xl border transition ${
                        sec.is_visible
                          ? "border-zinc-200/80 bg-white"
                          : "border-dashed border-zinc-200 bg-zinc-50/70 opacity-65"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5 px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() => setExpandedSectionIdx(isOpen ? null : idx)}
                          className="flex min-w-0 flex-1 items-center gap-1.5 text-left cursor-pointer"
                        >
                          <ChevronDown
                            className={`h-3.5 w-3.5 shrink-0 text-zinc-400 transition-transform ${
                              isOpen ? "rotate-180 text-zinc-900" : ""
                            }`}
                          />
                          <span className="truncate text-xs font-semibold text-zinc-900">
                            {SECTION_LABELS[sec.section_type] || sec.section_type}
                          </span>
                        </button>

                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => moveSection(idx, -1)}
                            disabled={idx === 0}
                            className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-30 cursor-pointer"
                            title="Subir"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveSection(idx, 1)}
                            disabled={idx === page.sections.length - 1}
                            className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-30 cursor-pointer"
                            title="Bajar"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleSectionVisibility(idx)}
                            className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900 cursor-pointer"
                            title={sec.is_visible ? "Ocultar" : "Mostrar"}
                          >
                            {sec.is_visible ? (
                              <Eye className="h-3 w-3" />
                            ) : (
                              <EyeOff className="h-3 w-3" />
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={regeneratingBlock === sec.section_type}
                            onClick={() => void handleRegenerateBlock(sec.section_type)}
                            className="rounded p-1 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-950 cursor-pointer"
                            title="Regenerar bloque con IA"
                          >
                            {regeneratingBlock === sec.section_type ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Sparkles className="h-3 w-3" />
                            )}
                          </button>
                        </div>
                      </div>

                      {isOpen && (
                        <div className="space-y-2.5 border-t border-zinc-100 px-3 py-3">
                          {sec.section_type === "hero" && (
                            <>
                              <div className="space-y-1">
                                <Label className="text-[11px] text-zinc-500">Titular principal</Label>
                                <Input
                                  className="h-8 text-xs"
                                  value={sec.content?.headline || ""}
                                  onChange={(e) =>
                                    updateSectionContent(idx, { headline: e.target.value })
                                  }
                                />
                              </div>
                              <div className="space-y-1">
                                <Label className="text-[11px] text-zinc-500">Subtítulo</Label>
                                <Textarea
                                  rows={2}
                                  className="text-xs"
                                  value={sec.content?.subheadline || ""}
                                  onChange={(e) =>
                                    updateSectionContent(idx, { subheadline: e.target.value })
                                  }
                                />
                              </div>
                              <div className="space-y-1">
                                <Label className="text-[11px] text-zinc-500">Texto botón CTA</Label>
                                <Input
                                  className="h-8 text-xs"
                                  value={sec.content?.cta_text || ""}
                                  onChange={(e) =>
                                    updateSectionContent(idx, { cta_text: e.target.value })
                                  }
                                />
                              </div>
                            </>
                          )}

                          {sec.section_type === "problem_solution" && (
                            <>
                              <div className="space-y-1">
                                <Label className="text-[11px] text-zinc-500">Problema</Label>
                                <Textarea
                                  rows={2}
                                  className="text-xs"
                                  value={sec.content?.problem_description || ""}
                                  onChange={(e) =>
                                    updateSectionContent(idx, {
                                      problem_description: e.target.value,
                                    })
                                  }
                                />
                              </div>
                              <div className="space-y-1">
                                <Label className="text-[11px] text-zinc-500">Solución</Label>
                                <Textarea
                                  rows={2}
                                  className="text-xs"
                                  value={sec.content?.solution_description || ""}
                                  onChange={(e) =>
                                    updateSectionContent(idx, {
                                      solution_description: e.target.value,
                                    })
                                  }
                                />
                              </div>
                            </>
                          )}

                          {sec.section_type === "benefits" && (
                            <div className="space-y-2">
                              {(sec.content?.items || []).map(
                                (b: { title: string; description: string }, bIdx: number) => (
                                  <div
                                    key={bIdx}
                                    className="space-y-1.5 rounded-lg border border-zinc-100 bg-zinc-50/70 p-2"
                                  >
                                    <Input
                                      className="h-7 bg-white text-xs font-medium"
                                      value={b.title}
                                      onChange={(e) => {
                                        const nextItems = [...(sec.content?.items || [])];
                                        nextItems[bIdx] = { ...nextItems[bIdx], title: e.target.value };
                                        updateSectionContent(idx, { items: nextItems });
                                      }}
                                    />
                                    <Textarea
                                      rows={2}
                                      className="bg-white text-xs"
                                      value={b.description}
                                      onChange={(e) => {
                                        const nextItems = [...(sec.content?.items || [])];
                                        nextItems[bIdx] = {
                                          ...nextItems[bIdx],
                                          description: e.target.value,
                                        };
                                        updateSectionContent(idx, { items: nextItems });
                                      }}
                                    />
                                  </div>
                                )
                              )}
                            </div>
                          )}

                          {sec.section_type === "faq" && (
                            <div className="space-y-2">
                              {(sec.content?.items || []).map(
                                (f: { question: string; answer: string }, fIdx: number) => (
                                  <div
                                    key={fIdx}
                                    className="space-y-1.5 rounded-lg border border-zinc-100 bg-zinc-50/70 p-2"
                                  >
                                    <Input
                                      className="h-7 bg-white text-xs font-medium"
                                      value={f.question}
                                      onChange={(e) => {
                                        const nextItems = [...(sec.content?.items || [])];
                                        nextItems[fIdx] = {
                                          ...nextItems[fIdx],
                                          question: e.target.value,
                                        };
                                        updateSectionContent(idx, { items: nextItems });
                                      }}
                                    />
                                    <Textarea
                                      rows={2}
                                      className="bg-white text-xs"
                                      value={f.answer}
                                      onChange={(e) => {
                                        const nextItems = [...(sec.content?.items || [])];
                                        nextItems[fIdx] = {
                                          ...nextItems[fIdx],
                                          answer: e.target.value,
                                        };
                                        updateSectionContent(idx, { items: nextItems });
                                      }}
                                    />
                                  </div>
                                )
                              )}
                            </div>
                          )}

                          {sec.section_type === "reviews" && (
                            <div className="space-y-2">
                              <div className="flex gap-1.5">
                                <Input
                                  className="h-8 text-xs"
                                  placeholder="Nombre del comprador"
                                  value={newRevAuthor}
                                  onChange={(e) => setNewRevAuthor(e.target.value)}
                                />
                                <Button
                                  size="sm"
                                  variant="outline"
                                  type="button"
                                  onClick={() => void handleAddVerifiedReview()}
                                >
                                  <Plus className="h-3 w-3" />
                                </Button>
                              </div>
                              <Textarea
                                rows={2}
                                className="text-xs"
                                placeholder="Testimonio autorizado..."
                                value={newRevComment}
                                onChange={(e) => setNewRevComment(e.target.value)}
                              />
                            </div>
                          )}

                          {(sec.section_type === "specifications" ||
                            sec.section_type === "gallery" ||
                            sec.section_type === "cta_pricing" ||
                            sec.section_type === "catalog") && (
                            <div className="space-y-1">
                              <Label className="text-[11px] text-zinc-500">Título del bloque</Label>
                              <Input
                                className="h-8 text-xs"
                                value={sec.content?.title || ""}
                                onChange={(e) =>
                                  updateSectionContent(idx, { title: e.target.value })
                                }
                              />
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* STATE C3: Prices, Currency, Packs & Visual Gallery */
            <div className="space-y-5">
              <div className="space-y-3">
                <div className="space-y-1">
                  <Label className="text-[11px] text-zinc-500">Título del producto</Label>
                  <Input
                    className="h-9 rounded-xl text-xs"
                    value={page.title}
                    onChange={(e) => setPage({ ...page, title: e.target.value })}
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px] text-zinc-500">Slug URL</Label>
                  <Input
                    className="h-9 rounded-xl text-xs"
                    value={page.slug}
                    onChange={(e) => setPage({ ...page, slug: e.target.value })}
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <Label className="text-[11px] text-zinc-500">Moneda</Label>
                    <select
                      aria-label="Moneda"
                      className="h-9 w-full rounded-xl border border-zinc-200 bg-white px-2 text-xs font-semibold text-zinc-900"
                      value={page.product.currency}
                      onChange={(e) =>
                        setPage({
                          ...page,
                          product: { ...page.product, currency: e.target.value },
                        })
                      }
                    >
                      <option value="COP">COP</option>
                      <option value="USD">USD</option>
                      <option value="MXN">MXN</option>
                      <option value="EUR">EUR</option>
                      <option value="PEN">PEN</option>
                      <option value="CLP">CLP</option>
                      <option value="ARS">ARS</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] text-zinc-500">Precio</Label>
                    <Input
                      type="number"
                      step="0.01"
                      className="h-9 rounded-xl text-xs"
                      value={page.product.sale_price}
                      onChange={(e) =>
                        setPage({
                          ...page,
                          product: { ...page.product, sale_price: Number(e.target.value) },
                        })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] text-zinc-500">Antes</Label>
                    <Input
                      type="number"
                      step="0.01"
                      className="h-9 rounded-xl text-xs"
                      value={page.product.compare_at_price || 0}
                      onChange={(e) =>
                        setPage({
                          ...page,
                          product: { ...page.product, compare_at_price: Number(e.target.value) },
                        })
                      }
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label className="text-[11px] text-zinc-500">Dto. Pack x2 (%)</Label>
                    <Input
                      type="number"
                      min={0}
                      max={60}
                      className="h-8 rounded-xl text-xs"
                      value={Number(page.theme_config?.pack2_discount ?? 15)}
                      onChange={(e) =>
                        setPage({
                          ...page,
                          theme_config: {
                            ...page.theme_config,
                            pack2_discount: Number(e.target.value),
                          },
                        })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] text-zinc-500">Dto. Pack x3 (%)</Label>
                    <Input
                      type="number"
                      min={0}
                      max={70}
                      className="h-8 rounded-xl text-xs"
                      value={Number(page.theme_config?.pack3_discount ?? 25)}
                      onChange={(e) =>
                        setPage({
                          ...page,
                          theme_config: {
                            ...page.theme_config,
                            pack3_discount: Number(e.target.value),
                          },
                        })
                      }
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px] text-zinc-500">Variantes (separadas por coma)</Label>
                  <Input
                    className="h-9 rounded-xl text-xs"
                    value={variantsText}
                    onChange={(e) => setVariantsText(e.target.value)}
                    placeholder="Negro, Blanco, Estándar"
                  />
                </div>
              </div>

              {/* Visual Gallery Manager */}
              <div className="space-y-2.5 border-t border-zinc-100 pt-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-zinc-900">
                    Galería ({galleryUrls.length})
                  </span>
                  <div className="flex items-center gap-1.5">
                    {selectedGalleryIdxs.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = galleryUrls.filter(
                            (_, idx) => !selectedGalleryIdxs.includes(idx)
                          );
                          syncGalleryUrls(next);
                          setSelectedGalleryIdxs([]);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                        Quitar ({selectedGalleryIdxs.length})
                      </button>
                    )}
                    <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50">
                      {uploadingImage ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Upload className="h-3 w-3" />
                      )}
                      Subir
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handleUploadImageFile}
                      />
                    </label>
                  </div>
                </div>

                {/* AI Photo Studio Bar */}
                <div className="space-y-2 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-2.5">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-900">
                      <Sparkles className="h-3 w-3 text-zinc-600" />
                      Estudio Fotográfico IA
                    </span>
                    <span className="text-[10px] text-zinc-400">
                      {selectedGalleryIdxs.length === 1
                        ? `Foto #${selectedGalleryIdxs[0] + 1}`
                        : "Portada"}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: "hero_studio" as const, label: "Hero blanco" },
                      { id: "editorial_lifestyle" as const, label: "Lifestyle" },
                      { id: "macro_detail" as const, label: "Macro" },
                    ].map((m) => {
                      const busy = enhancingPhotoMode === m.id;
                      const srcUrl =
                        selectedGalleryIdxs.length === 1
                          ? galleryUrls[selectedGalleryIdxs[0]]
                          : galleryUrls[0];
                      return (
                        <button
                          key={m.id}
                          type="button"
                          disabled={enhancingPhotoMode !== null || !srcUrl}
                          onClick={() => void handleEnhanceStudioPhoto(m.id, srcUrl)}
                          className="inline-flex items-center justify-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-[11px] font-medium text-zinc-800 transition hover:bg-zinc-950 hover:text-white disabled:opacity-50 cursor-pointer"
                        >
                          {busy ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <span>{m.label}</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {galleryUrls.map((url, idx) => {
                    const isSelected = selectedGalleryIdxs.includes(idx);
                    return (
                      <div
                        key={`${url}-${idx}`}
                        className={`group relative aspect-square overflow-hidden rounded-xl border bg-zinc-50 ${
                          isSelected
                            ? "border-zinc-950 ring-2 ring-zinc-950/20"
                            : "border-zinc-200"
                        }`}
                      >
                        <img
                          src={url}
                          alt={`Foto ${idx + 1}`}
                          onClick={() =>
                            setSelectedGalleryIdxs((prev) =>
                              prev.includes(idx)
                                ? prev.filter((i) => i !== idx)
                                : [...prev, idx]
                            )
                          }
                          className="h-full w-full cursor-pointer object-cover"
                        />
                        {idx === 0 ? (
                          <span className="absolute top-1 left-1 rounded-md bg-zinc-950/85 px-1.5 py-0.5 text-[9px] font-semibold text-white">
                            Portada
                          </span>
                        ) : (
                          <button
                            type="button"
                            title="Usar como portada"
                            onClick={() => {
                              const next = [url, ...galleryUrls.filter((_, i) => i !== idx)];
                              syncGalleryUrls(next);
                              setSelectedGalleryIdxs([]);
                            }}
                            className="absolute top-1 left-1 flex h-5 w-5 items-center justify-center rounded-md bg-white/90 text-zinc-600 opacity-0 shadow-xs transition group-hover:opacity-100 hover:text-amber-500 cursor-pointer"
                          >
                            <Star className="h-3 w-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          title="Eliminar foto"
                          onClick={() => {
                            const next = galleryUrls.filter((_, i) => i !== idx);
                            syncGalleryUrls(next);
                            setSelectedGalleryIdxs([]);
                          }}
                          className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-md bg-white/90 text-zinc-500 opacity-0 shadow-xs transition group-hover:opacity-100 hover:text-rose-600 cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Pinned AI Chat Input (Always ready to paste a link) */}
        <div className="shrink-0 border-t border-zinc-100 bg-white p-3">
          {showOptions && (
            <div className="mb-2.5 space-y-2 rounded-xl border border-zinc-200 bg-zinc-50 p-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-zinc-800">Opciones de generación</span>
                <button
                  type="button"
                  onClick={() => setShowOptions(false)}
                  className="text-zinc-400 hover:text-zinc-800 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Tienda"
                  value={selectedStoreId}
                  onChange={(e) => setSelectedStoreId(e.target.value)}
                  className="h-8 rounded-lg border border-zinc-200 bg-white px-2 text-[11px]"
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
                  placeholder={`Precio ${currentStoreCurrency}`}
                  className="h-8 rounded-lg bg-white text-[11px]"
                />
              </div>
              {detectedUrls.length > 1 && (
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    value={collectionTitle}
                    onChange={(e) => setCollectionTitle(e.target.value)}
                    placeholder="Nombre de colección"
                    className="h-8 rounded-lg bg-white text-[11px]"
                  />
                  <Input
                    type="number"
                    min="5"
                    max="300"
                    value={marginPercent}
                    onChange={(e) => setMarginPercent(e.target.value)}
                    placeholder="Margen %"
                    className="h-8 rounded-lg bg-white text-[11px]"
                  />
                </div>
              )}
            </div>
          )}

          <form
            onSubmit={handleSendPrompt}
            className="rounded-2xl border border-zinc-200/90 bg-zinc-50/70 p-2 transition focus-within:border-zinc-400 focus-within:bg-white"
          >
            <textarea
              rows={2}
              value={promptText}
              disabled={isGenerating}
              onChange={(e) => setPromptText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void handleSendPrompt();
                }
              }}
              placeholder="Pega 1 o varios enlaces de producto para crear otra página..."
              className="w-full resize-none bg-transparent px-1.5 py-1 text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none disabled:opacity-50"
            />
            <div className="flex items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowOptions((v) => !v)}
                  title="Opciones de tienda y precio"
                  className={`flex h-7 w-7 items-center justify-center rounded-lg border text-zinc-500 transition cursor-pointer ${
                    showOptions
                      ? "border-zinc-900 bg-zinc-900 text-white"
                      : "border-zinc-200 bg-white hover:bg-zinc-100 hover:text-zinc-900"
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                </button>
                {detectedUrls.length > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-zinc-900/5 px-2 py-0.5 text-[10px] font-semibold text-zinc-700">
                    <Link2 className="h-2.5 w-2.5" />
                    {detectedUrls.length === 1
                      ? "1 enlace"
                      : `${detectedUrls.length} enlaces`}
                  </span>
                )}
              </div>

              <button
                type="submit"
                disabled={isGenerating || detectedUrls.length === 0}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-zinc-950 text-white transition hover:bg-zinc-800 disabled:bg-zinc-300 cursor-pointer"
                title="Generar página con IA"
              >
                {isGenerating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ArrowUp className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </form>
        </div>
      </aside>

      {/* RIGHT MAIN STUDIO CANVAS */}
      <div className="relative flex min-w-0 flex-1 flex-col bg-[#FAF9F7] bg-[radial-gradient(#e4e4e2_1px,transparent_1px)] [background-size:20px_20px]">
        {/* Sidebar Collapse/Expand Floating Tab on Edge (matching Atlas Image 2) */}
        <button
          type="button"
          onClick={() => setSidebarOpen((v) => !v)}
          title={sidebarOpen ? "Ocultar panel lateral" : "Mostrar panel lateral"}
          className="absolute top-1/2 left-0 z-30 flex h-9 w-6 -translate-y-1/2 items-center justify-center rounded-r-xl border border-l-0 border-zinc-200/90 bg-white text-zinc-500 shadow-xs transition hover:text-zinc-950 cursor-pointer"
        >
          {sidebarOpen ? (
            <PanelLeftClose className="h-3.5 w-3.5" />
          ) : (
            <PanelLeftOpen className="h-3.5 w-3.5" />
          )}
        </button>

        {/* Top Floating Studio Toolbar */}
        <header className="relative z-20 flex h-14 shrink-0 items-center justify-between gap-3 px-4">
          {/* Left spacer / compact back link when sidebar collapsed */}
          <div className="flex items-center gap-2">
            {!sidebarOpen && (
              <Link
                href="/dashboard"
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 shadow-2xs hover:text-zinc-950"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Dashboard
              </Link>
            )}
          </div>

          {/* Center Floating Pill Toolbar (matching Atlas Images 1 & 2) */}
          <div className="flex items-center gap-1.5 rounded-full border border-zinc-200/90 bg-white/95 px-2.5 py-1 shadow-xs backdrop-blur">
            <div className="flex items-center gap-0.5 rounded-full bg-zinc-100/80 p-0.5">
              <button
                type="button"
                onClick={() => setDeviceMode("desktop")}
                title="Vista escritorio"
                className={`flex h-7 w-7 items-center justify-center rounded-full transition cursor-pointer ${
                  deviceMode === "desktop"
                    ? "bg-white text-zinc-950 shadow-2xs"
                    : "text-zinc-500 hover:text-zinc-900"
                }`}
              >
                <Monitor className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setDeviceMode("mobile")}
                title="Vista móvil"
                className={`flex h-7 w-7 items-center justify-center rounded-full transition cursor-pointer ${
                  deviceMode === "mobile"
                    ? "bg-white text-zinc-950 shadow-2xs"
                    : "text-zinc-500 hover:text-zinc-900"
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
              </button>
            </div>

            {page && (
              <>
                <span className="h-4 w-px bg-zinc-200" />
                <select
                  aria-label="Cambiar página"
                  value={page.id}
                  onChange={(e) => handleSwitchPage(e.target.value)}
                  className="max-w-[180px] sm:max-w-[240px] truncate bg-transparent px-1.5 text-xs font-medium text-zinc-800 focus:outline-none cursor-pointer"
                >
                  {pagesList.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                  {!pagesList.some((p) => p.id === page.id) && (
                    <option value={page.id}>{page.title}</option>
                  )}
                </select>

                <span className="hidden h-4 w-px bg-zinc-200 sm:block" />
                <div className="hidden items-center gap-0.5 sm:flex">
                  <button
                    type="button"
                    onClick={() => setPreviewFormat("landing")}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                      previewFormat === "landing"
                        ? "bg-zinc-950 text-white"
                        : "text-zinc-500 hover:text-zinc-900"
                    }`}
                  >
                    Landing
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewFormat("storefront")}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                      previewFormat === "storefront"
                        ? "bg-zinc-950 text-white"
                        : "text-zinc-500 hover:text-zinc-900"
                    }`}
                  >
                    Tienda
                  </button>
                </div>

                <span className="h-4 w-px bg-zinc-200" />
                <button
                  type="button"
                  onClick={() => setReloadKey((k) => k + 1)}
                  title="Recargar vista previa"
                  className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-950 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
                <a
                  href={previewSrc}
                  target="_blank"
                  rel="noreferrer"
                  title="Abrir en nueva pestaña"
                  className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-950"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </>
            )}
          </div>

          {/* Right Publish & Save Actions */}
          <div className="flex items-center gap-2">
            {page && !isGenerating && (
              <>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSave()}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition cursor-pointer ${
                    isDirty
                      ? "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                      : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                  }`}
                >
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  <span className="hidden sm:inline">Guardar</span>
                </button>

                <button
                  type="button"
                  disabled={publishing}
                  onClick={() => void handleTogglePublish()}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-full px-4 text-xs font-semibold shadow-xs transition cursor-pointer ${
                    page.status === "published"
                      ? "bg-emerald-600 text-white hover:bg-emerald-700"
                      : "bg-zinc-950 text-white hover:bg-zinc-800"
                  }`}
                >
                  {publishing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Globe className="h-3.5 w-3.5" />
                  )}
                  {page.status === "published" ? "Publicada" : "Publicar"}
                </button>

                <button
                  type="button"
                  title="Eliminar página"
                  onClick={() => setConfirmDeleteOpen(true)}
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-400 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>
        </header>

        {/* Main Viewport Canvas */}
        <div
          ref={canvasContainerRef}
          className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden px-4 pb-4"
        >
          {isGenerating && (!page || loadingPage) ? (
            <div className="relative h-full w-full overflow-hidden rounded-2xl border border-zinc-200/90 bg-white shadow-[0_20px_60px_-20px_rgba(0,0,0,0.09)]">
              <StitchRevealOverlay
                readyToReveal={false}
                waitingLabel={activeStepObj.label}
                storeName={stores.find((s) => s.id === selectedStoreId)?.name || "Tu Tienda"}
                onVisualProgress={setDisplayProgress}
              />
            </div>
          ) : loadingPage ? (
            <div className="flex flex-col items-center gap-3 text-zinc-500">
              <Loader2 className="h-6 w-6 animate-spin text-zinc-900" />
              <span className="text-xs font-medium">Cargando vista previa...</span>
            </div>
          ) : !page ? (
            /* EMPTY STUDIO CANVAS */
            <div className="flex max-w-md flex-col items-center text-center">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-zinc-200 bg-white shadow-sm">
                <Sparkles className="h-6 w-6 text-zinc-900" />
              </div>
              <h2 className="text-lg font-bold tracking-tight text-zinc-950">
                Tu lienzo está listo
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-zinc-500">
                Pega un enlace de producto en el panel izquierdo para ver cómo la IA construye tu página en vivo, o selecciona una página existente para editarla.
              </p>
            </div>
          ) : deviceMode === "desktop" ? (
            /* LIVE FULL-WIDTH DESKTOP IFRAME (with Stitch Reveal Overlay while constructing!) */
            <div className="relative h-full w-full overflow-hidden rounded-2xl border border-zinc-200/90 bg-white shadow-[0_20px_60px_-20px_rgba(0,0,0,0.09)]">
              <iframe
                key={`desktop-${page.id}-${previewFormat}-${reloadKey}`}
                ref={iframeRef}
                src={previewSrc}
                title="Vista previa escritorio"
                onLoad={() => {
                  setIframeLoaded(true);
                  pushLivePageToIframe();
                }}
                className="border-0 bg-white"
                style={
                  isScaledDesktop
                    ? {
                        width: `${DESKTOP_VIEWPORT_WIDTH}px`,
                        height: `${scaledIframeHeight}px`,
                        transform: `scale(${desktopScale})`,
                        transformOrigin: "top left",
                      }
                    : {
                        width: "100%",
                        height: "100%",
                      }
                }
              />

              {isGenerating && (
                <StitchRevealOverlay
                  readyToReveal={Boolean(iframeLoaded && activeJob?.status === "completed")}
                  waitingLabel={activeStepObj.label}
                  storeName={page.store.name}
                  onVisualProgress={setDisplayProgress}
                  onRevealComplete={() => {
                    setBuildSequencePlaying(false);
                    setJustGeneratedOverlay(true);
                    toast.success("Página generada correctamente");
                  }}
                />
              )}

              {/* Premium Launch / Completion Modal Overlay */}
              {justGeneratedOverlay && (
                <div
                  onClick={() => setJustGeneratedOverlay(false)}
                  className="absolute inset-0 z-20 flex items-center justify-center bg-zinc-950/25 p-4 backdrop-blur-[3px]"
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="animate-aplyfy-slide w-full max-w-[440px] overflow-hidden rounded-3xl border border-zinc-200/90 bg-white shadow-[0_32px_90px_-24px_rgba(0,0,0,0.28)]"
                  >
                    {/* Top Brand Header Bar */}
                    <div className="flex items-center justify-between border-b border-zinc-100 bg-[#FAF9F7] px-5 py-3.5">
                      <div className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-800">
                        <AplyfyLogo className="h-3.5 w-auto text-zinc-950" />
                        <span className="h-3 w-px bg-zinc-300" />
                        <span className="inline-flex items-center gap-1.5 text-emerald-700">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                          Página lista
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setJustGeneratedOverlay(false)}
                        aria-label="Cerrar"
                        className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-400 transition hover:bg-zinc-200/60 hover:text-zinc-900 cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="p-6">
                      {/* Real Product Summary Card */}
                      <div className="flex items-center gap-3.5 rounded-2xl border border-zinc-200/80 bg-zinc-50/70 p-3">
                        <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-zinc-200/80 bg-white">
                          {page.product.assets[0]?.url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={page.product.assets[0].url}
                              alt={page.title}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-zinc-300">
                              <Layers className="h-5 w-5" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-bold text-zinc-950">
                            {page.title}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-bold text-zinc-900 tabular-nums">
                              {formatPrice(page.product.sale_price, page.product.currency)}
                            </span>
                            <span className="text-zinc-300">·</span>
                            <span className="text-zinc-500">{page.store.name}</span>
                          </div>
                          {extractedSwatches.length > 0 && (
                            <div className="mt-1.5 flex items-center gap-1">
                              {extractedSwatches.slice(0, 5).map((hex) => (
                                <span
                                  key={hex}
                                  className="h-3 w-3 rounded-full ring-1 ring-black/10"
                                  style={{ backgroundColor: hex }}
                                />
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="mt-5">
                        <h3 className="text-lg font-bold tracking-tight text-zinc-950">
                          Tu tienda está lista para vender
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-zinc-500">
                          Se guardó como borrador. Publícala ahora para activar tu enlace o personaliza precios, fotos y bloques.
                        </p>
                      </div>

                      {/* Primary & Secondary Actions */}
                      <div className="mt-5 space-y-2.5">
                        <button
                          type="button"
                          disabled={publishing}
                          onClick={() => void handleTogglePublish(true)}
                          className="group flex h-11 w-full items-center justify-between rounded-xl bg-zinc-950 px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-zinc-800 disabled:opacity-60 cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-2">
                            {publishing ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Globe className="h-4 w-4 text-emerald-400" />
                            )}
                            Publicar página ahora
                          </span>
                          <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-medium text-zinc-200 transition group-hover:bg-white/25">
                            En vivo
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setJustGeneratedOverlay(false)}
                          className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-800 transition hover:bg-zinc-50 cursor-pointer"
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5 text-zinc-500" />
                          Personalizar en el Studio
                        </button>
                      </div>

                      {/* Interactive Copyable URL Bar */}
                      {publicUrl && (
                        <div className="mt-4 flex items-center gap-1.5 rounded-xl border border-zinc-200/80 bg-zinc-50 p-1.5">
                          <span className="min-w-0 flex-1 truncate px-2 text-[11px] font-medium text-zinc-500">
                            /{pathPrefix}/{page.store.slug}/{page.slug}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(publicUrl);
                              setCopied(true);
                              setTimeout(() => setCopied(false), 1800);
                              toast.success("Enlace copiado");
                            }}
                            className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 text-[11px] font-semibold text-zinc-700 transition hover:bg-zinc-100 cursor-pointer"
                          >
                            {copied ? (
                              <Check className="h-3 w-3 text-emerald-600" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            {copied ? "Copiado" : "Copiar"}
                          </button>
                          <a
                            href={previewSrc}
                            target="_blank"
                            rel="noreferrer"
                            title="Abrir en nueva pestaña"
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-950"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* LIVE MOBILE PHONE FRAME */
            <div
              style={{
                width: `${Math.round((MOBILE_VIEWPORT_WIDTH + 24) * mobileScale)}px`,
                height: `${Math.round((MOBILE_VIEWPORT_HEIGHT + 24) * mobileScale)}px`,
              }}
            >
              <div
                className="relative rounded-[3rem] bg-zinc-950 p-3 shadow-[0_32px_70px_-20px_rgba(0,0,0,0.45)] ring-1 ring-zinc-800"
                style={{
                  width: `${MOBILE_VIEWPORT_WIDTH + 24}px`,
                  height: `${MOBILE_VIEWPORT_HEIGHT + 24}px`,
                  transform: `scale(${mobileScale})`,
                  transformOrigin: "top left",
                }}
              >
                <div className="flex h-full w-full flex-col overflow-hidden rounded-[2.35rem] bg-white">
                  <div className="flex h-11 shrink-0 items-center justify-between bg-white px-6 pt-1 select-none">
                    <span className="text-[11px] font-semibold text-zinc-900">9:41</span>
                    <div className="h-5 w-24 rounded-full bg-zinc-950" />
                    <div className="h-2.5 w-5 rounded-[3px] border border-zinc-900 p-[1.5px]">
                      <div className="h-full w-full rounded-[1px] bg-zinc-900" />
                    </div>
                  </div>

                  <iframe
                    key={`mobile-${page.id}-${previewFormat}-${reloadKey}`}
                    ref={iframeRef}
                    src={previewSrc}
                    title="Vista previa móvil"
                    onLoad={pushLivePageToIframe}
                    className="min-h-0 flex-1 w-full border-0 bg-white"
                  />

                  <div className="flex h-6 shrink-0 items-center justify-center bg-white">
                    <div className="h-1 w-28 rounded-full bg-zinc-950/25" />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Eliminar página"
        description={
          page
            ? `¿Seguro que deseas eliminar "${page.title}"? Esta acción no se puede deshacer y la URL dejará de estar disponible.`
            : ""
        }
        confirmLabel="Eliminar página"
        destructive
        loading={deletingPage}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => void handleDeleteCurrentPage()}
      />
    </div>
  );
}
