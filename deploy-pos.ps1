# Deploy Nalara POS (apps/pos) to Cloudflare Worker "nalara-finansial-pos".
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File deploy-pos.ps1
#   ... -DatabaseUrl "postgresql://..." -SkipMigrate
#
# It will:
#   1. resolve Node/npm on this machine (the DSH runtime node, plus the bundled npm in tools\npm)
#   2. run the 20 Drizzle migrations against Supabase
#   3. set the Worker secrets (DATABASE_URL, AUTH_SECRET, NEXTAUTH_SECRET)
#   4. build with OpenNext and deploy to Cloudflare
#   5. verify https://pos.nalarafinansial.com
#
# Brand: apps/pos carries the Nalara POS Brand Book (Paper/Ink/Clay, Fraunces + Manrope).

[CmdletBinding()]
param(
  [string]$DatabaseUrl,
  [string]$AuthSecret,
  [string]$NodePath,
  [switch]$SkipMigrate
)

$ErrorActionPreference = 'Stop'
$repo = $PSScriptRoot
$worker = 'nalara-finansial-pos'

Write-Host ''
Write-Host '  Nalara POS - deploy to pos.nalarafinansial.com' -ForegroundColor Yellow
Write-Host '  -----------------------------------------------'

# 1. Node + npm
if (-not $NodePath) {
  $cmd = Get-Command node -ErrorAction SilentlyContinue
  if ($cmd) { $NodePath = $cmd.Source }
}
if (-not $NodePath) {
  $candidate = Join-Path $env:USERPROFILE '.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe'
  if (Test-Path $candidate) { $NodePath = $candidate }
}
if (-not $NodePath -or -not (Test-Path $NodePath)) { throw 'node.exe not found. Pass -NodePath "C:\path\to\node.exe".' }
$env:PATH = (Split-Path $NodePath -Parent) + ';' + $env:PATH
Write-Host "  node     : $NodePath" -ForegroundColor DarkGray

$npmCli = Join-Path $repo 'tools\npm\bin\npm-cli.js'
if (-not (Test-Path $npmCli)) {
  $npmOnPath = Get-Command npm -ErrorAction SilentlyContinue
  if (-not $npmOnPath) { throw 'npm not found: run tools\npm setup or install Node with npm.' }
  $npmCmd = $npmOnPath.Source
} else {
  $npmCmd = $npmCli
}
$wrangler = Join-Path $repo 'node_modules\wrangler\bin\wrangler.js'
$drizzle = Join-Path $repo 'node_modules\drizzle-kit\bin.cjs'
if (-not (Test-Path $wrangler)) { throw 'wrangler missing: run npm ci in the repo first.' }
if (-not (Test-Path $drizzle)) { throw 'drizzle-kit missing: run npm ci in the repo first.' }

# 2. credentials
if (-not $DatabaseUrl) {
  Write-Host ''
  Write-Host '  Paste the Supabase DATABASE_URL (Transaction pooler, port 6543):' -ForegroundColor Cyan
  $DatabaseUrl = Read-Host '  DATABASE_URL'
}
if (-not $DatabaseUrl) { throw 'DATABASE_URL is required.' }
if (-not $AuthSecret) {
  $bytes = New-Object byte[] 48
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  $rng.GetBytes($bytes)
  $AuthSecret = [Convert]::ToBase64String($bytes)
  Write-Host '  auth     : generated a new AUTH_SECRET' -ForegroundColor DarkGray
}

$env:DATABASE_URL = $DatabaseUrl
$env:AUTH_SECRET = $AuthSecret
$env:NEXTAUTH_SECRET = $AuthSecret
$env:NEXT_PUBLIC_APP_URL = 'https://nalarafinansial.com'
$env:NEXT_PUBLIC_POS_APP_URL = 'https://pos.nalarafinansial.com'
$env:EMAIL_FROM = 'Nalara <no-reply@nalarafinansial.com>'

# 3. migrations
if (-not $SkipMigrate) {
  Write-Host ''
  Write-Host '  [1/4] migrating the database (20 migrations)' -ForegroundColor Yellow
  Push-Location (Join-Path $repo 'packages\db')
  try {
    & $NodePath $drizzle migrate
    if ($LASTEXITCODE -ne 0) { throw "drizzle-kit migrate failed ($LASTEXITCODE)." }
  } finally {
    Pop-Location
  }
} else {
  Write-Host '  [1/4] migrations skipped (-SkipMigrate)' -ForegroundColor DarkGray
}

# 4. worker secrets
Write-Host ''
Write-Host '  [2/4] setting Worker secrets' -ForegroundColor Yellow
$secretPairs = [ordered]@{ DATABASE_URL = $DatabaseUrl; AUTH_SECRET = $AuthSecret; NEXTAUTH_SECRET = $AuthSecret }
foreach ($key in $secretPairs.Keys) {
  $secretPairs[$key] | & $NodePath $wrangler secret put $key --name $worker
  if ($LASTEXITCODE -ne 0) { throw "could not set secret $key" }
  Write-Host "        $key set" -ForegroundColor DarkGray
}

# 5. build + deploy
Write-Host ''
Write-Host '  [3/4] building and deploying (OpenNext -> Cloudflare)' -ForegroundColor Yellow
Push-Location $repo
try {
  & $NodePath $npmCmd run deploy -w '@nalara/pos'
  if ($LASTEXITCODE -ne 0) { throw "deploy failed ($LASTEXITCODE)." }
} finally {
  Pop-Location
}

# 6. verify
Write-Host ''
Write-Host '  [4/4] verifying' -ForegroundColor Yellow
Start-Sleep -Seconds 6
$checks = @('/login', '/api/auth/session', '/')
foreach ($path in $checks) {
  $url = 'https://pos.nalarafinansial.com' + $path
  try {
    $response = Invoke-WebRequest -Uri $url -UseBasicParsing -MaximumRedirection 3 -TimeoutSec 30
    Write-Host ("        {0} -> {1}" -f $path, $response.StatusCode) -ForegroundColor Green
  } catch {
    $status = $_.Exception.Response
    if ($status) { Write-Host ("        {0} -> {1}" -f $path, [int]$status.StatusCode) -ForegroundColor Red }
    else { Write-Host ("        {0} -> {1}" -f $path, $_.Exception.Message) -ForegroundColor Red }
  }
}

Write-Host ''
Write-Host '  Done. Open https://pos.nalarafinansial.com' -ForegroundColor Green
Write-Host '  Logs: wrangler tail nalara-finansial-pos' -ForegroundColor DarkGray
Write-Host ''
