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

function Resolve-Nssm {
    $local = Join-Path $Root 'nssm.exe'
    if (Test-Path -LiteralPath $local) { return $local }
    $cmd = Get-Command nssm -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    return $null
}

if ($Status) {
    sc.exe query $ServiceName
    exit 0
}

if ($Uninstall) {
    sc.exe stop $ServiceName 2>$null | Out-Null
    Start-Sleep -Seconds 1
    $nssmUn = Resolve-Nssm
    if ($nssmUn) {
        & $nssmUn remove $ServiceName confirm 2>$null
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

$nssm = Resolve-Nssm
$health = 'Health http://127.0.0.1:' + $Port + '/api/v1/health'

if ($nssm) {
    & $nssm stop $ServiceName 2>$null | Out-Null
    & $nssm remove $ServiceName confirm 2>$null | Out-Null

    if (Test-Path -LiteralPath $ApiExe) {
        & $nssm install $ServiceName $ApiExe
        & $nssm set $ServiceName AppParameters ('--host 0.0.0.0 --port ' + $Port)
    } elseif ($Python -and (Test-Path -LiteralPath $RunPy)) {
        & $nssm install $ServiceName $Python '-m' 'uvicorn' 'app.main:app' '--host' '0.0.0.0' '--port' ("$Port")
    } else {
        Write-Error ('Missing runtime (ExfinApi.exe or python). Dir: ' + $Root)
    }

    & $nssm set $ServiceName AppDirectory $Root
    & $nssm set $ServiceName DisplayName 'EXFIN Insight API'
    & $nssm set $ServiceName Description 'EXFIN Insight API MSSQL pool'
    & $nssm set $ServiceName Start SERVICE_AUTO_START
    & $nssm set $ServiceName AppStdout (Join-Path $Root 'logs\service.out.log')
    & $nssm set $ServiceName AppStderr (Join-Path $Root 'logs\service.err.log')
    & $nssm set $ServiceName AppRotateFiles 1
    & $nssm set $ServiceName AppEnvironmentExtra ('PYTHONUNBUFFERED=1') ('API_PORT=' + $Port) ('PORT=' + $Port) ('EXFIN_API_HOME=' + $Root)
    & $nssm start $ServiceName
    Write-Host ('OK nssm ' + $ServiceName + ' port=' + $Port + ' via=' + $nssm)
    Write-Host $health
    exit 0
}

# Fallback: sc.exe direct ExfinApi.exe (no cmd wrapper; no AppDirectory)
# Prefer bundled nssm.exe (payload) or: choco install nssm
if (-not (Test-Path -LiteralPath $ApiExe)) {
    Write-Error ('Missing ExfinApi.exe and nssm. Dir: ' + $Root + ' Reinstall package that includes ExfinApi.exe + nssm.exe.')
}

$binPathValue = '"' + $ApiExe + '" --host 0.0.0.0 --port ' + $Port
sc.exe stop $ServiceName 2>$null | Out-Null
sc.exe delete $ServiceName 2>$null | Out-Null
# binPath= and start= require a space after '='
& sc.exe create $ServiceName binPath= $binPathValue start= auto DisplayName= 'EXFIN Insight API'
if ($LASTEXITCODE -ne 0) {
    Write-Error ('sc create failed for ' + $ServiceName + ' exit=' + $LASTEXITCODE + ' (install nssm or check binPath)')
}
& sc.exe start $ServiceName
if ($LASTEXITCODE -ne 0) {
    Write-Error ('sc start failed for ' + $ServiceName + ' exit=' + $LASTEXITCODE)
}
Write-Host ('OK sc.exe ' + $ServiceName + ' (prefer: bundled nssm.exe)')
Write-Host $health
exit 0
