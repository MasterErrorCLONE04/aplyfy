"""
AI Photo Studio service for Aplyfy.
Transforms raw marketplace / phone product photos into flagship studio visuals:
  - hero_studio: Pure #FFFFFF studio background, soft lighting, zero text/watermarks.
  - editorial_lifestyle: Wide 16:9 aspirational editorial campaign photo.
  - macro_detail: Clean #F5F5F7 close-up craftsmanship & material highlight.

Provider cascade:
  1. Native Google Gemini Image (GEMINI_API_KEY via google-genai)
  2. OpenRouter Image Editing (OPENROUTER_API_KEY via google/gemini-2.5-flash-image)
  3. Local Pillow Studio Cleanup fallback (white canvas normalization + smart edge feather + crisp sharpening)
"""

from __future__ import annotations

import asyncio
import base64
import io
import logging
import re
import uuid
from pathlib import Path
from typing import Any

import httpx
from PIL import Image, ImageChops, ImageEnhance, ImageFilter, ImageOps

from backend.config import get_settings

logger = logging.getLogger(__name__)

VALID_STUDIO_MODES = ("hero_studio", "editorial_lifestyle", "macro_detail")


def _build_studio_prompt(mode: str, product_title: str, archetype: str = "flagship_tech") -> str:
    clean_title = (product_title or "the product").strip()[:120]
    if mode == "editorial_lifestyle":
        return (
            f"Create an ultra-clean, magazine-grade 16:9 editorial lifestyle campaign photograph featuring "
            f"this exact product ({clean_title}) from the reference image. "
            "Preserve the exact product design, proportions, color, and details faithfully. "
            "Place it naturally in an aspirational, modern minimalist setting with warm soft daylight, "
            "gentle depth of field, and refined composition like an official Apple or OPPO launch campaign. "
            "STRICT: zero text, zero logos added, zero watermarks, zero price tags, zero borders."
        )
    if mode == "macro_detail":
        return (
            f"Create a dramatic commercial studio close-up detail shot of this exact product ({clean_title}) "
            "from the reference image, highlighting its build quality, materials, contours, and surface finish. "
            "Place it on a clean soft light-gray (#F5F5F7) studio backdrop with crisp directional rim lighting. "
            "Preserve the exact product identity faithfully. "
            "STRICT: zero text, zero watermarks, zero badges, zero collage overlays."
        )
    # Default: hero_studio
    bg_desc = (
        "a dramatic dark matte obsidian (#0B0C0F) showroom studio with subtle floor reflection"
        if archetype == "showroom_ticket"
        else "a pure seamless #FFFFFF solid studio white background with soft diffused lighting and a subtle realistic contact shadow"
    )
    return (
        f"Retouch and re-photograph this exact product ({clean_title}) from the reference image as an official "
        f"flagship product launch hero image (Apple / OPPO standard). "
        f"Preserve the exact product shape, color, finish, and details 100% faithfully. "
        f"Isolate the product cleanly on {bg_desc}. "
        "Remove any distracting background, Chinese text, promotional stickers, frames, or watermarks completely. "
        "Make the product large, centered, ultra-sharp, and clean. "
        "STRICT: zero text, zero watermarks, zero badges, zero borders."
    )


async def _load_source_image_bytes(source_url: str) -> tuple[bytes, str] | None:
    """Loads bytes and mime type from either a local /api/v1/uploads/... path or external HTTP URL."""
    settings = get_settings()
    url = (source_url or "").strip()
    if not url:
        return None

    # Local stored upload
    if "/uploads/" in url and (url.startswith("/") or "localhost" in url or "127.0.0.1" in url):
        fname = Path(url.split("?")[0]).name
        local_path = Path(settings.STORAGE_DIR) / "uploads" / fname
        if local_path.is_file():
            raw = local_path.read_bytes()
            ext = local_path.suffix.lower()
            mime = "image/png" if ext == ".png" else "image/webp" if ext == ".webp" else "image/jpeg"
            return raw, mime

    if url.startswith("http://") or url.startswith("https://"):
        try:
            async with httpx.AsyncClient(
                timeout=15.0,
                follow_redirects=True,
                headers={"User-Agent": "Mozilla/5.0 (compatible; AplyfyStudio/1.0)"},
            ) as client:
                resp = await client.get(url)
                if resp.status_code == 200 and resp.content:
                    ctype = resp.headers.get("content-type", "image/jpeg").split(";")[0].strip()
                    if not ctype.startswith("image/"):
                        ctype = "image/jpeg"
                    return resp.content, ctype
        except Exception as exc:
            logger.warning("Failed downloading source image %s: %s", url[:80], exc)
    return None


