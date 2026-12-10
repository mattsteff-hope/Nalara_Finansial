# TRIAGE: make erp.nalarafinansial.com and pos.nalarafinansial.com function.
#
# The code is already deployed on Cloudflare. Both Workers fail only because they have no
# environment: every DB/auth route throws "DATABASE_URL is not set". This script:
#   1. runs the 20 Drizzle migrations against Supabase
#   2. sets DATABASE_URL / AUTH_SECRET / NEXTAUTH_SECRET / AUTH_URL / NEXTAUTH_URL on BOTH Workers
#   3. verifies the public URLs
#
# No rebuild and no npm required. Double-click triage-pos-erp.cmd, or:
#   powershell -NoProfile -ExecutionPolicy Bypass -File triage-pos-erp.ps1

[CmdletBinding()]
param(
  [string]$DatabaseUrl,
  [string]$AuthSecret,
  [string]$NodePath,
  [switch]$SkipMigrate
)

$ErrorActionPreference = 'Stop'
$repo = $PSScriptRoot
$workers = @(
  @{ name = 'nalara-finansial';     url = 'https://erp.nalarafinansial.com' },
  @{ name = 'nalara-finansial-pos'; url = 'https://pos.nalarafinansial.com' }
)

Write-Host ''
Write-Host '  Nalara triage - ERP + POS environment fix' -ForegroundColor Yellow
Write-Host '  -----------------------------------------'

# Node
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

$wrangler = Join-Path $repo 'node_modules\wrangler\bin\wrangler.js'
$drizzle  = Join-Path $repo 'node_modules\drizzle-kit\bin.cjs'
if (-not (Test-Path $wrangler)) { throw 'wrangler missing: run npm ci in the repo (or ask the agent).' }
if (-not (Test-Path $drizzle))  { throw 'drizzle-kit missing: run npm ci in the repo (or ask the agent).' }

# Credentials
if (-not $DatabaseUrl) {
  Write-Host ''
  Write-Host '  Supabase -> Project Settings -> Database -> Connection string -> URI (Session pooler, port 5432).' -ForegroundColor Cyan
  Write-Host '  Paste the postgresql:// URI (not the https:// project URL):' -ForegroundColor Cyan
  $DatabaseUrl = Read-Host '  postgresql URI'
  $DatabaseUrl = $DatabaseUrl.Trim().Trim('"')
  if ($DatabaseUrl -match '^https?://') {
    throw 'That is the Supabase API URL, not a Postgres URI. Copy Project Settings -> Database -> Connection string -> URI (Session pooler, port 5432).'
  }
  if ($DatabaseUrl -notmatch '^postgres(ql)?://') {
    throw 'DATABASE_URL must start with postgresql:// - copy the URI from the Supabase dashboard.'
  }
  if ($DatabaseUrl -match '\[YOUR|YOUR-DATABASE-PASSWORD|\[PASSWORD\]') {
    throw 'The URI still contains a password placeholder. Copy the Session pooler URI from the Supabase dashboard - it already includes the real password.'
  }
  if ($DatabaseUrl -match '@db\.') {
    throw 'That is the direct database host (IPv6-only). Cloudflare Workers cannot reach it. Use the Session pooler URI (port 5432).'
  }
}
if (-not $DatabaseUrl) { throw 'DATABASE_URL is required.' }
if (-not $AuthSecret) {
  $bytes = New-Object byte[] 48
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  $rng.GetBytes($bytes)
  $AuthSecret = [Convert]::ToBase64String($bytes)
  Write-Host '  AUTH_SECRET: generated' -ForegroundColor DarkGray
}
$env:DATABASE_URL = $DatabaseUrl
$env:AUTH_SECRET = $AuthSecret
$env:NEXTAUTH_SECRET = $AuthSecret

# 0. read-only database pre-flight (writes a log the agent can read)
Write-Host ''
Write-Host '  [0/3] checking the database connection (read-only)' -ForegroundColor Yellow
$preflightOutput = & $NodePath (Join-Path $repo 'db-preflight.mjs') 2>&1
$preflightText = ($preflightOutput | Out-String)
$preflightText.Trim() -split "`n" | ForEach-Object {
  $line = $_.Trim()
  if ($line) { Write-Host ("        " + $line) -ForegroundColor DarkGray }
}

$logPath = Join-Path $repo 'triage.log'

# 0.5 baseline: if the schema exists but the journal is empty, record the migrations as applied
Write-Host ''
Write-Host '  [0.5/3] checking the migration baseline' -ForegroundColor Yellow
$baselineOutput = & $NodePath (Join-Path $repo 'baseline-migrations.mjs') 2>&1
$baselineText = ($baselineOutput | Out-String)
$baselineText.Trim() -split "`n" | ForEach-Object {
  $line = $_.Trim()
  if ($line) { Write-Host ("        " + $line) -ForegroundColor DarkGray }
}
Add-Content -Path $logPath -Value $baselineText -Encoding utf8
if ($LASTEXITCODE -ne 0) {
  Add-Content -Path $logPath -Value $baselineText -Encoding utf8
  throw 'Migration baseline failed - the BASELINE lines above say why (details in triage.log).'
}

