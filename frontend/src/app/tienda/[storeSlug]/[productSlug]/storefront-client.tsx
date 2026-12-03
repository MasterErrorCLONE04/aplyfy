"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { PublicPageShell } from "@/components/public-page-shell";
import { StorefrontRenderer } from "@/components/storefront-renderer";

function StorefrontInner({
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
      {(page, onSelectCheckout) => (
        <StorefrontRenderer
          page={page}
          previewMode={isPreview}
          onSelectCheckout={onSelectCheckout}
        />
      )}
    </PublicPageShell>
  );
}

export function StorefrontClient({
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
      <StorefrontInner storeSlug={storeSlug} productSlug={productSlug} />
    </Suspense>
  );
}
