import colorsys
from io import BytesIO
from typing import Any

import httpx
from PIL import Image


def _rgb_to_hex(r: int, g: int, b: int) -> str:
    return f"#{max(0, min(255, r)):02x}{max(0, min(255, g)):02x}{max(0, min(255, b)):02x}"


def _hsl_to_hex(h: float, s: float, l: float) -> str:
    r, g, b = colorsys.hls_to_rgb(h % 1.0, max(0.0, min(1.0, l)), max(0.0, min(1.0, s)))
    return _rgb_to_hex(int(round(r * 255)), int(round(g * 255)), int(round(b * 255)))


def _relative_luminance(r: int, g: int, b: int) -> float:
    def channel(c: int) -> float:
        v = c / 255.0
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4

    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)


def _extract_dominant_rgb_from_bytes(raw_bytes: bytes) -> list[tuple[int, int, int]]:
    img = Image.open(BytesIO(raw_bytes)).convert("RGB")
    img.thumbnail((96, 96))

    # Quantize to 12 dominant clusters
    quantized = img.quantize(colors=12, method=Image.Quantize.MEDIANCUT)
    palette = quantized.getpalette() or []
    counts = quantized.getcolors(maxcolors=256) or []
    counts.sort(key=lambda x: x[0], reverse=True)

    chromatic: list[tuple[float, tuple[int, int, int]]] = []
    neutrals: list[tuple[int, int, int]] = []

    for count, idx in counts:
        base = idx * 3
        if base + 2 >= len(palette):
            continue
        r, g, b = palette[base], palette[base + 1], palette[base + 2]
        h, l, s = colorsys.rgb_to_hls(r / 255.0, g / 255.0, b / 255.0)
        # Skip studio white backgrounds and pure black shadows
        if l > 0.92 or l < 0.07:
            continue
        if s >= 0.14:
            # Score balances pixel frequency with chromatic richness
            score = count * (0.4 + s * 1.4) * (1.0 - abs(l - 0.45))
            chromatic.append((score, (r, g, b)))
        else:
            neutrals.append((r, g, b))

    chromatic.sort(key=lambda x: x[0], reverse=True)
    ordered = [rgb for _, rgb in chromatic] + neutrals
    # Deduplicate visually close colors
    unique: list[tuple[int, int, int]] = []
    for rgb in ordered:
        if all(
            abs(rgb[0] - u[0]) + abs(rgb[1] - u[1]) + abs(rgb[2] - u[2]) > 48
            for u in unique
        ):
            unique.append(rgb)
        if len(unique) >= 6:
            break
    return unique


def build_theme_from_rgb(
    primary_rgb: tuple[int, int, int],
    secondary_rgb: tuple[int, int, int] | None = None,
    swatches: list[str] | None = None,
) -> dict[str, Any]:
    r, g, b = primary_rgb
    h, l, s = colorsys.rgb_to_hls(r / 255.0, g / 255.0, b / 255.0)

    # Create a refined, accessible dark brand primary (guarantees crisp contrast with white text)
    if s < 0.12:
        primary_hex = "#18181b"
        accent_hex = "#3f3f46"
        surface_hex = "#f4f4f5"
        surface_border = "#e4e4e7"
        badge_bg = "#f4f4f5"
        badge_text = "#27272a"
    else:
        primary_s = min(0.72, max(0.32, s * 0.92))
        primary_l = min(0.34, max(0.20, l * 0.65))
        primary_hex = _hsl_to_hex(h, primary_s, primary_l)

        if secondary_rgb:
            sh, sl, ss = colorsys.rgb_to_hls(
                secondary_rgb[0] / 255.0,
                secondary_rgb[1] / 255.0,
                secondary_rgb[2] / 255.0,
            )
            accent_hex = _hsl_to_hex(sh, min(0.75, max(0.35, ss)), min(0.45, max(0.30, sl)))
        else:
            accent_hex = _hsl_to_hex((h + 0.08) % 1.0, min(0.70, primary_s), 0.42)

        surface_hex = _hsl_to_hex(h, min(0.35, max(0.14, s * 0.45)), 0.965)
        surface_border = _hsl_to_hex(h, min(0.30, max(0.12, s * 0.4)), 0.89)
        badge_bg = _hsl_to_hex(h, min(0.42, max(0.18, s * 0.55)), 0.93)
        badge_text = _hsl_to_hex(h, min(0.72, max(0.35, s * 0.9)), 0.24)

    return {
        "primary": primary_hex,
        "primary_fg": "#ffffff",
        "accent": accent_hex,
        "surface": surface_hex,
        "surface_border": surface_border,
        "badge_bg": badge_bg,
        "badge_text": badge_text,
        "extracted_swatches": swatches or [primary_hex, accent_hex, surface_hex],
        "palette_source": "product_image",
    }


async def extract_palette_from_images(image_urls: list[str]) -> dict[str, Any]:
    """
    Downloads the first 1-2 product images, analyzes dominant non-background pixels,
    and returns a cohesive, accessible color palette tailored to the product.
    """
    candidates = [u for u in image_urls if u.startswith("http")][:2]
    all_rgbs: list[tuple[int, int, int]] = []

    if candidates:
        headers = {
            "User-Agent": (
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"
            )
        }
        async with httpx.AsyncClient(timeout=5.0, follow_redirects=True, headers=headers) as client:
            for url in candidates:
                try:
                    resp = await client.get(url)
                    if resp.status_code == 200 and resp.content:
                        rgbs = _extract_dominant_rgb_from_bytes(resp.content)
                        all_rgbs.extend(rgbs)
                        if len(all_rgbs) >= 4:
                            break
                except Exception:
                    continue

    if not all_rgbs:
        return {
            "primary": "#18181b",
            "primary_fg": "#ffffff",
            "accent": "#3f3f46",
            "surface": "#f4f4f5",
            "surface_border": "#e4e4e7",
            "badge_bg": "#f4f4f5",
            "badge_text": "#18181b",
            "extracted_swatches": ["#18181b", "#3f3f46", "#71717a", "#f4f4f5"],
            "palette_source": "default_neutral",
        }

    swatches = list(dict.fromkeys(_rgb_to_hex(*rgb) for rgb in all_rgbs))[:5]
    primary_rgb = all_rgbs[0]
    secondary_rgb = all_rgbs[1] if len(all_rgbs) > 1 else None
    return build_theme_from_rgb(primary_rgb, secondary_rgb, swatches)
