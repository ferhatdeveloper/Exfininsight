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
$setupStaged = Get-Item -LiteralPath (Join-Path $Stage "ExfinApi.Setup.exe")
if ($setupStaged.Length -lt 5MB) {
    Write-Error ("ExfinApi.Setup.exe too small: " + $setupStaged.Length)
}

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

# 4) Branding icon (Desktop / Start Menu shortcuts + ARP DisplayIcon)
$iconSrc = Join-Path $InstallerRoot "icon.ico"
if (-not (Test-Path -LiteralPath $iconSrc)) {
    Write-Error "icon.ico missing: $iconSrc"
}
Copy-Item $iconSrc (Join-Path $Stage "icon.ico") -Force

# 5) Service scripts + desktop shortcut helper (no service logic)
Copy-Item (Join-Path $InstallerRoot "install-service.ps1") $Stage -Force
Copy-Item (Join-Path $InstallerRoot "uninstall-service.ps1") $Stage -Force
Copy-Item (Join-Path $InstallerRoot "create-desktop-shortcut.ps1") $Stage -Force
Copy-Item (Join-Path $InstallerRoot "diagnose-service.ps1") $Stage -Force
Copy-Item (Join-Path $InstallerRoot "ensure-odbc-driver.ps1") $Stage -Force
Copy-Item (Join-Path $InstallerRoot "pre-extract-repair.ps1") $Stage -Force

# Microsoft ODBC Driver 18 + 17 x64 — OS picks which one to install on the API host
$odbcStageDir = Join-Path $Stage "redist"
New-Item -ItemType Directory -Force -Path $odbcStageDir | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $InstallerRoot "tools") | Out-Null

