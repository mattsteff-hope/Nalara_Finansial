/**
 * Nalara Finansial's Compass Mark — "A ring that holds. A needle that
 * moves." (Brand Book Vol. 02, "The Ledger Edition," §07 The Compass
 * Mark). A stable ring, open at the top — financial stability with
 * somewhere to go — and a needle in Warm Amber Gold / Sunlit Ochre that
 * passes through the gap, pointing beyond the ring. The pivot at its
 * base is Deep Spruce (light) / Mist White (dark): sound judgment at
 * the centre of the system.
 *
 * Replaces the old PNG-based mark (Brand Bible v2.0, Phase 8 port) now
 * that Vol. 02 ratifies a real mark-in-use spec, including a proper
 * dark-mode variant, which the old Bible never had. Drawn as inline SVG
 * (not a raster asset) so it stays crisp from a 24px favicon to a large
 * hero mark, and so light/dark can be pure CSS/props rather than a
 * `filter: invert()` hack.
 *
 * Rules from the brand book (§07 "Mark in use"): never close the top
 * gap, never stretch the mark (always scale proportionally), never add
 * shadows, never alter FINANSIAL's letter-spacing in the wordmark, and
 * never rotate or separate the mark and wordmark independently. Clear
 * space on all sides should equal the needle's height; minimum size is
 * 24px digital / 10mm print — below that, use the mark alone, no
 * wordmark.
 */
type CompassVariant = "primary" | "reversed" | "mono";

const RING_COLOR: Record<CompassVariant, string> = {
  // "primary" follows the current light/dark Option 24 tokens, so the mark
  // stays legible in the Fern Mist sidebar under either appearance.
  primary: "var(--primary)",
  reversed: "#2AA382", // Luminous Jade
  mono: "currentColor",
};

const NEEDLE_COLOR: Record<CompassVariant, string> = {
  primary: "var(--secondary)",
  reversed: "#E0A343", // Sunlit Ochre
  mono: "currentColor",
};

const PIVOT_COLOR: Record<CompassVariant, string> = {
  primary: "var(--mark-pivot)",
  reversed: "#EDF3F0", // Mist White
  mono: "currentColor",
};

/** The ring is drawn as a thick, round-capped arc with a gap centered
 * at the top (12 o'clock): never close that gap, per the brand book. */
const RING_PATH = "M 64.08,25.98 A 32,32 0 1 1 35.92,25.98";
/** The needle: a teardrop whose point passes up through the ring's gap
 * and whose rounded base sits inside the ring, above the pivot. */
const NEEDLE_PATH =
  "M 50,16 C 59,32 67,48 67,60 C 67,71 59.5,78 50,78 C 40.5,78 33,71 33,60 C 33,48 41,32 50,16 Z";

export function CompassMark({
  size = 40,
  className = "",
  variant = "primary",
}: {
  size?: number;
  className?: string;
  variant?: CompassVariant;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-label="Nalara Finansial"
      className={className}
      style={{ flexShrink: 0 }}
    >
      <path d={RING_PATH} fill="none" stroke={RING_COLOR[variant]} strokeWidth={11} strokeLinecap="round" />
      <path d={NEEDLE_PATH} fill={NEEDLE_COLOR[variant]} />
      <circle cx={50} cy={74} r={5.5} fill={PIVOT_COLOR[variant]} />
    </svg>
  );
}

export function CompassLogo({
  className = "",
  variant = "primary",
  showWordmark = true,
  size = 36,
  height,
}: {
  className?: string;
  variant?: CompassVariant;
  showWordmark?: boolean;
  size?: number;
  /** Legacy alias some call sites pass instead of `size`. */
  height?: number;
}) {
  const textStyle =
    variant === "reversed"
      ? { color: "#EDF3F0" }
      : variant === "mono"
        ? undefined
        : { color: "var(--foreground)" };
  const subtextStyle =
    variant === "reversed"
      ? { color: "#8FA39B" }
      : variant === "mono"
        ? undefined
        : { color: "var(--muted-foreground)" };

  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <CompassMark size={height ?? size} variant={variant} />
      {showWordmark && (
        <span className="flex items-baseline gap-1.5 font-heading" style={textStyle}>
          <span className="text-lg font-bold tracking-tight sm:text-xl">Nalara</span>
          <span
            className="text-[0.62em] font-semibold tracking-[0.22em] uppercase"
            style={subtextStyle}
          >
            Finansial
          </span>
        </span>
      )}
    </div>
  );
}
