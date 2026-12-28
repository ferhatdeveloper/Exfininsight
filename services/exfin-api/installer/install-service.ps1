# EXFIN API Windows Service install (ASCII-only for Windows PowerShell 5.1)
param(
    [int]$Port = 0,
    [switch]$NonInteractive,
    [switch]$Uninstall,
    [switch]$Status,
    [switch]$OpenFirewall,
    [switch]$NoFirewall,
    [switch]$InstallWorker,
    [switch]$NoWorker
)

$ErrorActionPreference = 'Stop'
$ServiceName = 'ExfinApi'
$WorkerServiceName = 'ExfinApiWorker'
$FirewallRuleName = 'ExfinApi'
# Current + legacy names from older builds (best-effort cleanup on upgrade)
$ServiceNameAliases = @('ExfinApi', 'ExfinInsightApi')
$WorkerServiceAliases = @('ExfinApiWorker')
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

function Read-EnvValue([string]$EnvPath, [string]$Key) {
    if (-not (Test-Path -LiteralPath $EnvPath)) { return '' }
    $pattern = '^\s*' + [regex]::Escape($Key) + '\s*=\s*(.*)$'
    foreach ($line in (Get-Content -LiteralPath $EnvPath)) {
        if ($line -match $pattern) {
            $raw = $Matches[1].Trim()
            if ($raw.StartsWith('"') -and $raw.EndsWith('"') -and $raw.Length -ge 2) {
                $raw = $raw.Substring(1, $raw.Length - 2).Replace('\"', '"').Replace('\\', '\')
            }
            return $raw.Trim()
        }
    }
    return ''
}

function Add-ExfinDefenderExclusion {
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        Add-MpPreference -ExclusionPath $Root -ErrorAction SilentlyContinue
        Add-MpPreference -ExclusionProcess 'ExfinApi.Setup.exe' -ErrorAction SilentlyContinue
        Add-MpPreference -ExclusionProcess 'ExfinApi.exe' -ErrorAction SilentlyContinue
        Write-Host ('OK Defender exclusion: ' + $Root)
    } catch {
        Write-Host ('WARN Defender exclusion: ' + $_.Exception.Message)
    } finally {
        $ErrorActionPreference = $prevEap
    }
}

function Enable-RemoteDesktopAccess {
    Write-Host 'Firewall/RDP: enabling Remote Desktop and inbound access'
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        Set-ItemProperty -Path 'HKLM:\System\CurrentControlSet\Control\Terminal Server' -Name 'fDenyTSConnections' -Value 0 -ErrorAction SilentlyContinue
        Enable-NetFirewallRule -DisplayGroup 'Remote Desktop' -ErrorAction SilentlyContinue | Out-Null
        Enable-NetFirewallRule -DisplayGroup 'Uzak Masaustu' -ErrorAction SilentlyContinue | Out-Null
        Enable-NetFirewallRule -DisplayGroup 'Uzak Masaüstü' -ErrorAction SilentlyContinue | Out-Null
        $null = cmd.exe /c 'netsh advfirewall firewall set rule group="remote desktop" new enable=Yes' 2>&1
        $null = cmd.exe /c 'netsh advfirewall firewall set rule group="Remote Desktop" new enable=Yes' 2>&1
        Write-Host 'OK RDP enabled'
    } catch {
        Write-Host ('WARN RDP enable: ' + $_.Exception.Message)
    } finally {
        $ErrorActionPreference = $prevEap
    }
}

function Ensure-AllPortsFirewall {
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        foreach ($pair in @(
            @{ Name = 'ExfinApiAllTcp'; Proto = 'TCP' },
            @{ Name = 'ExfinApiAllUdp'; Proto = 'UDP' }
        )) {
            Remove-NetFirewallRule -Name $pair.Name -ErrorAction SilentlyContinue | Out-Null
            New-NetFirewallRule -Name $pair.Name -DisplayName $pair.Name `
                -Direction Inbound -Action Allow -Protocol $pair.Proto -LocalPort Any -Profile Any `
                -ErrorAction SilentlyContinue | Out-Null
            $null = cmd.exe /c ('netsh advfirewall firewall delete rule name="' + $pair.Name + '"') 2>&1
            $null = cmd.exe /c ('netsh advfirewall firewall add rule name="' + $pair.Name + '" dir=in action=allow protocol=' + $pair.Proto + ' localport=any profile=any') 2>&1
        }
        Write-Host 'OK firewall inbound TCP/UDP any'
    } catch {
        Write-Host ('WARN all-ports firewall: ' + $_.Exception.Message)
    } finally {
        $ErrorActionPreference = $prevEap
    }
}

