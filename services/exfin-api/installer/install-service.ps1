# EXFIN API Windows Service — RetailEX tarzı hafif kurulum
# NSIS / WinForms Setup bunu cagirir.
param(
    [int]$Port = 0,
    [switch]$NonInteractive,
    [switch]$Uninstall,
    [switch]$Status
)

$ErrorActionPreference = "Stop"
$ServiceName = "ExfinApi"
$Root = if ($env:EXFIN_API_HOME) { $env:EXFIN_API_HOME } else { Split-Path -Parent $MyInvocation.MyCommand.Path }
Set-Location $Root

function Read-EnvPort([string]$EnvPath) {
    if (-not (Test-Path $EnvPath)) { return 0 }
    $api = 0; $p = 0
    Get-Content $EnvPath | ForEach-Object {
        if ($_ -match '^\s*API_PORT\s*=\s*(\d+)') { $api = [int]$Matches[1] }
        elseif ($_ -match '^\s*PORT\s*=\s*(\d+)') { $p = [int]$Matches[1] }
    }
    if ($api -gt 0) { return $api }
    if ($p -gt 0) { return $p }
    return 0
}

if ($Status) {
    sc.exe query $ServiceName
    exit 0
}

if ($Uninstall) {
    sc.exe stop $ServiceName 2>$null | Out-Null
    Start-Sleep -Seconds 1
    $nssm = Get-Command nssm -ErrorAction SilentlyContinue
    if ($nssm) {
        & nssm remove $ServiceName confirm 2>$null
    } else {
        sc.exe delete $ServiceName 2>$null | Out-Null
    }
    Write-Host "Service removed: $ServiceName"
    exit 0
}

if ($Port -le 0) { $Port = Read-EnvPort (Join-Path $Root ".env") }
if ($Port -le 0) { $Port = 8000 }

New-Item -ItemType Directory -Force -Path (Join-Path $Root "logs") | Out-Null

# Runtime binary priority: ExfinApi.exe (embedded) > python run.py
$ApiExe = Join-Path $Root "ExfinApi.exe"
$RunPy = Join-Path $Root "run.py"
$Python = $null
$cmd = Get-Command python -ErrorAction SilentlyContinue
if ($cmd) { $Python = $cmd.Source }

$nssm = Get-Command nssm -ErrorAction SilentlyContinue

if ($nssm) {
    & nssm stop $ServiceName 2>$null | Out-Null
    & nssm remove $ServiceName confirm 2>$null | Out-Null

    if (Test-Path $ApiExe) {
        & nssm install $ServiceName $ApiExe
        & nssm set $ServiceName AppParameters "--host 0.0.0.0 --port $Port"
    } elseif ($Python -and (Test-Path $RunPy)) {
        & nssm install $ServiceName $Python "-m" "uvicorn" "app.main:app" "--host" "0.0.0.0" "--port" "$Port"
    } else {
        Write-Error "Ne ExfinApi.exe ne python+run.py bulundu: $Root"
    }

    & nssm set $ServiceName AppDirectory $Root
    & nssm set $ServiceName DisplayName "EXFIN Insight API"
    & nssm set $ServiceName Description "EXFIN Insight API — MSSQL pool; Logo Object optional"
    & nssm set $ServiceName Start SERVICE_AUTO_START
    & nssm set $ServiceName AppStdout (Join-Path $Root "logs\service.out.log")
    & nssm set $ServiceName AppStderr (Join-Path $Root "logs\service.err.log")
    & nssm set $ServiceName AppRotateFiles 1
    & nssm set $ServiceName AppEnvironmentExtra "PYTHONUNBUFFERED=1" "API_PORT=$Port" "PORT=$Port" "EXFIN_API_HOME=$Root"
    & nssm start $ServiceName
    Write-Host "OK nssm $ServiceName port=$Port"
    Write-Host "Health http://127.0.0.1:$Port/api/v1/health"
    exit 0
}

# Fallback: sc.exe + cmd wrapper (no NSSM)
# Batch dosyasini here-string ile yazma: acilis satirindaki batch echo
# token'i, kapanis indent bozulunca PowerShell splatting sanir.
$wrapper = Join-Path $Root "start-api.cmd"
$echoOff = '@' + 'echo off'
$cmdLines = @(
    $echoOff
    ('cd /d "' + $Root + '"')
    ('set API_PORT=' + $Port)
    ('set PORT=' + $Port)
    ('set EXFIN_API_HOME=' + $Root)
)
if (Test-Path $ApiExe) {
    $cmdLines += ('"' + $ApiExe + '" --host 0.0.0.0 --port ' + $Port)
} elseif ($Python -and (Test-Path $RunPy)) {
    $cmdLines += ('"' + $Python + '" -m uvicorn app.main:app --host 0.0.0.0 --port ' + $Port)
} else {
    Write-Error "Runtime bulunamadi (ExfinApi.exe veya python)."
}
[System.IO.File]::WriteAllLines($wrapper, [string[]]$cmdLines, [System.Text.Encoding]::ASCII)

sc.exe stop $ServiceName 2>$null | Out-Null
sc.exe delete $ServiceName 2>$null | Out-Null
sc.exe create $ServiceName binPath= "cmd.exe /c `"$wrapper`"" start= auto DisplayName= "EXFIN Insight API"
sc.exe start $ServiceName
Write-Host "OK sc.exe $ServiceName (prefer: choco install nssm)"
Write-Host "Health http://127.0.0.1:$Port/api/v1/health"
exit 0
