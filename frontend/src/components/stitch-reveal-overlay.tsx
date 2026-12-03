"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { AplyfyLogo } from "@/components/aplyfy-logo";

interface StitchRevealOverlayProps {
  /** True once the real page / iframe is mounted and animating its own real components */
  readyToReveal: boolean;
  /** Current backend step label shown while waiting for backend */
  waitingLabel: string;
  storeName?: string;
  onVisualProgress?: (pct: number) => void;
  onRevealComplete?: () => void;
}

const LOADING_STEPS = [
  { id: "extract", label: "Extrayendo fotos HD y ficha del producto", min: 0, doneAt: 14 },
  { id: "copy", label: "Redactando titulares, beneficios y FAQs", min: 14, doneAt: 35 },
  { id: "palette", label: "Detectando paleta de colores real", min: 35, doneAt: 65 },
  { id: "checkout", label: "Configurando WhatsApp y Mercado Pago", min: 65, doneAt: 95 },
];

export function StitchRevealOverlay({
  readyToReveal,
  waitingLabel,
  storeName = "Tu Tienda",
  onVisualProgress,
  onRevealComplete,
}: StitchRevealOverlayProps) {
  const [pct, setPct] = useState(0);
  const doneRef = useRef(false);
  const onProgressRef = useRef(onVisualProgress);
  const onCompleteRef = useRef(onRevealComplete);

  useEffect(() => {
    onProgressRef.current = onVisualProgress;
  }, [onVisualProgress]);

  useEffect(() => {
    onCompleteRef.current = onRevealComplete;
  }, [onRevealComplete]);

  useEffect(() => {
    const timer = setInterval(() => {
      setPct((cur) => {
        if (!readyToReveal) {
          if (cur >= 32) return cur;
          return Math.min(32, Number((cur + 1.0).toFixed(1)));
        }
        if (cur >= 100) return 100;
        return Math.min(100, Number((cur + 2.2).toFixed(1)));
      });
    }, 85);
    return () => clearInterval(timer);
  }, [readyToReveal]);

  useEffect(() => {
    onProgressRef.current?.(Math.round(pct));
  }, [pct]);

  useEffect(() => {
    if (pct >= 100 && readyToReveal && !doneRef.current) {
      doneRef.current = true;
      const t = setTimeout(() => {
        onCompleteRef.current?.();
      }, 260);
      return () => clearTimeout(t);
    }
  }, [pct, readyToReveal]);

  const roundedPct = Math.round(pct);

  // PHASE 1: Architectural Loading Card matching the exact aesthetic of the "Página lista" modal
  if (!readyToReveal) {
    return (
      <div className="absolute inset-0 z-20 flex items-center justify-center overflow-hidden rounded-2xl bg-[#FAF9F7] bg-[radial-gradient(#e4e4e2_1px,transparent_1px)] [background-size:20px_20px] p-4">
        <div className="animate-aplyfy-slide w-full max-w-[440px] overflow-hidden rounded-3xl border border-zinc-200/90 bg-white shadow-[0_32px_90px_-24px_rgba(0,0,0,0.16)]">
          {/* Top Brand Header Bar */}
          <div className="flex items-center justify-between border-b border-zinc-100 bg-[#FAF9F7] px-5 py-3.5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-800">
              <AplyfyLogo className="h-3.5 w-auto text-zinc-950" />
              <span className="h-3 w-px bg-zinc-300" />
              <span className="inline-flex items-center gap-1.5 text-zinc-700">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                </span>
                Construyendo tienda
              </span>
            </div>
            <span className="text-xs font-bold text-zinc-900 tabular-nums">
              {roundedPct}%
            </span>
          </div>

          <div className="p-6">
            {/* Matching Product Preview Placeholder Row */}
            <div className="flex items-center gap-3.5 rounded-2xl border border-zinc-200/80 bg-zinc-50/70 p-3">
              <div className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-zinc-200/80 bg-white">
                <div className="animate-aplyfy-shimmer pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-zinc-200/60 to-transparent" />
                <AplyfyLogo className="h-4 w-auto text-zinc-400" />
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <div className="relative h-3.5 w-4/5 overflow-hidden rounded-full bg-zinc-200/90">
                  <div className="animate-aplyfy-shimmer absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/70 to-transparent" />
                </div>
                <div className="flex items-center gap-2 text-xs text-zinc-400">
                  <div className="h-3 w-16 rounded-full bg-zinc-200/70" />
                  <span>·</span>
                  <span className="truncate font-medium text-zinc-500">{storeName}</span>
                </div>
                <div className="flex items-center gap-1">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <span
                      key={i}
                      className="h-3 w-3 animate-pulse rounded-full bg-zinc-200"
                      style={{ animationDelay: `${i * 120}ms` }}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Title & Live Status */}
            <div className="mt-5">
              <h3 className="text-lg font-bold tracking-tight text-zinc-950">
                Diseñando tu página con IA
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-zinc-500">
                {waitingLabel}...
              </p>
            </div>

            {/* Smooth Progress Bar */}
            <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
              <div
                className="h-full rounded-full bg-zinc-950 transition-all duration-300"
                style={{ width: `${Math.max(8, roundedPct)}%` }}
              />
            </div>

            {/* Clean Step Checklist */}
            <div className="mt-5 space-y-2.5 border-t border-zinc-100 pt-4">
              {LOADING_STEPS.map((step) => {
                const isDone = roundedPct >= step.doneAt;
                const isActive = !isDone && roundedPct >= step.min;
                return (
                  <div key={step.id} className="flex items-center gap-2.5 text-xs">
                    <div className="flex h-4 w-4 shrink-0 items-center justify-center">
                      {isDone ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : isActive ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-950" />
                      ) : (
                        <span className="h-1.5 w-1.5 rounded-full bg-zinc-200" />
                      )}
                    </div>
                    <span
                      className={
                        isDone
                          ? "font-medium text-zinc-500"
                          : isActive
                            ? "font-semibold text-zinc-950"
                            : "text-zinc-400"
                      }
                    >
                      {step.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // PHASE 2: Real iframe is visible & assembling its own real DOM components (NO cursor!)
  return (
    <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden rounded-2xl">
      <div className="absolute right-4 bottom-4 z-30 inline-flex items-center gap-2 rounded-full border border-zinc-200/90 bg-white/95 px-3.5 py-1.5 text-xs font-semibold text-zinc-800 shadow-lg backdrop-blur">
        <AplyfyLogo className="h-3 w-auto text-zinc-950" />
        <span>Finalizando vista previa</span>
        <span className="tabular-nums text-zinc-400">{roundedPct}%</span>
      </div>
    </div>
  );
}
