"use client";

import React, { useEffect, useRef, useState } from "react";
import { ExternalLink, Monitor, RefreshCw, Smartphone } from "lucide-react";
import type { LandingPageDetail } from "@/lib/api";

interface DevicePreviewFrameProps {
  page: LandingPageDetail;
  previewFormat: "storefront" | "landing";
  deviceMode: "desktop" | "mobile";
  onDeviceModeChange: (mode: "desktop" | "mobile") => void;
  fullWidth?: boolean;
}

const DESKTOP_VIEWPORT_WIDTH = 1280;
const MOBILE_VIEWPORT_WIDTH = 390;
const MOBILE_VIEWPORT_HEIGHT = 760;

export function DevicePreviewFrame({
  page,
  previewFormat,
  deviceMode,
  onDeviceModeChange,
  fullWidth = false,
}: DevicePreviewFrameProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(720);
  const [reloadKey, setReloadKey] = useState<number>(0);

  const pathPrefix = previewFormat === "landing" ? "landing" : "tienda";
  const previewSrc = `/${pathPrefix}/${page.store.slug}/${page.slug}?preview=1`;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const initialWidth = el.getBoundingClientRect().width;
    if (initialWidth > 0) {
      setContainerWidth(initialWidth);
    }
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0) {
        setContainerWidth(rect.width);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const pushLivePageToIframe = () => {
    const win = iframeRef.current?.contentWindow;
    if (!win || typeof window === "undefined") return;
    try {
      win.postMessage(
        { type: "APLYFY_LIVE_PREVIEW", page },
        window.location.origin
      );
    } catch {
      // ignore cross-origin or unloading frame
    }
  };

  useEffect(() => {
    pushLivePageToIframe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  const isScaledDesktop = containerWidth < DESKTOP_VIEWPORT_WIDTH;
  const desktopScale = isScaledDesktop
    ? Math.max(0.35, containerWidth / DESKTOP_VIEWPORT_WIDTH)
    : 1;
  const desktopContainerHeight = fullWidth ? 820 : 660;
  const scaledIframeHeight = isScaledDesktop
    ? Math.round(desktopContainerHeight / desktopScale)
    : desktopContainerHeight;

  const mobileAvailableWidth = Math.max(300, containerWidth - 40);
  const mobileScale = Math.min(1, mobileAvailableWidth / (MOBILE_VIEWPORT_WIDTH + 24));

  return (
    <div className="overflow-hidden rounded-2xl border border-zinc-200/90 bg-white shadow-[0_16px_44px_-16px_rgba(0,0,0,0.09)]">
      {/* Unified Studio Preview Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 bg-zinc-50/90 px-4 py-2.5">
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-zinc-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-zinc-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-zinc-300" />
        </div>

        <div className="hidden max-w-[280px] truncate rounded-lg border border-zinc-200/80 bg-white px-3 py-1 font-mono text-[11px] text-zinc-500 sm:block">
          /{pathPrefix}/{page.store.slug}/{page.slug}
        </div>

        <div className="flex items-center gap-1.5">
          <div className="inline-flex items-center rounded-xl border border-zinc-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => onDeviceModeChange("desktop")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                deviceMode === "desktop"
                  ? "bg-zinc-950 text-white shadow-2xs"
                  : "text-zinc-500 hover:text-zinc-950"
              }`}
            >
              <Monitor className="h-3.5 w-3.5" />
              Escritorio
            </button>
            <button
              type="button"
              onClick={() => onDeviceModeChange("mobile")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                deviceMode === "mobile"
                  ? "bg-zinc-950 text-white shadow-2xs"
                  : "text-zinc-500 hover:text-zinc-950"
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" />
              Móvil
            </button>
          </div>

          <button
            type="button"
            title="Recargar vista previa"
            onClick={() => setReloadKey((k) => k + 1)}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-950 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>

          <a
            href={previewSrc}
            target="_blank"
            rel="noreferrer"
            title="Abrir en nueva pestaña"
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-950"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      {/* Viewport Stage */}
      <div
        ref={containerRef}
        className={`relative w-full overflow-hidden ${
          deviceMode === "mobile"
            ? "flex justify-center bg-[radial-gradient(circle_at_top,#f4f4f5,#e4e4e7_85%)] py-8"
            : "bg-zinc-100"
        }`}
      >
        {deviceMode === "desktop" ? (
          <div
            className="relative w-full overflow-hidden bg-white"
            style={{ height: `${desktopContainerHeight}px` }}
          >
            <iframe
              key={`desktop-${previewFormat}-${reloadKey}`}
              ref={iframeRef}
              src={previewSrc}
              title="Vista previa escritorio"
              onLoad={pushLivePageToIframe}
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
          </div>
        ) : (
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
              {/* Clean Flex Phone Screen: Status Bar ABOVE iframe, Home Bar BELOW iframe */}
              <div className="flex h-full w-full flex-col overflow-hidden rounded-[2.35rem] bg-white">
                {/* Dedicated Status Bar with Dynamic Island (never overlaps page navbar) */}
                <div className="flex h-11 shrink-0 items-center justify-between bg-white px-6 pt-1 select-none">
                  <span className="font-mono text-[11px] font-semibold text-zinc-900">9:41</span>
                  <div className="h-5 w-24 rounded-full bg-zinc-950" />
                  <div className="flex items-center gap-1.5">
                    <div className="flex items-end gap-[2px]">
                      <span className="h-1.5 w-[2px] rounded-full bg-zinc-900" />
                      <span className="h-2 w-[2px] rounded-full bg-zinc-900" />
                      <span className="h-2.5 w-[2px] rounded-full bg-zinc-900" />
                    </div>
                    <div className="h-2.5 w-5 rounded-[3px] border border-zinc-900 p-[1.5px]">
                      <div className="h-full w-full rounded-[1px] bg-zinc-900" />
                    </div>
                  </div>
                </div>

                {/* Real 390px Mobile Iframe */}
                <iframe
                  key={`mobile-${previewFormat}-${reloadKey}`}
                  ref={iframeRef}
                  src={previewSrc}
                  title="Vista previa móvil"
                  onLoad={pushLivePageToIframe}
                  className="min-h-0 flex-1 w-full border-0 bg-white"
                />

                {/* Dedicated Home Indicator Bar */}
                <div className="flex h-6 shrink-0 items-center justify-center bg-white">
                  <div className="h-1 w-28 rounded-full bg-zinc-950/25" />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
