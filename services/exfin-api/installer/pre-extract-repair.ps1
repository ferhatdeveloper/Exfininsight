# Diagnose leftover EXFIN API files before NSIS extract.
# Exit 0 = payload leftovers cleared or absent. Exit 2 = still blocked.
# Never take ownership of the tree (takeown /R triggered Defender quarantine).
param(
    [Parameter(Mandatory = $true)][string]$InstallDir,
    [string]$LogPath = ""
)

$ErrorActionPreference = "Continue"

if ([string]::IsNullOrWhiteSpace($LogPath)) {
    $LogPath = Join-Path $env:ProgramData "EXFIN\exfin-api-setup.log"
}

$logDir = Split-Path -Parent $LogPath
if ($logDir -and -not (Test-Path -LiteralPath $logDir)) {
    New-Item -ItemType Directory -Force -Path $logDir | Out-Null
}

function Write-SetupLog([string]$Message) {
    $line = "{0} {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $Message
    Add-Content -LiteralPath $LogPath -Value $line -Encoding UTF8
    Write-Output $line
}

function Invoke-LoggedCmd([string]$CommandLine) {
    Write-SetupLog ("CMD " + $CommandLine)
    $out = cmd /c $CommandLine 2>&1
    if ($out) {
        foreach ($row in @($out)) { Write-SetupLog ("  " + $row) }
    }
    Write-SetupLog ("  exit=" + $LASTEXITCODE)
}

function Test-ExclusiveOpen([string]$Path) {
    if (-not (Test-Path -LiteralPath $Path)) { return $true }
    try {
        $fs = [System.IO.File]::Open($Path, "Open", "ReadWrite", "None")
        $fs.Close()
        return $true
    } catch {
        Write-SetupLog ("EXCLUSIVE OPEN FAIL: " + $Path + " :: " + $_.Exception.Message)
        return $false
    }
}

function Stop-ExfinLockers([string]$Root) {
    foreach ($svc in @("ExfinApi", "ExfinApiWorker", "ExfinCloudflared", "ExfinInsightApi")) {
        Invoke-LoggedCmd ("net stop " + $svc + " /y >nul 2>&1")
    }
    foreach ($img in @("ExfinApi.Setup.exe", "ExfinApi.exe", "nssm.exe", "cloudflared.exe")) {
        Invoke-LoggedCmd ("taskkill /F /IM " + $img + " /T >nul 2>&1")
    }
    $rootLower = $Root.ToLowerInvariant()
    Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object {
        ($_.Name -eq "python.exe" -or $_.Name -eq "pythonw.exe" -or $_.Name -eq "py.exe") -and (
            (($_.ExecutablePath) -and $_.ExecutablePath.ToLowerInvariant().StartsWith($rootLower)) -or
            (($_.CommandLine) -and (
                $_.CommandLine.ToLowerInvariant().Contains($rootLower) -or
                $_.CommandLine.ToLowerInvariant().Contains("\exfin\insightapi") -or
                $_.CommandLine.ToLowerInvariant().Contains("\exfin\api")
            ))
        )
    } | ForEach-Object {
        Write-SetupLog ("KILL python pid=" + $_.ProcessId + " cmd=" + $_.CommandLine)
        Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
    }
}

function Clear-OneFile([string]$Path) {
    if (-not (Test-Path -LiteralPath $Path)) { return $true }
    try {
        $item = Get-Item -LiteralPath $Path -Force
        Write-SetupLog ("FILE " + $Path + " attr=" + $item.Attributes + " len=" + $item.Length)
    } catch {
        Write-SetupLog ("FILE STAT FAIL: " + $Path + " :: " + $_.Exception.Message)
    }
    Invoke-LoggedCmd ('attrib -R -S -H "' + $Path + '" >nul 2>&1')
    try {
        Remove-Item -LiteralPath $Path -Force -ErrorAction Stop
        Write-SetupLog ("DELETED " + $Path)
        return $true
    } catch {
        Write-SetupLog ("DELETE FAIL: " + $Path + " :: " + $_.Exception.Message)
    }
    $bak = $Path + ".bak"
    try {
        if (Test-Path -LiteralPath $bak) { Remove-Item -LiteralPath $bak -Force -ErrorAction SilentlyContinue }
        Rename-Item -LiteralPath $Path -NewName ((Split-Path -Leaf $Path) + ".bak") -Force -ErrorAction Stop
        Write-SetupLog ("RENAMED " + $Path + " -> .bak")
        return $true
    } catch {
        Write-SetupLog ("RENAME FAIL: " + $Path + " :: " + $_.Exception.Message)
    }
    return -not (Test-Path -LiteralPath $Path)
}

