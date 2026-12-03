"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { PublicPageShell } from "@/components/public-page-shell";
import { ProductLandingRenderer } from "@/components/product-landing-renderer";

function LandingInner({
  storeSlug,
  productSlug,
}: {
  storeSlug: string;
  productSlug: string;
}) {
  const searchParams = useSearchParams();
  const isPreview = searchParams.get("preview") === "1";

  return (
    <PublicPageShell
      storeSlug={storeSlug}
      productSlug={productSlug}
      isPreview={isPreview}
    >
      {(page) => <ProductLandingRenderer page={page} previewMode={isPreview} />}
    </PublicPageShell>
  );
}

export function LandingClient({
  storeSlug,
  productSlug,
}: {
  storeSlug: string;
  productSlug: string;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-white">
          <Loader2 className="h-6 w-6 animate-spin text-zinc-900" />
        </div>
      }
    >
      <LandingInner storeSlug={storeSlug} productSlug={productSlug} />
    </Suspense>
  );
}
