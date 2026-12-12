# EXFIN API Windows Service kaldırma (Yönetici PowerShell)
param(
    [string]$ServiceName = "ExfinApi",
    [string]$PythonExe = ""
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

$Nssm = Get-Command nssm -ErrorAction SilentlyContinue
if ($Nssm) {
    & nssm stop $ServiceName 2>$null
    & nssm remove $ServiceName confirm
    Write-Host "NSSM servisi kaldirildi: $ServiceName"
    exit 0
}

if (-not $PythonExe) {
    $cmd = Get-Command python -ErrorAction SilentlyContinue
    if ($cmd) { $PythonExe = $cmd.Source }
    if (-not $PythonExe) {
        $cmd = Get-Command py -ErrorAction SilentlyContinue
        if ($cmd) { $PythonExe = $cmd.Source }
    }
}
if (-not $PythonExe) { $PythonExe = "python" }

& $PythonExe (Join-Path $Root "scripts\windows_service.py") stop 2>$null
& $PythonExe (Join-Path $Root "scripts\windows_service.py") remove 2>$null
Write-Host "pywin32 servisi kaldirildi: $ServiceName"
