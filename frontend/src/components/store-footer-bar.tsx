"use client";

import React from "react";
import { Globe, ShieldCheck } from "lucide-react";
import { CO, US, MX, EU, PE, CL, AR } from "country-flag-icons/react/3x2";
import { SiMercadopago, SiWhatsapp } from "react-icons/si";
import { PaymentIcon } from "react-svg-credit-card-payment-icons";

interface StoreFooterBarProps {
  storeName: string;
  currency: string;
}

const CURRENCY_META: Record<
  string,
  {
    country: string;
    code: string;
    Flag: React.ComponentType<{ className?: string; title?: string }>;
  }
> = {
  COP: { country: "Colombia", code: "COP", Flag: CO },
  USD: { country: "Estados Unidos", code: "USD", Flag: US },
  MXN: { country: "México", code: "MXN", Flag: MX },
  EUR: { country: "Europa", code: "EUR", Flag: EU },
  PEN: { country: "Perú", code: "PEN", Flag: PE },
  CLP: { country: "Chile", code: "CLP", Flag: CL },
  ARS: { country: "Argentina", code: "ARS", Flag: AR },
};

export function StoreFooterBar({ storeName, currency }: StoreFooterBarProps) {
  const code = (currency || "USD").toUpperCase();
  const meta = CURRENCY_META[code];
  const FlagIcon = meta?.Flag;

  return (
    <div className="border-t border-zinc-200/80 bg-[#F7F7F7]">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-4 px-4 py-5 text-xs text-zinc-500 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-6">
        {/* Left: Official Country Flag + Currency Pill & Copyright */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-zinc-200/90 bg-white px-3 py-1.5 shadow-2xs">
            {FlagIcon ? (
              <FlagIcon
                title={meta.country}
                className="h-3.5 w-5 shrink-0 rounded-[2px] object-cover ring-1 ring-black/10"
              />
            ) : (
              <Globe className="h-4 w-4 shrink-0 text-zinc-500" />
            )}
            <span className="font-semibold text-zinc-900">
              {meta?.country || "Internacional"}
            </span>
            <span className="text-zinc-300">|</span>
            <span className="font-semibold text-zinc-600">{code}</span>
          </div>

          <span className="inline-flex items-center gap-1.5 text-[11px] text-zinc-400">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            © {new Date().getFullYear()} {storeName}
          </span>
        </div>

        {/* Right: Official Payment Brand Logos */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-[11px] font-medium text-zinc-400">Aceptamos</span>

          {/* Mercado Pago (Simple Icons) */}
          <div
            title="Mercado Pago"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200/90 bg-white px-2.5 shadow-2xs"
          >
            <SiMercadopago className="h-4 w-4 shrink-0 text-[#009EE3]" aria-hidden="true" />
            <span className="text-[11px] font-bold tracking-tight text-[#003087]">
              Mercado Pago
            </span>
          </div>

          {/* WhatsApp (Simple Icons) */}
          <div
            title="Pedidos por WhatsApp"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200/90 bg-white px-2.5 shadow-2xs"
          >
            <SiWhatsapp className="h-4 w-4 shrink-0 text-[#25D366]" aria-hidden="true" />
            <span className="text-[11px] font-bold tracking-tight text-zinc-800">WhatsApp</span>
          </div>

          {/* Visa (Official Card Icon) */}
          <div
            title="Visa"
            className="inline-flex h-8 items-center justify-center overflow-hidden rounded-lg border border-zinc-200/90 bg-white px-1.5 shadow-2xs"
          >
            <PaymentIcon type="Visa" format="flatRounded" width={38} />
          </div>

          {/* Mastercard (Official Card Icon) */}
          <div
            title="Mastercard"
            className="inline-flex h-8 items-center justify-center overflow-hidden rounded-lg border border-zinc-200/90 bg-white px-1.5 shadow-2xs"
          >
            <PaymentIcon type="Mastercard" format="flatRounded" width={38} />
          </div>
        </div>
      </div>
    </div>
  );
}
