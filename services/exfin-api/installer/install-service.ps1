# EXFIN API Windows Service install (ASCII-only for Windows PowerShell 5.1)
param(
    [int]$Port = 0,
    [switch]$NonInteractive,
    [switch]$Uninstall,
    [switch]$Status
)

$ErrorActionPreference = 'Stop'
$ServiceName = 'ExfinApi'
# Current + legacy names from older builds (best-effort cleanup on upgrade)
$ServiceNameAliases = @('ExfinApi', 'ExfinInsightApi')
$Root = if ($env:EXFIN_API_HOME) { $env:EXFIN_API_HOME } else { Split-Path -Parent $MyInvocation.MyCommand.Path }
Set-Location -LiteralPath $Root

function Test-IsAdministrator {
    try {
        $id = [Security.Principal.WindowsIdentity]::GetCurrent()
        $principal = New-Object Security.Principal.WindowsPrincipal($id)
        return $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
    } catch {
        return $false
    }
}

function Assert-Administrator {
    if (Test-IsAdministrator) { return }
    $msg = 'Bu islem YONETICI yetkisi gerektirir. PowerShell veya Setup exe yi "Yonetici olarak calistirin".'
    Write-Host ('ERROR admin required: ' + $msg)
    Write-Error $msg
    exit 1
}

function Read-EnvPort([string]$EnvPath) {
    if (-not (Test-Path -LiteralPath $EnvPath)) { return 0 }
    $api = 0
    $p = 0
    Get-Content -LiteralPath $EnvPath | ForEach-Object {
        if ($_ -match '^\s*API_PORT\s*=\s*(\d+)') { $api = [int]$Matches[1] }
        elseif ($_ -match '^\s*PORT\s*=\s*(\d+)') { $p = [int]$Matches[1] }
    }
    if ($api -gt 0) { return $api }
    if ($p -gt 0) { return $p }
    return 0
}

function Resolve-Nssm {
    $local = Join-Path $Root 'nssm.exe'
    if (Test-Path -LiteralPath $local) { return $local }
    $cmd = Get-Command nssm -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    return $null
}

# Call nssm via Start-Process. Quote each arg so paths with spaces stay one argument
# (Start-Process -ArgumentList string[] re-parses and breaks "Program Files" otherwise).
function Invoke-Nssm {
    param(
        [Parameter(Mandatory = $true)][string]$NssmExe,
        [Parameter(Mandatory = $true)][string[]]$NssmArgs,
        [switch]$IgnoreExitCode
    )
    if (-not (Test-Path -LiteralPath $NssmExe)) {
        throw ('nssm.exe missing: ' + $NssmExe)
    }

    $quotedParts = foreach ($a in $NssmArgs) {
        $s = [string]$a
        if ($s -match '[ \t"]') {
            '"' + ($s.Replace('"', '\"')) + '"'
        } else {
            $s
        }
    }
    $argLine = [string]::Join(' ', @($quotedParts))

    $outFile = [System.IO.Path]::GetTempFileName()
    $errFile = [System.IO.Path]::GetTempFileName()
    try {
        $p = Start-Process -FilePath $NssmExe `
            -ArgumentList $argLine `
            -Wait -PassThru -NoNewWindow `
            -RedirectStandardOutput $outFile `
            -RedirectStandardError $errFile
        $exitCode = $p.ExitCode
        $stdout = ''
        $stderr = ''
        if (Test-Path -LiteralPath $outFile) {
            $stdout = [System.IO.File]::ReadAllText($outFile).Trim()
        }
        if (Test-Path -LiteralPath $errFile) {
            $stderr = [System.IO.File]::ReadAllText($errFile).Trim()
        }
        $chunks = @()
        if ($stdout) { $chunks += $stdout }
        if ($stderr) { $chunks += $stderr }
        $combined = ($chunks -join [Environment]::NewLine).Trim()

        if (-not $IgnoreExitCode -and $exitCode -ne 0) {
            $joined = ($NssmArgs -join ' ')
            $detail = if ($combined) { $combined } else { '(no output)' }
            throw ("nssm failed exit=" + $exitCode + " args=[" + $joined + "] detail=" + $detail)
        }
        return $combined
    } finally {
        Remove-Item -LiteralPath $outFile, $errFile -Force -ErrorAction SilentlyContinue
    }
}

