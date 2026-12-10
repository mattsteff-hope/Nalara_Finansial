import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Floor-plan photos are compressed client-side but can still exceed the
  // 1 MB default Server Action body limit.
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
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

// OpenNext's dev proxy starts workerd, which Windows Smart App Control blocks because the
// binary is unsigned. The proxy is only needed for the dev server, so never start it during
// a production build (NODE_ENV is "production" for `next build`).
if (process.env.NODE_ENV !== "production") {
  import("@opennextjs/cloudflare").then((m) => m.initOpenNextCloudflareForDev());
}
