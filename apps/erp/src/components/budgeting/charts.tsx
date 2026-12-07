import { formatCents, formatPercent } from "@nalara/accounting-core";
import { budgetHealthStatus } from "@nalara/accounting-core";
import { BUDGET_HEALTH_COLORS, BUDGET_HEALTH_LABELS, CATEGORY_COLORS } from "@/lib/colors";

/**
 * Chart components for the budgeting module's Overview tab. Built as
 * plain HTML/CSS (no chart library), following the dataviz skill's mark
 * specs: thin marks, rounded data-ends, a visible surface gap between
 * fills, and direct text labels rather than relying on color alone
 * (required here since the Contingency/aqua slot has a contrast WARN
 * against a white surface, see src/lib/colors.ts).
 */

export function StatTile({
  label,
  value,
  tone,
  sublabel,
  variant = "default",
}: {
  label: string;
  value: string;
  tone?: string;
  sublabel?: string;
  /** "brand" tints the tile with the company's accent color, for the one headline figure in a stat grid — mirrors the prototype's .stat-card.brand. */
  variant?: "default" | "brand";
}) {
  return (
    <div
      className={
        variant === "brand"
          ? "flex flex-col gap-1 rounded-lg border border-brand bg-brand-light p-4 transition-all hover:-translate-y-0.5 hover:shadow-md"
          : "flex flex-col gap-1 rounded-lg border border-border bg-card p-4 transition-all hover:-translate-y-0.5 hover:border-brand/60 hover:shadow-md"
      }
    >
      <span
        className={
          variant === "brand"
            ? "text-[10.5px] font-semibold tracking-wide uppercase"
            : "text-[10.5px] font-semibold tracking-wide text-muted-foreground uppercase"
        }
        // --brand-light is always a light tint (lightenHex by 40%) of the
        // brand color regardless of light/dark mode, see color-utils.ts —
        // so this tile's own background stays light either way, and its
        // label needs a fixed dark, non-theme-flipping ink to stay
        // readable, rather than --muted-foreground (which turns pale in
        // dark mode and disappears against this always-light card).
        style={variant === "brand" ? { color: "#4b4b55" } : undefined}
      >
        {label}
      </span>
      <span
        className={variant === "brand" ? "text-2xl font-bold text-brand" : "text-2xl font-semibold"}
        style={tone ? { color: tone } : undefined}
      >
        {value}
      </span>
      {sublabel && (
        <span
          className={variant === "brand" ? "text-xs" : "text-xs text-muted-foreground"}
          style={variant === "brand" ? { color: "#4b4b55" } : undefined}
        >
          {sublabel}
        </span>
      )}
    </div>
  );
}

export function CategoryProgressBar({
  category,
  budgetCents,
  actualCents,
  currency,
}: {
  // Display label only — color is health-based (see BUDGET_HEALTH_COLORS
  // below), not category-identity-based, so this works for any grouping
  // label: project categories (Direct/Indirect/Contingency) or Chart of
  // Accounts account types (Asset/Liability/Equity/Revenue/Expense).
  category: string;
  budgetCents: number;
  actualCents: number;
  currency: string;
}) {
  const health = budgetHealthStatus(budgetCents, actualCents);
  const color = BUDGET_HEALTH_COLORS[health];
  const ratio = budgetCents > 0 ? actualCents / budgetCents : actualCents > 0 ? 1 : 0;
  const widthPercent = Math.min(ratio, 1) * 100;
  const overflowPercent = ratio > 1 ? Math.min(ratio - 1, 1) * 100 : 0;

  return (
    <div className="flex flex-col gap-1.5" title={`${category}: ${formatCents(actualCents, currency)} of ${formatCents(budgetCents, currency)} (${BUDGET_HEALTH_LABELS[health]})`}>
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-medium">{category}</span>
        <span className="text-muted-foreground">
          {formatCents(actualCents, currency)} / {formatCents(budgetCents, currency)}
          <span className="ml-2" style={{ color }}>
            {budgetCents > 0 ? formatPercent(ratio) : "—"}
          </span>
        </span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full transition-[width] duration-500 ease-out"
          style={{ width: `${widthPercent}%`, backgroundColor: color }}
        />
      </div>
      {overflowPercent > 0 && (
        <div className="h-1 w-full overflow-hidden rounded-full">
          <div
            className="h-full rounded-full"
            style={{ width: `${overflowPercent}%`, backgroundColor: BUDGET_HEALTH_COLORS["over-budget"] }}
          />
        </div>
      )}
    </div>
  );
}

