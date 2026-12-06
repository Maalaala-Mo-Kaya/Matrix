<#
.SYNOPSIS
  Starts the Sched Matrix backend and frontend in this one window (called by run.bat after its checks).

.DESCRIPTION
  Both servers share this console, so their output appears here. When both answer, a banner shows
  where they run. Ctrl+C (or closing the window) stops both. Vite uses --strictPort: if 5173 is taken
  it stops instead of moving to another port, because the backend only accepts changes from the
  origins in ALLOWED_ORIGINS (5173 by default).

.PARAMETER Uv            Path to uv.exe (run.bat finds it).
.PARAMETER BackendPort   Backend port (defaults to port from frontend\.env API_URL).
.PARAMETER FrontendPort  Frontend port (defaults to PORT in frontend\.env).
#>
param(
    [string]$Uv = 'uv',
    [int]$BackendPort = 0,
    [int]$FrontendPort = 0
)

$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$Hostname = '127.0.0.1'

function Read-DotEnv([string]$Path) {
    $map = @{}
    if (Test-Path $Path) {
        foreach ($line in [IO.File]::ReadAllLines($Path)) {
            if ($line -match '^\s*([^#=\s]+)\s*=\s*(.*)$') {
                $map[$matches[1]] = $matches[2].Trim()
            }
        }
    }
    return $map
}

$feEnv = Read-DotEnv (Join-Path $Root 'frontend\.env')
if ($BackendPort -le 0 -and $feEnv['API_URL'] -match ':(\d+)(?:/|$)') {
    $BackendPort = [int]$matches[1]
}
if ($FrontendPort -le 0 -and $feEnv['PORT'] -match '^\d+$') {
    $FrontendPort = [int]$feEnv['PORT']
}
if ($BackendPort -le 0) { $BackendPort = 8000 }
if ($FrontendPort -le 0) { $FrontendPort = 5173 }

function Test-PortBusy([int]$Port) {
    $null -ne (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
}

function Test-Url([string]$Url) {
    try {
        $r = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2
        return $r.StatusCode -lt 500
    } catch {
        return $false
    }
}

function Stop-Tree($Process) {
    if ($Process -and -not $Process.HasExited) {
        & taskkill.exe /T /F /PID $Process.Id 2>&1 | Out-Null
    }
}

foreach ($port in $BackendPort, $FrontendPort) {
    if (Test-PortBusy $port) {
        Write-Host ''
        Write-Host "Port $port is already in use, probably by another run.bat window." -ForegroundColor Yellow
        Write-Host 'Close that window (or stop the process on that port), then run run.bat again.'
        exit 1
    }
}

Write-Host 'Starting the backend and the frontend in this window ...'
$backend = Start-Process -FilePath $Uv -NoNewWindow -PassThru `
    -WorkingDirectory (Join-Path $Root 'backend') `
    -ArgumentList 'run', 'fastapi', 'dev', 'main.py', '--port', $BackendPort, '--host', $Hostname
$frontend = Start-Process -FilePath 'cmd.exe' -NoNewWindow -PassThru `
    -WorkingDirectory (Join-Path $Root 'frontend') `
    -ArgumentList '/c', "npm run dev -- --host $Hostname --port $FrontendPort --strictPort"

$frontendUrl = "http://${Hostname}:$FrontendPort"
$backendUrl = "http://${Hostname}:$BackendPort"

try {
    # Wait until both answer (the first start can take a while), or one of them exits.
    $deadline = (Get-Date).AddSeconds(120)
    $backendUp = $false
    $frontendUp = $false
    while (-not ($backendUp -and $frontendUp)) {
        if ($backend.HasExited) { throw 'The backend stopped while starting. Read its messages above.' }
        if ($frontend.HasExited) { throw 'The frontend stopped while starting. Read its messages above.' }
        if ((Get-Date) -gt $deadline) { throw 'The servers did not answer within 2 minutes.' }
        Start-Sleep -Milliseconds 700
        if (-not $backendUp) { $backendUp = Test-Url "$backendUrl/api/health" }
        if (-not $frontendUp) { $frontendUp = Test-Url "$frontendUrl/" }
    }

    $logo = @'

   ____       _              _   __  __       _        _
  / ___|  ___| |__   ___  __| | |  \/  | __ _| |_ _ __(_)_  __
  \___ \ / __| '_ \ / _ \/ _` | | |\/| |/ _` | __| '__| \ \/ /
   ___) | (__| | | |  __/ (_| | | |  | | (_| | |_| |  | |>  <
  |____/ \___|_| |_|\___|\__,_| |_|  |_|\__,_|\__|_|  |_/_/\_\

'@
    $rows = @(
        "Frontend   $frontendUrl",
        "Backend    $backendUrl   (API at /api)",
        "API docs   $backendUrl/docs",
        '',
        'Open the frontend in a browser. Ctrl+C stops both.'
    )
    $width = ($rows | Measure-Object -Property Length -Maximum).Maximum + 4
    $edge = '  +' + ('-' * $width) + '+'
    $box = @($edge) + ($rows | ForEach-Object { '  |  ' + $_.PadRight($width - 2) + '|' }) + @($edge, '')
    $banner = $logo + [Environment]::NewLine + ($box -join [Environment]::NewLine)
    Write-Host $banner -ForegroundColor Cyan

    # Keep this window running while both servers are up.
    while (-not $backend.HasExited -and -not $frontend.HasExited) {
        Start-Sleep -Seconds 1
    }
    if ($backend.HasExited) { Write-Host 'The backend stopped.' -ForegroundColor Yellow }
    if ($frontend.HasExited) { Write-Host 'The frontend stopped.' -ForegroundColor Yellow }
} catch {
    Write-Host ''
    Write-Host $_.Exception.Message -ForegroundColor Yellow
    exit 1
} finally {
    # Runs on Ctrl+C too: never leave a server running without its window.
    Stop-Tree $backend
    Stop-Tree $frontend
}
