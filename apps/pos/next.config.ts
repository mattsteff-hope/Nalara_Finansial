import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Phase 25 (ERP/POS app split): the @nalara/* workspace packages ship
  // as plain .ts/.tsx source with no build step of their own (see each
  // package's package.json "exports" map) — Next needs to run them
  // through its own transpiler rather than treating them as pre-built
  // node_modules code. No tesseract.js here — OCR (receipt scanning)
  // stayed ERP-only, apps/pos never imports it.
  transpilePackages: [
    "@nalara/db",
    "@nalara/auth",
    "@nalara/accounting-core",
    "@nalara/i18n",
    "@nalara/ui",
  ],
};

export default nextConfig;

import('@opennextjs/cloudflare').then(m => m.initOpenNextCloudflareForDev());
