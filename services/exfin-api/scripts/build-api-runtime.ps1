# Build self-contained ExfinApi.exe (Windows win-x64) via PyInstaller
#
# Usage:
#   cd services\exfin-api
#   .\scripts\build-api-runtime.ps1
#
# Output: dist\ExfinApi.exe

param(
    [string]$Python = ""
)

$ErrorActionPreference = "Stop"
$ApiRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ApiRoot

Write-Host "== Build ExfinApi.exe ==" -ForegroundColor Cyan
Write-Host "API root: $ApiRoot"

if (-not $Python) {
    $py = Get-Command python -ErrorAction SilentlyContinue
    if (-not $py) { Write-Error "python not found on PATH" }
    $Python = $py.Source
}

Write-Host "Python: $Python"
& $Python -m pip install -q -r (Join-Path $ApiRoot "requirements.txt")
if ($LASTEXITCODE -ne 0) { Write-Error "pip install requirements failed" }

$winReq = Join-Path $ApiRoot "requirements-windows.txt"
if (Test-Path $winReq) {
    & $Python -m pip install -q -r $winReq
    if ($LASTEXITCODE -ne 0) { Write-Error "pip install requirements-windows failed" }
}

& $Python -m pip install -q "pyinstaller>=6.0"
if ($LASTEXITCODE -ne 0) { Write-Error "pip install pyinstaller failed" }

$spec = Join-Path $ApiRoot "scripts\exfin-api-runtime.spec"
if (-not (Test-Path $spec)) { Write-Error "spec missing: $spec" }

# Clean previous build outputs for this target
$distExe = Join-Path $ApiRoot "dist\ExfinApi.exe"
if (Test-Path $distExe) { Remove-Item -Force $distExe }

& $Python -m PyInstaller --noconfirm --clean $spec
if ($LASTEXITCODE -ne 0) { Write-Error "PyInstaller failed" }

if (-not (Test-Path $distExe)) { Write-Error "Output missing: $distExe" }

$item = Get-Item $distExe
Write-Host ("OK: " + $item.FullName + " (" + [math]::Round($item.Length / 1MB, 2) + " MB)") -ForegroundColor Green
exit 0
