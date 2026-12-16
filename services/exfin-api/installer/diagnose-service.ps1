# EXFIN API — servis / 502 tani (yonetici PowerShell)
# Kullanim: powershell -NoProfile -ExecutionPolicy Bypass -File diagnose-service.ps1
$ErrorActionPreference = 'Continue'
$Root = if ($env:EXFIN_API_HOME) { $env:EXFIN_API_HOME } else { Split-Path -Parent $MyInvocation.MyCommand.Path }
$Name = 'ExfinApi'
$ApiExe = Join-Path $Root 'ExfinApi.exe'
$Nssm = Join-Path $Root 'nssm.exe'
$ErrLog = Join-Path $Root 'logs\service.err.log'
$OutLog = Join-Path $Root 'logs\service.out.log'

Write-Host "=== EXFIN API diagnose ===" -ForegroundColor Cyan
Write-Host ("Root: " + $Root)
Write-Host ("ExeExists: " + (Test-Path -LiteralPath $ApiExe))
Write-Host ("NssmExists: " + (Test-Path -LiteralPath $Nssm))

Write-Host "`n--- sc query ---"
cmd /c ("sc query `"$Name`"") 2>&1 | Out-Host

if (Test-Path -LiteralPath $Nssm) {
    Write-Host "`n--- nssm ---"
    & $Nssm status $Name 2>&1 | ForEach-Object { Write-Host ("status: " + $_) }
    & $Nssm get $Name Application 2>&1 | ForEach-Object { Write-Host ("Application: " + $_) }
    & $Nssm get $Name AppParameters 2>&1 | ForEach-Object { Write-Host ("AppParameters: " + $_) }
    & $Nssm get $Name AppDirectory 2>&1 | ForEach-Object { Write-Host ("AppDirectory: " + $_) }
}

Write-Host "`n--- TCP 8000 ---"
try {
    $tcp = New-Object System.Net.Sockets.TcpClient
    $iar = $tcp.BeginConnect('127.0.0.1', 8000, $null, $null)
    $ok = $iar.AsyncWaitHandle.WaitOne(2000, $false)
    if ($ok -and $tcp.Connected) { Write-Host 'TCP 127.0.0.1:8000 OPEN' } else { Write-Host 'TCP 127.0.0.1:8000 CLOSED' }
    $tcp.Close()
} catch {
    Write-Host ('TCP error: ' + $_.Exception.Message)
}

Write-Host "`n--- health ---"
foreach ($u in @(
    'http://127.0.0.1:8000/health',
    'http://127.0.0.1:8000/api/v1/health'
)) {
    try {
        $r = Invoke-WebRequest -Uri $u -UseBasicParsing -TimeoutSec 4
        Write-Host ("OK " + $u + " HTTP " + [int]$r.StatusCode)
    } catch {
        Write-Host ("FAIL " + $u + " : " + $_.Exception.Message)
    }
}

Write-Host "`n--- service.err.log (tail 40) ---"
if (Test-Path -LiteralPath $ErrLog) {
    Get-Content -LiteralPath $ErrLog -Tail 40 | Out-Host
} else {
    Write-Host '(yok)'
}

Write-Host "`n--- service.out.log (tail 20) ---"
if (Test-Path -LiteralPath $OutLog) {
    Get-Content -LiteralPath $OutLog -Tail 20 | Out-Host
} else {
    Write-Host '(yok)'
}

Write-Host "`n=== bitti — bu ciktiyi destek / chat'e yapistirin ===" -ForegroundColor Cyan
