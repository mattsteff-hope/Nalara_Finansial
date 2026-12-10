# Reconcile the live database schema with packages/db/src/schema.ts.
#
# Why: the Supabase database was originally created with `drizzle-kit push` from an OLDER
# schema, then the migration journal was baselined. Migrations 0015-0019 added columns and
# indexes (e.g. warehouses.kiosk_token) that were never applied, so POS pages fail with
# "Failed query: select ... kiosk_token ...".
#
# This runs `drizzle-kit push --force`, which makes the database match the current schema.
# It is additive for missing columns/tables, but --force auto-approves drizzle's data-loss
# statements too, so it can drop columns/tables that are no longer in schema.ts.
# Only run it while the database still holds test data.
$ErrorActionPreference = 'Stop'
$repo = $PSScriptRoot
$log = Join-Path $repo 'reconcile.log'

Write-Host ''
Write-Host '  Nalara schema reconciliation' -ForegroundColor Yellow
Write-Host '  ----------------------------'
Write-Host '  Supabase -> Project Settings -> Database -> Connection string -> URI (Session pooler, 5432)'
$DatabaseUrl = Read-Host '  postgresql URI'
$DatabaseUrl = $DatabaseUrl.Trim().Trim('"')
if (-not $DatabaseUrl) { throw 'No URI entered.' }
if ($DatabaseUrl -match '^https?://') { throw 'That is the Supabase API URL, not a Postgres URI.' }
if ($DatabaseUrl -notmatch '^postgres(ql)?://') { throw 'DATABASE_URL must start with postgresql://' }
if ($DatabaseUrl -match '\[YOUR|YOUR-DATABASE-PASSWORD') { throw 'The URI still contains a password placeholder.' }
if ($DatabaseUrl -match '@db\.') { throw 'Use the Session pooler host (aws-0-<region>.pooler.supabase.com:5432), not db.<ref>.' }

Write-Host ''
Write-Host '  This will make the database match schema.ts (adds missing columns/indexes).' -ForegroundColor Yellow
Write-Host '  It can also apply destructive statements (dropped columns/tables).' -ForegroundColor Yellow
Write-Host '  Do this only while the database holds test data.' -ForegroundColor Yellow
$answer = Read-Host '  Type YES to continue'
if ($answer -ne 'YES') { throw 'Aborted.' }

$nodePath = $null
$cmd = Get-Command node -ErrorAction SilentlyContinue
if ($cmd) { $nodePath = $cmd.Source }
if (-not $nodePath) {
  $candidate = Join-Path $env:USERPROFILE '.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe'
  if (Test-Path $candidate) { $nodePath = $candidate }
}
if (-not $nodePath) { throw 'node.exe not found.' }
$env:PATH = (Split-Path $nodePath -Parent) + ';' + $env:PATH
$env:DATABASE_URL = $DatabaseUrl

Push-Location (Join-Path $repo 'packages\db')
try {
  $output = & $nodePath (Join-Path $repo 'node_modules\drizzle-kit\bin.cjs') push --force --verbose 2>&1
  $exitCode = $LASTEXITCODE
  $text = ($output | Out-String)
  $text | Set-Content -Path $log -Encoding utf8
  Write-Host ''
  Write-Host $text -ForegroundColor Gray
  Write-Host ("  Log: {0}" -f $log) -ForegroundColor DarkGray
  if ($exitCode -ne 0) { throw "drizzle-kit push failed ($exitCode). See reconcile.log." }
} finally {
  Pop-Location
}

Write-Host ''
Write-Host '  Schema reconciled. Verifying the columns that were missing...' -ForegroundColor Yellow
$env:DATABASE_URL = $DatabaseUrl
$preflight = & $nodePath (Join-Path $repo 'db-preflight.mjs') 2>&1
$preflight | ForEach-Object { Write-Host ("  " + $_) -ForegroundColor Gray }
Add-Content -Path $log -Value $preflight -Encoding utf8
Write-Host ''
Write-Host '  Now reload pos.nalarafinansial.com and sign up / sign in again.' -ForegroundColor Green
