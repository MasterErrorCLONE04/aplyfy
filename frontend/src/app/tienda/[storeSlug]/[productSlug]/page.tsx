import type { Metadata } from "next";
import { buildProductMetadata } from "@/lib/server-seo";
import { StorefrontClient } from "./storefront-client";

interface PageProps {
  params: Promise<{ storeSlug: string; productSlug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { storeSlug, productSlug } = await params;
  return buildProductMetadata(storeSlug, productSlug);
}

export default async function PublicProductStorefrontPage({ params }: PageProps) {
  const { storeSlug, productSlug } = await params;
  return <StorefrontClient storeSlug={storeSlug} productSlug={productSlug} />;
}
