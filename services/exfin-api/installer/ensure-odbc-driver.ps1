# Install a SQL Server ODBC driver that matches this Windows version.
# New Windows (10 1607+ / Server 2016+): Driver 18, then Driver 17.
# Older Windows: Driver 17, then Driver 18.
# If both fail, built-in "SQL Server" / Native Client is accepted as fallback.
# DB may be remote; the driver always belongs on the machine running ExfinApi / Setup.
param(
    [string]$InstallDir = ""
)

$ErrorActionPreference = 'Stop'
if (-not $InstallDir) {
    $InstallDir = if ($env:EXFIN_API_HOME) { $env:EXFIN_API_HOME } else { Split-Path -Parent $MyInvocation.MyCommand.Path }
}

# 32-bit NSIS/PowerShell must re-launch the 64-bit host so ODBC registry matches ExfinApi.exe.
if ([Environment]::Is64BitOperatingSystem -and -not [Environment]::Is64BitProcess) {
    $sysnative = Join-Path $env:windir 'sysnative\WindowsPowerShell\v1.0\powershell.exe'
    if (Test-Path -LiteralPath $sysnative) {
        & $sysnative -NoProfile -ExecutionPolicy Bypass -File $MyInvocation.MyCommand.Path -InstallDir $InstallDir
        exit $LASTEXITCODE
    }
}

$Modern = @(
    'ODBC Driver 18 for SQL Server',
    'ODBC Driver 17 for SQL Server',
    'ODBC Driver 13 for SQL Server',
    'ODBC Driver 11 for SQL Server'
)
$Legacy = @(
    'SQL Server Native Client 11.0',
    'SQL Server Native Client 10.0',
    'SQL Server'
)
$Driver18Url = 'https://go.microsoft.com/fwlink/?linkid=2378279'
$Driver17Url = 'https://go.microsoft.com/fwlink/?linkid=2266337'

function Get-WindowsBuild {
    try {
        $raw = (Get-ItemProperty -LiteralPath 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion').CurrentBuildNumber
        $n = 0
        if ([int]::TryParse([string]$raw, [ref]$n) -and $n -gt 0) { return $n }
    } catch {}
    if ([Environment]::OSVersion.Version.Major -ge 10) { return 14393 }
    return 0
}

function Test-PrefersDriver18 {
    return (Get-WindowsBuild) -ge 14393
}

function Get-InstalledSqlOdbcDrivers([string[]]$Wanted) {
    $names = New-Object System.Collections.Generic.List[string]
    $paths = @(
        'HKLM:\SOFTWARE\ODBC\ODBCINST.INI\ODBC Drivers'
    )
    foreach ($p in $paths) {
        if (-not (Test-Path -LiteralPath $p)) { continue }
        $props = Get-ItemProperty -LiteralPath $p
        foreach ($pref in $Wanted) {
            $val = $props.$pref
            if ($val -eq 'Installed' -and -not $names.Contains($pref)) {
                [void]$names.Add($pref)
            }
        }
    }
    return $names
}

function Get-BestModernDriver {
    $installed = Get-InstalledSqlOdbcDrivers $Modern
    foreach ($pref in $Modern) {
        if ($installed -contains $pref) { return $pref }
    }
    return $null
}

function Get-BestLegacyDriver {
    $installed = Get-InstalledSqlOdbcDrivers $Legacy
    foreach ($pref in $Legacy) {
        if ($installed -contains $pref) { return $pref }
    }
    return $null
}

function Find-Msi([string[]]$Names) {
    foreach ($name in $Names) {
        $candidates = @(
            (Join-Path $InstallDir ('redist\' + $name)),
            (Join-Path $InstallDir $name),
            (Join-Path $PSScriptRoot ('redist\' + $name)),
            (Join-Path $PSScriptRoot ('tools\' + $name))
        )
        $hit = $candidates | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -First 1
        if ($hit) { return $hit }
    }
    return $null
}

function Get-OrDownloadMsi([string[]]$Names, [string]$Url, [string]$SaveAs) {
    $hit = Find-Msi $Names
    if ($hit) { return $hit }
    $redist = Join-Path $InstallDir 'redist'
    New-Item -ItemType Directory -Force -Path $redist | Out-Null
    $dest = Join-Path $redist $SaveAs
    Write-Host ("Downloading " + $SaveAs + " ...")
    try {
        Invoke-WebRequest -Uri $Url -OutFile $dest -UseBasicParsing
        if ((Get-Item -LiteralPath $dest).Length -lt 1MB) { return $null }
        return $dest
    } catch {
        Write-Host ("WARN download failed: " + $_.Exception.Message)
        return $null
    }
}

function Install-Msi([string]$Msi, [string]$Label) {
    Write-Host ("Installing " + $Label + " from " + $Msi)
    $msiArgs = @(
        '/i', "`"$Msi`"",
        '/qn',
        '/norestart',
        'IACCEPTMSODBCSQLLICENSETERMS=YES',
        'ADDLOCAL=ALL'
    )
    $p = Start-Process -FilePath "$env:SystemRoot\System32\msiexec.exe" -ArgumentList $msiArgs -Wait -PassThru
    return $p.ExitCode
}

$best = Get-BestModernDriver
if ($best) {
    Write-Host ("ODBC OK: " + $best)
    Write-Output $best
    exit 0
}

$packs = @()
$pack18 = @{ Label = 'ODBC Driver 18'; Names = @('msodbcsql18.msi', 'msodbcsql.msi'); Url = $Driver18Url; SaveAs = 'msodbcsql18.msi' }
$pack17 = @{ Label = 'ODBC Driver 17'; Names = @('msodbcsql17.msi'); Url = $Driver17Url; SaveAs = 'msodbcsql17.msi' }
if (Test-PrefersDriver18) { $packs = @($pack18, $pack17) } else { $packs = @($pack17, $pack18) }

foreach ($pack in $packs) {
    $msi = Get-OrDownloadMsi $pack.Names $pack.Url $pack.SaveAs
    if (-not $msi) {
        Write-Host ("WARN " + $pack.Label + " MSI missing")
        continue
    }
    $code = Install-Msi $msi $pack.Label
    if ($code -ne 0 -and $code -ne 3010 -and $code -ne 1638) {
        Write-Host ("WARN " + $pack.Label + " msiexec exit " + $code)
    }
    $best = Get-BestModernDriver
    if ($best) {
        Write-Host ("ODBC installed: " + $best)
        Write-Output $best
        exit 0
    }
}

$legacy = Get-BestLegacyDriver
if ($legacy) {
    Write-Host ("ODBC fallback: " + $legacy)
    Write-Output $legacy
    exit 0
}

Write-Host 'ERROR no SQL Server ODBC driver on this API host'
exit 3