function Get-ServiceStartDiagnostics([string]$Name, [string]$NssmExe, [string]$ApiExe) {
    $parts = New-Object System.Collections.Generic.List[string]
    $parts.Add(('exeExists=' + (Test-Path -LiteralPath $ApiExe)))
    $parts.Add(('exePath=' + $ApiExe))

    if ($NssmExe -and (Test-Path -LiteralPath $NssmExe)) {
        try {
            $app = Invoke-Nssm -NssmExe $NssmExe -NssmArgs @('get', $Name, 'Application') -IgnoreExitCode
            $parts.Add(('nssm.Application=' + $(if ($app) { $app } else { '(empty)' })))
        } catch {
            $parts.Add('nssm.Application=(query failed)')
        }
        try {
            $dir = Invoke-Nssm -NssmExe $NssmExe -NssmArgs @('get', $Name, 'AppDirectory') -IgnoreExitCode
            $parts.Add(('nssm.AppDirectory=' + $(if ($dir) { $dir } else { '(empty)' })))
        } catch {
            $parts.Add('nssm.AppDirectory=(query failed)')
        }
        try {
            $st = Invoke-Nssm -NssmExe $NssmExe -NssmArgs @('status', $Name) -IgnoreExitCode
            $parts.Add(('nssm.status=' + $(if ($st) { $st } else { '(empty)' })))
        } catch {
            $parts.Add('nssm.status=(query failed)')
        }
    }

    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $scOut = cmd.exe /c ('sc query "' + $Name + '"') 2>&1 | Out-String
        $scOut = $scOut.Trim()
        if ($scOut.Length -gt 400) { $scOut = $scOut.Substring(0, 400) + '...' }
        $parts.Add(('sc.query=' + $(if ($scOut) { $scOut -replace '\s+', ' ' } else { '(empty)' })))
    } catch {
        $parts.Add('sc.query=(failed)')
    } finally {
        $ErrorActionPreference = $prevEap
    }

    $errLog = Join-Path $Root 'logs\service.err.log'
    if (Test-Path -LiteralPath $errLog) {
        try {
            $tail = Get-Content -LiteralPath $errLog -Tail 8 -ErrorAction SilentlyContinue
            if ($tail) {
                $parts.Add(('service.err.log.tail=' + (($tail -join ' | ') -replace '\s+', ' ')))
            }
        } catch { }
    }

    try {
        $ev = Get-WinEvent -FilterHashtable @{
            LogName = 'System'
            ProviderName = 'Service Control Manager'
            StartTime = (Get-Date).AddMinutes(-10)
        } -MaxEvents 8 -ErrorAction SilentlyContinue |
            Where-Object { $_.Message -match [regex]::Escape($Name) } |
            Select-Object -First 3
        if ($ev) {
            foreach ($e in $ev) {
                $m = ($e.Message -replace '\s+', ' ').Trim()
                if ($m.Length -gt 220) { $m = $m.Substring(0, 220) + '...' }
                $parts.Add(('eventlog=' + $m))
            }
        }
    } catch { }

    return ($parts -join '; ')
}

function Test-WindowsServiceExists([string]$Name) {
    $svc = Get-Service -Name $Name -ErrorAction SilentlyContinue
    if ($svc) { return $true }
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    $null = cmd.exe /c ("sc query " + $Name) 2>$null
    $exists = ($LASTEXITCODE -eq 0)
    $ErrorActionPreference = $prevEap
    return $exists
}

# Stop + remove only when the service exists. Never surface "The service name is invalid".
function Remove-WindowsServiceQuiet([string]$Name, $NssmExe) {
    if (-not (Test-WindowsServiceExists -Name $Name)) {
        return
    }

    Write-Host ('Stopping existing service: ' + $Name)
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $null = cmd.exe /c ('net stop "' + $Name + '" /y') 2>&1 | Out-Null
        Start-Sleep -Milliseconds 400
        $null = cmd.exe /c ('sc stop "' + $Name + '"') 2>&1 | Out-Null
        if ($NssmExe) {
            try {
                Invoke-Nssm -NssmExe $NssmExe -NssmArgs @('stop', $Name) -IgnoreExitCode | Out-Null
                Invoke-Nssm -NssmExe $NssmExe -NssmArgs @('remove', $Name, 'confirm') -IgnoreExitCode | Out-Null
            } catch {
                # best-effort
            }
        }
        $null = cmd.exe /c ('sc delete "' + $Name + '"') 2>&1 | Out-Null
        Start-Sleep -Milliseconds 500
    } catch {
        # Missing / already-removed service must stay silent
    } finally {
        $ErrorActionPreference = $prevEap
    }
}

function Remove-AllKnownServices($NssmExe) {
    $names = @($ServiceName) + @($ServiceNameAliases | Where-Object { $_ -ne $ServiceName })
    foreach ($name in $names) {
        Remove-WindowsServiceQuiet -Name $name -NssmExe $NssmExe
    }
}

