# Windows build workarounds for OpenNext + Smart App Control.
#
# Windows Smart App Control blocks the unsigned cloudflare workerd binary, which OpenNext's
# build-time platform proxy starts. This script makes the build work without touching the OS
# security policy:
#   1. gates the OpenNext dev-proxy init out of `next build` (apps/pos/next.config.ts)
#   2. makes OpenNext's platform-proxy callers return a placeholder when
#      OPENNEXT_SKIP_PLATFORM_PROXY=1 is set
#
# It is idempotent and is called automatically by run-build-pos.ps1 before every build.
# Re-run it after a fresh `npm ci` (node_modules patches are local to this machine).

$ErrorActionPreference = 'Stop'
$repo = $PSScriptRoot
$applied = @()

# 1. next.config.ts — never start the dev proxy during a production build
foreach ($app in @('pos', 'erp')) {
  $configPath = Join-Path $repo ("apps\{0}\next.config.ts" -f $app)
  if (Test-Path $configPath) {
    $config = Get-Content $configPath -Raw
    if ($config -notmatch 'NODE_ENV !== "production"') {
      $config = $config.TrimEnd() + @"

// OpenNext's dev proxy starts workerd, which Windows Smart App Control blocks because the
// binary is unsigned. The proxy is only needed for the dev server, so never start it during
// a production build (NODE_ENV is "production" for ``next build``).
if (process.env.NODE_ENV !== "production") {
  import("@opennextjs/cloudflare").then((m) => m.initOpenNextCloudflareForDev());
}
"@
      Set-Content -Path $configPath -Value $config -Encoding utf8
      $applied += ("gated apps/{0} next.config.ts dev proxy" -f $app)
    }
  }
}

# 2. OpenNext: cloudflare-context.js guard
$contextPath = Join-Path $repo 'node_modules\@opennextjs\cloudflare\dist\api\cloudflare-context.js'
if (Test-Path $contextPath) {
  $text = Get-Content $contextPath -Raw
  if ($text -notmatch 'OPENNEXT_SKIP_PLATFORM_PROXY') {
    $anchor = 'async function getCloudflareContextFromWrangler(options) {'
    if ($text.Contains($anchor)) {
      $guard = $anchor + @"

    // Build workaround: Smart App Control blocks the unsigned workerd binary that wrangler's
    // platform proxy starts. During a build we only need a placeholder context.
    if (process.env.OPENNEXT_SKIP_PLATFORM_PROXY === "1") {
        return { env: {}, cf: {}, ctx: { waitUntil() {}, passThroughOnException() {} } };
    }
"@
      $text = $text.Replace($anchor, $guard)
      Set-Content -Path $contextPath -Value $text -Encoding utf8
      $applied += 'guarded cloudflare-context.js'
    }
  }
}

# 3. OpenNext: build env helper guard
$helpersPath = Join-Path $repo 'node_modules\@opennextjs\cloudflare\dist\cli\commands\utils\helpers.js'
if (Test-Path $helpersPath) {
  $text = Get-Content $helpersPath -Raw
  if ($text -notmatch 'OPENNEXT_SKIP_PLATFORM_PROXY') {
    $old = @'
    const proxy = await getPlatformProxy({
        ...options,
        // Next.js uses a different mechanism to load `.env*` files from wrangler.
        // We prevent wrangler for loading the files and handle that in `getEnvFromPlatformProxy`.
        envFiles: [],
    });
    Object.entries(proxy.env).forEach(([key, value]) => {
        if (typeof value === "string") {
            // filter out bindings by only considering string values
            envVars[key] = value;
        }
    });
    await proxy.dispose();
'@
    $new = @'
    if (process.env.OPENNEXT_SKIP_PLATFORM_PROXY !== "1") {
        const proxy = await getPlatformProxy({
            ...options,
            // Next.js uses a different mechanism to load `.env*` files from wrangler.
            // We prevent wrangler for loading the files and handle that in `getEnvFromPlatformProxy`.
            envFiles: [],
        });
        Object.entries(proxy.env).forEach(([key, value]) => {
            if (typeof value === "string") {
                // filter out bindings by only considering string values
                envVars[key] = value;
            }
        });
        await proxy.dispose();
    }
'@
    if ($text.Contains($old)) {
      $text = $text.Replace($old, $new)
      Set-Content -Path $helpersPath -Value $text -Encoding utf8
      $applied += 'guarded build env helper'
    }
  }
}

if ($applied.Count -eq 0) {
  Write-Host 'OpenNext Windows workarounds already applied.' -ForegroundColor DarkGray
} else {
  $applied | ForEach-Object { Write-Host "Applied: $_" -ForegroundColor Green }
}

# 4. OpenNext: Windows cannot create symlinks without Developer Mode - fall back to copying
$copyPath = Join-Path $repo 'node_modules\@opennextjs\aws\dist\build\copyTracedFiles.js'
if (Test-Path $copyPath) {
  $text = Get-Content $copyPath -Raw
  if ($text -notmatch 'cannot create symlinks') {
    $old = @'
        if (symlink) {
            try {
                symlinkSync(symlink, to);
            }
            catch (e) {
                if (e.code !== "EEXIST") {
                    throw e;
                }
            }
        }
'@
    $new = @'
        if (symlink) {
            try {
                symlinkSync(symlink, to);
            }
            catch (e) {
                if (e.code === "EPERM" || e.code === "EACCES") {
                    // Windows without Developer Mode cannot create symlinks; copy the contents instead.
                    cpSync(from, to, { recursive: true, force: true, dereference: true });
                }
                else if (e.code !== "EEXIST") {
                    throw e;
                }
            }
        }
'@
    if ($text.Contains($old)) {
      $text = $text.Replace($old, $new)
      Set-Content -Path $copyPath -Value $text -Encoding utf8
      $applied += 'added symlink->copy fallback (opennext copyTracedFiles)'
    }
  }
}
