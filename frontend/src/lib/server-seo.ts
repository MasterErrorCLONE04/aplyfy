import type { Metadata } from "next";
import { formatPrice, type LandingPageDetail } from "@/lib/api";

export async function buildProductMetadata(
  storeSlug: string,
  productSlug: string
): Promise<Metadata> {
  const backendOrigin = (
    process.env.INTERNAL_API_URL ||
    process.env.NEXT_PUBLIC_API_ORIGIN ||
    "http://127.0.0.1:8000"
  ).replace(/\/$/, "");

  try {
    const res = await fetch(
      `${backendOrigin}/api/v1/public/tienda/${storeSlug}/${productSlug}?preview=true`,
      { cache: "no-store" }
    );
    if (!res.ok) {
      return {
        title: "Producto · Aplyfy",
        description: "Tienda oficial impulsada por Aplyfy.",
      };
    }

    const page = (await res.json()) as LandingPageDetail;
    const priceLabel = formatPrice(page.product.sale_price, page.product.currency);
    const title = page.meta_title || `${page.title} · ${page.store.name}`;
    const baseDesc =
      page.meta_description ||
      page.subtitle ||
      `Disponible en ${page.store.name} con atención directa por WhatsApp y Mercado Pago.`;
    const description = `${priceLabel} — ${baseDesc}`.slice(0, 220);

    const gallerySec = page.sections?.find((s) => s.section_type === "gallery");
    const firstImg =
      (gallerySec?.content?.images?.[0] as string | undefined) ||
      page.product.assets?.[0]?.url;

    const images = firstImg ? [{ url: firstImg, alt: page.title }] : [];

    return {
      title,
      description,
      openGraph: {
        title,
        description,
        type: "website",
        images,
      },
      twitter: {
        card: firstImg ? "summary_large_image" : "summary",
        title,
        description,
        images: firstImg ? [firstImg] : [],
      },
    };
  } catch {
    return {
      title: "Tienda · Aplyfy",
      description: "Descubre nuestros productos con atención directa.",
    };
  }
}
