"use client";

import { useRef, useState, useTransition } from "react";
import { extractDominantColor } from "@/lib/dominant-color";
import { isValidHexColor } from "@/lib/color-utils";
import { updateCompanyBrandingAction } from "@/app/dashboard/branding-actions";

const MAX_DIMENSION = 256; // longest side, px — plenty for a logo mark, keeps the data URL small

/** Downscales the source image onto a canvas and returns both a PNG data URL and that canvas's pixel data (for dominant-color sampling), in one decode. */
async function processImageFile(file: File): Promise<{ dataUrl: string; imageData: ImageData }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas isn't supported in this browser.");
  ctx.drawImage(bitmap, 0, 0, width, height);

  return { dataUrl: canvas.toDataURL("image/png"), imageData: ctx.getImageData(0, 0, width, height) };
}

type Variant = "inline" | "panel";

export function LogoUploader({
  currentLogoDataUrl,
  currentAccentColor,
  companyName,
  variant,
}: {
  currentLogoDataUrl: string | null;
  currentAccentColor: string;
  companyName: string;
  variant: Variant;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [logoPreview, setLogoPreview] = useState(currentLogoDataUrl);
  const [accentColor, setAccentColor] = useState(currentAccentColor);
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
      setStatus({ kind: "error", text: "Please choose an image file." });
      return;
    }

    setStatus(null);
    try {
      const { dataUrl, imageData } = await processImageFile(file);
      const derivedAccent = extractDominantColor(imageData);
      setLogoPreview(dataUrl);
      setAccentColor(derivedAccent);
      await save(dataUrl, derivedAccent);
    } catch (err) {
      setStatus({ kind: "error", text: err instanceof Error ? err.message : "Couldn't read that image." });
    }
  }

  function handleAccentInput(next: string) {
    setAccentColor(next);
  }

  function handleAccentCommit() {
    if (!isValidHexColor(accentColor)) {
      setStatus({ kind: "error", text: "Accent color must be a hex code like #1C2B4A." });
      return;
    }
    void save(undefined, accentColor);
  }

  function save(logoDataUrl: string | undefined, nextAccentColor: string | undefined) {
    return new Promise<void>((resolve) => {
      startTransition(async () => {
        const formData = new FormData();
        if (logoDataUrl) formData.set("logoDataUrl", logoDataUrl);
        if (nextAccentColor) formData.set("accentColor", nextAccentColor);
        const result = await updateCompanyBrandingAction(formData);
        if (result?.error) setStatus({ kind: "error", text: result.error });
        else setStatus({ kind: "success", text: "Saved." });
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
          title="Upload your company logo"
          aria-label="Upload your company logo"
          className="group relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border-2 border-dashed border-white/25 bg-white/10 text-white/70 transition-colors hover:border-white/50 disabled:opacity-60"
        >
          {logoPreview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoPreview} alt={`${companyName} logo`} className="size-full object-contain p-1" />
          ) : (
            <span className="text-lg" aria-hidden>
              🏢
            </span>
          )}
        </button>
        <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
        {status && (
          <span className={`hidden text-xs sm:inline ${status.kind === "error" ? "text-red-300" : "text-white/70"}`}>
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
        className="group relative flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-border bg-muted text-muted-foreground transition-colors hover:border-brand hover:bg-brand-light disabled:opacity-60"
      >
        {logoPreview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoPreview} alt={`${companyName} logo`} className="size-full object-contain p-2" />
        ) : (
          <span className="flex flex-col items-center gap-1 text-center text-[10px] leading-tight">
            <span className="text-xl" aria-hidden>
              🏢
            </span>
            Click to upload logo
          </span>
        )}
      </button>
      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={handleFileChange} />

      <div className="flex flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
            Brand accent color
            <input
              type="color"
              value={isValidHexColor(accentColor) ? accentColor : "#1c2b4a"}
              onChange={(e) => handleAccentInput(e.target.value)}
              onBlur={handleAccentCommit}
              className="size-8 cursor-pointer rounded-full border border-border p-0.5"
            />
          </label>
          <span className="rounded-full border border-border px-2.5 py-1 font-mono text-xs text-muted-foreground">
            {accentColor.toUpperCase()}
          </span>
        </div>
        <p className="text-xs text-muted-foreground">
          Uploading a logo automatically picks up its most prominent color as your accent — you can still fine-tune it
          with the swatch above.
        </p>
        {status && (
          <p className={`text-xs ${status.kind === "error" ? "text-destructive" : "text-emerald-600"}`}>{status.text}</p>
        )}
      </div>
    </div>
  );
}
