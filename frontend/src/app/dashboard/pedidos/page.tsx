"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink, Loader2, MessageCircle, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { apiFetch, formatPrice, type OrderItem } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const STATUS_STYLES: Record<OrderItem["status"], { label: string; style: string }> = {
  pending: { label: "Pendiente", style: "border-amber-200 bg-amber-50 text-amber-800" },
  contacted: { label: "Contactado", style: "border-sky-200 bg-sky-50 text-sky-800" },
  paid: { label: "Pagado", style: "border-emerald-200 bg-emerald-50 text-emerald-800" },
  fulfilled: { label: "Entregado", style: "border-zinc-900 bg-zinc-900 text-white" },
  cancelled: { label: "Cancelado", style: "border-rose-200 bg-rose-50 text-rose-700" },
};

export default function OrdersPage() {
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refs, setRefs] = useState<Record<string, string>>({});

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<OrderItem[]>("/orders");
      setOrders(data);
      const initialRefs: Record<string, string> = {};
      data.forEach((o) => {
        if (o.payment_reference) initialRefs[o.id] = o.payment_reference;
      });
      setRefs(initialRefs);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al cargar pedidos");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const handleStatusChange = async (orderId: string, nextStatus: string) => {
    try {
      const updated = await apiFetch<OrderItem>(`/orders/${orderId}`, {
        method: "PATCH",
        body: JSON.stringify({
          status: nextStatus,
          payment_reference: refs[orderId] || undefined,
        }),
      });
      setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
      toast.success(`Orden ${updated.order_number} actualizada`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo actualizar");
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-8">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] font-medium text-zinc-400">
            Operaciones
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-950">
            Pedidos Recibidos
          </h1>
        </div>
        <Button
          variant="outline"
          onClick={() => void loadOrders()}
          className="h-9 rounded-xl border-zinc-200 bg-white text-xs"
        >
          <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
          Sincronizar
        </Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-5 w-5 animate-spin text-zinc-900" />
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white py-16 text-center">
          <p className="text-sm font-medium text-zinc-700">Sin pedidos registrados</p>
          <p className="mt-1 text-xs text-zinc-400">
            Las órdenes creadas desde el checkout de tus microtiendas aparecerán aquí.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {orders.map((order) => {
            const cleanPhone = order.buyer_phone.replace(/[^\d]/g, "");
            const waBuyerUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(
              `Hola ${order.buyer_name}, te escribimos sobre tu pedido ${order.order_number}.`
            )}`;
            const st = STATUS_STYLES[order.status] || STATUS_STYLES.pending;

            return (
              <div
                key={order.id}
                className="rounded-2xl border border-zinc-200/80 bg-white p-5 transition hover:border-zinc-300"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 pb-3.5">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-sm font-bold text-zinc-950">
                      {order.order_number}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${st.style}`}
                    >
                      {st.label}
                    </span>
                    <span className="rounded-md bg-zinc-100 px-2 py-0.5 font-mono text-[10px] text-zinc-600">
                      {order.checkout_channel}
                    </span>
                  </div>
                  <div className="font-mono text-sm font-bold text-zinc-950 tabular-nums">
                    {formatPrice(order.total_amount, order.currency)}{" "}
                    <span className="font-sans text-xs font-normal text-zinc-400">
                      ({order.quantity} ud.)
                    </span>
                  </div>
                </div>

                <div className="mt-4 grid gap-4 text-xs md:grid-cols-3">
                  <div>
                    <div className="font-mono text-[10px] text-zinc-400">Cliente</div>
                    <div className="mt-1 font-semibold text-zinc-900">{order.buyer_name}</div>
                    <div className="text-zinc-500">{order.buyer_phone}</div>
                    {order.variant_selected && (
                      <div className="mt-1 text-zinc-600">Opción: {order.variant_selected}</div>
                    )}
                  </div>

                  <div>
                    <div className="font-mono text-[10px] text-zinc-400">Despacho</div>
                    <div className="mt-1 text-zinc-700">
                      {order.shipping_city || "Ciudad por definir"} ·{" "}
                      {order.shipping_address || "Dirección pendiente"}
                    </div>
                    {order.shipping_notes && (
                      <div className="mt-1 text-zinc-400">Nota: {order.shipping_notes}</div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <Input
                        className="h-8 rounded-lg border-zinc-200 text-xs"
                        placeholder="Ref. pago o guía..."
                        value={refs[order.id] || ""}
                        onChange={(e) =>
                          setRefs((prev) => ({ ...prev, [order.id]: e.target.value }))
                        }
                      />
                      <select
                        aria-label="Estado del pedido"
                        className="h-8 rounded-lg border border-zinc-200 bg-zinc-50 px-2 text-xs font-medium text-zinc-900"
                        value={order.status}
                        onChange={(e) => void handleStatusChange(order.id, e.target.value)}
                      >
                        <option value="pending">Pendiente</option>
                        <option value="contacted">Contactado</option>
                        <option value="paid">Pagado</option>
                        <option value="fulfilled">Entregado</option>
                        <option value="cancelled">Cancelado</option>
                      </select>
                    </div>
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button
                        size="xs"
                        variant="outline"
                        className="rounded-lg border-zinc-200"
                        onClick={() => void handleStatusChange(order.id, order.status)}
                      >
                        Guardar ref.
                      </Button>
                      <Link
                        href={`/pedido/${order.order_number}`}
                        target="_blank"
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50"
                      >
                        Seguimiento
                        <ExternalLink className="h-3 w-3 text-zinc-400" />
                      </Link>
                      <a
                        href={waBuyerUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3 py-1 text-xs font-semibold text-white transition hover:bg-zinc-800"
                      >
                        <MessageCircle className="h-3.5 w-3.5 text-emerald-400" />
                        Contactar WhatsApp
                      </a>
                    </div>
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