export function BudgetVsActualChart({
  rows,
  currency,
}: {
  rows: { category: "Direct" | "Indirect" | "Contingency"; budgetCents: number; actualCents: number }[];
  currency: string;
}) {
  const maxCents = Math.max(1, ...rows.map((r) => Math.max(r.budgetCents, r.actualCents)));

  return (
    <div className="flex flex-col gap-4">
      {rows.map((row) => {
        const color = CATEGORY_COLORS[row.category];
        const budgetWidth = (row.budgetCents / maxCents) * 100;
        const actualWidth = (row.actualCents / maxCents) * 100;
        return (
          <div key={row.category} className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span className="font-medium text-foreground">{row.category}</span>
              <span>
                Budget {formatCents(row.budgetCents, currency)} · Actual {formatCents(row.actualCents, currency)}
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${budgetWidth}%`, backgroundColor: color, opacity: 0.35 }}
                />
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full" style={{ width: `${actualWidth}%`, backgroundColor: color }} />
              </div>
            </div>
          </div>
        );
      })}
      <div className="flex items-center gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-4 rounded-full bg-current opacity-35" /> Budget
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-4 rounded-full bg-current" /> Actual
        </span>
      </div>
    </div>
  );
}

/**
 * Part-to-whole composition donut (Phase 6, the prototype's "real chart"
 * grid). Per the dataviz skill's choosing-a-form guidance this fits
 * because segment count is small (≤6) and the story is "how the total
 * splits," not "which two are bigger" (a bar wins that job — see
 * BudgetVsActualChart above for that comparison instead). 1-3 segments
 * stays in the "direct-label is comfortable" band, so every slice gets
 * its own legend row rather than relying on a hover-only tooltip.
 */
export function CategoryDonutChart({
  title,
  segments,
  currency,
}: {
  title: string;
  segments: { label: string; valueCents: number; color: string }[];
  currency: string;
}) {
  const total = segments.reduce((sum, s) => sum + Math.max(s.valueCents, 0), 0);
  if (total <= 0) {
    return <p className="text-sm text-muted-foreground">Nothing budgeted yet to chart.</p>;
  }

  const size = 168;
  const strokeWidth = 24;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  // Reduce instead of mapping over a mutated outer `let` — each segment's
  // rotation is where the running total stood *before* this slice, so we
  // thread that running fraction through the accumulator rather than
  // closing over and reassigning a variable during render.
  const arcs = segments
    .filter((s) => s.valueCents > 0)
    .reduce<{ items: (typeof segments[number] & { fraction: number; dash: number; rotation: number })[]; cumulativeFraction: number }>(
      (acc, s) => {
        const fraction = s.valueCents / total;
        const dash = fraction * circumference;
        const rotation = acc.cumulativeFraction * 360;
        acc.items.push({ ...s, fraction, dash, rotation });
        acc.cumulativeFraction += fraction;
        return acc;
      },
      { items: [], cumulativeFraction: 0 },
    ).items;

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:gap-6">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={title}>
        <title>{title}</title>
        {/* recessive full-circle track, so an under-100%-allocated total still reads as a whole */}
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--border)" strokeWidth={strokeWidth} />
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          {arcs.map((a) => (
            <circle
              key={a.label}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={a.color}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              // -2 leaves a small surface gap between adjacent segments,
              // per the skill's "2px surface gap between fills" spec.
              strokeDasharray={`${Math.max(a.dash - 2, 0)} ${circumference}`}
              strokeDashoffset={-a.rotation * (circumference / 360)}
            >
              <title>{`${a.label}: ${formatCents(a.valueCents, currency)} (${Math.round(a.fraction * 100)}%)`}</title>
            </circle>
          ))}
        </g>
        <text x={size / 2} y={size / 2 - 3} textAnchor="middle" className="fill-foreground text-[13px] font-semibold">
          {formatCents(total, currency)}
        </text>
        <text x={size / 2} y={size / 2 + 13} textAnchor="middle" className="fill-muted-foreground text-[9px] uppercase tracking-wide">
          total
        </text>
      </svg>
      <ul className="flex flex-col gap-1.5 text-xs">
        {arcs.map((a) => (
          <li key={a.label} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: a.color }} aria-hidden />
            <span className="font-medium text-foreground">{a.label}</span>
            <span className="text-muted-foreground">
              {formatCents(a.valueCents, currency)} &middot; {Math.round(a.fraction * 100)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function niceCeiling(value: number): number {
  if (value <= 0) return 1;
  const magnitude = Math.pow(10, Math.floor(Math.log10(value)));
  const normalized = value / magnitude;
  const niceNormalized = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  return niceNormalized * magnitude;
}

/**
 * Single-series trend line (Phase 6). Uses a fixed, already-validated
 * chart hue (CATEGORY_COLORS.Direct) rather than a company's own
 * logo-derived accent color — an arbitrary uploaded-logo color hasn't
 * been run through the palette validator, and a single-series chart's
 * only real risk is a mark that's too low-contrast against the surface,
 * so it stays on a hue that's already proven safe in both themes.
 */
export function SpendTrendChart({
  title,
  points,
  currency,
}: {
  title: string;
  points: { label: string; amountCents: number }[];
  currency: string;
}) {
  if (points.length === 0) {
    return <p className="text-sm text-muted-foreground">No dated spend yet to chart.</p>;
  }

  const width = 640;
  const height = 220;
  const padding = { top: 18, right: 16, bottom: 26, left: 16 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const maxValue = niceCeiling(Math.max(...points.map((p) => p.amountCents)));
  const color = CATEGORY_COLORS.Direct;

  const stepX = points.length > 1 ? plotWidth / (points.length - 1) : 0;
  const coords = points.map((p, i) => ({
    x: padding.left + (points.length > 1 ? i * stepX : plotWidth / 2),
    y: padding.top + plotHeight - (maxValue > 0 ? (p.amountCents / maxValue) * plotHeight : 0),
    ...p,
  }));

  const linePath = coords.map((c, i) => `${i === 0 ? "M" : "L"}${c.x},${c.y}`).join(" ");
  const baseline = padding.top + plotHeight;
  const areaPath = `${linePath} L${coords[coords.length - 1]!.x},${baseline} L${coords[0]!.x},${baseline} Z`;
  const last = coords[coords.length - 1]!;
  const gridY = [0, 0.5, 1].map((f) => padding.top + plotHeight * (1 - f));

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label={title}>
      <title>{title}</title>
      {gridY.map((y, i) => (
        <line key={i} x1={padding.left} x2={width - padding.right} y1={y} y2={y} stroke="var(--border)" strokeWidth={1} />
      ))}
      <path d={areaPath} fill={color} opacity={0.1} stroke="none" />
      <path d={linePath} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      {coords.map((c, i) => (
        <circle key={i} cx={c.x} cy={c.y} r={4} fill={color} stroke="var(--card)" strokeWidth={2}>
          <title>{`${c.label}: ${formatCents(c.amountCents, currency)}`}</title>
        </circle>
      ))}
      {/* Direct label at the endpoint only, per the skill's "label selectively" rule. */}
      <text
        x={Math.min(last.x, width - padding.right - 4)}
        y={Math.max(last.y - 10, 12)}
        textAnchor="end"
        className="fill-foreground text-[11px] font-medium"
      >
        {formatCents(last.amountCents, currency)}
      </text>
      {coords.map((c, i) => (
        <text key={i} x={c.x} y={height - 8} textAnchor="middle" className="fill-muted-foreground text-[10px]">
          {c.label}
        </text>
      ))}
    </svg>
  );
}
