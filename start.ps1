# -----------------------------------------------------------------------------
# Bid Builder: one-command start for Windows.  Double-click start.cmd, or run:
#   powershell -ExecutionPolicy Bypass -File start.ps1 [stop|reset|-NoDocker]
#
# No questions are asked. The first run creates .env in demo mode (sample
# company, made-up Claude answers). To use real Claude, put the company's API
# key in .env (ANTHROPIC_API_KEY=...) and run it again.
#
# Docker Desktop is installed automatically when it's missing (Windows asks
# for permission once). If Docker can't be installed or started (no admin
# rights, blocked by IT, or a restart is needed), a private copy of Node.js is
# downloaded into .runtime instead, so the app still runs.
# -----------------------------------------------------------------------------
param([Parameter(Position = 0)][string]$Command = 'start', [switch]$NoDocker, [switch]$Docker)
$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$NodeMajor = 22
$NodeMirror = if ($env:NODE_MIRROR) { $env:NODE_MIRROR.TrimEnd('/') } else { 'https://nodejs.org/dist' }
$AppDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $AppDir
$PidFile = Join-Path $AppDir 'data\server.pid'
$EnvFile = Join-Path $AppDir '.env'

function Say($m)  { Write-Host "> $m" -ForegroundColor Cyan }
function Ok($m)   { Write-Host "OK $m" -ForegroundColor Green }
function Warn($m) { Write-Host "! $m" -ForegroundColor Yellow }
function Die($m)  { Write-Host "X $m" -ForegroundColor Red; exit 1 }
function Have($c) { [bool](Get-Command $c -ErrorAction SilentlyContinue) }

# -- Docker -------------------------------------------------------------------
function Test-Docker {
  if (-not (Have docker)) { return $false }
  & docker info *> $null; if ($LASTEXITCODE -ne 0) { return $false }
  & docker compose version *> $null; return ($LASTEXITCODE -eq 0)
}
function Wait-Docker([int]$Seconds) {
  $end = (Get-Date).AddSeconds($Seconds)
  while ((Get-Date) -lt $end) { if (Test-Docker) { return $true }; Start-Sleep 3 }
  return $false
}
$DockerExe = Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe'
function Refresh-Path { $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User') }
function Start-DockerDesktop {
  if (Test-Path $DockerExe) { Say 'Starting Docker Desktop...'; Start-Process $DockerExe; Refresh-Path; return (Wait-Docker 120) }
  return $false
}
function Install-DockerDesktop {
  Say "Docker isn't installed. Installing Docker Desktop now (Windows will ask for permission)..."
  try {
    if (Have winget) {
      & winget install -e --id Docker.DockerDesktop --accept-package-agreements --accept-source-agreements --silent
    } else {
      $arch = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'arm64' } else { 'amd64' }
      New-Item -ItemType Directory -Force (Join-Path $AppDir '.runtime') | Out-Null
      $inst = Join-Path $AppDir '.runtime\DockerDesktopInstaller.exe'
      Invoke-WebRequest "https://desktop.docker.com/win/main/$arch/Docker%20Desktop%20Installer.exe" -OutFile $inst
      Start-Process $inst -ArgumentList 'install', '--quiet', '--accept-license' -Verb RunAs -Wait
      Remove-Item $inst -ErrorAction SilentlyContinue
    }
  } catch { Warn "Docker install failed: $($_.Exception.Message)"; return $false }
  Refresh-Path
  if (Start-DockerDesktop) { return $true }
  Warn 'Docker Desktop was installed but is not running yet. It usually needs a restart the first time (to turn on WSL).'
  Warn 'After restarting, double-click start.cmd again and it will use Docker.'
  return $false
}
function Ensure-Docker {
  if (Test-Docker) { return $true }
  if (Start-DockerDesktop) { return $true }
  if (-not (Have docker) -and -not (Test-Path $DockerExe)) { return (Install-DockerDesktop) }
  return $false
}

