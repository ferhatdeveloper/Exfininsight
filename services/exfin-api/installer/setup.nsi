; EXFIN Insight API - veri sunucusu kurulum paketi (RetailEX NSIS modeli)
; Placeholders (build.ps1): __VERSION__ __OUTFILE__ __STAGE_DIR__ __ICON__
; MessageBox: ASCII only (NSIS TR UTF-8 Mojibake risk)

Unicode true
RequestExecutionLevel admin
SetCompressor /SOLID lzma
SilentInstall normal
ShowInstDetails hide

!include "MUI2.nsh"
!include "x64.nsh"
!include "LogicLib.nsh"

!define PRODUCT_NAME "EXFIN API"
!define PRODUCT_VERSION "__VERSION__"
!define PRODUCT_PUBLISHER "EXFIN"
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\ExfinInsightApi"
!define ENV_BACKUP "$TEMP\exfin_api.env.bak"

Name "${PRODUCT_NAME} ${PRODUCT_VERSION}"
OutFile "__OUTFILE__"
InstallDir "$PROGRAMFILES64\EXFIN\API"
InstallDirRegKey HKLM "${UNINSTKEY}" "InstallLocation"
ShowInstDetails hide

!define MUI_ABORTWARNING
!define MUI_ICON "__ICON__"
!define MUI_UNICON "__ICON__"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "English"

; Stop ExfinApi service and remove it (nssm preferred, sc fallback).
; Only acts when sc query succeeds — avoids "The service name is invalid" noise.
; $R0 = install root that may contain nssm.exe (usually $INSTDIR).
Function StopAndRemoveExfinService
  DetailPrint "Checking ExfinApi service..."
  nsExec::ExecToStack 'cmd /c sc query ExfinApi >nul 2>&1'
  Pop $0
  IntCmp $0 0 service_present service_absent service_absent

  service_present:
  DetailPrint "Stopping ExfinApi service..."
  nsExec::ExecToLog 'cmd /c net stop ExfinApi /y >nul 2>&1'
  Pop $0
  Sleep 800

  ; Prefer nssm in the existing install dir (quoted paths for Program Files)
  IfFileExists "$R0\nssm.exe" 0 try_sc_delete
    DetailPrint "Removing ExfinApi via nssm.exe..."
    nsExec::ExecToLog '"$R0\nssm.exe" stop ExfinApi'
    Pop $0
    Sleep 400
    nsExec::ExecToLog '"$R0\nssm.exe" remove ExfinApi confirm'
    Pop $0
    Goto service_removed

  try_sc_delete:
    DetailPrint "Removing ExfinApi via sc.exe..."
    nsExec::ExecToLog 'cmd /c sc stop ExfinApi >nul 2>&1'
    Pop $0
    nsExec::ExecToLog 'cmd /c sc delete ExfinApi >nul 2>&1'
    Pop $0
    Goto service_removed

  service_absent:
  DetailPrint "ExfinApi service not present (skip stop/remove)."

  service_removed:
  ; Best-effort legacy name cleanup (older builds)
  nsExec::ExecToStack 'cmd /c sc query ExfinInsightApi >nul 2>&1'
  Pop $0
  IntCmp $0 0 legacy_present worker_check worker_check
  legacy_present:
    nsExec::ExecToLog 'cmd /c net stop ExfinInsightApi /y >nul 2>&1'
    Pop $0
    nsExec::ExecToLog 'cmd /c sc delete ExfinInsightApi >nul 2>&1'
    Pop $0
  worker_check:
  nsExec::ExecToStack 'cmd /c sc query ExfinCloudflared >nul 2>&1'
  Pop $0
  IntCmp $0 0 cf_present cf_done cf_done
  cf_present:
    DetailPrint "Stopping ExfinCloudflared..."
    nsExec::ExecToLog 'cmd /c net stop ExfinCloudflared /y >nul 2>&1'
    Pop $0
    IfFileExists "$R0\nssm.exe" 0 cf_sc
      nsExec::ExecToLog '"$R0\nssm.exe" stop ExfinCloudflared'
      Pop $0
      nsExec::ExecToLog '"$R0\nssm.exe" remove ExfinCloudflared confirm'
      Pop $0
      Goto cf_done
    cf_sc:
      nsExec::ExecToLog 'cmd /c sc delete ExfinCloudflared >nul 2>&1'
      Pop $0
  cf_done:
  ; RabbitMQ worker (optional second service)
  nsExec::ExecToStack 'cmd /c sc query ExfinApiWorker >nul 2>&1'
  Pop $0
  IntCmp $0 0 worker_present unlock_binaries unlock_binaries
  worker_present:
    DetailPrint "Stopping ExfinApiWorker..."
    nsExec::ExecToLog 'cmd /c net stop ExfinApiWorker /y >nul 2>&1'
    Pop $0
    IfFileExists "$R0\nssm.exe" 0 worker_sc
      nsExec::ExecToLog '"$R0\nssm.exe" stop ExfinApiWorker'
      Pop $0
      nsExec::ExecToLog '"$R0\nssm.exe" remove ExfinApiWorker confirm'
      Pop $0
      Goto unlock_binaries
    worker_sc:
      nsExec::ExecToLog 'cmd /c sc delete ExfinApiWorker >nul 2>&1'
      Pop $0
  unlock_binaries:
  ; nssm.exe / ExfinApi.exe often stay locked after stop — force release before File extract
  DetailPrint "Releasing locks on nssm.exe / ExfinApi.exe..."
  nsExec::ExecToLog 'cmd /c taskkill /F /IM nssm.exe /T >nul 2>&1'
  Pop $0
  nsExec::ExecToLog 'cmd /c taskkill /F /IM ExfinApi.exe /T >nul 2>&1'
  Pop $0
  nsExec::ExecToLog 'cmd /c taskkill /F /IM ExfinApi.Setup.exe /T >nul 2>&1'
  Pop $0
  nsExec::ExecToLog 'cmd /c taskkill /F /IM cloudflared.exe /T >nul 2>&1'
  Pop $0
  Sleep 1200
  ; Rename locked nssm so new payload can write nssm.exe
  IfFileExists "$R0\nssm.exe" 0 service_done
    Delete "$R0\nssm.exe.old"
    Rename "$R0\nssm.exe" "$R0\nssm.exe.old"
    Delete "$R0\nssm.exe.old"
    ; If still present (rename failed), last-chance delete
    Delete "$R0\nssm.exe"
  service_done:
  Sleep 400
