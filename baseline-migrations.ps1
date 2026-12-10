# Baseline the migration journal for a database whose schema already exists.
# Read the output; it writes baseline.log so the agent can inspect it too.
$ErrorActionPreference = 'Stop'
$repo = $PSScriptRoot
$log = Join-Path $repo 'baseline.log'

Write-Host ''
Write-Host '  Nalara migration baseline' -ForegroundColor Yellow
Write-Host '  ------------------------'
Write-Host '  Paste the same Session pooler URI used by the triage:'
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

$output = & $nodePath (Join-Path $repo 'baseline-migrations.mjs') 2>&1
$text = ($output | Out-String)
$text | Set-Content -Path $log -Encoding utf8
Write-Host ''
Write-Host $text -ForegroundColor Gray
Write-Host ''
Write-Host ("  Log: {0}" -f $log) -ForegroundColor DarkGray
if ($LASTEXITCODE -ne 0) { throw 'Baseline failed - see the lines above.' }
Write-Host '  Now run triage-pos-erp.cmd again (migrations will be a no-op).' -ForegroundColor Green
Write-Host ''
