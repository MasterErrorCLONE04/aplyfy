"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  CreditCard,
  ExternalLink,
  KeyRound,
  Loader2,
  MessageCircle,
  Plus,
  Save,
  Unlink,
} from "lucide-react";
import { toast } from "sonner";
import { apiFetch, type Store } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function StoresSettingsPage() {
  const [stores, setStores] = useState<Store[]>([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState("");
  const [newCurrency, setNewCurrency] = useState("COP");
  const [creating, setCreating] = useState(false);

  // Mercado Pago connection UI state
  const [connectingStoreId, setConnectingStoreId] = useState<string | null>(null);
  const [openTokenBox, setOpenTokenBox] = useState<Record<string, boolean>>({});
  const [tokenInputs, setTokenInputs] = useState<Record<string, string>>({});
  const [exchangingOAuth, setExchangingOAuth] = useState(false);
  const oauthHandledRef = useRef(false);

  const loadStores = useCallback(async () => {
    try {
      const data = await apiFetch<Store[]>("/stores");
      setStores(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al cargar tiendas");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStores();
  }, [loadStores]);

  // Handle OAuth redirect callback from Mercado Pago (?code=...&state=storeId)
  useEffect(() => {
    if (oauthHandledRef.current || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const stateStoreId = params.get("state");
    if (!code || !stateStoreId) return;

    oauthHandledRef.current = true;
    setExchangingOAuth(true);
    const cleanRedirect = `${window.location.origin}/dashboard/tiendas`;

    apiFetch<Store>("/mercadopago/oauth/exchange", {
      method: "POST",
      body: JSON.stringify({
        store_id: stateStoreId,
        code,
        redirect_uri: cleanRedirect,
      }),
    })
      .then((updatedStore) => {
        setStores((prev) =>
          prev.map((s) => (s.id === updatedStore.id ? updatedStore : s))
        );
        toast.success(
          `Cuenta de Mercado Pago conectada (${updatedStore.mp_connected_email || updatedStore.mp_user_id})`
        );
      })
      .catch((err) => {
        toast.error(
          err instanceof Error
            ? err.message
            : "No se pudo completar la vinculación con Mercado Pago"
        );
      })
      .finally(() => {
        setExchangingOAuth(false);
        window.history.replaceState({}, "", "/dashboard/tiendas");
      });
  }, []);

  const handleCreateStore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const created = await apiFetch<Store>("/stores", {
        method: "POST",
        body: JSON.stringify({ name: newName.trim(), currency: newCurrency }),
      });
      setStores((prev) => [...prev, created]);
      setNewName("");
      toast.success(`Tienda "${created.name}" creada`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error creando tienda");
    } finally {
      setCreating(false);
    }
  };

  const handleSaveStore = async (store: Store) => {
    try {
      const updated = await apiFetch<Store>(`/stores/${store.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: store.name,
          whatsapp_number: store.whatsapp_number,
          currency: store.currency,
          mercadopago_default_link: store.mercadopago_default_link,
          theme_color: store.theme_color,
        }),
      });
      setStores((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      toast.success(`Cambios guardados en ${store.name}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al guardar");
    }
  };

  const handleStartMpOAuth = async (storeId: string) => {
    setConnectingStoreId(storeId);
    try {
      const redirectUri = `${window.location.origin}/dashboard/tiendas`;
      const res = await apiFetch<{ authorize_url: string }>(
        `/mercadopago/connect-url?store_id=${encodeURIComponent(
          storeId
        )}&redirect_uri=${encodeURIComponent(redirectUri)}`
      );
      window.location.href = res.authorize_url;
    } catch (err) {
      setConnectingStoreId(null);
      toast.error(
        err instanceof Error ? err.message : "No se pudo iniciar la conexión con Mercado Pago"
      );
    }
  };

  const handleConnectDirectToken = async (storeId: string) => {
    const token = (tokenInputs[storeId] || "").trim();
    if (!token) {
      toast.error("Pega tu Access Token de Mercado Pago.");
      return;
    }
    setConnectingStoreId(storeId);
    try {
      const updated = await apiFetch<Store>("/mercadopago/connect-token", {
        method: "POST",
        body: JSON.stringify({ store_id: storeId, access_token: token }),
      });
      setStores((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setTokenInputs((prev) => ({ ...prev, [storeId]: "" }));
      setOpenTokenBox((prev) => ({ ...prev, [storeId]: false }));
      toast.success(
        `Cuenta de Mercado Pago vinculada (${updated.mp_connected_email || updated.mp_user_id})`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Access Token inválido");
    } finally {
      setConnectingStoreId(null);
    }
  };

  const handleDisconnectMp = async (storeId: string) => {
    setConnectingStoreId(storeId);
    try {
      const updated = await apiFetch<Store>(`/mercadopago/disconnect/${storeId}`, {
        method: "DELETE",
      });
      setStores((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      toast.info("Cuenta de Mercado Pago desconectada");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo desconectar");
    } finally {
      setConnectingStoreId(null);
    }
  };

  const updateLocal = (id: string, patch: Partial<Store>) => {
    setStores((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-8">
      <div>
        <p className="font-mono text-[11px] font-medium text-zinc-400">
          Configuración
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-950">
          Tiendas y Canales de Pago
        </h1>
      </div>

      {exchangingOAuth && (
        <div className="flex items-center gap-3 rounded-2xl border border-sky-200 bg-sky-50 px-5 py-4 text-xs font-medium text-sky-900">
          <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
          Completando vinculación segura con tu cuenta de Mercado Pago...
        </div>
      )}

      {/* Create New Store */}
      <div className="rounded-2xl border border-zinc-200/80 bg-white p-6">
        <h2 className="text-sm font-bold text-zinc-950">Añadir nueva tienda</h2>
        <form onSubmit={handleCreateStore} className="mt-4 flex flex-wrap items-end gap-3">
          <div className="min-w-[220px] flex-1 space-y-1">
            <Label className="text-xs text-zinc-600">Nombre de marca o tienda</Label>
            <Input
              className="h-9 rounded-xl border-zinc-200"
              placeholder="Ej. Estudio Minimal"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              required
            />
          </div>
          <div className="w-32 space-y-1">
            <Label className="text-xs text-zinc-600">Moneda</Label>
            <select
              aria-label="Moneda"
              className="flex h-9 w-full rounded-xl border border-zinc-200 bg-white px-3 text-xs font-medium"
              value={newCurrency}
              onChange={(e) => setNewCurrency(e.target.value)}
            >
              <option value="COP">COP</option>
              <option value="MXN">MXN</option>
              <option value="USD">USD</option>
              <option value="ARS">ARS</option>
              <option value="CLP">CLP</option>
              <option value="PEN">PEN</option>
            </select>
          </div>
          <Button
            type="submit"
            disabled={creating}
            className="h-9 rounded-xl bg-zinc-950 px-4 text-xs font-semibold text-white hover:bg-zinc-800"
          >
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            Crear tienda
          </Button>
        </form>
      </div>

      {/* Stores List */}
      {loading ? (
        <div className="flex justify-center py-14">
          <Loader2 className="h-5 w-5 animate-spin text-zinc-900" />
        </div>
      ) : (
        <div className="space-y-5">
          {stores.map((store) => {
            const busyMp = connectingStoreId === store.id;
            return (
              <div
                key={store.id}
                className="rounded-2xl border border-zinc-200/80 bg-white p-6 space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 pb-4">
                  <div>
                    <h3 className="text-base font-bold text-zinc-950">{store.name}</h3>
                    <p className="font-mono text-xs text-zinc-400">/tienda/{store.slug}</p>
                  </div>
                  <Button
                    onClick={() => void handleSaveStore(store)}
                    className="h-9 rounded-xl bg-zinc-950 px-4 text-xs font-semibold text-white hover:bg-zinc-800"
                  >
                    <Save className="mr-1.5 h-3.5 w-3.5" />
                    Guardar cambios
                  </Button>
                </div>

                {/* Mercado Pago Account Linking Panel */}
                <div className="rounded-2xl border border-sky-200/80 bg-sky-50/40 p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <CreditCard className="h-4 w-4 text-sky-600" />
                        <span className="text-xs font-bold text-zinc-950">
                          Cuenta de Mercado Pago (Cobros directos)
                        </span>
                        {store.mp_connected ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                            <CheckCircle2 className="h-3 w-3" />
                            Conectada
                          </span>
                        ) : (
                          <span className="rounded-full bg-zinc-200/80 px-2 py-0.5 text-[10px] font-medium text-zinc-600">
                            Sin vincular
                          </span>
                        )}
                      </div>
                      {store.mp_connected ? (
                        <p className="text-xs text-zinc-600">
                          Los pagos de Checkout Pro llegarán directamente a{" "}
                          <strong className="text-zinc-950">
                            {store.mp_connected_email || `Cuenta ID ${store.mp_user_id}`}
                          </strong>
                          .
                        </p>
                      ) : (
                        <p className="text-xs text-zinc-500">
                          Enlaza tu cuenta de Mercado Pago / Mercado Libre para generar links de cobro automáticos y recibir el dinero directo en tu cuenta.
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {store.mp_connected ? (
                        <Button
                          type="button"
                          variant="outline"
                          disabled={busyMp}
                          onClick={() => void handleDisconnectMp(store.id)}
                          className="h-8 rounded-xl border-zinc-200 bg-white px-3 text-xs font-medium text-rose-600 hover:bg-rose-50"
                        >
                          {busyMp ? (
                            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Unlink className="mr-1.5 h-3.5 w-3.5" />
                          )}
                          Desconectar
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          disabled={busyMp}
                          onClick={() => void handleStartMpOAuth(store.id)}
                          className="h-8 rounded-xl bg-sky-600 px-3.5 text-xs font-semibold text-white hover:bg-sky-700"
                        >
                          {busyMp ? (
                            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                          )}
                          Conectar cuenta de Mercado Pago
                        </Button>
                      )}
                    </div>
                  </div>

                  {!store.mp_connected && (
                    <div className="border-t border-sky-200/60 pt-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenTokenBox((prev) => ({
                            ...prev,
                            [store.id]: !prev[store.id],
                          }))
                        }
                        className="inline-flex items-center gap-1.5 text-[11px] font-medium text-sky-800 hover:underline cursor-pointer"
                      >
                        <KeyRound className="h-3 w-3" />
                        O conectar pegando tu Access Token de Mercado Pago
                        <ChevronDown
                          className={`h-3 w-3 transition ${
                            openTokenBox[store.id] ? "rotate-180" : ""
                          }`}
                        />
                      </button>

                      {openTokenBox[store.id] && (
                        <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
                          <Input
                            type="password"
                            className="h-8 flex-1 rounded-xl border-sky-200 bg-white font-mono text-xs"
                            placeholder="APP_USR-..."
                            value={tokenInputs[store.id] || ""}
                            onChange={(e) =>
                              setTokenInputs((prev) => ({
                                ...prev,
                                [store.id]: e.target.value,
                              }))
                            }
                          />
                          <Button
                            type="button"
                            disabled={busyMp}
                            onClick={() => void handleConnectDirectToken(store.id)}
                            className="h-8 rounded-xl bg-zinc-950 px-3.5 text-xs font-semibold text-white hover:bg-zinc-800"
                          >
                            Verificar y conectar
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label className="text-xs text-zinc-600">Nombre visible</Label>
                    <Input
                      className="h-9 rounded-xl border-zinc-200"
                      value={store.name}
                      onChange={(e) => updateLocal(store.id, { name: e.target.value })}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs text-zinc-600">Moneda base</Label>
                    <select
                      aria-label="Moneda base"
                      className="flex h-9 w-full rounded-xl border border-zinc-200 bg-white px-3 text-xs font-medium"
                      value={store.currency}
                      onChange={(e) => updateLocal(store.id, { currency: e.target.value })}
                    >
                      <option value="COP">COP</option>
                      <option value="MXN">MXN</option>
                      <option value="USD">USD</option>
                      <option value="ARS">ARS</option>
                      <option value="CLP">CLP</option>
                      <option value="PEN">PEN</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="flex items-center gap-1.5 text-xs text-zinc-600">
                      <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
                      WhatsApp receptor de órdenes
                    </Label>
                    <Input
                      className="h-9 rounded-xl border-zinc-200"
                      placeholder="+573001234567"
                      value={store.whatsapp_number || ""}
                      onChange={(e) =>
                        updateLocal(store.id, { whatsapp_number: e.target.value })
                      }
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="flex items-center gap-1.5 text-xs text-zinc-600">
                      <CreditCard className="h-3.5 w-3.5 text-sky-600" />
                      Link manual de respaldo (opcional)
                    </Label>
                    <Input
                      className="h-9 rounded-xl border-zinc-200"
                      placeholder="https://mpago.la/..."
                      value={store.mercadopago_default_link || ""}
                      onChange={(e) =>
                        updateLocal(store.id, {
                          mercadopago_default_link: e.target.value,
                        })
                      }
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
