import Image from "next/image";

/**
 * Nalara POS logo (Brand Book Edition 01). Uses the official lockup files:
 *   /brand/lockup.png          -- ink wordmark, for Paper surfaces
 *   /brand/lockup-reverse.png  -- cream wordmark, for Nalara Ink surfaces
 *   /brand/app-icon.png        -- the app icon (ink field, cream N, clay dot)
 *
 * `variant="reversed"` is the cream-on-ink treatment used on dark surfaces.
 * Plain functional components (no client hooks), so usable from Server or
 * Client Components.
 */
type CompassVariant = "primary" | "reversed" | "mono";

const FILTER_BY_VARIANT: Record<CompassVariant, string> = {
  primary: "none",
  reversed: "none",
  mono: "brightness(0)",
};

export function CompassMark({
  size = 48,
  className = "",
  variant = "primary",
  priority = false,
}: {
  size?: number;
  className?: string;
  variant?: CompassVariant;
  priority?: boolean;
}) {
  return (
    <Image
      src="/brand/app-icon.png"
      alt="Nalara POS"
      width={size}
      height={size}
      priority={priority}
      className={`object-contain ${className}`}
      style={{ filter: FILTER_BY_VARIANT[variant], width: size, height: size }}
    />
  );
}

export function CompassLogo({
  className = "",
  variant = "primary",
  showWordmark = true,
  priority = false,
  height = 30,
}: {
  className?: string;
  variant?: CompassVariant;
  showWordmark?: boolean;
  priority?: boolean;
  height?: number;
}) {
  if (!showWordmark) {
    return <CompassMark size={height} variant={variant} priority={priority} className={className} />;
  }
  const src = variant === "reversed" ? "/brand/lockup-reverse.png" : "/brand/lockup.png";
  return (
    <span className={`inline-flex items-center ${className}`}>
      <Image
        src={src}
        alt="Nalara POS"
        width={Math.round(height * 2.2)}
        height={height}
        priority={priority}
        className="object-contain"
        style={{ height, width: "auto", filter: variant === "mono" ? "brightness(0)" : undefined }}
      />
    </span>
  );
}