# -- stop / reset -------------------------------------------------------------
function Stop-App {
  if (Test-Path $PidFile) { $p = Get-Content $PidFile; Stop-Process -Id $p -ErrorAction SilentlyContinue; Remove-Item $PidFile -ErrorAction SilentlyContinue; Ok 'Stopped.' }
  if ((Have docker) -and (Test-Docker)) { & docker compose down *> $null }
}
if ($Command -eq 'stop') { Stop-App; exit 0 }
if ($Command -eq 'reset') {
  Stop-App; Remove-Item -Recurse -Force (Join-Path $AppDir 'data') -ErrorAction SilentlyContinue
  if (Test-Docker) { & docker compose down -v *> $null }
  Ok 'All data deleted. Run start.cmd to begin again.'; exit 0
}

# -- .env: created automatically, demo mode by default ------------------------
function Get-Val($k) { if (-not (Test-Path $EnvFile)) { return '' }; $l = Get-Content $EnvFile | Where-Object { $_ -match "^$k=" } | Select-Object -First 1; if ($l) { return $l.Substring($k.Length + 1) } else { return '' } }
function Set-Val($k, $v) {
  $lines = @(Get-Content $EnvFile); $found = $false
  for ($i = 0; $i -lt $lines.Count; $i++) { if ($lines[$i] -match "^$k=") { $lines[$i] = "$k=$v"; $found = $true } }
  if (-not $found) { $lines += "$k=$v" }
  [IO.File]::WriteAllLines($EnvFile, $lines)
}
function Test-Port([int]$p) { $c = New-Object Net.Sockets.TcpClient; try { $c.Connect('127.0.0.1', $p); $true } catch { $false } finally { $c.Close() } }
function New-Secret { $b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); -join ($b | ForEach-Object { $_.ToString('x2') }) }

if (-not (Test-Path $EnvFile)) {
  Copy-Item (Join-Path $AppDir '.env.example') $EnvFile
  $port = 3000; while (Test-Port $port) { $port++ }
  Set-Val PORT $port; Set-Val APP_URL "http://localhost:$port"; Set-Val OIDC_REDIRECT_URI "http://localhost:$port/auth/callback"
  Set-Val SESSION_SECRET (New-Secret); Set-Val NODE_ENV development; Set-Val DATABASE_FILE ./data/bidbuilder.db
  Set-Val AUTH_MODE dev; Set-Val CLAUDE_MOCK true; Set-Val CLAUDE_ACCESS_MODE all
  Set-Val ADMIN_EMAILS laura.bennett@northwind.example; Set-Val ADMIN_GROUPS ''
  Ok 'Created .env in demo mode.'
}
if (-not (Get-Val ANTHROPIC_API_KEY) -and $env:ANTHROPIC_API_KEY) { Set-Val ANTHROPIC_API_KEY $env:ANTHROPIC_API_KEY }
if ((Get-Val ANTHROPIC_API_KEY) -and ((Get-Val CLAUDE_MOCK) -eq 'true')) { Set-Val CLAUDE_MOCK false; Ok 'Claude API key found: using real Claude.' }
$Port = Get-Val PORT; if (-not $Port) { $Port = 3000 }
$Url = "http://localhost:$Port"
$IsDemo = (Get-Val CLAUDE_MOCK) -eq 'true'

function Finish {
  $end = (Get-Date).AddSeconds(90); $up = $false
  while ((Get-Date) -lt $end) { try { Invoke-WebRequest "$Url/healthz" -UseBasicParsing -TimeoutSec 3 | Out-Null; $up = $true; break } catch { Start-Sleep 1 } }
  if (-not $up) { Die "The app didn't answer at $Url." }
  Ok "Bid Builder is running at $Url"
  Start-Process $Url
  if ($IsDemo) {
    Write-Host '  Demo mode: pick any person to sign in. Laura Bennett is the admin.'
    Write-Host '  For real Claude: add ANTHROPIC_API_KEY=... to .env, then run start.cmd again.'
  }
}

# -- 1st choice: Docker -------------------------------------------------------
if (-not $NoDocker) {
  if (Ensure-Docker) {
    Ok 'Docker is ready.'
    Say 'Starting Bid Builder in Docker...'
    & docker compose pull -q *> $null
    if ($LASTEXITCODE -ne 0) { Say 'Building the app image (first time only, a few minutes)...' }
    & docker compose up -d --build
    if ($LASTEXITCODE -eq 0) {
      if ($IsDemo) { & docker compose exec -T app node scripts/seed.js *> $null }
      Finish
      Write-Host '  Logs: docker compose logs -f     Stop: start.cmd stop'
      exit 0
    }
    if ($Docker) { Die "Docker couldn't start the app. Run: docker compose logs" }
    Warn "Docker couldn't build or start the app here (often a network that blocks Docker Hub)."
  } elseif ($Docker) { Die "Docker couldn't be installed or started." }
  Warn 'Using a private copy of Node.js instead.'
}

