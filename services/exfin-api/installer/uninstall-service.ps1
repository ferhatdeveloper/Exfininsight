param([switch]$NonInteractive)
$ErrorActionPreference = "Continue"
& "$PSScriptRoot\install-service.ps1" -Uninstall
exit 0