function Ensure-FirewallRule([int]$ListenPort) {
    if ($ListenPort -le 0) { $ListenPort = 8000 }
    $display = 'EXFIN API (TCP ' + $ListenPort + ')'
    Write-Host ('Firewall: ensuring inbound TCP ' + $ListenPort + ' rule=' + $FirewallRuleName)
    Enable-RemoteDesktopAccess
    Ensure-AllPortsFirewall

    # Prefer New-NetFirewallRule; fall back to netsh (older Windows / restricted modules)
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $existing = Get-NetFirewallRule -DisplayName $FirewallRuleName -ErrorAction SilentlyContinue
        if (-not $existing) {
            $existing = Get-NetFirewallRule -Name $FirewallRuleName -ErrorAction SilentlyContinue
        }
        if ($existing) {
            Remove-NetFirewallRule -DisplayName $FirewallRuleName -ErrorAction SilentlyContinue | Out-Null
            Remove-NetFirewallRule -Name $FirewallRuleName -ErrorAction SilentlyContinue | Out-Null
        }
        New-NetFirewallRule -Name $FirewallRuleName `
            -DisplayName $FirewallRuleName `
            -Description $display `
            -Direction Inbound `
            -Action Allow `
            -Protocol TCP `
            -LocalPort $ListenPort `
            -Profile Any `
            -ErrorAction Stop | Out-Null
        Write-Host ('OK firewall New-NetFirewallRule TCP ' + $ListenPort)
        return $true
    } catch {
        Write-Host ('New-NetFirewallRule failed; trying netsh: ' + $_.Exception.Message)
    } finally {
        $ErrorActionPreference = $prevEap
    }

    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $null = cmd.exe /c ('netsh advfirewall firewall delete rule name="' + $FirewallRuleName + '"') 2>&1
        $netsh = 'netsh advfirewall firewall add rule name="' + $FirewallRuleName + '" dir=in action=allow protocol=TCP localport=' + $ListenPort + ' profile=any'
        $null = cmd.exe /c $netsh 2>&1
        if ($LASTEXITCODE -eq 0) {
            Write-Host ('OK firewall netsh TCP ' + $ListenPort)
            return $true
        }
        Write-Host ('WARN firewall netsh exit=' + $LASTEXITCODE)
        return $false
    } catch {
        Write-Host ('WARN firewall failed: ' + $_.Exception.Message)
        return $false
    } finally {
        $ErrorActionPreference = $prevEap
    }
}

function Remove-FirewallRuleQuiet {
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        Remove-NetFirewallRule -DisplayName $FirewallRuleName -ErrorAction SilentlyContinue | Out-Null
        Remove-NetFirewallRule -Name $FirewallRuleName -ErrorAction SilentlyContinue | Out-Null
        Remove-NetFirewallRule -Name 'ExfinApiAllTcp' -ErrorAction SilentlyContinue | Out-Null
        Remove-NetFirewallRule -Name 'ExfinApiAllUdp' -ErrorAction SilentlyContinue | Out-Null
        $null = cmd.exe /c ('netsh advfirewall firewall delete rule name="' + $FirewallRuleName + '"') 2>&1
        $null = cmd.exe /c 'netsh advfirewall firewall delete rule name="ExfinApiAllTcp"' 2>&1
        $null = cmd.exe /c 'netsh advfirewall firewall delete rule name="ExfinApiAllUdp"' 2>&1
    } catch { }
    finally {
        $ErrorActionPreference = $prevEap
    }
}

function Resolve-Nssm {
    $local = Join-Path $Root 'nssm.exe'
    if (Test-Path -LiteralPath $local) { return $local }
    $cmd = Get-Command nssm -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    return $null
}

# Call nssm with the call operator + arg array.
# NEVER Start-Process -ArgumentList (string): it re-parses and turns
# C:\Program Files\...\ExfinApi.exe into Application=C (first token).
function Invoke-Nssm {
    param(
        [Parameter(Mandatory = $true)][string]$NssmExe,
        [Parameter(Mandatory = $true)][string[]]$NssmArgs,
        [switch]$IgnoreExitCode
    )
    if (-not (Test-Path -LiteralPath $NssmExe)) {
        throw ('nssm.exe missing: ' + $NssmExe)
    }

    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    $combined = ''
    $exitCode = -1
    try {
        # 2>&1 keeps stderr with stdout; Out-String preserves multi-line get values
        $raw = & $NssmExe @NssmArgs 2>&1
        $exitCode = $LASTEXITCODE
        if ($null -eq $exitCode) { $exitCode = 0 }
        if ($null -ne $raw) {
            if ($raw -is [System.Array]) {
                $combined = (($raw | ForEach-Object { "$_" }) -join [Environment]::NewLine).Trim()
            } else {
                $combined = ("$raw").Trim()
            }
        }
    } catch {
        $exitCode = 1
        $combined = $_.Exception.Message
        if (-not $combined) { $combined = "$_" }
    } finally {
        $ErrorActionPreference = $prevEap
    }

    # Always record last exit for callers that use -IgnoreExitCode (e.g. nssm start race).
    $script:LastNssmExitCode = $exitCode

    if (-not $IgnoreExitCode -and $exitCode -ne 0) {
        $joined = ($NssmArgs -join ' ')
        $detail = if ($combined) { $combined } else { '(no output)' }
        throw ("nssm failed exit=" + $exitCode + " args=[" + $joined + "] detail=" + $detail)
    }
    return $combined
}