def _normalize_for_api(raw_bytes: bytes, max_side: int = 1024) -> tuple[bytes, str]:
    """Converts input image to clean RGB JPEG <= 1024px for fast, reliable multimodal API upload."""
    with Image.open(io.BytesIO(raw_bytes)) as im:
        im = ImageOps.exif_transpose(im)
        if im.mode in ("RGBA", "LA", "P"):
            bg = Image.new("RGB", im.size, (255, 255, 255))
            if im.mode == "P":
                im = im.convert("RGBA")
            bg.paste(im, mask=im.split()[-1] if im.mode in ("RGBA", "LA") else None)
            im = bg
        else:
            im = im.convert("RGB")
        im.thumbnail((max_side, max_side), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        im.save(buf, format="JPEG", quality=92)
        return buf.getvalue(), "image/jpeg"


def _save_generated_png(img_bytes: bytes, prefix: str = "studio") -> str:
    """Saves generated image bytes into STORAGE_DIR/uploads/ and returns public /api/v1/uploads/... URL."""
    settings = get_settings()
    uploads_dir = Path(settings.STORAGE_DIR) / "uploads"
    uploads_dir.mkdir(parents=True, exist_ok=True)
    filename = f"{prefix}_{uuid.uuid4().hex[:12]}.png"
    target = uploads_dir / filename

    # Re-encode cleanly via Pillow to guarantee valid PNG
    with Image.open(io.BytesIO(img_bytes)) as im:
        im = ImageOps.exif_transpose(im)
        im.save(target, format="PNG", optimize=True)

    return f"{settings.API_V1_PREFIX}/uploads/{filename}"


async def _try_gemini_native(img_bytes: bytes, mime: str, prompt: str) -> bytes | None:
    """Tier 1: Native Google Gemini Image generation/editing via google-genai SDK."""
    settings = get_settings()
    if not settings.GEMINI_API_KEY:
        return None

    def _call() -> bytes | None:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=settings.GEMINI_API_KEY)
        pil_img = Image.open(io.BytesIO(img_bytes))
        response = client.models.generate_content(
            model=settings.GEMINI_IMAGE_MODEL or "gemini-2.5-flash-image",
            contents=[prompt, pil_img],
            config=types.GenerateContentConfig(
                response_modalities=["IMAGE", "TEXT"],
            ),
        )
        for cand in getattr(response, "candidates", []) or []:
            content = getattr(cand, "content", None)
            for part in getattr(content, "parts", []) or []:
                inline = getattr(part, "inline_data", None)
                if inline and getattr(inline, "data", None):
                    data = inline.data
                    if isinstance(data, str):
                        return base64.b64decode(data)
                    return bytes(data)
        return None

    try:
        return await asyncio.wait_for(asyncio.to_thread(_call), timeout=45.0)
    except Exception as exc:
        logger.warning("Gemini native image generation failed: %s", exc)
        return None


async def _try_openrouter_image(img_bytes: bytes, mime: str, prompt: str) -> bytes | None:
    """Tier 2: OpenRouter multimodal image generation (google/gemini-2.5-flash-image)."""
    settings = get_settings()
    if not settings.OPENROUTER_API_KEY:
        return None

    b64 = base64.b64encode(img_bytes).decode("ascii")
    data_uri = f"data:{mime};base64,{b64}"

    payload = {
        "model": settings.OPENROUTER_IMAGE_MODEL or "google/gemini-2.5-flash-image",
        "modalities": ["image", "text"],
        "messages": [
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": prompt},
                    {"type": "image_url", "image_url": {"url": data_uri}},
                ],
            }
        ],
    }

    try:
        async with httpx.AsyncClient(timeout=50.0) as client:
            resp = await client.post(
                f"{settings.OPENROUTER_API_URL.rstrip('/')}/chat/completions",
                headers={
                    "Authorization": f"Bearer {settings.OPENROUTER_API_KEY}",
                    "Content-Type": "application/json",
                    "HTTP-Referer": settings.PUBLIC_FRONTEND_URL,
                    "X-Title": "Aplyfy Photo Studio",
                },
                json=payload,
            )
            if resp.status_code != 200:
                logger.warning(
                    "OpenRouter image model returned %s: %s",
                    resp.status_code,
                    resp.text[:220],
                )
                return None

            data = resp.json()
            choices = data.get("choices") or []
            if not choices:
                return None
            msg = choices[0].get("message") or {}

            # OpenRouter returns generated images in message.images[] or inside content parts
            images_field = msg.get("images") or []
            for item in images_field:
                img_url = (
                    item.get("image_url", {}).get("url")
                    if isinstance(item, dict)
                    else None
                )
                if img_url and img_url.startswith("data:image/"):
                    encoded = img_url.split(",", 1)[1]
                    return base64.b64decode(encoded)
                if img_url and img_url.startswith("http"):
                    r2 = await client.get(img_url)
                    if r2.status_code == 200:
                        return r2.content

            content = msg.get("content")
            if isinstance(content, list):
                for part in content:
                    if isinstance(part, dict):
                        img_url = part.get("image_url", {}).get("url") or part.get("url")
                        if img_url and img_url.startswith("data:image/"):
                            return base64.b64decode(img_url.split(",", 1)[1])
            elif isinstance(content, str):
                m = re.search(r"data:image/[a-zA-Z0-9+.-]+;base64,([A-Za-z0-9+/=]+)", content)
                if m:
                    return base64.b64decode(m.group(1))
    except Exception as exc:
        logger.warning("OpenRouter image generation failed: %s", exc)
    return None


