/**
 * Nalara Brand Book Edition 01 mark and lockup.
 *
 * The new N mark (ink field, paper N, clay dot) replaces the Ledger Edition
 * compass. The wordmark uses Fraunces, with Manrope for the FINANSIAL
 * descriptor. The asset lives at /public/brand/nalara-app-icon.png and is
 * shared by the ERP shell, auth frame, landings and pricing page.
 */
type CompassVariant = "primary" | "reversed" | "mono";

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
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/brand/nalara-app-icon.png"
      alt="Nalara Finansial"
      width={size}
      height={size}
      className={`shrink-0 object-contain ${className}`}
      style={{
        width: size,
        height: size,
        filter: variant === "mono" ? "brightness(0)" : undefined,
      }}
    />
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
      ? { color: "#F5EEE3" }
      : variant === "mono"
        ? undefined
        : { color: "var(--foreground)" };
  const subtextStyle =
    variant === "reversed"
      ? { color: "#C9BDAC" }
      : variant === "mono"
        ? undefined
        : { color: "var(--muted-foreground)" };

  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <CompassMark size={height ?? size} variant={variant} />
      {showWordmark && (
        <span className="flex items-baseline gap-1.5 leading-none" style={textStyle}>
          <span className="font-heading text-[1.25em] font-medium lowercase leading-none tracking-[-0.035em]">
            nalara
          </span>
          <span
            className="text-[0.57em] font-semibold uppercase tracking-[0.22em]"
            style={subtextStyle}
          >
            Finansial
          </span>
        </span>
      )}
    </div>
  );
}