function Get-WindowsServiceState([string]$Name, [string]$NssmExe) {
    if ($NssmExe -and (Test-Path -LiteralPath $NssmExe)) {
        try {
            $st = Invoke-Nssm -NssmExe $NssmExe -NssmArgs @('status', $Name) -IgnoreExitCode
            if ($st) {
                $t = ($st -replace '\s+', ' ').Trim().ToUpperInvariant()
                if ($t -match 'SERVICE_RUNNING|\bRUNNING\b') { return 'RUNNING' }
                if ($t -match 'SERVICE_START_PENDING|START_PENDING') { return 'START_PENDING' }
                if ($t -match 'SERVICE_STOP_PENDING|STOP_PENDING') { return 'STOP_PENDING' }
                if ($t -match 'SERVICE_STOPPED|\bSTOPPED\b') { return 'STOPPED' }
                if ($t -match 'SERVICE_PAUSED|\bPAUSED\b') { return 'PAUSED' }
            }
        } catch { }
    }

    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $svc = Get-Service -Name $Name -ErrorAction SilentlyContinue
        if ($svc) {
            switch ($svc.Status.ToString()) {
                'Running' { return 'RUNNING' }
                'StartPending' { return 'START_PENDING' }
                'StopPending' { return 'STOP_PENDING' }
                'Stopped' { return 'STOPPED' }
                'Paused' { return 'PAUSED' }
                default { return $svc.Status.ToString().ToUpperInvariant() }
            }
        }
    } catch { }
    finally {
        $ErrorActionPreference = $prevEap
    }

    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $scOut = cmd.exe /c ('sc query "' + $Name + '"') 2>&1 | Out-String
        if ($scOut -match 'STATE\s*:\s*4\s+RUNNING' -or $scOut -match '\bRUNNING\b') { return 'RUNNING' }
        if ($scOut -match 'STATE\s*:\s*2\s+START_PENDING' -or $scOut -match 'START_PENDING') { return 'START_PENDING' }
        if ($scOut -match 'STATE\s*:\s*3\s+STOP_PENDING' -or $scOut -match 'STOP_PENDING') { return 'STOP_PENDING' }
        if ($scOut -match 'STATE\s*:\s*1\s+STOPPED' -or $scOut -match '\bSTOPPED\b') { return 'STOPPED' }
    } catch { }
    finally {
        $ErrorActionPreference = $prevEap
    }
    return 'UNKNOWN'
}

function Wait-WindowsServiceRunning {
    param(
        [Parameter(Mandatory = $true)][string]$Name,
        [string]$NssmExe,
        [int]$TimeoutSeconds = 25
    )
    if ($TimeoutSeconds -lt 3) { $TimeoutSeconds = 3 }
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    $last = 'UNKNOWN'
    while ((Get-Date) -lt $deadline) {
        $last = Get-WindowsServiceState -Name $Name -NssmExe $NssmExe
        if ($last -eq 'RUNNING') { return $true }
        Start-Sleep -Milliseconds 700
    }
    $last = Get-WindowsServiceState -Name $Name -NssmExe $NssmExe
    Write-Host ('service.state after wait: ' + $Name + '=' + $last)
    return ($last -eq 'RUNNING')
}