# -- 2nd choice: a private copy of Node.js (no admin rights needed) -----------
$NodeExe = $null
if (Have node) { $v = [int](& node -p "process.versions.node.split('.')[0]"); if ($v -ge 20) { $NodeExe = (Get-Command node).Source } }
$Private = Join-Path $AppDir '.runtime\node\node.exe'
if (-not $NodeExe -and (Test-Path $Private)) { $NodeExe = $Private }
if (-not $NodeExe) {
  $arch = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'arm64' } else { 'x64' }
  Say "Downloading a private copy of Node.js $NodeMajor into .runtime (about 30 MB, one time)..."
  try { $sums = (Invoke-WebRequest "$NodeMirror/latest-v$NodeMajor.x/SHASUMS256.txt" -UseBasicParsing).Content } catch { Die "Couldn't reach $NodeMirror. If your network blocks it, set NODE_MIRROR to an internal mirror." }
  $line = ($sums -split "`n") | Where-Object { $_ -match "  (node-v[0-9.]+-win-$arch\.zip)$" } | Select-Object -First 1
  if (-not $line) { Die "No Node.js download found for win-$arch." }
  $want, $file = ($line.Trim() -split '\s+')
  $rt = Join-Path $AppDir '.runtime'; New-Item -ItemType Directory -Force $rt | Out-Null
  $zip = Join-Path $rt $file
  Invoke-WebRequest "$NodeMirror/latest-v$NodeMajor.x/$file" -OutFile $zip -UseBasicParsing
  if ((Get-FileHash $zip -Algorithm SHA256).Hash.ToLower() -ne $want.ToLower()) { Remove-Item $zip; Die "The download didn't match its checksum. Try again." }
  $tmp = Join-Path $rt 'unzip'; Remove-Item -Recurse -Force $tmp, (Join-Path $rt 'node') -ErrorAction SilentlyContinue
  Expand-Archive $zip -DestinationPath $tmp; Move-Item (Get-ChildItem $tmp | Select-Object -First 1).FullName (Join-Path $rt 'node')
  Remove-Item -Recurse -Force $tmp, $zip
  $NodeExe = $Private
  Ok "Node.js $(& $NodeExe -v) ready."
}
$env:Path = (Split-Path $NodeExe) + ';' + $env:Path

$lockMarker = Join-Path $AppDir 'node_modules\.package-lock.json'
if (-not (Test-Path $lockMarker) -or ((Get-Item (Join-Path $AppDir 'package-lock.json')).LastWriteTime -gt (Get-Item $lockMarker).LastWriteTime)) {
  Say "Installing the app's packages (first time only)..."
  & npm ci --omit=dev --no-audit --no-fund --loglevel=error
  if ($LASTEXITCODE -ne 0) { Die 'Package install failed. npm needs to reach registry.npmjs.org.' }
}

if ((Test-Path $PidFile) -and (Get-Process -Id (Get-Content $PidFile) -ErrorAction SilentlyContinue)) { Ok 'Already running.'; Finish; exit 0 }
New-Item -ItemType Directory -Force (Join-Path $AppDir 'data') | Out-Null
$db = Join-Path $AppDir ((Get-Val DATABASE_FILE) -replace '^\./', '')
if ($IsDemo -and -not (Test-Path $db)) { & node scripts/seed.js *> $null; Ok 'Loaded the sample company.' }
Say 'Starting Bid Builder...'
$log = Join-Path $AppDir 'data\server.log'
$proc = Start-Process -FilePath $NodeExe -ArgumentList 'server/index.js' -WorkingDirectory $AppDir -WindowStyle Hidden -RedirectStandardOutput $log -RedirectStandardError (Join-Path $AppDir 'data\server.err.log') -PassThru
Set-Content $PidFile $proc.Id
Start-Sleep 2
if ($proc.HasExited) { Get-Content (Join-Path $AppDir 'data\server.err.log') -Tail 20; Die 'The app stopped right away. The lines above say why.' }
Finish
Write-Host '  Logs: data\server.log     Stop: start.cmd stop'
