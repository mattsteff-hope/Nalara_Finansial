# Database diagnosis only - no writes, no secrets, no migrations.
# Writes the result to db-diagnose.log so the agent can read it.
$ErrorActionPreference = 'Stop'
$repo = $PSScriptRoot
$log = Join-Path $repo 'db-diagnose.log'

Write-Host ''
Write-Host '  Nalara DB pre-flight (read-only)' -ForegroundColor Yellow
Write-Host '  -------------------------------'
Write-Host '  Supabase -> Project Settings -> Database -> Connection string -> URI (Session pooler, 5432)'
Write-Host '  Paste the postgresql:// URI (real password, not the placeholder):'
$DatabaseUrl = Read-Host '  postgresql URI'
$DatabaseUrl = $DatabaseUrl.Trim().Trim('"')
if (-not $DatabaseUrl) { throw 'No URI entered.' }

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

$output = & $nodePath (Join-Path $repo 'db-preflight.mjs') 2>&1
$text = ($output | Out-String)
$text | Set-Content -Path $log -Encoding utf8
Write-Host ''
Write-Host $text -ForegroundColor Gray
Write-Host ''
Write-Host ("  Log written to: {0}" -f $log) -ForegroundColor DarkGray
Write-Host ''
