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

# Call nssm with array args so paths with spaces stay one argument.
function Invoke-Nssm {
    param(
        [Parameter(Mandatory = $true)][string]$NssmExe,
        [Parameter(Mandatory = $true)][string[]]$NssmArgs,
        [switch]$IgnoreExitCode
    )
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    $stdout = & $NssmExe @NssmArgs 2>&1
    $exitCode = $LASTEXITCODE
    $ErrorActionPreference = $prevEap
    # Drop NativeCommandError records so stderr never leaks as RemoteException text
    $text = @(
        $stdout | Where-Object {
            -not ($_ -is [System.Management.Automation.ErrorRecord])
        }
    ) -join [Environment]::NewLine
    $text = $text.Trim()
    if (-not $IgnoreExitCode -and $exitCode -ne 0) {
        $joined = ($NssmArgs -join ' ')
        $detail = if ($text) { $text } else { '(no output)' }
        throw ("nssm failed exit=" + $exitCode + " args=[" + $joined + "] detail=" + $detail)
    }
    return $text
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

if ($Status) {
    sc.exe query $ServiceName
    exit 0
}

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
    try {
        if (Test-Path -LiteralPath $ApiExe) {
            Invoke-Nssm -NssmExe $Nssm -NssmArgs @('install', $ServiceName, $ApiExe) | Out-Null
            Invoke-Nssm -NssmExe $Nssm -NssmArgs @('set', $ServiceName, 'AppParameters', $appParams) | Out-Null
        } elseif ($Python -and (Test-Path -LiteralPath $RunPy)) {
            Invoke-Nssm -NssmExe $Nssm -NssmArgs @(
                'install', $ServiceName, $Python,
                '-m', 'uvicorn', 'app.main:app',
                '--host', '0.0.0.0', '--port', ("$Port")
            ) | Out-Null
        } else {
            Write-Error ('Missing runtime (ExfinApi.exe or python). Dir: ' + $Root)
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
        Invoke-Nssm -NssmExe $Nssm -NssmArgs @('start', $ServiceName) | Out-Null
    } catch {
        $errText = $_.Exception.Message
        if (-not $errText) { $errText = "$_" }
        Write-Host ('ERROR nssm service install failed: ' + $errText)
        Write-Error ('nssm install/set failed for ' + $ServiceName + '. Path with spaces must be one argument. Detail: ' + $errText)
    }

    Write-Host ('OK nssm ' + $ServiceName + ' port=' + $Port + ' via=' + $Nssm)
    Write-Host $health
    exit 0
}

# Fallback: sc.exe direct ExfinApi.exe (quote Program Files paths)
# Prefer bundled nssm.exe (payload) or: choco install nssm
if (-not (Test-Path -LiteralPath $ApiExe)) {
    Write-Error ('Missing ExfinApi.exe and nssm. Dir: ' + $Root + ' Reinstall package that includes ExfinApi.exe + nssm.exe.')
}

# sc.exe binPath= requires quoted exe when path has spaces; keep args after the quoted exe.
$binPathValue = '"' + $ApiExe + '" --host 0.0.0.0 --port ' + $Port
Remove-WindowsServiceQuiet -Name $ServiceName -NssmExe $null
# Pass binPath= value as a single argument (including embedded quotes around exe).
& sc.exe create $ServiceName ("binPath= " + $binPathValue) start= auto DisplayName= 'EXFIN Insight API'
if ($LASTEXITCODE -ne 0) {
    Write-Host ('ERROR sc create failed exit=' + $LASTEXITCODE + ' binPath=' + $binPathValue)
    Write-Error ('sc create failed for ' + $ServiceName + ' exit=' + $LASTEXITCODE + ' (install nssm or check binPath quoting)')
}
& sc.exe start $ServiceName
if ($LASTEXITCODE -ne 0) {
    Write-Host ('ERROR sc start failed exit=' + $LASTEXITCODE)
    Write-Error ('sc start failed for ' + $ServiceName + ' exit=' + $LASTEXITCODE)
}
Write-Host ('OK sc.exe ' + $ServiceName + ' (prefer: bundled nssm.exe)')
Write-Host $health
exit 0
