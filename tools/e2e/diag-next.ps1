# Diagnostic: what exactly does Next/Node fail on outside the agent sandbox?
$ErrorActionPreference = 'Continue'
$repo = 'C:\Users\Matthew\Downloads\Nalara_Finansial'
$log = Join-Path $repo 'diag-next.log'
"=== diag start $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') ===" | Set-Content -Path $log -Encoding utf8
function Log([string]$m) { Add-Content -Path $log -Value $m -Encoding utf8 }

$nodePath = Join-Path $env:USERPROFILE '.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe'
$env:PATH = (Split-Path $nodePath -Parent) + ';' + $env:PATH
$shimDir = Join-Path $repo 'tools\npm-shim'
$env:PATH = $shimDir + ';' + $env:PATH
$npmCli = Join-Path $repo 'tools\npm\bin\npm-cli.js'
$env:DATABASE_URL = 'postgresql://build:build@127.0.0.1:5432/build'
$env:AUTH_SECRET = 'build-only-placeholder-not-used-at-runtime-0123456789'
$env:NEXTAUTH_SECRET = $env:AUTH_SECRET
$env:NEXT_PUBLIC_APP_URL = 'https://nalarafinansial.com'
$env:NEXT_PUBLIC_POS_APP_URL = 'https://pos.nalarafinansial.com'

# 1. spawn + fork sanity
$probe = Join-Path $repo 'diag-probe.mjs'
@'
import { spawn, fork } from "node:child_process";
const out = (label, value) => console.log(`PROBE ${label}: ${value}`);
try {
  const child = spawn(process.execPath, ["-e", "console.log(21)"], { stdio: ["ignore", "pipe", "pipe"] });
  let data = "";
  child.stdout.on("data", (d) => (data += d));
  await new Promise((resolve) => child.on("close", resolve));
  out("spawn piped", data.trim() === "21" ? "OK" : `unexpected:${data}`);
} catch (error) { out("spawn piped", `FAIL ${error.code} ${error.message}`); }
try {
  const child = fork(process.execPath, ["-e", "process.send(7); process.exit(0)"], { stdio: ["ignore", "pipe", "pipe", "ipc"] });
  const value = await new Promise((resolve) => { child.on("message", resolve); setTimeout(() => resolve(-1), 10000); });
  out("fork ipc", value === 7 ? "OK" : `unexpected:${value}`);
} catch (error) { out("fork ipc", `FAIL ${error.code} ${error.message}`); }
try {
  const swc = await import("@next/swc-win32-x64-msvc");
  out("load @next/swc", swc ? "OK" : "empty");
} catch (error) { out("load @next/swc", `FAIL ${error.code} ${String(error.message).split("\n")[0]}`); }
try {
  const sg = await import("@ast-grep/napi");
  out("load @ast-grep/napi", sg ? "OK" : "empty");
} catch (error) { out("load @ast-grep/napi", `FAIL ${error.code} ${String(error.message).split("\n")[0]}`); }
'@ | Set-Content -Path $probe -Encoding utf8
Log '--- node probes ---'
$probeOutput = & $nodePath $probe 2>&1
$probeOutput | ForEach-Object { Log ([string]$_) }

# 2. next build with webpack (Turbopack opt-out)
Log '--- next build --webpack ---'
Push-Location (Join-Path $repo 'apps\pos')
$previous = $ErrorActionPreference
$ErrorActionPreference = 'Continue'
try {
  $buildOutput = & $nodePath (Join-Path $repo 'node_modules\next\dist\bin\next') build --webpack 2>&1
  Log ("build exit: " + $LASTEXITCODE)
  $buildOutput | ForEach-Object { Log ([string]$_) }
} finally {
  $ErrorActionPreference = $previous
  Pop-Location
}
Log '=== diag finished ==='