function Get-OdbcMsi([string]$Url, [string]$ToolsName, [string]$Label) {
    $toolsPath = Join-Path $InstallerRoot ("tools\" + $ToolsName)
    if (-not (Test-Path -LiteralPath $toolsPath)) {
        Write-Host ("Downloading Microsoft " + $Label + " x64 MSI...")
        Invoke-WebRequest -Uri $Url -OutFile $toolsPath -UseBasicParsing
    }
    if (-not (Test-Path -LiteralPath $toolsPath)) {
        Write-Error ($ToolsName + " missing after download: " + $toolsPath)
    }
    $item = Get-Item -LiteralPath $toolsPath
    if ($item.Length -lt 1MB) {
        Write-Error ($ToolsName + " too small: " + $item.Length)
    }
    return $item
}

$odbc18 = Get-OdbcMsi "https://go.microsoft.com/fwlink/?linkid=2378279" "msodbcsql18.msi" "ODBC Driver 18"
$odbc17 = Get-OdbcMsi "https://go.microsoft.com/fwlink/?linkid=2266337" "msodbcsql17.msi" "ODBC Driver 17"
Copy-Item $odbc18.FullName (Join-Path $odbcStageDir "msodbcsql18.msi") -Force
Copy-Item $odbc18.FullName (Join-Path $odbcStageDir "msodbcsql.msi") -Force
Copy-Item $odbc17.FullName (Join-Path $odbcStageDir "msodbcsql17.msi") -Force
Write-Host ("Staging ODBC Driver 18 MSI: " + [math]::Round($odbc18.Length / 1MB, 2) + " MB")
Write-Host ("Staging ODBC Driver 17 MSI: " + [math]::Round($odbc17.Length / 1MB, 2) + " MB")

# Batch launcher: no here-string. Build @echo off with string concat (ASCII).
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
[System.IO.File]::WriteAllLines((Join-Path $Stage "diagnose-service.cmd"), [string[]]@(
    $echoOff
    'cd /d "%~dp0"'
    'powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0diagnose-service.ps1"'
    'pause'
), [System.Text.Encoding]::ASCII)

# 6) Bundle nssm.exe (win64) for Windows Service without PATH dependency
function Find-NssmExe {
    $candidates = @()
    if ($env:NSSM_EXE) { $candidates += $env:NSSM_EXE }
    $candidates += @(
        (Join-Path $InstallerRoot "tools\nssm.exe"),
        (Join-Path $InstallerRoot "nssm.exe"),
        (Join-Path $ApiRoot "tools\nssm.exe")
    )
    $choco = Join-Path $env:ProgramData "chocolatey\lib\nssm\tools\nssm.exe"
    if ($choco) { $candidates += $choco }
    $cmd = Get-Command nssm -ErrorAction SilentlyContinue
    if ($cmd) { $candidates += $cmd.Source }
    foreach ($c in $candidates) {
        if ($c -and (Test-Path -LiteralPath $c)) { return (Resolve-Path $c).Path }
    }
    return $null
}

$nssmPath = Find-NssmExe
$nssmTmpRoot = $null
if (-not $nssmPath) {
    Write-Host "nssm.exe not found locally - downloading nssm-2.24.zip (win64)..."
    $zipUrl = "https://nssm.cc/release/nssm-2.24.zip"
    $nssmTmpRoot = Join-Path ([System.IO.Path]::GetTempPath()) ("nssm-stage-" + [Guid]::NewGuid().ToString("N"))
    New-Item -ItemType Directory -Force -Path $nssmTmpRoot | Out-Null
    $zipFile = Join-Path $nssmTmpRoot "nssm-2.24.zip"
    Invoke-WebRequest -Uri $zipUrl -OutFile $zipFile -UseBasicParsing
    Expand-Archive -Path $zipFile -DestinationPath $nssmTmpRoot -Force
    $fromZip = Join-Path $nssmTmpRoot "nssm-2.24\win64\nssm.exe"
    if (-not (Test-Path -LiteralPath $fromZip)) {
        $hit = Get-ChildItem -Path $nssmTmpRoot -Recurse -Filter "nssm.exe" -ErrorAction SilentlyContinue |
            Where-Object { $_.FullName -match '[\\/]win64[\\/]nssm\.exe$' } |
            Select-Object -First 1
        if ($hit) { $fromZip = $hit.FullName }
    }
    if (-not (Test-Path -LiteralPath $fromZip)) {
        Write-Error ("nssm.exe win64 missing after zip extract under " + $nssmTmpRoot)
    }
    $nssmPath = $fromZip
}

Write-Host ("Staging nssm.exe from: " + $nssmPath)
Copy-Item $nssmPath (Join-Path $Stage "nssm.exe") -Force
if ($nssmTmpRoot -and (Test-Path -LiteralPath $nssmTmpRoot)) {
    Remove-Item -Recurse -Force $nssmTmpRoot -ErrorAction SilentlyContinue
}

# 6b) Bundle cloudflared.exe so named lanly.app works without a static IP
function Find-CloudflaredExe {
    $candidates = @()
    if ($env:CLOUDFLARED_EXE) { $candidates += $env:CLOUDFLARED_EXE }
    $candidates += @(
        (Join-Path $InstallerRoot "tools\cloudflared.exe"),
        (Join-Path $InstallerRoot "cloudflared.exe"),
        (Join-Path $ApiRoot "tools\cloudflared.exe")
    )
    $cmd = Get-Command cloudflared -ErrorAction SilentlyContinue
    if ($cmd) { $candidates += $cmd.Source }
    foreach ($c in $candidates) {
        if ($c -and (Test-Path -LiteralPath $c)) { return (Resolve-Path $c).Path }
    }
    return $null
}

$cfPath = Find-CloudflaredExe
if (-not $cfPath) {
    Write-Host "cloudflared.exe not found locally - downloading windows-amd64..."
    $cfTmp = Join-Path ([System.IO.Path]::GetTempPath()) ("cloudflared-stage-" + [Guid]::NewGuid().ToString("N") + ".exe")
    $cfUrl = "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe"
    Invoke-WebRequest -Uri $cfUrl -OutFile $cfTmp -UseBasicParsing
    $cfPath = $cfTmp
}
$cfItem = Get-Item -LiteralPath $cfPath
if ($cfItem.Length -lt 1000000) {
    Write-Error ("cloudflared.exe too small: " + $cfItem.Length)
}
Write-Host ("Staging cloudflared.exe from: " + $cfPath)
Copy-Item $cfPath (Join-Path $Stage "cloudflared.exe") -Force

New-Item -ItemType Directory -Force -Path (Join-Path $Stage "logs") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $Stage "data") | Out-Null

$marker = Join-Path $Stage "PAYLOAD_VERSION.txt"
Set-Content -Path $marker -Value "EXFIN API payload $Version" -Encoding ASCII

$stagedExe = Get-Item (Join-Path $Stage "ExfinApi.exe")
$stagedNssm = Get-Item (Join-Path $Stage "nssm.exe")
$stagedCf = Get-Item (Join-Path $Stage "cloudflared.exe")
Write-Host ("Payload ready: " + $Stage)
Write-Host ("ExfinApi.exe: " + [math]::Round($stagedExe.Length / 1MB, 2) + " MB")
Write-Host ("nssm.exe: " + [math]::Round($stagedNssm.Length / 1KB, 1) + " KB")
Write-Host ("cloudflared.exe: " + [math]::Round($stagedCf.Length / 1MB, 2) + " MB")
Get-ChildItem $Stage | Select-Object Name, Length | Format-Table