def _local_studio_enhance(raw_bytes: bytes, mode: str) -> bytes:
    """
    Tier 3: Deterministic local Pillow studio retouch.
    Crops tight borders, normalizes light studio canvas, boosts clarity/sharpness and micro-contrast,
    and softens outer edges into pure #FFFFFF (or #F5F5F7 for macro).
    """
    with Image.open(io.BytesIO(raw_bytes)) as im:
        im = ImageOps.exif_transpose(im).convert("RGB")
        w, h = im.size

        # Gentle studio polish: clarity + contrast + saturation balance
        im = ImageEnhance.Contrast(im).enhance(1.08)
        im = ImageEnhance.Sharpness(im).enhance(1.22)
        im = ImageEnhance.Color(im).enhance(1.06)

        bg_color = (245, 245, 247) if mode == "macro_detail" else (255, 255, 255)

        if mode == "editorial_lifestyle":
            # Crop cleanly to crisp 16:9 widescreen framing
            target_ratio = 16 / 9
            cur_ratio = w / max(h, 1)
            if cur_ratio > target_ratio:
                new_w = int(h * target_ratio)
                left = (w - new_w) // 2
                im = im.crop((left, 0, left + new_w, h))
            else:
                new_h = int(w / target_ratio)
                top = (h - new_h) // 2
                im = im.crop((0, top, w, top + new_h))
            im = im.resize((1280, 720), Image.Resampling.LANCZOS)
        elif mode == "macro_detail":
            # Slight center zoom (18%) to highlight craftsmanship & details
            margin_x = int(w * 0.09)
            margin_y = int(h * 0.09)
            im = im.crop((margin_x, margin_y, w - margin_x, h - margin_y))
            im.thumbnail((1080, 1080), Image.Resampling.LANCZOS)
        else:
            # hero_studio: center on clean white 1200x1200 studio canvas with soft edge feathering
            im.thumbnail((1040, 1040), Image.Resampling.LANCZOS)
            nw, nh = im.size
            # Soft vignette alpha mask on outer 10% so non-white borders melt into pure white
            mask = Image.new("L", (nw, nh), 255)
            border = max(16, int(min(nw, nh) * 0.08))
            inner = Image.new("L", (max(1, nw - border * 2), max(1, nh - border * 2)), 255)
            mask_bg = Image.new("L", (nw, nh), 0)
            mask_bg.paste(inner, (border, border))
            mask = mask_bg.filter(ImageFilter.GaussianBlur(radius=border * 0.65))

            canvas = Image.new("RGB", (1200, 1200), bg_color)
            offset = ((1200 - nw) // 2, (1200 - nh) // 2)
            canvas.paste(im, offset, mask)
            im = canvas

        out = io.BytesIO()
        im.save(out, format="PNG", optimize=True)
        return out.getvalue()


async def generate_studio_photo(
    source_image_url: str,
    product_title: str,
    mode: str = "hero_studio",
    archetype: str = "flagship_tech",
    allow_local_fallback: bool = True,
) -> dict[str, Any] | None:
    """
    Generates a studio-grade product image and persists it to STORAGE_DIR/uploads/.
    Returns: {"url": "/api/v1/uploads/...", "provider": "gemini" | "openrouter" | "studio_local", "mode": mode}
    """
    resolved_mode = mode if mode in VALID_STUDIO_MODES else "hero_studio"
    loaded = await _load_source_image_bytes(source_image_url)
    if not loaded:
        return None

    raw_bytes, _ = loaded
    norm_bytes, norm_mime = _normalize_for_api(raw_bytes)
    prompt = _build_studio_prompt(resolved_mode, product_title, archetype)

    # Tier 1: Native Gemini
    gen_bytes = await _try_gemini_native(norm_bytes, norm_mime, prompt)
    provider = "gemini"

    # Tier 2: OpenRouter Image Editing
    if not gen_bytes:
        gen_bytes = await _try_openrouter_image(norm_bytes, norm_mime, prompt)
        provider = "openrouter"

    # Tier 3: Local Pillow Studio Cleanup
    if not gen_bytes:
        if not allow_local_fallback:
            return None
        gen_bytes = await asyncio.to_thread(_local_studio_enhance, raw_bytes, resolved_mode)
        provider = "studio_local"

    saved_url = _save_generated_png(gen_bytes, prefix=f"studio_{resolved_mode}")
    return {
        "url": saved_url,
        "provider": provider,
        "mode": resolved_mode,
    }
