"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { AplyfyLogo } from "@/components/aplyfy-logo";

interface AuthBrandPanelProps {
  mode: "login" | "register";
}

const HEADLINES = [
  "Diseña, publica y gestiona tus tiendas desde un solo lugar.",
  "Lanza tu tienda profesional con IA en segundos.",
  "Vende más por WhatsApp y Mercado Pago.",
];

const SUBTITLES = [
  "Control total sobre precios, bloques editoriales, métricas de conversión y pedidos en tiempo real.",
  "Extrae fotos HD, detecta tu paleta de colores real y activa tu checkout sin código ni plantillas genéricas.",
  "Pensado para dropshippers validando productos rápido y marcas con catálogo propio en Latinoamérica.",
];

export function AuthBrandPanel({ mode }: AuthBrandPanelProps) {
  const [headlineIdx, setHeadlineIdx] = useState(0);
  const [subtitleIdx, setSubtitleIdx] = useState(0);
  const [typedSubtitle, setTypedSubtitle] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    const hTimer = setInterval(
      () => setHeadlineIdx((i) => (i + 1) % HEADLINES.length),
      3800
    );
    return () => clearInterval(hTimer);
  }, []);

  useEffect(() => {
    const full = SUBTITLES[subtitleIdx];
    const speed = isDeleting ? 14 : 26;

    if (!isDeleting && typedSubtitle.length === full.length) {
      const pause = setTimeout(() => setIsDeleting(true), 2200);
      return () => clearTimeout(pause);
    }

    const timer = setTimeout(() => {
      if (!isDeleting) {
        setTypedSubtitle(full.slice(0, typedSubtitle.length + 1));
      } else if (typedSubtitle.length > 0) {
        setTypedSubtitle(full.slice(0, typedSubtitle.length - 1));
      } else {
        setIsDeleting(false);
        setSubtitleIdx((i) => (i + 1) % SUBTITLES.length);
      }
    }, speed);

    return () => clearTimeout(timer);
  }, [typedSubtitle, isDeleting, subtitleIdx]);

  return (
    <div className="relative hidden flex-col justify-between overflow-hidden bg-zinc-950 bg-[radial-gradient(#27272a_1px,transparent_1px)] [background-size:20px_20px] p-12 text-white lg:flex lg:col-span-5">
      {/* Subtle breathing ambient glow */}
      <div className="animate-aplyfy-glow pointer-events-none absolute top-1/3 -left-24 h-80 w-80 rounded-full bg-white/[0.06] blur-3xl" />

      <Link href="/" className="relative z-10 inline-flex items-center gap-2.5">
        <AplyfyLogo className="h-5 w-auto text-white" />
        <span className="text-base font-bold tracking-tight">Aplyfy</span>
      </Link>

      <div className="relative z-10 space-y-5">
        <div className="min-h-[6.5rem]">
          <h2
            key={headlineIdx}
            className="animate-aplyfy-slide text-3xl font-bold leading-tight tracking-tight"
          >
            {HEADLINES[headlineIdx]}
          </h2>
        </div>

        <div className="min-h-[3.5rem]">
          <p className="text-sm leading-relaxed text-zinc-400">
            <span>{typedSubtitle}</span>
            <span className="animate-aplyfy-caret ml-0.5 inline-block h-3.5 w-[1.5px] translate-y-0.5 bg-zinc-300 align-baseline" />
          </p>
        </div>

        {mode === "register" && (
          <ul className="space-y-2.5 pt-2 text-xs text-zinc-300">
            {[
              "URL pública dedicada (/tienda/tu-marca/producto)",
              "6 agentes IA para diseño, paleta y copy comercial",
              "Pedidos directos por WhatsApp y Mercado Pago",
            ].map((item) => (
              <li key={item} className="flex items-center gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-zinc-800 text-emerald-400">
                  <Check className="h-3 w-3" />
                </span>
                {item}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="relative z-10 border-t border-zinc-800/80 pt-6 text-xs text-zinc-500">
        Aplyfy · Tiendas Profesionales
      </div>
    </div>
  );
}