function Install-ViaScExe([string]$ApiExePath, [int]$ListenPort) {
    # sc.exe binPath= requires quoted exe when path has spaces; keep args after the quoted exe.
    $binPathValue = '"' + $ApiExePath + '" --host 0.0.0.0 --port ' + $ListenPort
    Remove-WindowsServiceQuiet -Name $ServiceName -NssmExe $null
    # Pass binPath= value as a single argument (including embedded quotes around exe).
    & sc.exe create $ServiceName ("binPath= " + $binPathValue) start= auto DisplayName= 'EXFIN Insight API'
    if ($LASTEXITCODE -ne 0) {
        Write-Host ('ERROR sc create failed exit=' + $LASTEXITCODE + ' binPath=' + $binPathValue)
        Write-Error ('sc create failed for ' + $ServiceName + ' exit=' + $LASTEXITCODE + ' (check binPath quoting / admin)')
        return $false
    }
    # Working directory for direct sc is not set; EXFIN_API_HOME helps the app find .env
    & sc.exe start $ServiceName
    if ($LASTEXITCODE -ne 0) {
        $diag = Get-ServiceStartDiagnostics -Name $ServiceName -NssmExe $null -ApiExe $ApiExePath
        Write-Host ('ERROR sc start failed exit=' + $LASTEXITCODE + ' diag=' + $diag)
        Write-Error ('sc start failed for ' + $ServiceName + ' exit=' + $LASTEXITCODE + '. ' + $diag)
        return $false
    }
    return $true
}

# --- Status does not require admin ---
if ($Status) {
    sc.exe query $ServiceName
    exit 0
}

# Install / uninstall / start require elevation (Program Files + service control).
Assert-Administrator

$NssmEarly = Resolve-Nssm

if ($Uninstall) {
    Remove-AllKnownServices -NssmExe $NssmEarly
    Write-Host ('Service removed (if present): ' + $ServiceName)
    exit 0
}

if ($Port -le 0) { $Port = Read-EnvPort (Join-Path $Root '.env') }
if ($Port -le 0) { $Port = 8000 }

New-Item -ItemType Directory -Force -Path (Join-Path $Root 'logs') | Out-Null

$ApiExe = Join-Path $Root 'ExfinApi.exe'
$RunPy = Join-Path $Root 'run.py'
$Python = $null
$pyCmd = Get-Command python -ErrorAction SilentlyContinue
if ($pyCmd) { $Python = $pyCmd.Source }

$Nssm = $NssmEarly
$health = 'Health http://127.0.0.1:' + $Port + '/api/v1/health'
$appParams = '--host 0.0.0.0 --port ' + $Port
$outLog = Join-Path $Root 'logs\service.out.log'
$errLog = Join-Path $Root 'logs\service.err.log'

# Always stop/remove existing service before reinstall (upgrade-safe, silent if absent).
Remove-AllKnownServices -NssmExe $Nssm

