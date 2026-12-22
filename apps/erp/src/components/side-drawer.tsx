"use client";

import { useEffect, useId, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

/**
 * Signature Nalara contextual sheet. Keeps the current workspace visible
 * behind a softly dimmed backdrop so people can glance from the list into
 * details without losing their place.
 */
export function SideDrawer({
  open,
  onClose,
  title,
  eyebrow,
  description,
  closeLabel,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  eyebrow?: string;
  description?: ReactNode;
  closeLabel: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[90]">
      <button
        type="button"
        tabIndex={-1}
        aria-label={closeLabel}
        onClick={onClose}
        className="desk-drawer-backdrop absolute inset-0 cursor-default bg-black/40 backdrop-blur-[2px]"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="desk-drawer-panel absolute inset-y-0 right-0 flex w-full max-w-[500px] flex-col border-l border-border bg-card text-card-foreground shadow-2xl"
      >
        <header className="flex items-start justify-between gap-4 border-b border-border/70 px-5 py-5 sm:px-6">
          <div className="min-w-0">
            {eyebrow && (
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">{eyebrow}</p>
            )}
            <h2 id={titleId} className="mt-1.5 font-heading text-xl font-semibold leading-tight tracking-[-0.015em]">
              {title}
            </h2>
            {description && <div className="mt-1.5 text-sm text-muted-foreground">{description}</div>}
          </div>
          <button
            type="button"
            autoFocus
            onClick={onClose}
            aria-label={closeLabel}
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-border/70 bg-background/60 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="size-4" aria-hidden />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
        {footer && <footer className="border-t border-border/70 bg-background/35 px-5 py-4 sm:px-6">{footer}</footer>}
      </aside>
    </div>,
    document.body,
  );
}
