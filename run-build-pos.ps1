# Runs the Nalara POS brand build + deploy outside the agent sandbox.
# Invoked by the scheduled task "Nalara POS Brand Build"; writes everything to build.log.
$ErrorActionPreference = 'Stop'
$repo = $PSScriptRoot
$log = Join-Path $repo 'build.log'
$envFile = Join-Path $repo '.env.deploy'

function Log([string]$message) {
  Add-Content -Path $log -Value $message -Encoding utf8
}

"=== build start $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') ===" | Set-Content -Path $log -Encoding utf8

try {
  if (-not (Test-Path $envFile)) { throw "missing $envFile" }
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
    $candidate = Join-Path $env:USERPROFILE '.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe'
    if (Test-Path $candidate) { $nodePath = $candidate }
  }
  if (-not $nodePath -or -not (Test-Path $nodePath)) { throw 'node.exe not found' }
  $env:PATH = (Split-Path $nodePath -Parent) + ';' + $env:PATH
  Log "node: $nodePath"

  $npmCli = Join-Path $repo 'tools\npm\bin\npm-cli.js'
  if (-not (Test-Path $npmCli)) { throw 'tools\npm missing' }

  # OpenNext calls `npm run build` internally; this machine has no npm.exe, so expose a shim.
  $shimDir = Join-Path $repo 'tools\npm-shim'
  New-Item -ItemType Directory -Force -Path $shimDir | Out-Null
  Set-Content -Path (Join-Path $shimDir 'npm.cmd') -Value ("@echo off`r`n`"{0}`" `"{1}`" %*" -f $nodePath, $npmCli) -Encoding ascii
  $npxCli = Join-Path $repo 'tools\npm\bin\npx-cli.js'
  if (Test-Path $npxCli) {
    Set-Content -Path (Join-Path $shimDir 'npx.cmd') -Value ("@echo off`r`n`"{0}`" `"{1}`" %*" -f $nodePath, $npxCli) -Encoding ascii
  }
  $env:PATH = $shimDir + ';' + $env:PATH
  Log "npm shim: $shimDir"

  # clear Turbopack/Next caches so no stale package.json or font map survives
  foreach ($cache in @((Join-Path $repo 'apps\\pos\\.next'), (Join-Path $repo 'apps\\pos\\.open-next'))) {
    if (Test-Path $cache) { Remove-Item -Recurse -Force $cache -ErrorAction SilentlyContinue }
  }
  Log 'cleared .next/.open-next caches'

  $env:OPENNEXT_SKIP_PLATFORM_PROXY = '1'
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $repo 'patch-opennext-windows.ps1') | ForEach-Object { Log ([string]$_) }
  $env:NEXT_PUBLIC_APP_URL = 'https://nalarafinansial.com'
  $env:NEXT_PUBLIC_POS_APP_URL = 'https://pos.nalarafinansial.com'
  Log 'building with OpenNext...'

  Push-Location $repo
  $previousErrorAction = $ErrorActionPreference
  try {
    # native tools write warnings to stderr; do not treat those as terminating errors
    $ErrorActionPreference = 'Continue'
    $output = & $nodePath $npmCli run deploy -w '@nalara/pos' 2>&1
    $exitCode = $LASTEXITCODE
    $output | ForEach-Object { Log ([string]$_) }
  } finally {
    $ErrorActionPreference = $previousErrorAction
    Pop-Location
  }

  Log "=== build exit code: $exitCode ==="
  if ($exitCode -ne 0) { exit $exitCode }

  Log 'verifying https://pos.nalarafinansial.com ...'
  Start-Sleep -Seconds 6
  foreach ($path in @('/login', '/api/auth/session', '/brand/lockup.png')) {
    $url = 'https://pos.nalarafinansial.com' + $path
    try {
      $response = Invoke-WebRequest -Uri $url -UseBasicParsing -MaximumRedirection 4 -TimeoutSec 30
      Log ("  {0} -> {1}" -f $path, $response.StatusCode)
    } catch {
      $status = $_.Exception.Response
      if ($status) { Log ("  {0} -> {1}" -f $path, [int]$status.StatusCode) }
      else { Log ("  {0} -> {1}" -f $path, $_.Exception.Message) }
    }
  }
  Log '=== build finished ==='
  exit 0
} catch {
  Log ("ERROR: " + $_.Exception.Message)
  Log '=== build failed ==='
  exit 1
}
