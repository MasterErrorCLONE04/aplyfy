export interface User {
  id: string;
  email: string;
  full_name: string;
  phone?: string | null;
  plan: string;
  created_at: string;
}

export interface Store {
  id: string;
  owner_id: string;
  name: string;
  slug: string;
  description?: string | null;
  logo_url?: string | null;
  whatsapp_number?: string | null;
  currency: string;
  mercadopago_default_link?: string | null;
  theme_color: string;
  is_active: boolean;
  mp_connected?: boolean;
  mp_user_id?: string | null;
  mp_connected_email?: string | null;
  created_at: string;
}

export interface AgentStepLog {
  agent: string;
  label: string;
  status: string;
  progress: number;
  summary: string;
  provider: string;
  timestamp: string;
}

export interface AgentJob {
  id: string;
  store_id: string;
  product_id?: string | null;
  landing_page_id?: string | null;
  source_url: string;
  marketplace: string;
  status: "queued" | "running" | "completed" | "failed" | "needs_manual_input";
  current_agent?: string | null;
  progress: number;
  steps_log: AgentStepLog[];
  error_message?: string | null;
  created_at: string;
  completed_at?: string | null;
}

export interface PageSection {
  id?: string;
  section_type:
    | "hero"
    | "gallery"
    | "problem_solution"
    | "benefits"
    | "specifications"
    | "reviews"
    | "faq"
    | "cta_pricing"
    | string;
  position: number;
  is_visible: boolean;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  content: Record<string, any>;
}

export interface ProductAsset {
  id: string;
  url: string;
  alt_text?: string | null;
  position: number;
}

export interface ProductReview {
  id: string;
  author_name: string;
  rating: number;
  comment: string;
  source_type: string;
  is_permitted: boolean;
}

export interface ProductDetail {
  id: string;
  store_id: string;
  title: string;
  slug: string;
  reference_price?: number | null;
  sale_price: number;
  compare_at_price?: number | null;
  currency: string;
  category?: string | null;
  brand?: string | null;
  variants_json: string[];
  specs_json: Array<{ label: string; value: string }>;
  raw_description?: string | null;
  rating?: number | null;
  review_count: number;
  shipping_info?: string | null;
  assets: ProductAsset[];
  reviews: ProductReview[];
}

export interface LandingPageDetail {
  id: string;
  store_id: string;
  product_id: string;
  slug: string;
  title: string;
  subtitle?: string | null;
  meta_title?: string | null;
  meta_description?: string | null;
  status: "draft" | "published";
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  theme_config: Record<string, any>;
  whatsapp_override?: string | null;
  mercadopago_payment_link?: string | null;
  published_at?: string | null;
  created_at: string;
  updated_at: string;
  store: Store;
  product: ProductDetail;
  sections: PageSection[];
}

export interface LandingPageListItem {
  id: string;
  store_id: string;
  store_slug: string;
  store_name: string;
  product_id: string;
  slug: string;
  title: string;
  status: "draft" | "published";
  sale_price: number;
  currency: string;
  thumbnail_url?: string | null;
  views_count: number;
  orders_count: number;
  updated_at: string;
}

export interface OrderItem {
  id: string;
  order_number: string;
  store_id: string;
  landing_page_id?: string | null;
  product_id?: string | null;
  buyer_name: string;
  buyer_phone: string;
  buyer_email?: string | null;
  shipping_address?: string | null;
  shipping_city?: string | null;
  shipping_notes?: string | null;
  variant_selected?: string | null;
  quantity: number;
  unit_price: number;
  total_amount: number;
  currency: string;
  checkout_channel: "whatsapp" | "mercadopago" | "direct";
  status: "pending" | "contacted" | "paid" | "fulfilled" | "cancelled";
  payment_reference?: string | null;
  created_at: string;
}

export interface DashboardMetrics {
  total_stores: number;
  total_pages: number;
  published_pages: number;
  total_views: number;
  whatsapp_clicks: number;
  mercadopago_clicks: number;
  total_orders: number;
  total_revenue: number;
  conversion_rate: number;
}

const TOKEN_KEY = "aplyfy_token";

export function formatPrice(amount: number, currency = "USD"): string {
  const zeroDecimalCurrencies = new Set(["COP", "CLP", "ARS"]);
  const curr = (currency || "USD").toUpperCase();
  const isZero = zeroDecimalCurrencies.has(curr);
  try {
    const formatted = new Intl.NumberFormat("es-CO", {
      minimumFractionDigits: isZero ? 0 : 2,
      maximumFractionDigits: isZero ? 0 : 2,
    }).format(amount || 0);
    return `$${formatted} ${curr}`;
  } catch {
    return `$${(amount || 0).toFixed(isZero ? 0 : 2)} ${curr}`;
  }
}

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (typeof window === "undefined") return;
  if (token) {
    window.localStorage.setItem(TOKEN_KEY, token);
  } else {
    window.localStorage.removeItem(TOKEN_KEY);
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  withAuth = true
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  if (withAuth) {
    const token = getStoredToken();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  }

  const res = await fetch(`/api/v1${path}`, {
    ...options,
    headers,
  });

  if (res.status === 204) {
    return undefined as T;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      typeof data?.detail === "string"
        ? data.detail
        : Array.isArray(data?.detail)
        ? data.detail[0]?.msg || "Datos inválidos"
        : "Error en la solicitud al servidor";
    throw new Error(message);
  }
  return data as T;
}
