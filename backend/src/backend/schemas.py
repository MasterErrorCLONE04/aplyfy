from datetime import datetime
from typing import Any
from pydantic import BaseModel, ConfigDict, EmailStr, Field


# --- Auth & Users ---
class UserRegister(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6, max_length=72)
    full_name: str = Field(min_length=2, max_length=160)
    phone: str | None = None
    store_name: str | None = None


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    email: str
    full_name: str
    phone: str | None = None
    plan: str
    created_at: datetime


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# --- Stores ---
class StoreCreate(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    slug: str | None = None
    description: str | None = None
    whatsapp_number: str | None = None
    currency: str = "USD"
    mercadopago_default_link: str | None = None
    theme_color: str = "#4f46e5"


class StoreUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    logo_url: str | None = None
    whatsapp_number: str | None = None
    currency: str | None = None
    mercadopago_default_link: str | None = None
    theme_color: str | None = None


class StoreOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    owner_id: str
    name: str
    slug: str
    description: str | None = None
    logo_url: str | None = None
    whatsapp_number: str | None = None
    currency: str
    mercadopago_default_link: str | None = None
    theme_color: str
    is_active: bool
    mp_connected: bool = False
    mp_user_id: str | None = None
    mp_connected_email: str | None = None
    created_at: datetime


# --- Import & Agent Jobs ---
class ManualFallbackData(BaseModel):
    title: str
    description: str | None = None
    reference_price: float | None = None
    sale_price: float | None = None
    currency: str = "USD"
    image_urls: list[str] = Field(default_factory=list)
    variants: list[str] = Field(default_factory=list)
    specs: list[dict[str, str]] = Field(default_factory=list)


class ImportUrlRequest(BaseModel):
    store_id: str
    source_url: str
    target_sale_price: float | None = None
    tone: str = "persuasivo_moderno"  # persuasivo_moderno | premium_minimalista | oferta_directa
    layout_variant: str = "auto"  # auto | editorial | boutique | showcase
    manual_fallback: ManualFallbackData | None = None


class BatchImportRequest(BaseModel):
    store_id: str
    source_urls: list[str] = Field(min_length=1, max_length=15)
    tone: str = "premium_minimalista"
    layout_variant: str = "auto"
    margin_percent: float = Field(default=45.0, ge=0.0, le=300.0)


class CollectionImportRequest(BaseModel):
    store_id: str
    source_urls: list[str] = Field(min_length=1, max_length=15)
    collection_title: str | None = None
    tone: str = "premium_minimalista"
    layout_variant: str = "auto"
    margin_percent: float = Field(default=45.0, ge=0.0, le=300.0)


class AgentJobOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    store_id: str
    product_id: str | None = None
    landing_page_id: str | None = None
    source_url: str
    marketplace: str
    status: str
    current_agent: str | None = None
    progress: int
    steps_log: list[dict[str, Any]]
    error_message: str | None = None
    created_at: datetime
    completed_at: datetime | None = None


# --- Products & Pages ---
class PageSectionUpdate(BaseModel):
    id: str | None = None
    section_type: str
    position: int
    is_visible: bool = True
    content: dict[str, Any]


class PageSectionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    section_type: str
    position: int
    is_visible: bool
    content: dict[str, Any]


class AssetOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    url: str
    alt_text: str | None = None
    position: int


class ProductReviewOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    author_name: str
    rating: float
    comment: str
    source_type: str
    is_permitted: bool


class ProductOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    store_id: str
    title: str
    slug: str
    reference_price: float | None = None
    sale_price: float
    compare_at_price: float | None = None
    currency: str
    category: str | None = None
    brand: str | None = None
    variants_json: list[Any]
    specs_json: list[Any]
    raw_description: str | None = None
    rating: float | None = None
    review_count: int
    shipping_info: str | None = None
    assets: list[AssetOut] = Field(default_factory=list)
    reviews: list[ProductReviewOut] = Field(default_factory=list)


class LandingPageUpdate(BaseModel):
    title: str | None = None
    subtitle: str | None = None
    slug: str | None = None
    meta_title: str | None = None
    meta_description: str | None = None
    status: str | None = None  # draft | published
    sale_price: float | None = None
    compare_at_price: float | None = None
    currency: str | None = None
    shipping_info: str | None = None
    variants_json: list[Any] | None = None
    image_urls: list[str] | None = None
    theme_config: dict[str, Any] | None = None
    whatsapp_override: str | None = None
    mercadopago_payment_link: str | None = None
    sections: list[PageSectionUpdate] | None = None


class LandingPageDetailOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    store_id: str
    product_id: str
    slug: str
    title: str
    subtitle: str | None = None
    meta_title: str | None = None
    meta_description: str | None = None
    status: str
    theme_config: dict[str, Any]
    whatsapp_override: str | None = None
    mercadopago_payment_link: str | None = None
    published_at: datetime | None = None
    created_at: datetime
    updated_at: datetime
    store: StoreOut
    product: ProductOut
    sections: list[PageSectionOut]


class LandingPageListItem(BaseModel):
    id: str
    store_id: str
    store_slug: str
    store_name: str
    product_id: str
    slug: str
    title: str
    status: str
    sale_price: float
    currency: str
    thumbnail_url: str | None = None
    views_count: int = 0
    orders_count: int = 0
    updated_at: datetime


# --- Orders & Checkout ---
class OrderCreatePublic(BaseModel):
    buyer_name: str = Field(min_length=2, max_length=160)
    buyer_phone: str = Field(min_length=6, max_length=50)
    buyer_email: str | None = None
    shipping_address: str | None = None
    shipping_city: str | None = None
    shipping_notes: str | None = None
    variant_selected: str | None = None
    quantity: int = Field(default=1, ge=1, le=50)
    checkout_channel: str = "whatsapp"  # whatsapp | mercadopago | direct
    apply_bundle_discount: bool = False


class PublicOrderTrackOut(BaseModel):
    order_number: str
    status: str
    store_name: str
    store_slug: str
    store_whatsapp: str | None = None
    product_title: str
    product_slug: str | None = None
    product_image: str | None = None
    variant_selected: str | None = None
    quantity: int
    total_amount: float
    currency: str
    checkout_channel: str
    payment_reference: str | None = None
    created_at: datetime
    updated_at: datetime


class OrderStatusUpdate(BaseModel):
    status: str  # pending | contacted | paid | fulfilled | cancelled
    payment_reference: str | None = None


class OrderOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    order_number: str
    store_id: str
    landing_page_id: str | None = None
    product_id: str | None = None
    buyer_name: str
    buyer_phone: str
    buyer_email: str | None = None
    shipping_address: str | None = None
    shipping_city: str | None = None
    shipping_notes: str | None = None
    variant_selected: str | None = None
    quantity: int
    unit_price: float
    total_amount: float
    currency: str
    checkout_channel: str
    status: str
    payment_reference: str | None = None
    created_at: datetime


class PublicCheckoutResponse(BaseModel):
    order: OrderOut
    whatsapp_url: str | None = None
    mercadopago_url: str | None = None


# --- Integrations & Analytics ---
class IntegrationUpsert(BaseModel):
    provider: str  # mercadopago | whatsapp
    connection_mode: str = "payment_link"
    public_config: dict[str, Any] = Field(default_factory=dict)


class AnalyticsEventCreate(BaseModel):
    event_type: str  # page_view | cta_whatsapp_click | cta_mercadopago_click
    referrer: str | None = None


class DashboardMetricsOut(BaseModel):
    total_stores: int
    total_pages: int
    published_pages: int
    total_views: int
    whatsapp_clicks: int
    mercadopago_clicks: int
    total_orders: int
    total_revenue: float
    conversion_rate: float
