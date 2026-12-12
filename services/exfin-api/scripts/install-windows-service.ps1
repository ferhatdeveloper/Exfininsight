# EXFIN API — Windows Service kurulumu (NSSM tercih; pywin32 alternatif)
# Yönetici PowerShell: .\scripts\install-windows-service.ps1
# Port: -Port parametresi veya .env içindeki API_PORT / PORT / UVICORN_PORT (varsayılan 8000)
# Logo Object varsayılan kapalı; havuz sorguları MSSQL ile çalışır (Object meşgul edilmez).

param(
    [string]$ServiceName = "ExfinApi",
    [string]$DisplayName = "EXFIN Insight API",
    [string]$PythonExe = "",
    [int]$Port = 0
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

function Read-EnvPort {
    param([string]$EnvPath)
    if (-not (Test-Path $EnvPath)) { return 0 }
    $api = 0; $p = 0; $uv = 0
    Get-Content $EnvPath | ForEach-Object {
        if ($_ -match '^\s*API_PORT\s*=\s*(\d+)') { $api = [int]$Matches[1] }
        elseif ($_ -match '^\s*PORT\s*=\s*(\d+)') { $p = [int]$Matches[1] }
        elseif ($_ -match '^\s*UVICORN_PORT\s*=\s*(\d+)') { $uv = [int]$Matches[1] }
    }
    if ($api -gt 0) { return $api }
    if ($p -gt 0) { return $p }
    if ($uv -gt 0) { return $uv }
    return 0
}

if ($Port -le 0) {
    $Port = Read-EnvPort (Join-Path $Root ".env")
}
if ($Port -le 0) {
    $Port = Read-EnvPort (Join-Path $Root ".env.example")
}
if ($Port -le 0) { $Port = 8000 }

if (-not $PythonExe) {
    $cmd = Get-Command python -ErrorAction SilentlyContinue
    if ($cmd) { $PythonExe = $cmd.Source }
    if (-not $PythonExe) {
        $cmd = Get-Command py -ErrorAction SilentlyContinue
        if ($cmd) { $PythonExe = $cmd.Source }
    }
}
if (-not $PythonExe) {
    Write-Error "Python bulunamadi. PATH'e ekleyin veya -PythonExe verin."
}

Write-Host "Root: $Root"
Write-Host "Python: $PythonExe"
Write-Host "Port: $Port (API_PORT/PORT/UVICORN_PORT veya -Port)"

$envFile = Join-Path $Root ".env"
$envExample = Join-Path $Root ".env.example"
if (-not (Test-Path $envFile) -and (Test-Path $envExample)) {
    Copy-Item $envExample $envFile
    Write-Host "Created .env from .env.example — MSSQL_* doldurun; LOGO_OBJECT_ENABLED=false kalsin." -ForegroundColor Yellow
}

& $PythonExe -m pip install -r requirements.txt
if ($LASTEXITCODE -ne 0) { Write-Error "pip install basarisiz" }

New-Item -ItemType Directory -Force -Path (Join-Path $Root "logs") | Out-Null

$Nssm = Get-Command nssm -ErrorAction SilentlyContinue
if ($Nssm) {
    Write-Host "NSSM ile servis kuruluyor: $ServiceName"
    & nssm stop $ServiceName 2>$null
    & nssm remove $ServiceName confirm 2>$null
    & nssm install $ServiceName $PythonExe "-m" "uvicorn" "app.main:app" "--host" "0.0.0.0" "--port" "$Port"
    & nssm set $ServiceName AppDirectory $Root
    & nssm set $ServiceName DisplayName $DisplayName
    & nssm set $ServiceName Description "EXFIN Insight FastAPI — havuz+MSSQL; Logo Object opsiyonel/kapali"
    & nssm set $ServiceName Start SERVICE_AUTO_START
    & nssm set $ServiceName AppStdout (Join-Path $Root "logs\service.out.log")
    & nssm set $ServiceName AppStderr (Join-Path $Root "logs\service.err.log")
    & nssm set $ServiceName AppRotateFiles 1
    & nssm set $ServiceName AppEnvironmentExtra "PYTHONUNBUFFERED=1" "API_PORT=$Port" "PORT=$Port"
    & nssm start $ServiceName
    Write-Host "Tamam. Durum: nssm status $ServiceName"
    Write-Host "Health: http://127.0.0.1:$Port/api/v1/health"
    Write-Host "Havuz: GET http://127.0.0.1:$Port/api/v1/queries  (Object cagrilmaz)"
} else {
    Write-Host "NSSM yok — pywin32 service kullaniliyor (port .env API_PORT/PORT/UVICORN_PORT)."
    Write-Host "Ipucu: choco install nssm  veya https://nssm.cc"
    & $PythonExe (Join-Path $Root "scripts\windows_service.py") install
    & $PythonExe (Join-Path $Root "scripts\windows_service.py") start
    Write-Host "Health: http://127.0.0.1:$Port/api/v1/health"
}