if ($Nssm) {
    $phase = 'init'
    try {
        if (-not (Test-Path -LiteralPath $ApiExe) -and -not ($Python -and (Test-Path -LiteralPath $RunPy))) {
            Write-Error ('Missing runtime (ExfinApi.exe or python). Dir: ' + $Root)
        }

        $phase = 'install'
        if (Test-Path -LiteralPath $ApiExe) {
            Write-Host ('nssm install Application=' + $ApiExe)
            Invoke-Nssm -NssmExe $Nssm -NssmArgs @('install', $ServiceName, $ApiExe) | Out-Null
        } else {
            Write-Host ('nssm install python=' + $Python)
            Invoke-Nssm -NssmExe $Nssm -NssmArgs @(
                'install', $ServiceName, $Python,
                '-m', 'uvicorn', 'app.main:app',
                '--host', '0.0.0.0', '--port', ("$Port")
            ) | Out-Null
        }

        $phase = 'set'
        if (Test-Path -LiteralPath $ApiExe) {
            Invoke-Nssm -NssmExe $Nssm -NssmArgs @('set', $ServiceName, 'Application', $ApiExe) | Out-Null
            Invoke-Nssm -NssmExe $Nssm -NssmArgs @('set', $ServiceName, 'AppParameters', $appParams) | Out-Null
        }
        Invoke-Nssm -NssmExe $Nssm -NssmArgs @('set', $ServiceName, 'AppDirectory', $Root) | Out-Null
        Invoke-Nssm -NssmExe $Nssm -NssmArgs @('set', $ServiceName, 'DisplayName', 'EXFIN Insight API') | Out-Null
        Invoke-Nssm -NssmExe $Nssm -NssmArgs @('set', $ServiceName, 'Description', 'EXFIN Insight API MSSQL pool') | Out-Null
        Invoke-Nssm -NssmExe $Nssm -NssmArgs @('set', $ServiceName, 'Start', 'SERVICE_AUTO_START') | Out-Null
        Invoke-Nssm -NssmExe $Nssm -NssmArgs @('set', $ServiceName, 'AppStdout', $outLog) | Out-Null
        Invoke-Nssm -NssmExe $Nssm -NssmArgs @('set', $ServiceName, 'AppStderr', $errLog) | Out-Null
        Invoke-Nssm -NssmExe $Nssm -NssmArgs @('set', $ServiceName, 'AppRotateFiles', '1') | Out-Null
        Invoke-Nssm -NssmExe $Nssm -NssmArgs @(
            'set', $ServiceName, 'AppEnvironmentExtra',
            'PYTHONUNBUFFERED=1',
            ('API_PORT=' + $Port),
            ('PORT=' + $Port),
            ('EXFIN_API_HOME=' + $Root)
        ) | Out-Null

        # Verify registration before start
        $phase = 'verify'
        if (-not (Test-WindowsServiceExists -Name $ServiceName)) {
            throw ('service not registered after nssm install: ' + $ServiceName)
        }
        $configuredApp = Invoke-Nssm -NssmExe $Nssm -NssmArgs @('get', $ServiceName, 'Application') -IgnoreExitCode
        Write-Host ('nssm get Application => ' + $configuredApp)
        if (Test-Path -LiteralPath $ApiExe) {
            if (-not $configuredApp -or ($configuredApp -notlike ('*' + [IO.Path]::GetFileName($ApiExe) + '*'))) {
                throw ('nssm Application path unexpected after install: ' + $configuredApp)
            }
            if (-not (Test-Path -LiteralPath $ApiExe)) {
                throw ('ExfinApi.exe missing before start: ' + $ApiExe)
            }
        }

        $phase = 'start'
        Start-Sleep -Milliseconds 300
        Invoke-Nssm -NssmExe $Nssm -NssmArgs @('start', $ServiceName) | Out-Null

        Write-Host ('OK nssm ' + $ServiceName + ' port=' + $Port + ' via=' + $Nssm)
        Write-Host $health
        exit 0
    } catch {
        $errText = $_.Exception.Message
        if (-not $errText) { $errText = "$_" }

        if ($phase -eq 'install') {
            Write-Host ('ERROR nssm install failed: ' + $errText)
            Write-Error ('nssm install failed for ' + $ServiceName + '. Detail: ' + $errText)
        } elseif ($phase -eq 'set' -or $phase -eq 'verify') {
            Write-Host ('ERROR nssm set/verify failed: ' + $errText)
            Write-Error ('nssm set/verify failed for ' + $ServiceName + '. Detail: ' + $errText)
        } elseif ($phase -eq 'start') {
            $diag = Get-ServiceStartDiagnostics -Name $ServiceName -NssmExe $Nssm -ApiExe $ApiExe
            Write-Host ('ERROR nssm start failed: ' + $errText)
            Write-Host ('DIAG: ' + $diag)
            Write-Host 'Trying sc.exe fallback after nssm start failure...'
            if (Test-Path -LiteralPath $ApiExe) {
                $ok = Install-ViaScExe -ApiExePath $ApiExe -ListenPort $Port
                if ($ok) {
                    Write-Host ('OK sc.exe ' + $ServiceName + ' (nssm start failed; sc fallback)')
                    Write-Host $health
                    exit 0
                }
            }
            Write-Error ('nssm start failed for ' + $ServiceName + '. Service may be registered but not running. ' + $errText + ' | ' + $diag)
        } else {
            Write-Host ('ERROR nssm failed phase=' + $phase + ': ' + $errText)
            Write-Error ('nssm failed for ' + $ServiceName + ' phase=' + $phase + '. Detail: ' + $errText)
        }
        exit 1
    }
}

# Fallback: sc.exe direct ExfinApi.exe (quote Program Files paths)
# Prefer bundled nssm.exe (payload) or: choco install nssm
if (-not (Test-Path -LiteralPath $ApiExe)) {
    Write-Error ('Missing ExfinApi.exe and nssm. Dir: ' + $Root + ' Reinstall package that includes ExfinApi.exe + nssm.exe.')
}

$okSc = Install-ViaScExe -ApiExePath $ApiExe -ListenPort $Port
if (-not $okSc) { exit 1 }
Write-Host ('OK sc.exe ' + $ServiceName + ' (prefer: bundled nssm.exe)')
Write-Host $health
exit 0
