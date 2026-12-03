"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Eye,
  FileEdit,
  Loader2,
  Package,
  Plus,
  Save,
  Search,
  ShoppingBag,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  apiFetch,
  formatPrice,
  getStoredToken,
  type LandingPageDetail,
  type LandingPageListItem,
} from "@/lib/api";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export default function DashboardProductsPage() {
  const [items, setItems] = useState<LandingPageListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "published" | "draft">("all");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [itemToDelete, setItemToDelete] = useState<LandingPageListItem | null>(null);

  // Product Editor Drawer State
  const [editingPage, setEditingPage] = useState<LandingPageDetail | null>(null);
  const [loadingEditId, setLoadingEditId] = useState<string | null>(null);
  const [savingProduct, setSavingProduct] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  // Editable product form fields
  const [editTitle, setEditTitle] = useState("");
  const [editSlug, setEditSlug] = useState("");
  const [editSubtitle, setEditSubtitle] = useState("");
  const [editCurrency, setEditCurrency] = useState("COP");
  const [editSalePrice, setEditSalePrice] = useState<number>(0);
  const [editComparePrice, setEditComparePrice] = useState<number>(0);
  const [editVariants, setEditVariants] = useState("");
  const [editImages, setEditImages] = useState<string[]>([]);

  const loadProducts = useCallback(async () => {
    try {
      const data = await apiFetch<LandingPageListItem[]>("/pages");
      setItems(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error cargando productos");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((it) => {
      if (statusFilter !== "all" && it.status !== statusFilter) return false;
      if (!q) return true;
      return (
        it.title.toLowerCase().includes(q) ||
        it.store_name.toLowerCase().includes(q) ||
        it.slug.toLowerCase().includes(q)
      );
    });
  }, [items, query, statusFilter]);

  const openProductEditor = async (item: LandingPageListItem) => {
    setLoadingEditId(item.id);
    try {
      const detail = await apiFetch<LandingPageDetail>(`/pages/${item.id}`);
      setEditingPage(detail);
      setEditTitle(detail.title);
      setEditSlug(detail.slug);
      setEditSubtitle(detail.subtitle || "");
      setEditCurrency(detail.product.currency || "COP");
      setEditSalePrice(detail.product.sale_price || 0);
      setEditComparePrice(detail.product.compare_at_price || 0);
      setEditVariants((detail.product.variants_json || []).join(", "));
      setEditImages(detail.product.assets.map((a) => a.url));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo cargar el producto");
    } finally {
      setLoadingEditId(null);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPage || savingProduct) return;
    setSavingProduct(true);
    try {
      const variantsList = editVariants
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean);

      const updated = await apiFetch<LandingPageDetail>(`/pages/${editingPage.id}`, {
        method: "PUT",
        body: JSON.stringify({
          title: editTitle.trim() || editingPage.title,
          subtitle: editSubtitle.trim(),
          slug: editSlug.trim() || editingPage.slug,
          sale_price: Number(editSalePrice) || 0,
          compare_at_price: Number(editComparePrice) || null,
          currency: editCurrency,
          variants: variantsList,
          image_urls: editImages,
        }),
      });

      setItems((prev) =>
        prev.map((it) =>
          it.id === updated.id
            ? {
                ...it,
                title: updated.title,
                slug: updated.slug,
                sale_price: updated.product.sale_price,
                currency: updated.product.currency,
                thumbnail_url: updated.product.assets[0]?.url || it.thumbnail_url,
              }
            : it
        )
      );
      toast.success("Producto actualizado correctamente");
      setEditingPage(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar el producto");
    } finally {
      setSavingProduct(false);
    }
  };

  const handleUploadProductImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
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
      setEditImages((prev) => [...prev, data.url]);
      toast.success("Foto añadida al producto");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error subiendo foto");
    } finally {
      setUploadingImage(false);
      e.target.value = "";
    }
  };

  const confirmDelete = async () => {
    if (!itemToDelete) return;
    setDeletingId(itemToDelete.id);
    try {
      await apiFetch(`/pages/${itemToDelete.id}`, { method: "DELETE" });
      setItems((prev) => prev.filter((p) => p.id !== itemToDelete.id));
      toast.success("Producto eliminado");
      setItemToDelete(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo eliminar");
    } finally {
      setDeletingId(null);
    }
  };

  const publishedCount = items.filter((i) => i.status === "published").length;
  const draftCount = items.length - publishedCount;

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] font-medium text-zinc-400">
            Catálogo importado
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-950">
            Productos
          </h1>
        </div>
        <Link
          href="/dashboard"
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-zinc-950 px-4 text-xs font-semibold text-white transition hover:bg-zinc-800"
        >
          <Plus className="h-3.5 w-3.5" />
          Importar nuevo producto
        </Link>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200/80 bg-white p-4">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-zinc-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nombre, tienda o slug..."
            className="h-9 w-full rounded-xl border border-zinc-200 bg-zinc-50/60 pr-3 pl-9 text-xs text-zinc-900 outline-none transition focus:border-zinc-900 focus:bg-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {[
            { id: "all", label: `Todos (${items.length})` },
            { id: "published", label: `Publicados (${publishedCount})` },
            { id: "draft", label: `Borrador (${draftCount})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id as "all" | "published" | "draft")}
              className={`rounded-xl px-3 py-1.5 font-semibold transition cursor-pointer ${
                statusFilter === tab.id
                  ? "bg-zinc-950 text-white"
                  : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-950"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="h-5 w-5 animate-spin text-zinc-900" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white py-16 text-center">
          <Package className="mx-auto h-8 w-8 text-zinc-300" />
          <p className="mt-3 text-sm font-semibold text-zinc-800">
            {items.length === 0
              ? "Aún no tienes productos importados"
              : "No hay productos que coincidan con tu búsqueda"}
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            Importa un enlace desde Inicio para crear tu primer producto.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-zinc-200/80 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-100 bg-zinc-50/70 text-[11px] font-semibold text-zinc-500">
                  <th className="px-5 py-3.5">Producto</th>
                  <th className="px-4 py-3.5">Tienda</th>
                  <th className="px-4 py-3.5">Precio</th>
                  <th className="px-4 py-3.5">Estado</th>
                  <th className="px-4 py-3.5">Rendimiento</th>
                  <th className="px-5 py-3.5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filtered.map((item) => (
                  <tr key={item.id} className="transition hover:bg-zinc-50/60">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3.5">
                        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-zinc-100">
                          {item.thumbnail_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={item.thumbnail_url}
                              alt={item.title}
                              className="h-full w-full object-cover"
                            />
                          ) : null}
                        </div>
                        <div className="min-w-0 max-w-md">
                          <div className="truncate text-sm font-bold text-zinc-950">
                            {item.title}
                          </div>
                          <div className="truncate font-mono text-[11px] text-zinc-400">
                            /landing/{item.store_slug}/{item.slug}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-3.5 font-medium text-zinc-700">
                      {item.store_name}
                    </td>

                    <td className="px-4 py-3.5 font-mono text-sm font-bold text-zinc-950 tabular-nums">
                      {formatPrice(item.sale_price, item.currency)}
                    </td>

                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                          item.status === "published"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-zinc-100 text-zinc-600"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            item.status === "published" ? "bg-emerald-500" : "bg-amber-500"
                          }`}
                        />
                        {item.status === "published" ? "Publicada" : "Borrador"}
                      </span>
                    </td>

                    <td className="px-4 py-3.5 text-zinc-500">
                      <div className="flex items-center gap-3 font-mono text-[11px]">
                        <span className="inline-flex items-center gap-1">
                          <Eye className="h-3.5 w-3.5 text-zinc-400" />
                          {item.views_count}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <ShoppingBag className="h-3.5 w-3.5 text-zinc-400" />
                          {item.orders_count}
                        </span>
                      </div>
                    </td>

                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          disabled={loadingEditId === item.id}
                          onClick={() => void openProductEditor(item)}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-zinc-950 px-3 text-xs font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-60 cursor-pointer"
                        >
                          {loadingEditId === item.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <FileEdit className="h-3.5 w-3.5" />
                          )}
                          Editar
                        </button>
                        <Link
                          href={`/dashboard/editor/${item.id}`}
                          title="Abrir editor de página en Studio"
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50"
                        >
                          <Sparkles className="h-3.5 w-3.5 text-zinc-500" />
                          Página
                        </Link>
                        <Link
                          href={`/landing/${item.store_slug}/${item.slug}${
                            item.status === "draft" ? "?preview=1" : ""
                          }`}
                          target="_blank"
                          title={item.status === "published" ? "Abrir tienda pública" : "Ver vista previa"}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 transition hover:bg-zinc-50 hover:text-zinc-950"
                        >
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                        <button
                          type="button"
                          title="Eliminar producto"
                          aria-label="Eliminar producto"
                          disabled={deletingId === item.id}
                          onClick={() => setItemToDelete(item)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-400 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50 cursor-pointer"
                        >
                          {deletingId === item.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Slide-Over Product Editor Drawer */}
      {editingPage && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-zinc-950/35 backdrop-blur-[2px]"
          onClick={() => !savingProduct && setEditingPage(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-lg flex-col border-l border-zinc-200 bg-white shadow-2xl"
          >
            {/* Drawer Header */}
            <div className="flex items-center justify-between border-b border-zinc-100 px-6 py-4">
              <div>
                <h2 className="text-base font-bold tracking-tight text-zinc-950">
                  Editar producto
                </h2>
                <p className="text-xs text-zinc-500">
                  Actualiza los datos comerciales, variantes y fotos del producto.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingPage(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-900 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Drawer Form */}
            <form onSubmit={handleSaveProduct} className="flex min-h-0 flex-1 flex-col">
              <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-zinc-700">
                    Nombre del producto
                  </Label>
                  <Input
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="h-10 rounded-xl text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-zinc-700">
                    Descripción breve
                  </Label>
                  <Textarea
                    rows={3}
                    value={editSubtitle}
                    onChange={(e) => setEditSubtitle(e.target.value)}
                    placeholder="Resumen atractivo del producto..."
                    className="rounded-xl text-xs"
                  />
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-zinc-700">Moneda</Label>
                    <select
                      aria-label="Moneda"
                      value={editCurrency}
                      onChange={(e) => setEditCurrency(e.target.value)}
                      className="h-10 w-full rounded-xl border border-zinc-200 bg-white px-2.5 text-xs font-semibold text-zinc-900"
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

                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-zinc-700">Precio venta</Label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={editSalePrice}
                      onChange={(e) => setEditSalePrice(Number(e.target.value))}
                      className="h-10 rounded-xl text-sm tabular-nums"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-zinc-700">Precio antes</Label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      value={editComparePrice}
                      onChange={(e) => setEditComparePrice(Number(e.target.value))}
                      className="h-10 rounded-xl text-sm tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-zinc-700">
                      Variantes (separadas por coma)
                    </Label>
                    <Input
                      value={editVariants}
                      onChange={(e) => setEditVariants(e.target.value)}
                      placeholder="Negro, Blanco, Estándar"
                      className="h-10 rounded-xl text-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-zinc-700">Slug URL</Label>
                    <Input
                      value={editSlug}
                      onChange={(e) => setEditSlug(e.target.value)}
                      className="h-10 rounded-xl text-xs"
                    />
                  </div>
                </div>

                {/* Product Gallery Manager */}
                <div className="space-y-2.5 border-t border-zinc-100 pt-4">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-bold text-zinc-900">
                      Fotos del producto ({editImages.length})
                    </Label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50">
                      {uploadingImage ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      Subir foto
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handleUploadProductImage}
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-4 gap-2.5">
                    {editImages.map((url, idx) => (
                      <div
                        key={`${url}-${idx}`}
                        className="group relative aspect-square overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={url}
                          alt={`Foto ${idx + 1}`}
                          className="h-full w-full object-cover"
                        />
                        {idx === 0 ? (
                          <span className="absolute top-1 left-1 rounded-md bg-zinc-950/85 px-1.5 py-0.5 text-[9px] font-semibold text-white">
                            Portada
                          </span>
                        ) : (
                          <button
                            type="button"
                            title="Usar como portada"
                            onClick={() =>
                              setEditImages((prev) => [url, ...prev.filter((_, i) => i !== idx)])
                            }
                            className="absolute top-1 left-1 flex h-5 w-5 items-center justify-center rounded-md bg-white/90 text-zinc-600 opacity-0 shadow-xs transition group-hover:opacity-100 hover:text-amber-500 cursor-pointer"
                          >
                            <Star className="h-3 w-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          title="Eliminar foto"
                          onClick={() =>
                            setEditImages((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-md bg-white/90 text-zinc-500 opacity-0 shadow-xs transition group-hover:opacity-100 hover:text-rose-600 cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Drawer Footer */}
              <div className="flex items-center justify-between gap-3 border-t border-zinc-100 bg-zinc-50/70 px-6 py-4">
                <Link
                  href={`/dashboard/editor/${editingPage.id}`}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 transition hover:text-zinc-950"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Editar diseño de página
                </Link>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={savingProduct}
                    onClick={() => setEditingPage(null)}
                    className="h-9 rounded-xl border border-zinc-200 bg-white px-3.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-50 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={savingProduct}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-zinc-950 px-4 text-xs font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
                  >
                    {savingProduct ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                    Guardar producto
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(itemToDelete)}
        title="Eliminar producto"
        description={
          itemToDelete
            ? `¿Seguro que deseas eliminar "${itemToDelete.title}"? También se eliminará su página asociada.`
            : ""
        }
        confirmLabel="Eliminar"
        destructive
        loading={Boolean(deletingId)}
        onCancel={() => setItemToDelete(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}
