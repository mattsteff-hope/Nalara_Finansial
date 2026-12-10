# Read-only DB inspection for the POS signup failure (writes db-schema-check.log).
$ErrorActionPreference = 'Stop'
$repo = $PSScriptRoot
$log = Join-Path $repo 'db-schema-check.log'

Write-Host ''
Write-Host '  Nalara DB schema check (read-only)' -ForegroundColor Yellow
Write-Host '  ----------------------------------'
Write-Host '  Paste the Session pooler postgresql:// URI:'
$DatabaseUrl = Read-Host '  postgresql URI'
$DatabaseUrl = $DatabaseUrl.Trim().Trim('"')
if (-not $DatabaseUrl) { throw 'No URI entered.' }
if ($DatabaseUrl -match '^https?://') { throw 'That is the Supabase API URL, not a Postgres URI.' }
if ($DatabaseUrl -notmatch '^postgres(ql)?://') { throw 'DATABASE_URL must start with postgresql://' }
if ($DatabaseUrl -match '\[YOUR|YOUR-DATABASE-PASSWORD') { throw 'The URI still contains a password placeholder.' }
if ($DatabaseUrl -match '@db\.') { throw 'Use the Session pooler host (aws-0-<region>.pooler.supabase.com:5432), not db.<ref>.' }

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

$output = & $nodePath (Join-Path $repo 'db-schema-check.mjs') 2>&1
$text = ($output | Out-String)
$text | Set-Content -Path $log -Encoding utf8
Write-Host ''
Write-Host $text -ForegroundColor Gray
Write-Host ''
Write-Host ("  Log: {0}" -f $log) -ForegroundColor DarkGray
Write-Host ''
