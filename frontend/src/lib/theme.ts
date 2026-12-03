export type LayoutVariant = "editorial" | "boutique" | "showcase";

export interface ResolvedTheme {
  primary: string;
  primaryFg: string;
  accent: string;
  surface: string;
  surfaceBorder: string;
  badgeBg: string;
  badgeText: string;
  layoutVariant: LayoutVariant;
  extractedSwatches: string[];
}

function parseHex(hex?: string): [number, number, number] | null {
  if (!hex || typeof hex !== "string") return null;
  const clean = hex.trim().replace(/^#/, "");
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b) ? null : [r, g, b];
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b) ? null : [r, g, b];
  }
  return null;
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    "#" +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, "0"))
      .join("")
  );
}

function mixWithWhite(rgb: [number, number, number], whiteRatio: number): string {
  const r = rgb[0] * (1 - whiteRatio) + 255 * whiteRatio;
  const g = rgb[1] * (1 - whiteRatio) + 255 * whiteRatio;
  const b = rgb[2] * (1 - whiteRatio) + 255 * whiteRatio;
  return rgbToHex(r, g, b);
}

export function contrastForeground(hex: string): string {
  const rgb = parseHex(hex);
  if (!rgb) return "#ffffff";
  const [r, g, b] = rgb.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.42 ? "#09090b" : "#ffffff";
}

export function buildHarmoniousPaletteFromHex(hex: string): {
  primary: string;
  primary_fg: string;
  accent: string;
  surface: string;
  surface_border: string;
  badge_bg: string;
  badge_text: string;
} {
  const rgb = parseHex(hex) || [24, 24, 27];
  const primary = rgbToHex(rgb[0], rgb[1], rgb[2]);
  return {
    primary,
    primary_fg: contrastForeground(primary),
    accent: primary,
    surface: mixWithWhite(rgb, 0.94),
    surface_border: mixWithWhite(rgb, 0.8),
    badge_bg: mixWithWhite(rgb, 0.89),
    badge_text: primary,
  };
}

export function resolveTheme(themeConfig?: Record<string, any> | null): ResolvedTheme {
  const cfg = themeConfig || {};
  const primary: string =
    typeof cfg.primary === "string" && parseHex(cfg.primary) ? cfg.primary : "#18181b";
  const rgb = parseHex(primary) || [24, 24, 27];
  const primaryFg: string =
    typeof cfg.primary_fg === "string" && parseHex(cfg.primary_fg)
      ? cfg.primary_fg
      : contrastForeground(primary);
  const accent: string =
    typeof cfg.accent === "string" && parseHex(cfg.accent) ? cfg.accent : primary;
  const surface: string =
    typeof cfg.surface === "string" && parseHex(cfg.surface)
      ? cfg.surface
      : mixWithWhite(rgb, 0.95);
  const surfaceBorder: string =
    typeof cfg.surface_border === "string" && parseHex(cfg.surface_border)
      ? cfg.surface_border
      : mixWithWhite(rgb, 0.82);
  const badgeBg: string =
    typeof cfg.badge_bg === "string" && parseHex(cfg.badge_bg)
      ? cfg.badge_bg
      : mixWithWhite(rgb, 0.9);
  const badgeText: string =
    typeof cfg.badge_text === "string" && parseHex(cfg.badge_text)
      ? cfg.badge_text
      : primary;

  const rawLayout = cfg.layout_variant;
  const layoutVariant: LayoutVariant =
    rawLayout === "boutique" || rawLayout === "showcase" || rawLayout === "editorial"
      ? rawLayout
      : "editorial";

  const extractedSwatches: string[] = Array.isArray(cfg.extracted_swatches)
    ? cfg.extracted_swatches.filter((s: unknown): s is string => typeof s === "string")
    : [];

  return {
    primary,
    primaryFg,
    accent,
    surface,
    surfaceBorder,
    badgeBg,
    badgeText,
    layoutVariant,
    extractedSwatches,
  };
}
