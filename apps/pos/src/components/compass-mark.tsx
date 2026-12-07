import Image from "next/image";

/**
 * Nalara's compass mark + wordmark. Mirrored from
 * apps/erp/src/components/compass-mark.tsx (itself Phase 8's port from
 * the corporate marketing site) so the POS login/signup screens carry
 * the same brand identity as the ERP app, even though the two ship as
 * separate deployments. The wordmark reads "Nalara POS" here rather
 * than "Nalara Finansial" to match this app's own name (see
 * apps/pos/src/app/layout.tsx's <title>). Plain functional components
 * with no client-only hooks, so usable from either a Server or Client
 * Component.
 */
type CompassVariant = "primary" | "reversed" | "mono";

const FILTER_BY_VARIANT: Record<CompassVariant, string> = {
  primary: "none",
  reversed: "brightness(0) invert(1)",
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
  /** Set on the one instance that renders above the fold (e.g. the site header) so Next.js preloads it instead of flagging it as an unoptimized LCP image. */
  priority?: boolean;
}) {
  return (
    <Image
      src="/compass-mark-primary.png"
      alt="Nalara Finansial compass mark"
      width={size}
      height={size}
      priority={priority}
      className={`object-contain ${className}`}
      // Explicit pixel dimensions here (not just the width/height props above) so
      // Tailwind's preflight `img { height: auto }` can't silently override just one
      // axis — Next.js otherwise warns that the aspect ratio isn't guaranteed.
      style={{ filter: FILTER_BY_VARIANT[variant], width: size, height: size }}
    />
  );
}

export function CompassLogo({
  className = "",
  variant = "primary",
  showWordmark = true,
  priority = false,
}: {
  className?: string;
  variant?: CompassVariant;
  showWordmark?: boolean;
  priority?: boolean;
}) {
  const textColor = variant === "reversed" ? "#F6F1E7" : "#1C2B4A";

  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <CompassMark size={36} variant={variant} priority={priority} />
      {showWordmark && (
        <span
          className="font-heading text-lg font-bold tracking-tight sm:text-xl"
          style={{ color: textColor }}
        >
          Nalara POS
        </span>
      )}
    </div>
  );
}
