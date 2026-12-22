import type { ReactNode } from "react";
import { cn } from "@nalara/ui/utils";

/**
 * One page-header pattern for every workspace screen: optional eyebrow,
 * Sora h1, one plain-language sentence, and an actions slot. Keeping the
 * title in the shell's workspace sheet (not repeated in the top bar) is
 * what lets the screen itself disappear behind the work.
 */
export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className,
}: {
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("flex flex-wrap items-start justify-between gap-4", className)}>
      <div className="min-w-0 max-w-3xl">
        {eyebrow && (
          <p className="inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            <span className="h-px w-5 rounded-full bg-primary/70" aria-hidden />
            {eyebrow}
          </p>
        )}
        <h1 className="font-heading mt-1.5 text-[1.75rem] font-semibold leading-tight tracking-[-0.03em] text-foreground sm:text-[2.1rem]">
          {title}
        </h1>
        {description && <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
