"use client";

import { useRef, useState, useTransition } from "react";
import { ImagePlus } from "lucide-react";
import { useLanguage } from "@nalara/i18n";
import { updateCompanyBrandingAction } from "@/app/dashboard/branding-actions";

const MAX_DIMENSION = 256; // longest side, px — plenty for a logo mark, keeps the data URL small

/** Downscales the source image onto a canvas and returns a PNG data URL. */
async function processImageFile(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("CANVAS_UNSUPPORTED");
  ctx.drawImage(bitmap, 0, 0, width, height);

  return canvas.toDataURL("image/png");
}

type Variant = "inline" | "panel";

export function LogoUploader({
  currentLogoDataUrl,
  companyName,
  variant,
}: {
  currentLogoDataUrl: string | null;
  companyName: string;
  variant: Variant;
}) {
  const { t } = useLanguage();
  const inputRef = useRef<HTMLInputElement>(null);
  const [logoPreview, setLogoPreview] = useState(currentLogoDataUrl);
  const [status, setStatus] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function handlePickFile() {
    inputRef.current?.click();
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-selecting the same file later
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setStatus({ kind: "error", text: t("settingsAuth.logo.chooseImage") });
      return;
    }

    setStatus(null);
    try {
      const dataUrl = await processImageFile(file);
      setLogoPreview(dataUrl);
      await save(dataUrl);
    } catch (err) {
      setStatus({
        kind: "error",
        text:
          err instanceof Error && err.message === "CANVAS_UNSUPPORTED"
            ? t("settingsAuth.logo.canvasUnsupported")
            : t("settingsAuth.logo.readError"),
      });
    }
  }

  function save(logoDataUrl: string) {
    return new Promise<void>((resolve) => {
      startTransition(async () => {
        const formData = new FormData();
        formData.set("logoDataUrl", logoDataUrl);
        const result = await updateCompanyBrandingAction(formData);
        if (result?.error) setStatus({ kind: "error", text: result.error });
        else setStatus({ kind: "success", text: t("settingsAuth.logo.saved") });
        resolve();
      });
    });
  }

  if (variant === "inline") {
    return (
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handlePickFile}
          disabled={pending}
          title={t("settingsAuth.logo.uploadAria")}
          aria-label={t("settingsAuth.logo.uploadAria")}
          className="group relative flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md border border-dashed border-border bg-muted text-muted-foreground transition-colors duration-[120ms] hover:border-primary hover:text-foreground disabled:opacity-60"
        >
          {logoPreview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoPreview}
              alt={t("settingsAuth.logo.alt", { company: companyName })}
              className="size-full object-contain p-1"
            />
          ) : (
            <ImagePlus className="size-4" aria-hidden />
          )}
        </button>
        <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
        {status && (
          <span
            className={`hidden text-xs sm:inline ${
              status.kind === "error" ? "text-status-critical-fg" : "text-status-positive-fg"
            }`}
          >
            {status.text}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
      <button
        type="button"
        onClick={handlePickFile}
        disabled={pending}
        className="group relative flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-dashed border-border bg-muted text-muted-foreground transition-colors duration-[120ms] hover:border-primary hover:bg-background disabled:opacity-60"
      >
        {logoPreview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logoPreview}
            alt={t("settingsAuth.logo.alt", { company: companyName })}
            className="size-full object-contain p-2"
          />
        ) : (
          <span className="flex flex-col items-center gap-1.5 text-center text-[10px] leading-tight">
            <ImagePlus className="size-5" aria-hidden />
            {t("settingsAuth.logo.upload")}
          </span>
        )}
      </button>
      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={handleFileChange} />

      <div className="flex flex-1 flex-col gap-2">
        <p className="text-sm font-medium text-foreground">{t("settings.brandingCard")}</p>
        <p className="max-w-md text-xs leading-relaxed text-muted-foreground">
          {t("settingsAuth.logo.description")}
        </p>
        {status && (
          <p
            role="status"
            className={`text-xs ${status.kind === "error" ? "text-status-critical-fg" : "text-status-positive-fg"}`}
          >
            {status.text}
          </p>
        )}
      </div>
    </div>
  );
}