Write-SetupLog "==== pre-extract repair ===="
Write-SetupLog ("InstallDir=" + $InstallDir)
Write-SetupLog ("User=" + [Security.Principal.WindowsIdentity]::GetCurrent().Name)

$canary = Join-Path $InstallDir "app\clients\logo_object_adapter.py"
$setupExe = Join-Path $InstallDir "ExfinApi.Setup.exe"
$mssqlPy = Join-Path $InstallDir "app\clients\mssql.py"
Write-SetupLog ("Canary exists=" + (Test-Path -LiteralPath $canary))
Write-SetupLog ("SetupExe exists=" + (Test-Path -LiteralPath $setupExe))
Write-SetupLog ("mssql.py exists=" + (Test-Path -LiteralPath $mssqlPy))

if (Test-Path -LiteralPath $InstallDir) {
    Invoke-LoggedCmd ('icacls "' + $InstallDir + '"')
    foreach ($probe in @($canary, $setupExe, $mssqlPy)) {
        if (Test-Path -LiteralPath $probe) {
            Invoke-LoggedCmd ('icacls "' + $probe + '"')
            Invoke-LoggedCmd ('attrib "' + $probe + '"')
            [void](Test-ExclusiveOpen $probe)
        }
    }
} else {
    Write-SetupLog "InstallDir missing (fresh extract target)."
}

Stop-ExfinLockers -Root $InstallDir
Start-Sleep -Milliseconds 800

if (Test-Path -LiteralPath $InstallDir) {
    Invoke-LoggedCmd ('attrib -R "' + $InstallDir + '\*.*" /S /D')
    Invoke-LoggedCmd ('icacls "' + $InstallDir + '" /grant *S-1-5-32-544:(OI)(CI)F /T /C /Q')
    Invoke-LoggedCmd ('icacls "' + $InstallDir + '" /grant *S-1-5-18:(OI)(CI)F /T /C /Q')
}

$roots = @(
    (Join-Path $InstallDir "app"),
    (Join-Path $InstallDir "config"),
    (Join-Path $InstallDir "fixtures"),
    (Join-Path $InstallDir "scripts")
)
foreach ($dir in $roots) {
    if (-not (Test-Path -LiteralPath $dir)) { continue }
    Get-ChildItem -LiteralPath $dir -Recurse -Force -File -ErrorAction SilentlyContinue | ForEach-Object {
        [void](Clear-OneFile $_.FullName)
    }
}
foreach ($name in @("ExfinApi.Setup.exe", "ExfinApi.exe", "nssm.exe", "cloudflared.exe", "Uninstall.exe")) {
    [void](Clear-OneFile (Join-Path $InstallDir $name))
}

$blocked = $false
foreach ($probe in @($canary, $setupExe, $mssqlPy)) {
    if (Test-Path -LiteralPath $probe) {
        Write-SetupLog ("RESULT leftover still present: " + $probe)
        Invoke-LoggedCmd ('icacls "' + $probe + '"')
        [void](Test-ExclusiveOpen $probe)
        $blocked = $true
    }
}

if ($blocked) {
    Write-SetupLog "RESULT blocked: leftovers remain; installer should use a clean folder"
    exit 2
}

Write-SetupLog "RESULT ready: payload leftovers absent, extract can create new files"
exit 0
