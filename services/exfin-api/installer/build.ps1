# EXFIN Insight API — NSIS + WinForms Setup (RetailEX modeli)
#
# Gereksinim (Windows build makinesi):
#   - .NET 8 SDK
#   - NSIS 3.x (choco install nssm nsis)  → makensis.exe
#
# Cikti:
#   installer\output\EXFIN.API-Setup-<version>.exe
#
# Kullanim:
#   cd services\exfin-api\installer
#   .\build.ps1
#   .\build.ps1 -Version 1.0.1

param(
    [string]$Version = "1.0.57"
)

$ErrorActionPreference = "Stop"
$InstallerRoot = $PSScriptRoot
$OutputDir = Join-Path $InstallerRoot "output"
$Stage = Join-Path $InstallerRoot "payload"
$NsiTemplate = Join-Path $InstallerRoot "setup.nsi"
$OutName = "EXFIN.API-Setup-$Version.exe"
$OutFile = Join-Path $OutputDir $OutName

Write-Host "== EXFIN API installer ==" -ForegroundColor Cyan
Write-Host "Version: $Version"

# 1) Payload (WinForms + API)
& (Join-Path $InstallerRoot "prepare-payload.ps1") -Version $Version
if ($LASTEXITCODE -ne 0) { Write-Error "prepare-payload basarisiz" }

# 2) makensis
$makensis = @(
    "${env:ProgramFiles(x86)}\NSIS\makensis.exe",
    "${env:ProgramFiles}\NSIS\makensis.exe",
    (Get-Command makensis -ErrorAction SilentlyContinue)?.Source
) | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1

if (-not $makensis) {
    Write-Error "makensis bulunamadi. Kur: choco install nsis"
}

$icon = Join-Path $InstallerRoot "icon.ico"
if (-not (Test-Path $icon)) {
    $nsisIcon = Join-Path (Split-Path $makensis) "Contrib\Graphics\Icons\modern-install.ico"
    if (Test-Path $nsisIcon) {
        $icon = $nsisIcon
    } else {
        Write-Error "icon.ico yok ve NSIS modern-install.ico bulunamadi"
    }
}

New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null
$repairPs1 = Join-Path $InstallerRoot "pre-extract-repair.ps1"
if (-not (Test-Path -LiteralPath $repairPs1)) {
    Write-Error "pre-extract-repair.ps1 yok: $repairPs1"
}
Copy-Item -LiteralPath $repairPs1 -Destination (Join-Path $OutputDir "pre-extract-repair.ps1") -Force

# Stage path for NSIS: forward slashes avoid escape issues
$stageNsis = ($Stage -replace '\\', '/')
$outNsis = ($OutFile -replace '\\', '/')
$iconNsis = ($icon -replace '\\', '/')

$nsiBuilt = Join-Path $OutputDir "setup.built.nsi"
$nsi = Get-Content $NsiTemplate -Raw
$nsi = $nsi.Replace('__VERSION__', $Version)
$nsi = $nsi.Replace('__OUTFILE__', $outNsis)
$nsi = $nsi.Replace('__STAGE_DIR__', $stageNsis)
$nsi = $nsi.Replace('__ICON__', $iconNsis)
Set-Content -Path $nsiBuilt -Value $nsi -Encoding UTF8

Write-Host "makensis: $makensis"
& $makensis /V2 $nsiBuilt
if ($LASTEXITCODE -ne 0) { Write-Error "NSIS derleme basarisiz" }

if (-not (Test-Path $OutFile)) { Write-Error "Cikti yok: $OutFile" }

Write-Host ""
Write-Host "OK: $OutFile" -ForegroundColor Green
Write-Host "Bu EXE'yi ERP/MSSQL veri sunucusuna kopyalayip yonetici olarak calistirin."
Write-Host "Kurulum sonrasi WinForms Setup (MSSQL + Object DLL) otomatik acilir."
Write-Host "BI istemci: VITE_EXFIN_API_URL=http://<sunucu-ip>:8000"
