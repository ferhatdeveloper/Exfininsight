# Create / refresh Desktop shortcut for WinForms Setup with EXFIN Insight icon.
# Called by NSIS after payload copy. Does not touch Windows services.
param(
    [Parameter(Mandatory = $true)]
    [string]$InstallDir
)

$ErrorActionPreference = "Stop"

$exe = Join-Path $InstallDir "ExfinApi.Setup.exe"
$ico = Join-Path $InstallDir "icon.ico"
if (-not (Test-Path -LiteralPath $exe)) {
    Write-Error "ExfinApi.Setup.exe missing: $exe. Antivirus may have removed the WinForms Setup. Allow the install folder and reinstall."
}
if (-not (Test-Path -LiteralPath $ico)) {
    Write-Error "icon.ico missing: $ico"
}

$desktop = [Environment]::GetFolderPath("Desktop")
if ([string]::IsNullOrWhiteSpace($desktop) -or -not (Test-Path -LiteralPath $desktop)) {
    $desktop = Join-Path $env:USERPROFILE "Desktop"
}
$lnkPath = Join-Path $desktop "EXFIN API.lnk"

# Remove legacy shortcut names from earlier builds
foreach ($legacyName in @("EXFIN API Setup.lnk", "EXFIN Insight API.lnk")) {
    $legacy = Join-Path $desktop $legacyName
    if (Test-Path -LiteralPath $legacy) {
        Remove-Item -LiteralPath $legacy -Force -ErrorAction SilentlyContinue
    }
}

$shell = New-Object -ComObject WScript.Shell
$lnk = $shell.CreateShortcut($lnkPath)
$lnk.TargetPath = $exe
$lnk.WorkingDirectory = $InstallDir
$lnk.WindowStyle = 1
$lnk.Description = "EXFIN API Setup"
$lnk.IconLocation = "$ico,0"
$lnk.Save()

Write-Host "Desktop shortcut: $lnkPath (IconLocation=$ico,0)"
