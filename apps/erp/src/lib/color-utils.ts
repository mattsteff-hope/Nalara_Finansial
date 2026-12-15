/**
 * Brand accent color helpers (Phase 6, "fit the color code and brand
 * color to the client's logo"). darkenHex/lightenHex are a direct port
 * of the reference prototype's darken()/lighten() (same 2.55-per-percent
 * channel math), so a company's accent behaves the same way here as it
 * did in Nalara_Budgeting_Prototype.html's live color picker.
 */

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

export function isValidHexColor(value: string): boolean {
  return HEX_RE.test(value.trim());
}

/** Spruce Jade, the Brand Book Vol. 02 ("The Ledger Edition") default, used whenever a company has no (valid) accentColor set. */
export const DEFAULT_ACCENT_COLOR = "#165B49";

function toRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${((1 << 24) | (clamp(r) << 16) | (clamp(g) << 8) | clamp(b)).toString(16).slice(1)}`;
}
const toHex = rgbToHex;

export function darkenHex(hex: string, percent: number): string {
  const [r, g, b] = toRgb(hex);
  const a = Math.round(2.55 * percent);
  return toHex(r - a, g - a, b - a);
}

export function lightenHex(hex: string, percent: number): string {
  const [r, g, b] = toRgb(hex);
  const a = Math.round(2.55 * percent);
  return toHex(r + a, g + a, b + a);
}

/** Relative luminance (WCAG formula) used only to pick a readable foreground, not for contrast-ratio math. */
function relativeLuminance(hex: string): number {
  const [r, g, b] = toRgb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Forest Ink text on a light/pale brand color, Mist White text on a dark/saturated one. */
export function pickForeground(hex: string): string {
  return relativeLuminance(hex) > 0.5 ? "#101C18" : "#EDF3F0";
}

export type BrandTokens = {
  "--brand": string;
  "--brand-hover": string;
  "--brand-light": string;
  "--brand-foreground": string;
};

/** Builds the four CSS custom properties the dashboard layout applies to its wrapper, from a company's stored accentColor. */
export function brandTokensFor(accentColor: string | null | undefined): BrandTokens {
  const base = accentColor && isValidHexColor(accentColor) ? accentColor : DEFAULT_ACCENT_COLOR;
  return {
    "--brand": base,
    "--brand-hover": darkenHex(base, 15),
    "--brand-light": lightenHex(base, 40),
    "--brand-foreground": pickForeground(base),
  };
}
