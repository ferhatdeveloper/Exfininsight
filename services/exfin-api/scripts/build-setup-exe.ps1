# ExfinApiSetup.exe — veri sunucusu kurulum sihirbazı (PyInstaller)
# Yönetici olmayan PowerShell yeterli (build için).
# Çıktı: services/exfin-api/dist/ExfinApiSetup.exe
#
# Kullanım:
#   cd services\exfin-api
#   .\scripts\build-setup-exe.ps1

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

$Python = (Get-Command python -ErrorAction SilentlyContinue)?.Source
if (-not $Python) { $Python = (Get-Command py -ErrorAction SilentlyContinue)?.Source }
if (-not $Python) { Write-Error "Python bulunamadi" }

Write-Host "Root: $Root"
Write-Host "Python: $Python"

& $Python -m pip install -q pyinstaller pyodbc
if ($LASTEXITCODE -ne 0) { Write-Error "pip basarisiz" }

$Spec = Join-Path $PSScriptRoot "exfin-api-setup.spec"
& $Python -m PyInstaller --noconfirm --clean $Spec
if ($LASTEXITCODE -ne 0) { Write-Error "PyInstaller basarisiz" }

$Out = Join-Path $Root "dist\ExfinApiSetup.exe"
if (-not (Test-Path $Out)) {
    Write-Error "Cikti yok: $Out"
}

Write-Host ""
Write-Host "OK: $Out" -ForegroundColor Green
Write-Host "Bu EXE'yi ERP/MSSQL verisinin oldugu Windows sunucuya kopyalayin."
Write-Host "Ayni klasore .env.example ve (tercihen) API runtime (ExfinApi / python app) koyun."
Write-Host "Kurulumdan sonra istemci: VITE_EXFIN_API_URL=http://<sunucu-ip>:8000"
