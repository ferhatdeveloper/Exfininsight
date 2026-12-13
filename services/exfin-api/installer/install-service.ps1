# EXFIN API Windows Service install (ASCII-only for Windows PowerShell 5.1)
param(
    [int]$Port = 0,
    [switch]$NonInteractive,
    [switch]$Uninstall,
    [switch]$Status
)

$ErrorActionPreference = 'Stop'
$ServiceName = 'ExfinApi'
$Root = if ($env:EXFIN_API_HOME) { $env:EXFIN_API_HOME } else { Split-Path -Parent $MyInvocation.MyCommand.Path }
Set-Location $Root

function Read-EnvPort([string]$EnvPath) {
    if (-not (Test-Path $EnvPath)) { return 0 }
    $api = 0
    $p = 0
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
    $nssmUn = Get-Command nssm -ErrorAction SilentlyContinue
    if ($nssmUn) {
        & nssm remove $ServiceName confirm 2>$null
    } else {
        sc.exe delete $ServiceName 2>$null | Out-Null
    }
    Write-Host ('Service removed: ' + $ServiceName)
    exit 0
}

if ($Port -le 0) { $Port = Read-EnvPort (Join-Path $Root '.env') }
if ($Port -le 0) { $Port = 8000 }

New-Item -ItemType Directory -Force -Path (Join-Path $Root 'logs') | Out-Null

$ApiExe = Join-Path $Root 'ExfinApi.exe'
$RunPy = Join-Path $Root 'run.py'
$Python = $null
$pyCmd = Get-Command python -ErrorAction SilentlyContinue
if ($pyCmd) { $Python = $pyCmd.Source }

$nssm = Get-Command nssm -ErrorAction SilentlyContinue
$health = 'Health http://127.0.0.1:' + $Port + '/api/v1/health'

if ($nssm) {
    & nssm stop $ServiceName 2>$null | Out-Null
    & nssm remove $ServiceName confirm 2>$null | Out-Null

    if (Test-Path $ApiExe) {
        & nssm install $ServiceName $ApiExe
        & nssm set $ServiceName AppParameters ('--host 0.0.0.0 --port ' + $Port)
    } elseif ($Python -and (Test-Path $RunPy)) {
        & nssm install $ServiceName $Python '-m' 'uvicorn' 'app.main:app' '--host' '0.0.0.0' '--port' ("$Port")
    } else {
        Write-Error ('Missing runtime (ExfinApi.exe or python). Dir: ' + $Root)
    }

    & nssm set $ServiceName AppDirectory $Root
    & nssm set $ServiceName DisplayName 'EXFIN Insight API'
    & nssm set $ServiceName Description 'EXFIN Insight API MSSQL pool'
    & nssm set $ServiceName Start SERVICE_AUTO_START
    & nssm set $ServiceName AppStdout (Join-Path $Root 'logs\service.out.log')
    & nssm set $ServiceName AppStderr (Join-Path $Root 'logs\service.err.log')
    & nssm set $ServiceName AppRotateFiles 1
    & nssm set $ServiceName AppEnvironmentExtra ('PYTHONUNBUFFERED=1') ('API_PORT=' + $Port) ('PORT=' + $Port) ('EXFIN_API_HOME=' + $Root)
    & nssm start $ServiceName
    Write-Host ('OK nssm ' + $ServiceName + ' port=' + $Port)
    Write-Host $health
    exit 0
}

# Fallback: sc.exe + cmd wrapper (no NSSM, no here-string)
$wrapper = Join-Path $Root 'start-api.cmd'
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
    Write-Error ('Missing runtime (ExfinApi.exe or python). Dir: ' + $Root + ' Reinstall 1.0.3+ package that includes ExfinApi.exe.')
}
[System.IO.File]::WriteAllLines($wrapper, [string[]]$cmdLines, [System.Text.Encoding]::ASCII)

$binPath = 'cmd.exe /c "' + $wrapper + '"'
sc.exe stop $ServiceName 2>$null | Out-Null
sc.exe delete $ServiceName 2>$null | Out-Null
sc.exe create $ServiceName binPath= $binPath start= auto DisplayName= 'EXFIN Insight API'
sc.exe start $ServiceName
Write-Host ('OK sc.exe ' + $ServiceName + ' (prefer: choco install nssm)')
Write-Host $health
exit 0
