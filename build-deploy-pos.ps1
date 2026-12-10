# Build + deploy Nalara POS using credentials stored in .env.deploy.
# Double-click build-deploy-pos.cmd, or run this file with PowerShell.
# Prerequisite: migrations applied and Worker secrets set (the agent does that first).

$ErrorActionPreference = 'Stop'
$repo = $PSScriptRoot
$envFile = Join-Path $repo '.env.deploy'

Write-Host ''
Write-Host '  Nalara POS - build + deploy' -ForegroundColor Yellow
Write-Host '  ---------------------------'

if (-not (Test-Path $envFile)) {
  throw "Missing $envFile. Ask the agent to write it (it needs DATABASE_URL)."
}
foreach ($line in Get-Content $envFile) {
  $trimmed = $line.Trim()
  if (-not $trimmed -or $trimmed.StartsWith('#')) { continue }
  $idx = $trimmed.IndexOf('=')
  if ($idx -lt 1) { continue }
  $key = $trimmed.Substring(0, $idx).Trim()
  $value = $trimmed.Substring($idx + 1).Trim().Trim('"')
  [Environment]::SetEnvironmentVariable($key, $value, 'Process')
}

$nodePath = $env:NODE_EXE
if (-not $nodePath -or -not (Test-Path $nodePath)) {
  $cmd = Get-Command node -ErrorAction SilentlyContinue
  if ($cmd) { $nodePath = $cmd.Source }
}
if (-not $nodePath) {
  $candidate = Join-Path $env:USERPROFILE '.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe'
  if (Test-Path $candidate) { $nodePath = $candidate }
}
if (-not $nodePath -or -not (Test-Path $nodePath)) { throw 'node.exe not found. Set NODE_EXE in .env.deploy.' }
$env:PATH = (Split-Path $nodePath -Parent) + ';' + $env:PATH

$npmCli = Join-Path $repo 'tools\npm\bin\npm-cli.js'
if (-not (Test-Path $npmCli)) { throw 'tools\npm missing: ask the agent to rebundle it.' }

$env:NEXT_PUBLIC_APP_URL = 'https://nalarafinansial.com'
$env:NEXT_PUBLIC_POS_APP_URL = 'https://pos.nalarafinansial.com'

Write-Host '  building with OpenNext (2-4 min)...' -ForegroundColor Yellow
Push-Location $repo
try {
  & $nodePath $npmCli run deploy -w '@nalara/pos'
  if ($LASTEXITCODE -ne 0) { throw "deploy failed ($LASTEXITCODE)." }
} finally {
  Pop-Location
}

Write-Host ''
Write-Host '  verifying' -ForegroundColor Yellow
Start-Sleep -Seconds 6
foreach ($path in @('/login', '/api/auth/session', '/')) {
  $url = 'https://pos.nalarafinansial.com' + $path
  try {
    $response = Invoke-WebRequest -Uri $url -UseBasicParsing -MaximumRedirection 3 -TimeoutSec 30
    Write-Host ("    {0} -> {1}" -f $path, $response.StatusCode) -ForegroundColor Green
  } catch {
    $status = $_.Exception.Response
    if ($status) { Write-Host ("    {0} -> {1}" -f $path, [int]$status.StatusCode) -ForegroundColor Red }
    else { Write-Host ("    {0} -> {1}" -f $path, $_.Exception.Message) -ForegroundColor Red }
  }
}
Write-Host ''
Write-Host '  Done. Open https://pos.nalarafinansial.com' -ForegroundColor Green
Write-Host ''