FunctionEnd

; Backup $INSTDIR\.env to ${ENV_BACKUP} if present.
Function BackupEnvFile
  Delete "${ENV_BACKUP}"
  IfFileExists "$INSTDIR\.env" 0 backup_done
    DetailPrint "Backing up .env to ${ENV_BACKUP}"
    CopyFiles /SILENT "$INSTDIR\.env" "${ENV_BACKUP}"
  backup_done:
FunctionEnd

; Restore ${ENV_BACKUP} to $INSTDIR\.env after payload copy.
Function RestoreEnvFile
  IfFileExists "${ENV_BACKUP}" 0 restore_done
    DetailPrint "Restoring .env from backup (keep MSSQL settings)"
    CopyFiles /SILENT "${ENV_BACKUP}" "$INSTDIR\.env"
    Delete "${ENV_BACKUP}"
  restore_done:
FunctionEnd

; Run previous uninstaller silently (copy to TEMP so $INSTDIR can be wiped).
Function SilentUninstallPrevious
  StrCpy $R1 ""
  ReadRegStr $R1 HKLM "${UNINSTKEY}" "UninstallString"

  IfFileExists "$INSTDIR\Uninstall.exe" 0 try_reg_uninst
    DetailPrint "Silent uninstall via $INSTDIR\Uninstall.exe (from TEMP)..."
    CopyFiles /SILENT "$INSTDIR\Uninstall.exe" "$TEMP\ExfinApi-Uninstall.exe"
    ; _?=$INSTDIR tells NSIS uninstaller the real install root
    nsExec::ExecToLog '"$TEMP\ExfinApi-Uninstall.exe" /S _?=$INSTDIR'
    Pop $0
    Sleep 1000
    Delete "$TEMP\ExfinApi-Uninstall.exe"
    Goto silent_uninst_done

  try_reg_uninst:
  ${If} $R1 != ""
    DetailPrint "Silent uninstall via registry UninstallString..."
    nsExec::ExecToLog 'cmd /c $R1 /S'
    Pop $0
    Sleep 1000
  ${EndIf}

  silent_uninst_done:
FunctionEnd