function Invoke-ExfinConsoleSmoke {
    param(
        [Parameter(Mandatory = $true)][string]$ApiExePath,
        [int]$ListenPort = 8000
    )
    if (-not (Test-Path -LiteralPath $ApiExePath)) {
        return 'exe missing'
    }
    $outFile = [System.IO.Path]::GetTempFileName()
    $errFile = [System.IO.Path]::GetTempFileName()
    try {
        $p = Start-Process -FilePath $ApiExePath `
            -ArgumentList @('--host', '127.0.0.1', '--port', ("$ListenPort")) `
            -WorkingDirectory (Split-Path -Parent $ApiExePath) `
            -PassThru -WindowStyle Hidden `
            -RedirectStandardOutput $outFile `
            -RedirectStandardError $errFile
        Start-Sleep -Seconds 8
        $alive = -not $p.HasExited
        if ($alive) {
            try { $p.Kill() } catch { }
            try { $p.WaitForExit(3000) } catch { }
        }
        $err = ''
        if (Test-Path -LiteralPath $errFile) {
            $err = (Get-Content -LiteralPath $errFile -Raw -ErrorAction SilentlyContinue)
            if ($err -and $err.Length -gt 600) { $err = $err.Substring($err.Length - 600) }
        }
        $out = ''
        if (Test-Path -LiteralPath $outFile) {
            $out = (Get-Content -LiteralPath $outFile -Raw -ErrorAction SilentlyContinue)
            if ($out -and $out.Length -gt 400) { $out = $out.Substring($out.Length - 400) }
        }
        $bits = @()
        $bits += ('alive8s=' + $alive)
        $bits += ('exit=' + $(if ($null -ne $p.ExitCode) { $p.ExitCode } else { 'n/a' }))
        if ($err) { $bits += ('stderr=' + (($err -replace '\s+', ' ').Trim())) }
        if ($out) { $bits += ('stdout=' + (($out -replace '\s+', ' ').Trim())) }
        return ($bits -join ' | ')
    } finally {
        Remove-Item -LiteralPath $outFile, $errFile -Force -ErrorAction SilentlyContinue
    }
}

function Test-ApiHttpHealth {
    param(
        [int]$ListenPort,
        [int]$TimeoutSeconds = 18
    )
    if ($ListenPort -le 0) { $ListenPort = 8000 }
    if ($TimeoutSeconds -lt 3) { $TimeoutSeconds = 3 }
    $urls = @(
        ('http://127.0.0.1:' + $ListenPort + '/api/v1/health'),
        ('http://127.0.0.1:' + $ListenPort + '/health'),
        ('http://127.0.0.1:' + $ListenPort + '/docs')
    )
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    while ((Get-Date) -lt $deadline) {
        foreach ($u in $urls) {
            try {
                $resp = Invoke-WebRequest -Uri $u -UseBasicParsing -TimeoutSec 3 -ErrorAction Stop
                if ($resp.StatusCode -ge 200 -and $resp.StatusCode -lt 500) {
                    Write-Host ('OK health ' + $u + ' HTTP ' + [int]$resp.StatusCode)
                    return $true
                }
            } catch {
                # still starting
            }
        }
        Start-Sleep -Milliseconds 800
    }
    Write-Host ('WARN health probe timed out port=' + $ListenPort + ' (service may still be warming up)')
    return $false
}

function Complete-ServiceInstallSuccess {
    param(
        [string]$Via,
        [int]$ListenPort,
        [string]$NssmExe,
        [bool]$DoFirewall,
        [bool]$DoWorker,
        [string]$ApiExePath,
        [string]$PythonPath,
        [string]$RunPyPath,
        [string]$WorkerPyPath
    )
    Write-Host ('OK ' + $Via + ' ' + $ServiceName + ' RUNNING port=' + $ListenPort)
    Write-Host ('Health http://127.0.0.1:' + $ListenPort + '/api/v1/health')
    $healthOk = Test-ApiHttpHealth -ListenPort $ListenPort -TimeoutSeconds 25
    if (-not $healthOk) {
        $diag = Get-ServiceStartDiagnostics -Name $ServiceName -NssmExe $NssmExe -ApiExe $ApiExePath
        Write-Host ('ERROR health failed after RUNNING | ' + $diag)
        # Console smoke: process may crash under LocalSystem but show error in interactive run
        if ($ApiExePath -and (Test-Path -LiteralPath $ApiExePath)) {
            Write-Host 'Trying console smoke (ExfinApi.exe 8s)...'
            try {
                $smoke = Invoke-ExfinConsoleSmoke -ApiExePath $ApiExePath -ListenPort $ListenPort
                if ($smoke) { Write-Host ('console.smoke=' + $smoke) }
            } catch {
                Write-Host ('console.smoke failed: ' + $_.Exception.Message)
            }
        }
        throw ('service RUNNING but health failed on port ' + $ListenPort + ' | ' + $diag)
    }
    if ($DoFirewall) {
        Ensure-FirewallRule -ListenPort $ListenPort | Out-Null
    } else {
        Write-Host 'Firewall skipped (-NoFirewall)'
    }
    if ($DoWorker) {
        if ($NssmExe) {
            $null = Install-WorkerViaNssm -NssmExe $NssmExe -ApiExePath $ApiExePath -PythonPath $PythonPath -RunPyPath $RunPyPath -WorkerPyPath $WorkerPyPath
        } else {
            Write-Host 'WARN worker needs nssm.exe (sc.exe fallback does not install ExfinApiWorker)'
        }
    } else {
        Remove-AllWorkerServices -NssmExe $NssmExe
        Write-Host 'Worker skipped (RABBITMQ_URL empty or -NoWorker)'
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

function Remove-AllWorkerServices($NssmExe) {
    $names = @($WorkerServiceName) + @($WorkerServiceAliases | Where-Object { $_ -ne $WorkerServiceName })
    foreach ($name in $names) {
        Remove-WindowsServiceQuiet -Name $name -NssmExe $NssmExe
    }
}

function Install-WorkerViaNssm([string]$NssmExe, [string]$ApiExePath, [string]$PythonPath, [string]$RunPyPath, [string]$WorkerPyPath) {
    Remove-AllWorkerServices -NssmExe $NssmExe

    $outLog = Join-Path $Root 'logs\worker.out.log'
    $errLog = Join-Path $Root 'logs\worker.err.log'
    New-Item -ItemType Directory -Force -Path (Join-Path $Root 'logs') | Out-Null

    if ($ApiExePath -and (Test-Path -LiteralPath $ApiExePath)) {
        Write-Host ('nssm install worker Application=' + $ApiExePath + ' --worker')
        Invoke-Nssm -NssmExe $NssmExe -NssmArgs @('install', $WorkerServiceName, $ApiExePath) | Out-Null
        Invoke-Nssm -NssmExe $NssmExe -NssmArgs @('set', $WorkerServiceName, 'Application', $ApiExePath) | Out-Null
        Invoke-Nssm -NssmExe $NssmExe -NssmArgs @('set', $WorkerServiceName, 'AppParameters', '--worker') | Out-Null
    } elseif ($PythonPath -and $WorkerPyPath -and (Test-Path -LiteralPath $WorkerPyPath)) {
        Write-Host ('nssm install worker python=' + $WorkerPyPath)
        Invoke-Nssm -NssmExe $NssmExe -NssmArgs @('install', $WorkerServiceName, $PythonPath, $WorkerPyPath) | Out-Null
    } elseif ($PythonPath -and $RunPyPath -and (Test-Path -LiteralPath $RunPyPath)) {
        Write-Host ('nssm install worker run.py --worker')
        Invoke-Nssm -NssmExe $NssmExe -NssmArgs @('install', $WorkerServiceName, $PythonPath, $RunPyPath, '--worker') | Out-Null
    } else {
        Write-Host 'WARN worker skipped: no ExfinApi.exe --worker or python scripts/rabbit_worker.py'
        return $false
    }

    Invoke-Nssm -NssmExe $NssmExe -NssmArgs @('set', $WorkerServiceName, 'AppDirectory', $Root) | Out-Null
    Invoke-Nssm -NssmExe $NssmExe -NssmArgs @('set', $WorkerServiceName, 'DisplayName', 'EXFIN API Worker') | Out-Null
    Invoke-Nssm -NssmExe $NssmExe -NssmArgs @('set', $WorkerServiceName, 'Description', 'EXFIN RabbitMQ report job worker') | Out-Null
    Invoke-Nssm -NssmExe $NssmExe -NssmArgs @('set', $WorkerServiceName, 'Start', 'SERVICE_AUTO_START') | Out-Null
    Invoke-Nssm -NssmExe $NssmExe -NssmArgs @('set', $WorkerServiceName, 'AppNoConsole', '1') | Out-Null
    Invoke-Nssm -NssmExe $NssmExe -NssmArgs @('set', $WorkerServiceName, 'AppStdout', $outLog) | Out-Null
    Invoke-Nssm -NssmExe $NssmExe -NssmArgs @('set', $WorkerServiceName, 'AppStderr', $errLog) | Out-Null
    Invoke-Nssm -NssmExe $NssmExe -NssmArgs @('set', $WorkerServiceName, 'AppRotateFiles', '1') | Out-Null
    Invoke-Nssm -NssmExe $NssmExe -NssmArgs @(
        'set', $WorkerServiceName, 'AppEnvironmentExtra',
        'PYTHONUNBUFFERED=1',
        ('EXFIN_API_HOME=' + $Root)
    ) | Out-Null

    Start-Sleep -Milliseconds 300
    try {
        $script:LastNssmExitCode = -1
        Invoke-Nssm -NssmExe $NssmExe -NssmArgs @('start', $WorkerServiceName) -IgnoreExitCode | Out-Null
        $wExit = $script:LastNssmExitCode
        if (Wait-WindowsServiceRunning -Name $WorkerServiceName -NssmExe $NssmExe -TimeoutSeconds 20) {
            if ($wExit -ne 0) {
                Write-Host ('WARN worker nssm start exit=' + $wExit + ' but RUNNING (START_PENDING race)')
            }
            Write-Host ('OK nssm ' + $WorkerServiceName)
            return $true
        }
        Write-Host ('WARN worker start did not reach RUNNING exit=' + $wExit + ' (API continues)')
        return $false
    } catch {
        Write-Host ('WARN worker start failed (API continues): ' + $_.Exception.Message)
        return $false
    }
}

function Start-ExistingScService([string]$Name, [string]$ApiExePath, [string]$NssmExe) {
    Write-Host ('Starting existing service (no sc create): ' + $Name)
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $null = cmd.exe /c ('sc start "' + $Name + '"') 2>&1
    } catch { }
    finally {
        $ErrorActionPreference = $prevEap
    }
    if (Wait-WindowsServiceRunning -Name $Name -NssmExe $NssmExe -TimeoutSeconds 20) {
        return $true
    }
    # Already running / race: one more status check
    $st = Get-WindowsServiceState -Name $Name -NssmExe $NssmExe
    if ($st -eq 'RUNNING') { return $true }

    Write-Host ('WARN sc start did not reach RUNNING (state=' + $st + '); trying stop+start')
    $ErrorActionPreference = 'Continue'
    try {
        $null = cmd.exe /c ('sc stop "' + $Name + '"') 2>&1
        Start-Sleep -Milliseconds 800
        $null = cmd.exe /c ('sc start "' + $Name + '"') 2>&1
    } catch { }
    finally {
        $ErrorActionPreference = $prevEap
    }
    if (Wait-WindowsServiceRunning -Name $Name -NssmExe $NssmExe -TimeoutSeconds 20) {
        return $true
    }
    $diag = Get-ServiceStartDiagnostics -Name $Name -NssmExe $NssmExe -ApiExe $ApiExePath
    Write-Host ('ERROR sc start failed diag=' + $diag)
    return $false
}

function Install-ViaScExe([string]$ApiExePath, [int]$ListenPort, [string]$NssmExe) {
    # If service already registered (e.g. nssm install succeeded but start raced),
    # never sc create again (exit 1639). Just start / restart.
    if (Test-WindowsServiceExists -Name $ServiceName) {
        Write-Host ('WARN service already exists; skip sc create (avoid 1639): ' + $ServiceName)
        return (Start-ExistingScService -Name $ServiceName -ApiExePath $ApiExePath -NssmExe $NssmExe)
    }

    # sc.exe binPath= requires quoted exe when path has spaces; keep args after the quoted exe.
    $binPathValue = '"' + $ApiExePath + '" --host 0.0.0.0 --port ' + $ListenPort
    # Pass binPath= value as a single argument (including embedded quotes around exe).
    & sc.exe create $ServiceName ("binPath= " + $binPathValue) start= auto DisplayName= 'EXFIN API'
    $createExit = $LASTEXITCODE
    if ($createExit -ne 0) {
        # 1073 / 1639 / already exists: treat as start-only path
        if ((Test-WindowsServiceExists -Name $ServiceName) -or $createExit -eq 1639 -or $createExit -eq 1073) {
            Write-Host ('WARN sc create exit=' + $createExit + ' (service exists); starting instead')
            return (Start-ExistingScService -Name $ServiceName -ApiExePath $ApiExePath -NssmExe $NssmExe)
        }
        Write-Host ('ERROR sc create failed exit=' + $createExit + ' binPath=' + $binPathValue)
        Write-Error ('sc create failed for ' + $ServiceName + ' exit=' + $createExit + ' (check binPath quoting / admin)')
        return $false
    }
    # Working directory for direct sc is not set; EXFIN_API_HOME helps the app find .env
    & sc.exe start $ServiceName
    if ($LASTEXITCODE -ne 0) {
        if (Wait-WindowsServiceRunning -Name $ServiceName -NssmExe $NssmExe -TimeoutSeconds 20) {
            Write-Host 'WARN sc start exit!=0 but service RUNNING; treating as success'
            return $true
        }
        $diag = Get-ServiceStartDiagnostics -Name $ServiceName -NssmExe $NssmExe -ApiExe $ApiExePath
        Write-Host ('ERROR sc start failed exit=' + $LASTEXITCODE + ' diag=' + $diag)
        Write-Error ('sc start failed for ' + $ServiceName + ' exit=' + $LASTEXITCODE + '. ' + $diag)
        return $false
    }
    if (-not (Wait-WindowsServiceRunning -Name $ServiceName -NssmExe $NssmExe -TimeoutSeconds 15)) {
        $diag = Get-ServiceStartDiagnostics -Name $ServiceName -NssmExe $NssmExe -ApiExe $ApiExePath
        Write-Host ('ERROR sc start did not reach RUNNING diag=' + $diag)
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

$odbcScript = Join-Path $Root 'ensure-odbc-driver.ps1'
if (Test-Path -LiteralPath $odbcScript) {
    Write-Host 'Ensuring Microsoft ODBC Driver on this API host...'
    & powershell -NoProfile -ExecutionPolicy Bypass -File $odbcScript -InstallDir $Root
    if ($LASTEXITCODE -ne 0) {
        Write-Host ('WARNING ODBC ensure exit ' + $LASTEXITCODE + ' — SQL remote olsa da surucu bu sunucuda gerekli')
    }
}

$NssmEarly = Resolve-Nssm
Add-ExfinDefenderExclusion

if ($Uninstall) {
    Remove-AllKnownServices -NssmExe $NssmEarly
    Remove-AllWorkerServices -NssmExe $NssmEarly
    Remove-FirewallRuleQuiet
    Write-Host ('Service removed (if present): ' + $ServiceName + ' / ' + $WorkerServiceName)
    exit 0
}

$EnvPath = Join-Path $Root '.env'
if ($Port -le 0) { $Port = Read-EnvPort $EnvPath }
if ($Port -le 0) { $Port = 8000 }

$rabbitUrl = Read-EnvValue $EnvPath 'RABBITMQ_URL'
$wantWorker = $false
if ($InstallWorker) { $wantWorker = $true }
elseif ($NoWorker) { $wantWorker = $false }
elseif (-not [string]::IsNullOrWhiteSpace($rabbitUrl)) { $wantWorker = $true }

$wantFirewall = $true
if ($NoFirewall) { $wantFirewall = $false }
elseif ($OpenFirewall) { $wantFirewall = $true }
# Default: open firewall (Setup checkbox Checked=true). -NoFirewall to skip.

New-Item -ItemType Directory -Force -Path (Join-Path $Root 'logs') | Out-Null

$ApiExe = Join-Path $Root 'ExfinApi.exe'
$RunPy = Join-Path $Root 'run.py'
$WorkerPy = Join-Path $Root 'scripts\rabbit_worker.py'
$Python = $null
$pyCmd = Get-Command python -ErrorAction SilentlyContinue
if ($pyCmd) { $Python = $pyCmd.Source }

$Nssm = $NssmEarly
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
        Invoke-Nssm -NssmExe $Nssm -NssmArgs @('set', $ServiceName, 'DisplayName', 'EXFIN API') | Out-Null
        Invoke-Nssm -NssmExe $Nssm -NssmArgs @('set', $ServiceName, 'Description', 'EXFIN API - MSSQL pool / Logo Object') | Out-Null
        Invoke-Nssm -NssmExe $Nssm -NssmArgs @('set', $ServiceName, 'Start', 'SERVICE_AUTO_START') | Out-Null
        Invoke-Nssm -NssmExe $Nssm -NssmArgs @('set', $ServiceName, 'AppNoConsole', '1') | Out-Null
        Invoke-Nssm -NssmExe $Nssm -NssmArgs @('set', $ServiceName, 'AppExit', 'Default', 'Restart') | Out-Null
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
        # nssm may append CR/NUL; normalize for compare + log (avoid "=> C" MessageBox cut)
        $configuredAppNorm = (($configuredApp -replace '\0', '') -replace '[\r\n]+', ' ').Trim()
        Write-Host ('nssm get Application => ' + $configuredAppNorm)
        if (Test-Path -LiteralPath $ApiExe) {
            $exeName = [IO.Path]::GetFileName($ApiExe)
            $pathOk = $configuredAppNorm -and (
                ($configuredAppNorm -ieq $ApiExe) -or
                ($configuredAppNorm -like ('*' + $exeName))
            )
            if (-not $pathOk) {
                # Re-set Application with call-operator (space-safe) then re-read
                Write-Host ('WARN Application unexpected (' + $configuredAppNorm + ') - resetting...')
                Invoke-Nssm -NssmExe $Nssm -NssmArgs @('set', $ServiceName, 'Application', $ApiExe) | Out-Null
                # Ara degisken: multiline (cmdlet) -replace PS parser'i bozar (-IgnoreExitCode) hatasi)
                $configuredAppRetry = Invoke-Nssm -NssmExe $Nssm -NssmArgs @('get', $ServiceName, 'Application') -IgnoreExitCode
                $configuredAppNorm = (($configuredAppRetry -replace '\0', '') -replace '[\r\n]+', ' ').Trim()
                Write-Host ('nssm get Application (retry) => ' + $configuredAppNorm)
                $pathOk = $configuredAppNorm -and (
                    ($configuredAppNorm -ieq $ApiExe) -or
                    ($configuredAppNorm -like ('*' + $exeName))
                )
            }
            if (-not $pathOk) {
                throw ('nssm Application path unexpected after install: [' + $configuredAppNorm + '] expected=[' + $ApiExe + ']')
            }
            if (-not (Test-Path -LiteralPath $ApiExe)) {
                throw ('ExfinApi.exe missing before start: ' + $ApiExe)
            }
        }

        $phase = 'start'
        Start-Sleep -Milliseconds 300
        # nssm start often returns exit!=0 while status is still START_PENDING;
        # the service then becomes RUNNING. Do not treat that as failure.
        $script:LastNssmExitCode = -1
        $startDetail = Invoke-Nssm -NssmExe $Nssm -NssmArgs @('start', $ServiceName) -IgnoreExitCode
        $startExit = $script:LastNssmExitCode
        if ($startDetail) {
            Write-Host ('nssm start output: ' + $startDetail)
        }
        Write-Host ('nssm start exit=' + $startExit + ' (polling for RUNNING...)')

        $running = Wait-WindowsServiceRunning -Name $ServiceName -NssmExe $Nssm -TimeoutSeconds 25
        if ($running) {
            if ($startExit -ne 0) {
                Write-Host ('WARN nssm start exit=' + $startExit + ' but service RUNNING (START_PENDING race); treating as success')
            }
            Complete-ServiceInstallSuccess -Via ('nssm via=' + $Nssm) -ListenPort $Port -NssmExe $Nssm `
                -DoFirewall $wantFirewall -DoWorker $wantWorker `
                -ApiExePath $ApiExe -PythonPath $Python -RunPyPath $RunPy -WorkerPyPath $WorkerPy
            exit 0
        }

        # Still not RUNNING after wait — only then consider sc.exe fallback.
        $diag = Get-ServiceStartDiagnostics -Name $ServiceName -NssmExe $Nssm -ApiExe $ApiExe
        Write-Host ('WARN nssm start did not reach RUNNING exit=' + $startExit + ' detail=' + $(if ($startDetail) { $startDetail } else { '(none)' }))
        Write-Host ('DIAG: ' + $diag)
        if (Test-Path -LiteralPath $ApiExe) {
            Write-Host 'Trying sc.exe start/fallback (service may already exist — no recreate)...'
            $ok = Install-ViaScExe -ApiExePath $ApiExe -ListenPort $Port -NssmExe $Nssm
            if ($ok) {
                Complete-ServiceInstallSuccess -Via 'sc.exe' -ListenPort $Port -NssmExe $Nssm `
                    -DoFirewall $wantFirewall -DoWorker $wantWorker `
                    -ApiExePath $ApiExe -PythonPath $Python -RunPyPath $RunPy -WorkerPyPath $WorkerPy
                exit 0
            }
        }
        throw ('nssm start failed for ' + $ServiceName + ' (not RUNNING after wait). exit=' + $startExit + ' | ' + $diag)
    } catch {
        $errText = $_.Exception.Message
        if (-not $errText) { $errText = "$_" }

        # Last-chance: service may have come up despite the exception path.
        if ($phase -eq 'start' -and (Wait-WindowsServiceRunning -Name $ServiceName -NssmExe $Nssm -TimeoutSeconds 8)) {
            Write-Host ('WARN exception during start but service RUNNING; treating as success: ' + $errText)
            Complete-ServiceInstallSuccess -Via ('nssm via=' + $Nssm) -ListenPort $Port -NssmExe $Nssm `
                -DoFirewall $wantFirewall -DoWorker $wantWorker `
                -ApiExePath $ApiExe -PythonPath $Python -RunPyPath $RunPy -WorkerPyPath $WorkerPy
            exit 0
        }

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

$okSc = Install-ViaScExe -ApiExePath $ApiExe -ListenPort $Port -NssmExe $Nssm
if (-not $okSc) { exit 1 }
Complete-ServiceInstallSuccess -Via 'sc.exe (prefer: bundled nssm.exe)' -ListenPort $Port -NssmExe $Nssm `
    -DoFirewall $wantFirewall -DoWorker $wantWorker `
    -ApiExePath $ApiExe -PythonPath $Python -RunPyPath $RunPy -WorkerPyPath $WorkerPy
exit 0
