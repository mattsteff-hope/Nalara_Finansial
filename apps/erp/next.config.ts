import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // tesseract.js spawns a Node worker_threads.Worker pointing at a file
  // (worker-script/node/index.js) resolved relative to its own package
  // directory at runtime. Webpack bundling that file into the server
  // action bundle breaks that relative resolution (the worker script
  // never gets copied into .next/server), so the module must be
  // required normally from node_modules at runtime instead of bundled.
  serverExternalPackages: ["tesseract.js", "@tesseract.js-data/eng"],

  // Phase 25 (ERP/POS app split): the @nalara/* workspace packages ship
  // as plain .ts/.tsx source with no build step of their own (see each
  // package's package.json "exports" map) — Next needs to run them
  // through its own transpiler rather than treating them as pre-built
  // node_modules code.
  transpilePackages: [
    "@nalara/db",
    "@nalara/auth",
    "@nalara/accounting-core",
    "@nalara/payments",
    "@nalara/i18n",
    "@nalara/ui",
  ],

  // The apex landing (nalarafinansial.com) and the ERP product landing
  // share this deployment. Give the ERP host its own product-led page
  // without touching the apex landing: only "/" on erp.nalarafinansial.com
  // is rewritten; login, signup, dashboard and API paths are untouched.
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/",
          has: [{ type: "host", value: "erp.nalarafinansial.com" }],
          destination: "/erp",
        },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
};

export default nextConfig;

import('@opennextjs/cloudflare').then(m => m.initOpenNextCloudflareForDev());

// OpenNext's dev proxy starts workerd, which Windows Smart App Control blocks because the
// binary is unsigned. The proxy is only needed for the dev server, so never start it during
// a production build (NODE_ENV is "production" for `next build`).
if (process.env.NODE_ENV !== "production") {
  import("@opennextjs/cloudflare").then((m) => m.initOpenNextCloudflareForDev());
}
