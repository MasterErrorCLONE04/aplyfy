"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Eye,
  MessageCircle,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { formatPrice } from "@/lib/api";
import type { ResolvedTheme } from "@/lib/theme";
import type { OnSelectCheckout } from "@/components/public-page-shell";

export interface CatalogItem {
  id: string;
  title: string;
  subtitle?: string;
  price: number;
  compare_at_price?: number | null;
  currency: string;
  images?: string[];
  variants?: string[];
  rating?: number;
  review_count?: number;
  shipping_info?: string;
  specs?: Array<{ label: string; value: string }>;
  reviews?: Array<{
    author_name: string;
    rating: number;
    comment: string;
    images?: string[];
  }>;
}

interface CartEntry {
  item: CatalogItem;
  variant: string;
  qty: number;
}

interface CollectionCatalogSectionProps {
  title?: string;
  subtitle?: string;
  items: CatalogItem[];
  theme: ResolvedTheme;
  currency: string;
  mode: "storefront" | "landing";
  mpAvailable?: boolean;
  onSelectCheckout?: OnSelectCheckout;
  onNavigateToStore?: () => void;
  storeHref?: string;
}

export function CollectionCatalogSection({
  title = "Catálogo de la colección",
  subtitle,
  items,
  theme,
  currency,
  mode,
  mpAvailable = false,
  onSelectCheckout,
  onNavigateToStore,
  storeHref,
}: CollectionCatalogSectionProps) {
  const [query, setQuery] = useState("");
  const [activeItem, setActiveItem] = useState<CatalogItem | null>(null);
  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const [activeVariant, setActiveVariant] = useState("");
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [cartOpen, setCartOpen] = useState(false);

  const isBoutique = theme.layoutVariant === "boutique";
  const cardRadius = isBoutique ? "rounded-3xl" : "rounded-2xl";
  const btnRadius = isBoutique ? "rounded-full" : "rounded-xl";

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (it) =>
        it.title.toLowerCase().includes(q) ||
        (it.subtitle || "").toLowerCase().includes(q)
    );
  }, [items, query]);

  const openQuickView = (item: CatalogItem) => {
    setActiveItem(item);
    setActiveImgIdx(0);
    setActiveVariant(item.variants?.[0] || "Edición Estándar");
  };

  const addToCart = (item: CatalogItem, variant?: string) => {
    const chosenVariant = variant || item.variants?.[0] || "Edición Estándar";
    setCart((prev) => {
      const idx = prev.findIndex(
        (e) => e.item.id === item.id && e.variant === chosenVariant
      );
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: Math.min(20, next[idx].qty + 1) };
        return next;
      }
      return [...prev, { item, variant: chosenVariant, qty: 1 }];
    });
  };

  const updateCartQty = (idx: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((e, i) => (i === idx ? { ...e, qty: e.qty + delta } : e))
        .filter((e) => e.qty > 0)
    );
  };

  const cartCount = cart.reduce((acc, e) => acc + e.qty, 0);
  const cartTotal = Math.round(
    cart.reduce((acc, e) => acc + e.item.price * e.qty, 0) * 100
  ) / 100;

  const triggerCartCheckout = (channel: "whatsapp" | "mercadopago") => {
    if (!onSelectCheckout || cart.length === 0) return;
    const summary = cart
      .map((e) => `${e.qty}x ${e.item.title.slice(0, 42)} (${e.variant})`)
      .join(" + ");
    onSelectCheckout(channel, summary, cartCount, false, cartTotal);
  };

  const triggerSingleItemCheckout = (
    item: CatalogItem,
    variant: string,
    channel: "whatsapp" | "mercadopago"
  ) => {
    if (!onSelectCheckout) return;
    onSelectCheckout(
      channel,
      `${item.title.slice(0, 50)} · ${variant}`,
      1,
      false,
      item.price
    );
  };

  return (
    <section id="catalogo" className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="font-mono text-[11px] text-zinc-400">
            Selección curada · {items.length} producto{items.length === 1 ? "" : "s"}
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-1 max-w-2xl text-sm text-zinc-500">{subtitle}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {mode === "storefront" && items.length > 3 && (
            <div className="relative w-full sm:w-60">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-zinc-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar en la colección..."
                className="h-9 w-full rounded-xl border border-zinc-200 bg-white pr-3 pl-8 text-xs text-zinc-900 outline-none focus:border-zinc-900"
              />
            </div>
          )}

          {mode === "storefront" && (
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className={`inline-flex h-9 items-center gap-2 ${btnRadius} px-3.5 text-xs font-semibold shadow-2xs transition hover:opacity-90 cursor-pointer`}
              style={{ backgroundColor: theme.primary, color: theme.primaryFg }}
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              <span>Pedido ({cartCount})</span>
              {cartCount > 0 && (
                <span className="rounded-full bg-white/20 px-1.5 py-0.5 font-mono text-[10px]">
                  {formatPrice(cartTotal, currency)}
                </span>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Responsive Waterdrop-style Clean Studio Product Grid */}
      <div className="grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-4">
        {filtered.map((item) => {
          const cover = item.images?.[0];
          const discountPct =
            item.compare_at_price && item.compare_at_price > item.price
              ? Math.round(
                  ((item.compare_at_price - item.price) / item.compare_at_price) * 100
                )
              : null;
          const inCartQty = cart
            .filter((e) => e.item.id === item.id)
            .reduce((sum, e) => sum + e.qty, 0);

          return (
            <div key={item.id} className="group flex min-w-0 flex-col space-y-3">
              <button
                type="button"
                onClick={() => openQuickView(item)}
                className="relative aspect-square w-full overflow-hidden rounded-2xl bg-[#F5F5F5] text-left cursor-pointer"
              >
                {cover ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={cover}
                    alt={item.title}
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                ) : null}
                {discountPct && (
                  <span className="absolute top-2.5 left-2.5 rounded-md bg-rose-500 px-2 py-0.5 font-mono text-[10px] font-bold text-white shadow-xs">
                    −{discountPct}%
                  </span>
                )}
                {item.images && item.images.length > 1 && (
                  <span className="absolute right-2.5 bottom-2.5 rounded-full bg-zinc-950/75 px-2 py-0.5 font-mono text-[10px] text-white backdrop-blur">
                    {item.images.length} fotos
                  </span>
                )}
              </button>

              <div className="flex flex-1 flex-col justify-between space-y-2.5 px-0.5">
                <div className="space-y-1">
                  <div className="flex items-center gap-1 text-[11px] text-zinc-500">
                    <Star className="h-3 w-3 fill-zinc-950 text-zinc-950" />
                    <span className="font-semibold text-zinc-900">
                      {(item.rating || 4.8).toFixed(1)}
                    </span>
                    {(item.review_count || 0) > 0 && <span>({item.review_count})</span>}
                  </div>

                  <h3 className="line-clamp-2 text-xs font-bold leading-snug text-zinc-950 sm:text-sm">
                    {item.title}
                  </h3>

                  <div className="flex flex-wrap items-baseline gap-1.5 pt-0.5 font-mono">
                    <span className="text-xs font-bold text-rose-600 tabular-nums sm:text-sm">
                      {formatPrice(item.price, item.currency || currency)}
                    </span>
                    {item.compare_at_price && item.compare_at_price > item.price && (
                      <span className="text-[11px] text-zinc-400 line-through tabular-nums">
                        {formatPrice(item.compare_at_price, item.currency || currency)}
                      </span>
                    )}
                  </div>
                </div>

                {mode === "storefront" ? (
                  <div className="flex items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => addToCart(item)}
                      className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-full px-3 text-[11px] font-semibold transition hover:opacity-90 cursor-pointer"
                      style={{ backgroundColor: theme.primary, color: theme.primaryFg }}
                    >
                      <Plus className="h-3 w-3" />
                      {inCartQty > 0 ? `En carrito (${inCartQty})` : "Agregar"}
                    </button>
                    <button
                      type="button"
                      onClick={() => openQuickView(item)}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-zinc-200 text-zinc-700 transition hover:bg-zinc-100 cursor-pointer"
                      aria-label="Ver detalles"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 pt-1">
                    {onNavigateToStore ? (
                      <button
                        type="button"
                        onClick={onNavigateToStore}
                        className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-full px-3 text-[11px] font-semibold transition hover:opacity-90 cursor-pointer"
                        style={{ backgroundColor: theme.primary, color: theme.primaryFg }}
                      >
                        Elegir
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    ) : (
                      <a
                        href={storeHref || "#catalogo"}
                        className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-full px-3 text-[11px] font-semibold transition hover:opacity-90"
                        style={{ backgroundColor: theme.primary, color: theme.primaryFg }}
                      >
                        Elegir
                        <ArrowRight className="h-3 w-3" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => openQuickView(item)}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-zinc-200 text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                      aria-label="Vista rápida"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Floating Cart Summary Bar in Storefront Mode */}
      {mode === "storefront" && cartCount > 0 && !cartOpen && (
        <div className="sticky bottom-4 z-30 mx-auto max-w-2xl">
          <div
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 shadow-xl"
            style={{ backgroundColor: theme.primary, color: theme.primaryFg }}
          >
            <div className="flex items-center gap-2.5 text-xs">
              <ShoppingBag className="h-4 w-4 shrink-0" />
              <div>
                <div className="font-bold">
                  {cartCount} producto{cartCount === 1 ? "" : "s"} en tu pedido
                </div>
                <div className="font-mono text-[11px] opacity-85">
                  Total: {formatPrice(cartTotal, currency)}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCartOpen(true)}
                className="rounded-xl border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold transition hover:bg-white/20 cursor-pointer"
              >
                Revisar
              </button>
              <button
                type="button"
                onClick={() => triggerCartCheckout("whatsapp")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-1.5 text-xs font-bold text-zinc-950 transition hover:bg-zinc-100 cursor-pointer"
              >
                <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
                Pedir ahora
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick-View Product Modal */}
      {activeItem && (
        <div
          onClick={() => setActiveItem(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/75 p-3 backdrop-blur-xs sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-zinc-200 bg-white p-4 shadow-2xl sm:p-6"
          >
            <button
              type="button"
              aria-label="Cerrar visor"
              onClick={() => setActiveItem(null)}
              className="absolute top-3 right-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-zinc-100 text-zinc-700 hover:bg-zinc-200 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="grid gap-6 md:grid-cols-2">
              <div className="min-w-0 space-y-2.5">
                <div className="relative aspect-square overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-100">
                  {activeItem.images?.[activeImgIdx] && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={activeItem.images[activeImgIdx]}
                      alt={activeItem.title}
                      className="h-full w-full object-cover"
                    />
                  )}
                  {(activeItem.images?.length || 0) > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setActiveImgIdx(
                            (i) =>
                              (i - 1 + (activeItem.images?.length || 1)) %
                              (activeItem.images?.length || 1)
                          )
                        }
                        className="absolute top-1/2 left-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-zinc-900 shadow cursor-pointer"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setActiveImgIdx(
                            (i) => (i + 1) % (activeItem.images?.length || 1)
                          )
                        }
                        className="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-zinc-900 shadow cursor-pointer"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>

                {(activeItem.images?.length || 0) > 1 && (
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {activeItem.images?.map((im, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setActiveImgIdx(i)}
                        className={`h-12 w-12 shrink-0 overflow-hidden rounded-lg border-2 cursor-pointer ${
                          activeImgIdx === i ? "opacity-100" : "border-zinc-200 opacity-60"
                        }`}
                        style={
                          activeImgIdx === i ? { borderColor: theme.primary } : undefined
                        }
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={im} alt="" className="h-full w-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="min-w-0 space-y-4">
                <div>
                  <h3 className="pr-8 text-lg font-bold leading-snug text-zinc-950">
                    {activeItem.title}
                  </h3>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="font-mono text-2xl font-bold text-zinc-950 tabular-nums">
                      {formatPrice(activeItem.price, activeItem.currency || currency)}
                    </span>
                    {activeItem.compare_at_price &&
                      activeItem.compare_at_price > activeItem.price && (
                        <span className="font-mono text-xs text-zinc-400 line-through">
                          {formatPrice(
                            activeItem.compare_at_price,
                            activeItem.currency || currency
                          )}
                        </span>
                      )}
                  </div>
                </div>

                {activeItem.variants && activeItem.variants.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-medium text-zinc-700">Presentación</div>
                    <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                      {activeItem.variants.map((v) => {
                        const sel = activeVariant === v;
                        return (
                          <button
                            key={v}
                            type="button"
                            onClick={() => setActiveVariant(v)}
                            className="rounded-lg border px-2.5 py-1 text-xs font-medium transition cursor-pointer"
                            style={
                              sel
                                ? {
                                    backgroundColor: theme.primary,
                                    borderColor: theme.primary,
                                    color: theme.primaryFg,
                                  }
                                : { borderColor: "#e4e4e7", color: "#3f3f46" }
                            }
                          >
                            {v}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {mode === "storefront" ? (
                  <div className="space-y-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        addToCart(activeItem, activeVariant);
                        setActiveItem(null);
                      }}
                      className={`flex h-10 w-full items-center justify-center gap-2 ${btnRadius} text-xs font-semibold transition hover:opacity-90 cursor-pointer`}
                      style={{ backgroundColor: theme.primary, color: theme.primaryFg }}
                    >
                      <Plus className="h-4 w-4" />
                      Agregar al pedido combinado
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        triggerSingleItemCheckout(activeItem, activeVariant, "whatsapp");
                        setActiveItem(null);
                      }}
                      className={`flex h-10 w-full items-center justify-center gap-2 ${btnRadius} border border-zinc-200 bg-white text-xs font-semibold text-zinc-900 hover:bg-zinc-50 cursor-pointer`}
                    >
                      <MessageCircle className="h-4 w-4 text-emerald-600" />
                      Comprar solo este por WhatsApp
                    </button>
                  </div>
                ) : (
                  <div className="pt-1">
                    {onNavigateToStore ? (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveItem(null);
                          onNavigateToStore();
                        }}
                        className={`flex h-10 w-full items-center justify-center gap-2 ${btnRadius} text-xs font-semibold transition hover:opacity-90 cursor-pointer`}
                        style={{ backgroundColor: theme.primary, color: theme.primaryFg }}
                      >
                        Ir a la tienda para comprarlo
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    ) : (
                      <a
                        href={storeHref || "#catalogo"}
                        className={`flex h-10 w-full items-center justify-center gap-2 ${btnRadius} text-xs font-semibold transition hover:opacity-90`}
                        style={{ backgroundColor: theme.primary, color: theme.primaryFg }}
                      >
                        Ir a la tienda para comprarlo
                        <ArrowRight className="h-4 w-4" />
                      </a>
                    )}
                  </div>
                )}

                {activeItem.specs && activeItem.specs.length > 0 && (
                  <div className="space-y-1.5 border-t border-zinc-100 pt-3">
                    <div className="text-xs font-semibold text-zinc-800">Especificaciones</div>
                    <div className="space-y-1 text-xs">
                      {activeItem.specs.slice(0, 6).map((sp, i) => (
                        <div key={i} className="flex justify-between gap-2 text-zinc-600">
                          <span className="text-zinc-400">{sp.label}</span>
                          <span className="text-right font-medium text-zinc-900">{sp.value}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Waterdrop-style Slide-Over Right Cart Drawer */}
      {cartOpen && (
        <div
          onClick={() => setCartOpen(false)}
          className="fixed inset-0 z-50 flex justify-end bg-zinc-950/55 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl"
          >
            {/* Drawer Header */}
            <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
              <div className="flex items-center gap-2 text-sm font-bold text-zinc-950">
                <ShoppingBag className="h-4 w-4" />
                <span>Carrito ({cartCount})</span>
              </div>
              <button
                type="button"
                aria-label="Cerrar carrito"
                onClick={() => setCartOpen(false)}
                className="rounded-full p-1.5 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-950 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto px-5 py-6">
              {cart.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center space-y-3">
                  <ShoppingBag className="h-7 w-7 text-zinc-400" />
                  <div className="text-sm font-bold text-zinc-950">Tu carrito está vacío</div>
                  <p className="max-w-xs text-xs text-zinc-500">
                    Aún no has agregado productos. Explora nuestros destacados y arma tu pedido.
                  </p>
                  <button
                    type="button"
                    onClick={() => setCartOpen(false)}
                    className="mt-1 rounded-full border border-zinc-950 px-5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-zinc-950 hover:text-white cursor-pointer"
                  >
                    Seguir explorando
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {cart.map((entry, idx) => (
                    <div
                      key={`${entry.item.id}-${entry.variant}`}
                      className="flex items-center gap-3 rounded-2xl bg-[#F5F5F5] p-3"
                    >
                      {entry.item.images?.[0] && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={entry.item.images[0]}
                          alt=""
                          className="h-14 w-14 shrink-0 rounded-xl bg-white object-cover"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-bold text-zinc-950">
                          {entry.item.title}
                        </div>
                        <div className="truncate text-[11px] text-zinc-500">
                          {entry.variant}
                        </div>
                        <div className="mt-1 font-mono text-xs font-bold text-zinc-950">
                          {formatPrice(entry.item.price * entry.qty, currency)}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => updateCartQty(idx, -1)}
                          className="flex h-7 w-7 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 cursor-pointer"
                        >
                          {entry.qty === 1 ? (
                            <Trash2 className="h-3 w-3 text-rose-500" />
                          ) : (
                            <Minus className="h-3 w-3" />
                          )}
                        </button>
                        <span className="w-6 text-center font-mono text-xs font-semibold">
                          {entry.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(idx, 1)}
                          className="flex h-7 w-7 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 cursor-pointer"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Recommended strip at bottom of drawer (Waterdrop image 9 style) */}
              {items.length > 0 && (
                <div className="mt-8 border-t border-zinc-100 pt-5 space-y-3">
                  <div className="text-xs font-bold text-zinc-900">También te puede gustar</div>
                  <div className="flex gap-3 overflow-x-auto pb-2">
                    {items.slice(0, 6).map((rec) => (
                      <div key={rec.id} className="w-28 shrink-0 space-y-1.5">
                        <button
                          type="button"
                          onClick={() => addToCart(rec)}
                          className="block aspect-square w-28 overflow-hidden rounded-xl bg-[#F5F5F5] cursor-pointer"
                        >
                          {rec.images?.[0] && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={rec.images[0]}
                              alt={rec.title}
                              className="h-full w-full object-cover"
                            />
                          )}
                        </button>
                        <div className="truncate text-[11px] font-bold text-zinc-900">
                          {rec.title}
                        </div>
                        <div className="font-mono text-[11px] font-semibold text-rose-600">
                          {formatPrice(rec.price, rec.currency || currency)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Drawer Footer */}
            {cart.length > 0 && (
              <div className="border-t border-zinc-200 bg-white p-5 space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-zinc-600">Total estimado</span>
                  <span className="font-mono text-lg font-bold text-zinc-950">
                    {formatPrice(cartTotal, currency)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCartOpen(false);
                    triggerCartCheckout("whatsapp");
                  }}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-full text-xs font-bold transition hover:opacity-90 cursor-pointer"
                  style={{ backgroundColor: theme.primary, color: theme.primaryFg }}
                >
                  <MessageCircle className="h-4 w-4" />
                  Confirmar pedido por WhatsApp
                </button>
                {mpAvailable && (
                  <button
                    type="button"
                    onClick={() => {
                      setCartOpen(false);
                      triggerCartCheckout("mercadopago");
                    }}
                    className="flex h-10 w-full items-center justify-center gap-2 rounded-full border border-zinc-200 bg-white text-xs font-semibold text-zinc-900 hover:bg-zinc-50 cursor-pointer"
                  >
                    <CreditCard className="h-4 w-4 text-sky-600" />
                    Pagar con Mercado Pago
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
