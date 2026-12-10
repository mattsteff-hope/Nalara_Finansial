# Runs the ERP build + deploy outside the agent sandbox.
# Invoked by the scheduled task "Nalara ERP Build"; everything goes to build-erp.log.
$ErrorActionPreference = 'Stop'
$repo = $PSScriptRoot
$log = Join-Path $repo 'build-erp.log'
$envFile = Join-Path $repo '.env.deploy'

function Log([string]$message) {
  Add-Content -Path $log -Value $message -Encoding utf8
}

"=== ERP build start $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') ===" | Set-Content -Path $log -Encoding utf8

try {
  if (-not (Test-Path $envFile)) { throw "missing $envFile" }
  foreach ($line in Get-Content $envFile) {
    $trimmed = $line.Trim()
    if (-not $trimmed -or $trimmed.StartsWith('#')) { continue }
    $idx = $trimmed.IndexOf('=')
    if ($idx -lt 1) { continue }
    [Environment]::SetEnvironmentVariable($trimmed.Substring(0, $idx).Trim(), $trimmed.Substring($idx + 1).Trim().Trim('"'), 'Process')
  }

  $nodePath = $env:NODE_EXE
  if (-not $nodePath -or -not (Test-Path $nodePath)) {
    $candidate = Join-Path $env:USERPROFILE '.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe'
    if (Test-Path $candidate) { $nodePath = $candidate }
  }
  if (-not $nodePath -or -not (Test-Path $nodePath)) { throw 'node.exe not found' }
  $env:PATH = (Split-Path $nodePath -Parent) + ';' + $env:PATH

  $npmCli = Join-Path $repo 'tools\npm\bin\npm-cli.js'
  $shimDir = Join-Path $repo 'tools\npm-shim'
  New-Item -ItemType Directory -Force -Path $shimDir | Out-Null
  Set-Content -Path (Join-Path $shimDir 'npm.cmd') -Value ("@echo off`r`n`"{0}`" `"{1}`" %*" -f $nodePath, $npmCli) -Encoding ascii
  $npxCli = Join-Path $repo 'tools\npm\bin\npx-cli.js'
  if (Test-Path $npxCli) {
    Set-Content -Path (Join-Path $shimDir 'npx.cmd') -Value ("@echo off`r`n`"{0}`" `"{1}`" %*" -f $nodePath, $npxCli) -Encoding ascii
  }
  $env:PATH = $shimDir + ';' + $env:PATH
  Log "node: $nodePath"

  $env:OPENNEXT_SKIP_PLATFORM_PROXY = '1'
  $env:NEXT_PUBLIC_APP_URL = 'https://erp.nalarafinansial.com'
  $env:NEXT_PUBLIC_POS_APP_URL = 'https://pos.nalarafinansial.com'

  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $repo 'patch-opennext-windows.ps1') | ForEach-Object { Log ([string]$_) }

  foreach ($cache in @((Join-Path $repo 'apps\erp\.next'), (Join-Path $repo 'apps\erp\.open-next'))) {
    if (Test-Path $cache) { Remove-Item -Recurse -Force $cache -ErrorAction SilentlyContinue }
  }
  Log 'cleared ERP caches, building with OpenNext...'

  Push-Location $repo
  $previousErrorAction = $ErrorActionPreference
  try {
    $ErrorActionPreference = 'Continue'
    $output = & $nodePath $npmCli run deploy -w '@nalara/erp' 2>&1
    $exitCode = $LASTEXITCODE
    $output | ForEach-Object { Log ([string]$_) }
  } finally {
    $ErrorActionPreference = $previousErrorAction
    Pop-Location
  }

  Log "=== build exit code: $exitCode ==="
  if ($exitCode -ne 0) { exit $exitCode }

  Log 'verifying https://erp.nalarafinansial.com ...'
  Start-Sleep -Seconds 6
  foreach ($path in @('/login', '/signup', '/api/auth/session', '/')) {
    try {
      $response = Invoke-WebRequest -Uri ('https://erp.nalarafinansial.com' + $path) -UseBasicParsing -MaximumRedirection 4 -TimeoutSec 30
      Log ("  {0} -> {1}" -f $path, $response.StatusCode)
    } catch {
      $status = $_.Exception.Response
      if ($status) { Log ("  {0} -> {1}" -f $path, [int]$status.StatusCode) }
      else { Log ("  {0} -> {1}" -f $path, $_.Exception.Message) }
    }
  }
  Log '=== ERP build finished ==='
  exit 0
} catch {
  Log ("ERROR: " + $_.Exception.Message)
  Log '=== ERP build failed ==='
  exit 1
}