Function .onInit
  ClearErrors
  FileOpen $R9 "$TEMP\exfin_api_setup.log" w
  IfErrors skip_log
    FileWrite $R9 "EXFIN API setup onInit OK$\r$\n"
    FileWrite $R9 "Version=${PRODUCT_VERSION}$\r$\n"
    FileClose $R9
  skip_log:

  ${IfNot} ${RunningX64}
    MessageBox MB_OK|MB_ICONSTOP "EXFIN API requires 64-bit Windows."
    Abort
  ${EndIf}
  SetRegView 64
  ; Upgrade: keep previous InsightAPI folder if that install is already registered.
  ReadRegStr $R2 HKLM "${UNINSTKEY}" "InstallLocation"
  ${If} $R2 != ""
    StrCpy $INSTDIR $R2
  ${Else}
    IfFileExists "$PROGRAMFILES64\EXFIN\InsightAPI\ExfinApi.exe" 0 keep_api_dir
      StrCpy $INSTDIR "$PROGRAMFILES64\EXFIN\InsightAPI"
    keep_api_dir:
  ${EndIf}
FunctionEnd

Section "EXFIN API" SecMain
  SectionIn RO
  SetOutPath "$INSTDIR"

  ; --- Upgrade path: backup settings, stop service, silent uninstall old ---
  DetailPrint "Preparing upgrade (auto-remove previous install if any)..."
  Call BackupEnvFile

  ; Use current $INSTDIR as nssm root for stop/remove
  StrCpy $R0 "$INSTDIR"
  Call StopAndRemoveExfinService

  ; Also try InstallLocation from registry if different
  ReadRegStr $R2 HKLM "${UNINSTKEY}" "InstallLocation"
  ${If} $R2 != ""
  ${AndIf} $R2 != "$INSTDIR"
    StrCpy $R0 "$R2"
    Call StopAndRemoveExfinService
  ${EndIf}

  Call SilentUninstallPrevious

  ; Service may have been recreated / leftover after uninstall - clean again
  StrCpy $R0 "$INSTDIR"
  Call StopAndRemoveExfinService

  ; Ensure dir exists for File /r
  CreateDirectory "$INSTDIR"
  SetOutPath "$INSTDIR"
  SetOverwrite on

  ; One more unlock pass right before extract (upgrade: nssm often locked)
  StrCpy $R0 "$INSTDIR"
  DetailPrint "Pre-extract unlock (nssm / ExfinApi)..."
  nsExec::ExecToLog 'cmd /c net stop ExfinApi /y >nul 2>&1'
  Pop $0
  nsExec::ExecToLog 'cmd /c net stop ExfinApiWorker /y >nul 2>&1'
  Pop $0
  nsExec::ExecToLog 'cmd /c net stop ExfinCloudflared /y >nul 2>&1'
  Pop $0
  nsExec::ExecToLog 'cmd /c taskkill /F /IM nssm.exe /T >nul 2>&1'
  Pop $0
  nsExec::ExecToLog 'cmd /c taskkill /F /IM ExfinApi.exe /T >nul 2>&1'
  Pop $0
  nsExec::ExecToLog 'cmd /c taskkill /F /IM ExfinApi.Setup.exe /T >nul 2>&1'
  Pop $0
  nsExec::ExecToLog 'cmd /c taskkill /F /IM cloudflared.exe /T >nul 2>&1'
  Pop $0
  Sleep 1000
  IfFileExists "$INSTDIR\nssm.exe" 0 extract_payload
    Delete "$INSTDIR\nssm.exe.old"
    ClearErrors
    Rename "$INSTDIR\nssm.exe" "$INSTDIR\nssm.exe.old"
    Delete "$INSTDIR\nssm.exe.old"
    Delete "$INSTDIR\nssm.exe"
  extract_payload:

  File /r "__STAGE_DIR__\*.*"

  ; Keep WinForms Setup on disk (unsigned single-file exe is often quarantined).
  DetailPrint "Allowing EXFIN install folder in Windows Defender..."
  nsExec::ExecToLog '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -Command "try { Add-MpPreference -ExclusionPath ''$INSTDIR'' -EA SilentlyContinue; Add-MpPreference -ExclusionProcess ''ExfinApi.Setup.exe'' -EA SilentlyContinue; Add-MpPreference -ExclusionProcess ''ExfinApi.exe'' -EA SilentlyContinue } catch {}"'
  Pop $0
  SetOverwrite on
  File "__STAGE_DIR__\ExfinApi.Setup.exe"
  IfFileExists "$INSTDIR\ExfinApi.Setup.exe" setup_exe_ok
    DetailPrint "ExfinApi.Setup.exe missing after extract; rewriting..."
    File "__STAGE_DIR__\ExfinApi.Setup.exe"
  setup_exe_ok:
  IfFileExists "$INSTDIR\ExfinApi.Setup.exe" setup_exe_present
    MessageBox MB_OK|MB_ICONSTOP "ExfinApi.Setup.exe missing. Allow this folder in antivirus, then run Setup again."
    Abort
  setup_exe_present:

  Call RestoreEnvFile

  ; ODBC driver belongs on THIS API host, even when MSSQL is a remote server.
  DetailPrint "Ensuring Microsoft ODBC Driver for SQL Server..."
  IfFileExists "$INSTDIR\ensure-odbc-driver.ps1" 0 odbc_skip
    nsExec::ExecToLog '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "$INSTDIR\ensure-odbc-driver.ps1" -InstallDir "$INSTDIR"'
    Pop $0
    DetailPrint "ODBC ensure exit=$0"
    Goto odbc_done
  odbc_skip:
    DetailPrint "ensure-odbc-driver.ps1 missing (skip)"
  odbc_done:

  FileOpen $0 "$INSTDIR\exfin_install_prefix.txt" w
  FileWrite $0 "$INSTDIR"
  FileClose $0

  DetailPrint "Unblocking downloaded files..."
  nsExec::ExecToLog '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -Command "Get-ChildItem -LiteralPath ''$INSTDIR'' -Recurse -Include *.exe,*.ps1,*.cmd,*.dll -File -EA SilentlyContinue | ForEach-Object { Unblock-File -LiteralPath $_.FullName -EA SilentlyContinue }"'
  Pop $0

  WriteUninstaller "$INSTDIR\Uninstall.exe"

  WriteRegStr HKLM "${UNINSTKEY}" "DisplayName" "EXFIN API ${PRODUCT_VERSION}"
  WriteRegStr HKLM "${UNINSTKEY}" "DisplayVersion" "${PRODUCT_VERSION}"
  WriteRegStr HKLM "${UNINSTKEY}" "Publisher" "${PRODUCT_PUBLISHER}"
  WriteRegStr HKLM "${UNINSTKEY}" "InstallLocation" "$INSTDIR"
  ; Prefer dedicated icon.ico (also baked into ExfinApi.Setup.exe via ApplicationIcon)
  WriteRegStr HKLM "${UNINSTKEY}" "DisplayIcon" "$INSTDIR\icon.ico"
  WriteRegStr HKLM "${UNINSTKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKLM "${UNINSTKEY}" "NoModify" 1
  WriteRegDWORD HKLM "${UNINSTKEY}" "NoRepair" 1

  CreateDirectory "$SMPROGRAMS\EXFIN API"
  ; CreateShortCut link target [params [icon [index]]] — explicit icon so Desktop is never blank
  CreateShortCut "$SMPROGRAMS\EXFIN API\API Setup.lnk" "$INSTDIR\ExfinApi.Setup.exe" "" "$INSTDIR\icon.ico" 0
  CreateShortCut "$SMPROGRAMS\EXFIN API\Uninstall.lnk" "$INSTDIR\Uninstall.exe" "" "$INSTDIR\icon.ico" 0
  CreateShortCut "$DESKTOP\EXFIN API.lnk" "$INSTDIR\ExfinApi.Setup.exe" "" "$INSTDIR\icon.ico" 0
  RMDir /r "$SMPROGRAMS\EXFIN Insight"
  ; Legacy name cleanup (1.0.9 and earlier)
  Delete "$DESKTOP\EXFIN API Setup.lnk"

  ; Belt-and-suspenders: WScript.Shell IconLocation (Explorer-friendly .lnk)
  DetailPrint "Refreshing Desktop shortcut icon..."
  nsExec::ExecToLog '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "$INSTDIR\create-desktop-shortcut.ps1" -InstallDir "$INSTDIR"'
  Pop $0

  ; Bind API to Windows Service before the WinForms wizard opens.
  DetailPrint "Installing EXFIN API Windows Service..."
  IfFileExists "$INSTDIR\install-service.ps1" 0 svc_skip
    nsExec::ExecToLog '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "$INSTDIR\install-service.ps1" -NonInteractive -OpenFirewall'
    Pop $0
    DetailPrint "Service install exit=$0"
    Goto svc_done
  svc_skip:
    DetailPrint "install-service.ps1 missing (skip)"
  svc_done:

  ; Launch WinForms setup wizard after files are on disk
  DetailPrint "Launching configuration wizard..."
  IfFileExists "$INSTDIR\ExfinApi.Setup.exe" 0 launch_missing
    ExecShell "open" "$INSTDIR\ExfinApi.Setup.exe"
    Goto launch_done
  launch_missing:
    MessageBox MB_OK|MB_ICONSTOP "ExfinApi.Setup.exe missing. Allow this folder in antivirus, then run Setup again."
  launch_done:
SectionEnd

Section "Uninstall"
  nsExec::ExecToLog '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "$INSTDIR\uninstall-service.ps1" -NonInteractive'
  Pop $0
  ; Quiet fallback if PS script missing — only when service exists
  nsExec::ExecToStack 'cmd /c sc query ExfinApi >nul 2>&1'
  Pop $0
  IntCmp $0 0 un_stop un_cf un_cf
  un_stop:
  nsExec::ExecToLog 'cmd /c net stop ExfinApi /y >nul 2>&1'
  Pop $0
  IfFileExists "$INSTDIR\nssm.exe" 0 un_sc
    nsExec::ExecToLog '"$INSTDIR\nssm.exe" remove ExfinApi confirm'
    Pop $0
    Goto un_cf
  un_sc:
    nsExec::ExecToLog 'cmd /c sc delete ExfinApi >nul 2>&1'
    Pop $0
  un_cf:
  nsExec::ExecToStack 'cmd /c sc query ExfinCloudflared >nul 2>&1'
  Pop $0
  IntCmp $0 0 un_cf_stop un_worker un_worker
  un_cf_stop:
    nsExec::ExecToLog 'cmd /c net stop ExfinCloudflared /y >nul 2>&1'
    Pop $0
    IfFileExists "$INSTDIR\nssm.exe" 0 un_cf_sc
      nsExec::ExecToLog '"$INSTDIR\nssm.exe" remove ExfinCloudflared confirm'
      Pop $0
      Goto un_worker
    un_cf_sc:
      nsExec::ExecToLog 'cmd /c sc delete ExfinCloudflared >nul 2>&1'
      Pop $0
  un_worker:
  ; ExfinApiWorker (RabbitMQ consumer) + firewall rule
  nsExec::ExecToStack 'cmd /c sc query ExfinApiWorker >nul 2>&1'
  Pop $0
  IntCmp $0 0 un_worker_stop un_fw un_fw
  un_worker_stop:
  nsExec::ExecToLog 'cmd /c net stop ExfinApiWorker /y >nul 2>&1'
  Pop $0
  IfFileExists "$INSTDIR\nssm.exe" 0 un_worker_sc
    nsExec::ExecToLog '"$INSTDIR\nssm.exe" remove ExfinApiWorker confirm'
    Pop $0
    Goto un_fw
  un_worker_sc:
    nsExec::ExecToLog 'cmd /c sc delete ExfinApiWorker >nul 2>&1'
    Pop $0
  un_fw:
  nsExec::ExecToLog 'cmd /c netsh advfirewall firewall delete rule name="ExfinApi" >nul 2>&1'
  Pop $0
  nsExec::ExecToLog 'cmd /c netsh advfirewall firewall delete rule name="ExfinApiAllTcp" >nul 2>&1'
  Pop $0
  nsExec::ExecToLog 'cmd /c netsh advfirewall firewall delete rule name="ExfinApiAllUdp" >nul 2>&1'
  Pop $0
  un_svc_done:

  Delete "$DESKTOP\EXFIN API.lnk"
  Delete "$DESKTOP\EXFIN Insight API.lnk"
  Delete "$DESKTOP\EXFIN API Setup.lnk"
  RMDir /r "$SMPROGRAMS\EXFIN Insight"
  RMDir /r "$SMPROGRAMS\EXFIN API"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir /r "$INSTDIR"

  DeleteRegKey HKLM "${UNINSTKEY}"
SectionEnd
