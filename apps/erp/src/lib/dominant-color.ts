import { DEFAULT_ACCENT_COLOR, rgbToHex } from "@/lib/color-utils";

/**
 * "Fit the brand color to the client's logo masterpiece" (Phase 6).
 * A small, dependency-free dominant-color heuristic: quantize every
 * opaque, non-background pixel into coarse RGB buckets, skip near-white/
 * near-black/low-saturation pixels (logo backgrounds, black line art,
 * gray strokes), and return the average color of the largest bucket —
 * i.e. the most common *vivid* color in the mark, which for most logos
 * is the actual brand color rather than its background or outline.
 * Runs client-side only (needs ImageData from a <canvas>).
 */
export function extractDominantColor(imageData: ImageData): string {
  const { data } = imageData;
  const step = 24; // quantization bucket width per channel, 0-255
  const buckets = new Map<string, { count: number; r: number; g: number; b: number }>();

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];
    if (a < 128) continue; // transparent background

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const lightness = (max + min) / 2;
    if (lightness > 235 || lightness < 20) continue; // near-white / near-black
    const saturation = max === min ? 0 : (max - min) / (255 - Math.abs(2 * lightness - 255));
    if (saturation < 0.15) continue; // gray/neutral

    const key = `${Math.round(r / step)}_${Math.round(g / step)}_${Math.round(b / step)}`;
    const bucket = buckets.get(key) ?? { count: 0, r: 0, g: 0, b: 0 };
    bucket.count += 1;
    bucket.r += r;
    bucket.g += g;
    bucket.b += b;
    buckets.set(key, bucket);
  }

  let best: { count: number; r: number; g: number; b: number } | null = null;
  for (const bucket of buckets.values()) {
    if (!best || bucket.count > best.count) best = bucket;
  }

  // Logo was entirely neutral (grayscale mark, mostly transparent, etc.)
  // — keep the current/default accent rather than guessing gray.
  if (!best) return DEFAULT_ACCENT_COLOR;

  return rgbToHex(best.r / best.count, best.g / best.count, best.b / best.count);
}