$logPath = Join-Path $repo 'triage.log'
Add-Content -Path $logPath -Value ("--- run " + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + " ---") -Encoding utf8
Add-Content -Path $logPath -Value $preflightText -Encoding utf8
if ($LASTEXITCODE -ne 0) {
  throw 'Database pre-flight failed - the PREFLIGHT lines above say why. Details are in triage.log.'
}


# 1. migrations
if (-not $SkipMigrate) {
  Write-Host ''
  Write-Host '  [1/3] applying the database migrations' -ForegroundColor Yellow
  Push-Location (Join-Path $repo 'packages\db')
  try {
    $migrationOutput = & $NodePath $drizzle migrate 2>&1
    $migrationText = ($migrationOutput | Out-String)
    $migrationText.Trim() -split "`n" | Select-Object -Last 25 | ForEach-Object {
      $line = $_.Trim()
      if ($line) { Write-Host ("        " + $line) -ForegroundColor DarkGray }
    }
    if ($LASTEXITCODE -ne 0) {
      $reason = 'Unknown error. The migration output above has the details.'
      if ($migrationText -match '42P07|already exists') {
        $reason = 'The schema already exists but the migration journal is empty. Run baseline-migrations.cmd once, then run the triage again.'
      }
      if ($migrationText -match '28P01|password authentication failed') {
        $reason = 'The database password is wrong (or still the [YOUR-PASSWORD] placeholder). Reset it in Supabase -> Project Settings -> Database, then copy the Session pooler URI again.'
      } elseif ($migrationText -match '3D000|database .* does not exist') {
        $reason = 'The database named in the URI does not exist - the path must end in /postgres.'
      } elseif ($migrationText -match 'ENOTFOUND|EAI_AGAIN|ETIMEDOUT|ECONNREFUSED') {
        $reason = 'Cannot reach the database host. Use the Session pooler host (aws-0-<region>.pooler.supabase.com:5432), not db.<ref>.supabase.co (IPv6-only).'
      } elseif ($migrationText -match '42501|permission denied') {
        $reason = 'The database user lacks permission to create tables. Use the postgres.<project-ref> pooler user.'
      }
      Add-Content -Path $logPath -Value $migrationText -Encoding utf8
      throw ("Migration failed ($LASTEXITCODE). " + $reason)
    }
  } finally {
    Pop-Location
  }
} else {
  Write-Host '  [1/3] migrations skipped (-SkipMigrate)' -ForegroundColor DarkGray
}

# 2. worker secrets
Write-Host ''
Write-Host '  [2/3] setting Worker secrets' -ForegroundColor Yellow
foreach ($worker in $workers) {
  Write-Host ("        {0}" -f $worker.name) -ForegroundColor Cyan
  $pairs = [ordered]@{
    DATABASE_URL     = $DatabaseUrl
    AUTH_SECRET      = $AuthSecret
    NEXTAUTH_SECRET  = $AuthSecret
    AUTH_URL         = $worker.url
    NEXTAUTH_URL     = $worker.url
  }
  foreach ($key in $pairs.Keys) {
    $pairs[$key] | & $NodePath $wrangler secret put $key --name $worker.name
    if ($LASTEXITCODE -ne 0) { throw "could not set $key on $($worker.name)" }
  }
  Write-Host '          secrets set' -ForegroundColor DarkGray
}

# 3. verify
Write-Host ''
Write-Host '  [3/3] verifying' -ForegroundColor Yellow
Start-Sleep -Seconds 5
foreach ($worker in $workers) {
  foreach ($path in @('/login', '/api/auth/session', '/')) {
    $url = $worker.url + $path
    try {
      $response = Invoke-WebRequest -Uri $url -UseBasicParsing -MaximumRedirection 4 -TimeoutSec 30
      Write-Host ("        {0}{1} -> {2}" -f $worker.url, $path, $response.StatusCode) -ForegroundColor Green
    } catch {
      $status = $_.Exception.Response
      if ($status) { Write-Host ("        {0}{1} -> {2}" -f $worker.url, $path, [int]$status.StatusCode) -ForegroundColor Red }
      else { Write-Host ("        {0}{1} -> {2}" -f $worker.url, $path, $_.Exception.Message) -ForegroundColor Red }
    }
  }
}

Write-Host ''
Write-Host '  Done.' -ForegroundColor Green
Write-Host '  ERP:        https://erp.nalarafinansial.com/login' -ForegroundColor DarkGray
Write-Host '  Nalara POS: https://pos.nalarafinansial.com/login' -ForegroundColor DarkGray
Write-Host '  If a page still fails: wrangler tail nalara-finansial-pos' -ForegroundColor DarkGray
Write-Host ''
