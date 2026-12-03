"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowUpRight, Loader2, MessageCircle, Search, ShoppingBag } from "lucide-react";
import { apiFetch, formatPrice, type Store } from "@/lib/api";
import { resolveTheme } from "@/lib/theme";

interface CatalogProduct {
  id: string;
  slug: string;
  title: string;
  subtitle?: string | null;
  sale_price: number;
  compare_at_price?: number | null;
  currency: string;
  thumbnail_url?: string | null;
}

export default function PublicStoreCatalogPage() {
  const params = useParams<{ storeSlug: string }>();
  const [store, setStore] = useState<Store | null>(null);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");

  useEffect(() => {
    apiFetch<{ store: Store; products: CatalogProduct[] }>(
      `/public/tienda/${params.storeSlug}`,
      {},
      false
    )
      .then((res) => {
        setStore(res.store);
        setProducts(res.products);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [params.storeSlug]);

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        (p.subtitle || "").toLowerCase().includes(q)
    );
  }, [products, query]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <Loader2 className="h-5 w-5 animate-spin text-zinc-900" />
      </div>
    );
  }

  if (!store) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAFAFA] p-4 text-center">
        <div>
          <h1 className="text-lg font-bold text-zinc-950">Tienda no encontrada</h1>
          <p className="mt-1 text-xs text-zinc-500">Verifica la dirección ingresada.</p>
        </div>
      </div>
    );
  }

  const theme = resolveTheme({ primary: store.theme_color || "#18181b" });
  const waPhoneClean = (store.whatsapp_number || "").replace(/[^\d]/g, "");
  const quickWaHref = `https://wa.me/${waPhoneClean}?text=${encodeURIComponent(
    `Hola ${store.name}, estoy viendo tu catálogo y quisiera más información.`
  )}`;

  return (
    <div
      className="min-h-screen text-zinc-950"
      style={{ backgroundColor: theme.surface }}
    >
      <div
        className="px-4 py-2 text-center text-[11px] font-medium"
        style={{ backgroundColor: theme.primary, color: theme.primaryFg }}
      >
        Catálogo oficial de <strong>{store.name}</strong> · Compra directa y atención personalizada
      </div>

      <header
        className="border-b bg-white"
        style={{ borderColor: theme.surfaceBorder }}
      >
        <div className="mx-auto flex max-w-[1440px] flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-base font-bold shadow-xs"
                style={{ backgroundColor: theme.primary, color: theme.primaryFg }}
              >
                {store.name.slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="font-mono text-[11px] text-zinc-400">
                  Colección disponible · {products.length} producto{products.length === 1 ? "" : "s"}
                </p>
                <h1 className="truncate text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl">
                  {store.name}
                </h1>
              </div>
            </div>
            {store.description && (
              <p className="mt-3 max-w-xl text-sm text-zinc-500">{store.description}</p>
            )}
          </div>

          {products.length > 0 && (
            <div className="relative w-full md:w-72">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-zinc-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar producto..."
                className="h-9 w-full rounded-xl border border-zinc-200 bg-zinc-50/70 pr-3 pl-9 text-xs text-zinc-900 outline-none transition focus:border-zinc-900 focus:bg-white"
              />
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 sm:py-12">
        {products.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-300 bg-white py-16 text-center">
            <p className="text-sm font-medium text-zinc-700">
              Esta tienda aún no cuenta con publicaciones activas.
            </p>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="rounded-2xl border border-zinc-200 bg-white py-14 text-center">
            <p className="text-sm font-medium text-zinc-700">
              No encontramos productos que coincidan con &ldquo;{query}&rdquo;.
            </p>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredProducts.map((prod) => {
              const discountPct =
                prod.compare_at_price && prod.compare_at_price > prod.sale_price
                  ? Math.round(
                      ((prod.compare_at_price - prod.sale_price) / prod.compare_at_price) * 100
                    )
                  : null;
              return (
                <div
                  key={prod.id}
                  className="group flex flex-col overflow-hidden rounded-2xl border bg-white transition hover:shadow-md"
                  style={{ borderColor: theme.surfaceBorder }}
                >
                  <Link
                    href={`/landing/${store.slug}/${prod.slug}`}
                    className="relative aspect-square overflow-hidden bg-zinc-100"
                  >
                    {prod.thumbnail_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={prod.thumbnail_url}
                        alt={prod.title}
                        className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                      />
                    ) : null}
                    {discountPct && (
                      <span
                        className="absolute top-3 left-3 rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold shadow-xs"
                        style={{ backgroundColor: theme.primary, color: theme.primaryFg }}
                      >
                        −{discountPct}%
                      </span>
                    )}
                  </Link>

                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <Link href={`/landing/${store.slug}/${prod.slug}`}>
                        <h2 className="line-clamp-2 text-sm font-bold text-zinc-950 transition group-hover:underline">
                          {prod.title}
                        </h2>
                      </Link>
                      {prod.subtitle && (
                        <p className="mt-1 line-clamp-2 text-xs text-zinc-500">{prod.subtitle}</p>
                      )}
                    </div>

                    <div className="mt-4 space-y-3 border-t border-zinc-100 pt-3.5">
                      <div className="flex items-baseline gap-2">
                        <span className="font-mono text-base font-bold text-zinc-950 tabular-nums">
                          {formatPrice(prod.sale_price, prod.currency)}
                        </span>
                        {prod.compare_at_price && prod.compare_at_price > prod.sale_price && (
                          <span className="font-mono text-xs text-zinc-400 line-through tabular-nums">
                            {formatPrice(prod.compare_at_price, prod.currency)}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <Link
                          href={`/tienda/${store.slug}/${prod.slug}`}
                          className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition hover:opacity-90"
                          style={{ backgroundColor: theme.primary, color: theme.primaryFg }}
                        >
                          <ShoppingBag className="h-3.5 w-3.5" />
                          Comprar
                        </Link>
                        <Link
                          href={`/landing/${store.slug}/${prod.slug}`}
                          className="inline-flex h-9 items-center justify-center gap-1 rounded-xl border border-zinc-200 px-3 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50"
                        >
                          Detalles
                          <ArrowUpRight className="h-3.5 w-3.5 text-zinc-400" />
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {waPhoneClean && (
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

      <footer className="border-t border-zinc-200/70 py-8 text-center text-xs text-zinc-400">
        © {new Date().getFullYear()} {store.name} · Tecnología Aplyfy
      </footer>
    </div>
  );
}
