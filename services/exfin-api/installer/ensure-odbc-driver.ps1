# Install Microsoft ODBC Driver 18 when this API host has no SQL Server ODBC driver.
# DB may be remote; the driver always belongs on the machine running ExfinApi / Setup.
param(
    [string]$InstallDir = ""
)

$ErrorActionPreference = 'Stop'
if (-not $InstallDir) {
    $InstallDir = if ($env:EXFIN_API_HOME) { $env:EXFIN_API_HOME } else { Split-Path -Parent $MyInvocation.MyCommand.Path }
}

$Preferred = @(
    'ODBC Driver 18 for SQL Server',
    'ODBC Driver 17 for SQL Server',
    'ODBC Driver 13 for SQL Server',
    'SQL Server Native Client 11.0',
    'SQL Server'
)
$DownloadUrl = 'https://go.microsoft.com/fwlink/?linkid=2378279'

function Get-InstalledSqlOdbcDrivers {
    $names = New-Object System.Collections.Generic.List[string]
    $paths = @(
        'HKLM:\SOFTWARE\ODBC\ODBCINST.INI\ODBC Drivers',
        'HKLM:\SOFTWARE\WOW6432Node\ODBC\ODBCINST.INI\ODBC Drivers'
    )
    foreach ($p in $paths) {
        if (-not (Test-Path -LiteralPath $p)) { continue }
        $props = Get-ItemProperty -LiteralPath $p
        foreach ($pref in $Preferred) {
            $val = $props.$pref
            if ($val -eq 'Installed' -and -not $names.Contains($pref)) {
                [void]$names.Add($pref)
            }
        }
    }
    return $names
}

function Get-BestDriver {
    $installed = Get-InstalledSqlOdbcDrivers
    foreach ($pref in $Preferred) {
        if ($installed -contains $pref) { return $pref }
    }
    return $null
}

$best = Get-BestDriver
if ($best) {
    Write-Host ("ODBC OK: " + $best)
    Write-Output $best
    exit 0
}

$msiCandidates = @(
    (Join-Path $InstallDir 'redist\msodbcsql.msi'),
    (Join-Path $InstallDir 'msodbcsql.msi'),
    (Join-Path $PSScriptRoot 'redist\msodbcsql.msi'),
    (Join-Path $PSScriptRoot 'tools\msodbcsql.msi')
)
$msi = $msiCandidates | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -First 1

if (-not $msi) {
    $redist = Join-Path $InstallDir 'redist'
    New-Item -ItemType Directory -Force -Path $redist | Out-Null
    $msi = Join-Path $redist 'msodbcsql.msi'
    Write-Host "Downloading Microsoft ODBC Driver 18 (x64)..."
    try {
        Invoke-WebRequest -Uri $DownloadUrl -OutFile $msi -UseBasicParsing
    } catch {
        Write-Host ("ERROR ODBC download failed: " + $_.Exception.Message)
        exit 2
    }
}

Write-Host ("Installing ODBC Driver 18 from " + $msi)
$msiArgs = @(
    '/i', "`"$msi`"",
    '/qn',
    '/norestart',
    'IACCEPTMSODBCSQLLICENSETERMS=YES',
    'ADDLOCAL=ALL'
)
$p = Start-Process -FilePath "$env:SystemRoot\System32\msiexec.exe" -ArgumentList $msiArgs -Wait -PassThru
$code = $p.ExitCode
if ($code -ne 0 -and $code -ne 3010 -and $code -ne 1638) {
    Write-Host ("ERROR msiexec exit " + $code)
    exit $code
}

$best = Get-BestDriver
if (-not $best) {
    Write-Host 'ERROR ODBC Driver 18 installed but driver name not registered'
    exit 3
}
Write-Host ("ODBC installed: " + $best)
Write-Output $best
exit 0
