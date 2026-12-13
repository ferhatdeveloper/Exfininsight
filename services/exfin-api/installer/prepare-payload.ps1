# Stage NSIS payload: WinForms Setup + API runtime (ExfinApi.exe) + scripts
param(
    [string]$Configuration = "Release",
    [string]$Version = "1.0.0",
    [string]$ExfinApiExe = ""
)

$ErrorActionPreference = "Stop"
$InstallerRoot = $PSScriptRoot
$ApiRoot = Split-Path -Parent $InstallerRoot
$Stage = Join-Path $InstallerRoot "payload"
$SetupProj = Join-Path $InstallerRoot "ExfinApi.Setup\ExfinApi.Setup.csproj"

Write-Host "API root: $ApiRoot"
Write-Host "Stage:    $Stage"

if (Test-Path $Stage) { Remove-Item -Recurse -Force $Stage }
New-Item -ItemType Directory -Force -Path $Stage | Out-Null

# 1) Publish WinForms Setup (single-file, self-contained)
$dotnet = Get-Command dotnet -ErrorAction SilentlyContinue
if (-not $dotnet) { Write-Error "dotnet SDK yok (.NET 8 Windows)" }

Write-Host "Publishing ExfinApi.Setup (win-x64 single-file)..."
& dotnet publish $SetupProj -c $Configuration -r win-x64 --self-contained true `
  -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true `
  -p:EnableCompressionInSingleFile=true -p:Version=$Version `
  -o (Join-Path $Stage "_setup_pub")
if ($LASTEXITCODE -ne 0) { Write-Error "dotnet publish basarisiz" }

Copy-Item (Join-Path $Stage "_setup_pub\ExfinApi.Setup.exe") (Join-Path $Stage "ExfinApi.Setup.exe") -Force
Remove-Item -Recurse -Force (Join-Path $Stage "_setup_pub")

# 2) Resolve / build ExfinApi.exe (self-contained API runtime)
function Find-ExfinApiExe {
    param([string]$Hint)
    $candidates = @()
    if ($Hint) { $candidates += $Hint }
    if ($env:EXFIN_API_EXE) { $candidates += $env:EXFIN_API_EXE }
    $candidates += @(
        (Join-Path $ApiRoot "dist\ExfinApi.exe"),
        (Join-Path $ApiRoot "ExfinApi.exe"),
        (Join-Path $InstallerRoot "ExfinApi.exe")
    )
    foreach ($c in $candidates) {
        if ($c -and (Test-Path $c)) { return (Resolve-Path $c).Path }
    }
    return $null
}

$apiExePath = Find-ExfinApiExe -Hint $ExfinApiExe
if (-not $apiExePath) {
    Write-Host "ExfinApi.exe not found - building via PyInstaller..."
    $buildScript = Join-Path $ApiRoot "scripts\build-api-runtime.ps1"
    if (-not (Test-Path $buildScript)) {
        Write-Error "Missing build script and ExfinApi.exe. Expected: $buildScript or dist\ExfinApi.exe"
    }
    & $buildScript
    if ($LASTEXITCODE -ne 0) { Write-Error "build-api-runtime.ps1 failed" }
    $apiExePath = Find-ExfinApiExe -Hint ""
}
if (-not $apiExePath) {
    Write-Error "ExfinApi.exe missing after build. Check PyInstaller output under dist\"
}

Write-Host "Staging ExfinApi.exe from: $apiExePath"
Copy-Item $apiExePath (Join-Path $Stage "ExfinApi.exe") -Force

# 3) API source tree (config/queries + fallback python path)
$CopyDirs = @("app", "config", "fixtures", "scripts")
foreach ($d in $CopyDirs) {
    $src = Join-Path $ApiRoot $d
    if (Test-Path $src) {
        Copy-Item -Recurse $src (Join-Path $Stage $d)
    }
}
foreach ($f in @("run.py", "requirements.txt", "requirements-windows.txt", ".env.example", "config.yaml")) {
    $src = Join-Path $ApiRoot $f
    if (Test-Path $src) { Copy-Item $src (Join-Path $Stage $f) -Force }
}

# 4) Service scripts
Copy-Item (Join-Path $InstallerRoot "install-service.ps1") $Stage -Force
Copy-Item (Join-Path $InstallerRoot "uninstall-service.ps1") $Stage -Force

# Batch launcher: here-string yok. Acilis token'i tek tirnak parcalariyla kurulur.
$echoOff = '@' + 'echo off'
[System.IO.File]::WriteAllLines((Join-Path $Stage "install-service.cmd"), [string[]]@(
    $echoOff
    'cd /d "%~dp0"'
    'powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install-service.ps1"'
    'pause'
), [System.Text.Encoding]::ASCII)
[System.IO.File]::WriteAllLines((Join-Path $Stage "uninstall-service.cmd"), [string[]]@(
    $echoOff
    'cd /d "%~dp0"'
    'powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0uninstall-service.ps1"'
    'pause'
), [System.Text.Encoding]::ASCII)

New-Item -ItemType Directory -Force -Path (Join-Path $Stage "logs") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $Stage "data") | Out-Null

$marker = Join-Path $Stage "PAYLOAD_VERSION.txt"
Set-Content -Path $marker -Value "EXFIN Insight API payload $Version" -Encoding ASCII

$stagedExe = Get-Item (Join-Path $Stage "ExfinApi.exe")
Write-Host ("Payload ready: " + $Stage)
Write-Host ("ExfinApi.exe: " + [math]::Round($stagedExe.Length / 1MB, 2) + " MB")
Get-ChildItem $Stage | Select-Object Name, Length | Format-Table
