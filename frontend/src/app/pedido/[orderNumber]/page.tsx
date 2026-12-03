"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Check,
  Clock,
  CreditCard,
  Loader2,
  MessageCircle,
  Package,
  Truck,
  XCircle,
} from "lucide-react";
import { apiFetch, formatPrice } from "@/lib/api";

interface TrackedOrder {
  order_number: string;
  status: "pending" | "contacted" | "paid" | "fulfilled" | "cancelled";
  store_name: string;
  store_slug: string;
  store_whatsapp?: string | null;
  product_title: string;
  product_slug?: string | null;
  product_image?: string | null;
  variant_selected?: string | null;
  quantity: number;
  total_amount: number;
  currency: string;
  checkout_channel: string;
  payment_reference?: string | null;
  created_at: string;
  updated_at: string;
}

const STEPS = [
  { key: "pending", label: "Pedido registrado", desc: "Recibimos tu solicitud de compra", icon: Clock },
  { key: "contacted", label: "Confirmado con vendedor", desc: "En coordinación de envío", icon: MessageCircle },
  { key: "paid", label: "Pago verificado", desc: "Pago confirmado correctamente", icon: CreditCard },
  { key: "fulfilled", label: "Entregado / Despachado", desc: "Tu pedido fue enviado", icon: Truck },
] as const;

const STEP_INDEX: Record<string, number> = {
  pending: 0,
  contacted: 1,
  paid: 2,
  fulfilled: 3,
};

export default function PublicOrderTrackingPage() {
  const params = useParams<{ orderNumber: string }>();
  const searchParams = useSearchParams();
  const paymentReturn = searchParams.get("payment");
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<TrackedOrder>(`/public/orders/${params.orderNumber}`, {}, false)
      .then((data) => setOrder(data))
      .catch((err) =>
        setError(err instanceof Error ? err.message : "No se encontró el pedido")
      )
      .finally(() => setLoading(false));
  }, [params.orderNumber]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAFAFA]">
        <Loader2 className="h-6 w-6 animate-spin text-zinc-900" />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAFAFA] px-4 text-center">
        <Package className="h-10 w-10 text-zinc-300" />
        <h1 className="mt-4 text-lg font-bold text-zinc-950">Pedido no encontrado</h1>
        <p className="mt-1 max-w-sm text-xs text-zinc-500">
          {error || "Revisa que el código de seguimiento esté escrito correctamente."}
        </p>
      </div>
    );
  }

  const currentIdx = STEP_INDEX[order.status] ?? 0;
  const isCancelled = order.status === "cancelled";
  const waPhone = (order.store_whatsapp || "").replace(/[^\d]/g, "");
  const waHref = `https://wa.me/${waPhone}?text=${encodeURIComponent(
    `Hola ${order.store_name}, consulto por el estado de mi pedido ${order.order_number}.`
  )}`;

  return (
    <div className="min-h-screen bg-[#FAFAFA] px-4 py-10 text-zinc-950">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center justify-between">
          {order.product_slug ? (
            <Link
              href={`/tienda/${order.store_slug}/${order.product_slug}`}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-950"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Volver a {order.store_name}
            </Link>
          ) : (
            <span className="text-xs font-semibold text-zinc-700">{order.store_name}</span>
          )}
          <span className="font-mono text-xs text-zinc-400">Seguimiento en línea</span>
        </div>

        {/* Mercado Pago Return Banner */}
        {paymentReturn === "approved" && (
          <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
            <Check className="h-4 w-4 shrink-0" />
            ¡Pago aprobado en Mercado Pago! Tu pedido ya fue confirmado.
          </div>
        )}
        {paymentReturn === "pending" && (
          <div className="flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-800">
            <Clock className="h-4 w-4 shrink-0" />
            Tu pago en Mercado Pago está pendiente de acreditación.
          </div>
        )}
        {paymentReturn === "failure" && (
          <div className="flex items-center gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
            <XCircle className="h-4 w-4 shrink-0" />
            El pago no pudo completarse. Puedes reintentar o coordinar por WhatsApp.
          </div>
        )}

        {/* Main Order Card */}
        <div className="overflow-hidden rounded-2xl border border-zinc-200/90 bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 px-6 py-5">
            <div>
              <div className="font-mono text-[11px] text-zinc-400">Código de pedido</div>
              <h1 className="mt-0.5 font-mono text-2xl font-bold tracking-tight text-zinc-950">
                {order.order_number}
              </h1>
            </div>
            <div className="text-right">
              <div className="font-mono text-lg font-bold tabular-nums text-zinc-950">
                {formatPrice(order.total_amount, order.currency)}
              </div>
              <div className="text-xs text-zinc-500">{order.quantity} unidad(es)</div>
            </div>
          </div>

          {/* Product Summary */}
          <div className="flex items-center gap-4 border-b border-zinc-100 bg-zinc-50/50 px-6 py-4">
            {order.product_image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={order.product_image}
                alt={order.product_title}
                className="h-16 w-16 rounded-xl border border-zinc-200 object-cover"
              />
            )}
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-bold text-zinc-950">{order.product_title}</div>
              {order.variant_selected && (
                <div className="mt-0.5 text-xs text-zinc-500">
                  Presentación: {order.variant_selected}
                </div>
              )}
              {order.payment_reference && (
                <div className="mt-1 inline-block rounded-md border border-zinc-200 bg-white px-2 py-0.5 font-mono text-[11px] text-zinc-700">
                  Ref. / Guía: {order.payment_reference}
                </div>
              )}
            </div>
          </div>

          {/* Timeline */}
          <div className="p-6">
            {isCancelled ? (
              <div className="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
                <XCircle className="h-5 w-5 shrink-0 text-rose-600" />
                <div>
                  <div className="font-semibold">Pedido cancelado</div>
                  <p className="text-xs text-rose-700">
                    Si fue un error, contáctanos por WhatsApp para reactivarlo.
                  </p>
                </div>
              </div>
            ) : (
              <ol className="space-y-4">
                {STEPS.map((st, idx) => {
                  const done = idx <= currentIdx;
                  const isCurrent = idx === currentIdx;
                  return (
                    <li key={st.key} className="flex items-start gap-3.5">
                      <div
                        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition ${
                          done
                            ? "border-zinc-950 bg-zinc-950 text-white"
                            : "border-zinc-200 bg-white text-zinc-300"
                        }`}
                      >
                        {done ? <Check className="h-3.5 w-3.5" /> : <st.icon className="h-3.5 w-3.5" />}
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-sm font-semibold ${
                              done ? "text-zinc-950" : "text-zinc-400"
                            }`}
                          >
                            {st.label}
                          </span>
                          {isCurrent && (
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                              Estado actual
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-zinc-500">{st.desc}</p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}

            {waPhone && (
              <div className="mt-6 border-t border-zinc-100 pt-5">
                <a
                  href={waHref}
                  target="_blank"
                  rel="noreferrer"
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-zinc-950 text-xs font-semibold text-white transition hover:bg-zinc-800"
                >
                  <MessageCircle className="h-4 w-4 text-emerald-400" />
                  Escribir a {order.store_name} por WhatsApp
                </a>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
