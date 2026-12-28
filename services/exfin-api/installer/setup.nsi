; EXFIN Insight API - veri sunucusu kurulum paketi (RetailEX NSIS modeli)
; Placeholders (build.ps1): __VERSION__ __OUTFILE__ __STAGE_DIR__ __ICON__
; MessageBox: ASCII only (NSIS TR UTF-8 Mojibake risk)

Unicode true
RequestExecutionLevel admin
SetCompressor /SOLID lzma
SilentInstall normal
ShowInstDetails show

!include "MUI2.nsh"
!include "x64.nsh"
!include "LogicLib.nsh"

!define PRODUCT_NAME "EXFIN API"
!define PRODUCT_VERSION "__VERSION__"
!define PRODUCT_PUBLISHER "EXFIN"
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\ExfinInsightApi"
!define ENV_BACKUP "$TEMP\exfin_api.env.bak"
!define DATA_BACKUP "$TEMP\exfin_api_data.bak"
; Stage under Program Files, not $TEMP. Session Temp (\Temp\5) and AV scans
; were dropping ExfinApi.Setup.exe before the canary check.
!define STAGE_DIR "$PROGRAMFILES64\EXFIN\api-setup-stage"
!define SETUP_LOG "$COMMONPROGRAMDATA\EXFIN\exfin-api-setup.log"
!define CLEAN_API_DIR "$PROGRAMFILES64\EXFIN\API"
!define VERSION_API_DIR "$PROGRAMFILES64\EXFIN\API-${PRODUCT_VERSION}"
!define INSIGHT_DIR "$PROGRAMFILES64\EXFIN\InsightAPI"

Name "${PRODUCT_NAME} ${PRODUCT_VERSION}"
OutFile "__OUTFILE__"
InstallDir "${CLEAN_API_DIR}"
InstallDirRegKey HKLM "${UNINSTKEY}" "InstallLocation"
ShowInstDetails show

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

Var PrevInstDir
Var RepairExit
Var PayloadOk

; $R4 = full path. Rename to .old so a failed extract can restore the previous file.
; $R5 = 1 if original path is free, 0 if still present.
Function StashLockedFile
  StrCpy $R5 1
  IfFileExists "$R4" 0 stash_done
    Delete "$R4.old"
    ClearErrors
    Rename "$R4" "$R4.old"
    IfFileExists "$R4" 0 stash_done
      DetailPrint "Locked, trying delete: $R4"
      ClearErrors
      Delete "$R4"
      IfFileExists "$R4" 0 stash_done
        StrCpy $R5 0
        DetailPrint "Still locked: $R4"
  stash_done:
FunctionEnd

; $R5 = 1 when $INSTDIR\ExfinApi.Setup.exe exists and is at least 5 MiB.
Function VerifyInstSetupExe
  StrCpy $R5 0
  IfFileExists "$INSTDIR\ExfinApi.Setup.exe" 0 verify_setup_done
    ClearErrors
    FileOpen $R7 "$INSTDIR\ExfinApi.Setup.exe" r
    IfErrors verify_setup_done
      FileSeek $R7 0 END $R8
      FileClose $R7
      IntCmp $R8 5242880 verify_setup_small verify_setup_ok verify_setup_ok
    verify_setup_ok:
      StrCpy $R5 1
      Goto verify_setup_done
    verify_setup_small:
      DetailPrint "ExfinApi.Setup.exe too small: $R8"
  verify_setup_done:
FunctionEnd

; Kill processes that keep $INSTDIR payload files open.
; Python is stopped only when its path/command line is under $R0.
Function StopLockingProcesses
  DetailPrint "Stopping processes that lock the install folder..."
  nsExec::ExecToLog 'cmd /c net stop ExfinApi /y >nul 2>&1'
  Pop $0
  nsExec::ExecToLog 'cmd /c net stop ExfinApiWorker /y >nul 2>&1'
  Pop $0
  nsExec::ExecToLog 'cmd /c net stop ExfinCloudflared /y >nul 2>&1'
  Pop $0
  nsExec::ExecToLog 'cmd /c taskkill /F /IM ExfinApi.Setup.exe /T >nul 2>&1'
  Pop $0
  nsExec::ExecToLog 'cmd /c taskkill /F /IM ExfinApi.exe /T >nul 2>&1'
  Pop $0
  nsExec::ExecToLog 'cmd /c taskkill /F /IM nssm.exe /T >nul 2>&1'
  Pop $0
  nsExec::ExecToLog 'cmd /c taskkill /F /IM cloudflared.exe /T >nul 2>&1'
  Pop $0
  ; Targeted python stop: install dir, InsightAPI, or API folder in path/command line.
  nsExec::ExecToLog '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -Command "& { $$d = [string]''$R0''; Get-CimInstance Win32_Process -EA SilentlyContinue | Where-Object { ($$_.Name -eq ''python.exe'' -or $$_.Name -eq ''pythonw.exe'' -or $$_.Name -eq ''py.exe'') -and ( (($$d) -and $$_.ExecutablePath -and $$_.ExecutablePath.StartsWith($$d, [StringComparison]::OrdinalIgnoreCase)) -or (($$d) -and $$_.CommandLine -and $$_.CommandLine.ToLower().Contains($$d.ToLower())) -or (($$_.CommandLine) -and ($$_.CommandLine.ToLower().Contains(''\exfin\insightapi'') -or $$_.CommandLine.ToLower().Contains(''\exfin\api''))) ) } | ForEach-Object { Stop-Process -Id $$_.ProcessId -Force -EA SilentlyContinue } }"'
  Pop $0
  Sleep 1200
FunctionEnd

; Unlock $R0 for overwrite: icacls grant on the install folder + attrib -R.
; Does not take ownership of the tree and does not reset ACLs.
Function RepairInstallDirAcl
  IfFileExists "$R0" 0 repair_acl_done
  DetailPrint "Unlocking install folder $R0..."
  ; SID grants work on Turkish Windows (Administrators / SYSTEM localized names differ)
  nsExec::ExecToLog 'cmd /c icacls "$R0" /grant *S-1-5-32-544:(OI)(CI)F /T /C /Q'
  Pop $0
  nsExec::ExecToLog 'cmd /c icacls "$R0" /grant *S-1-5-18:(OI)(CI)F /T /C /Q'
  Pop $0
  DetailPrint "Clearing ReadOnly on $R0..."
  nsExec::ExecToLog 'cmd /c attrib -R "$R0\*.*" /S /D'
  Pop $0
  nsExec::ExecToLog 'cmd /c attrib -R "$R0"'
  Pop $0
  repair_acl_done:
FunctionEnd

Function ProbeInstallDirWritable
  StrCpy $R6 0
  CreateDirectory "$R0"
  ClearErrors
  FileOpen $R7 "$R0\exfin_write_probe.tmp" w
  IfErrors probe_fail
    FileWrite $R7 "ok"
    FileClose $R7
    Delete "$R0\exfin_write_probe.tmp"
  ; Deep probe: 1.0.43 failed on app\clients\*.py even when the folder root looked writable.
  CreateDirectory "$R0\app"
  CreateDirectory "$R0\app\clients"
  ClearErrors
  FileOpen $R7 "$R0\app\clients\exfin_write_probe.tmp" w
  IfErrors probe_fail
    FileWrite $R7 "ok"
    FileClose $R7
    Delete "$R0\app\clients\exfin_write_probe.tmp"
    StrCpy $R6 1
    Goto probe_done
  probe_fail:
    DetailPrint "Install folder is not writable: $R0"
  probe_done:
FunctionEnd

; Unlock $R0 so a later extract can write. Never takeown /R.
Function PrepareInstallTree
  Call StopLockingProcesses
  Call RepairInstallDirAcl
  Call ProbeInstallDirWritable
  IntCmp $R6 1 prepare_tree_done prepare_tree_retry prepare_tree_retry
  prepare_tree_retry:
    DetailPrint "Retrying permissions on $R0..."
    Call StopLockingProcesses
    Call RepairInstallDirAcl
    Call ProbeInstallDirWritable
  prepare_tree_done:
FunctionEnd

; $R5 = 1 when $R0 still has payload leftovers that File /r would overwrite.
Function DirHasPayloadLeftovers
  StrCpy $R5 0
  IfFileExists "$R0\ExfinApi.exe" leftovers_yes
  IfFileExists "$R0\ExfinApi.Setup.exe" leftovers_yes
  IfFileExists "$R0\nssm.exe" leftovers_yes
  IfFileExists "$R0\app\clients\logo_object_adapter.py" leftovers_yes
  IfFileExists "$R0\app\clients\mssql.py" leftovers_yes
  IfFileExists "$R0\app\main.py" leftovers_yes
  IfFileExists "$R0\scripts\rabbit_worker.py" leftovers_yes
  IfFileExists "$R0\redist\msodbcsql18.msi" leftovers_yes
  Goto leftovers_done
  leftovers_yes:
    StrCpy $R5 1
  leftovers_done:
FunctionEnd

; Remove payload leftovers in $R0. Keep .env and data.
Function ClearPayloadKeepSettings
  IfFileExists "$R0" 0 clear_payload_keep_done
  DetailPrint "Clearing payload leftovers in $R0 (keep .env and data)..."
  nsExec::ExecToLog 'cmd /c attrib -R "$R0\*.*" /S /D >nul 2>&1'
  Pop $0
  RMDir /r "$R0\app"
  RMDir /r "$R0\config"
  RMDir /r "$R0\fixtures"
  RMDir /r "$R0\scripts"
  RMDir /r "$R0\logs"
  RMDir /r "$R0\redist"
  RMDir /r "$R0\app.old"
  RMDir /r "$R0\config.old"
  Delete "$R0\ExfinApi.Setup.exe"
  Delete "$R0\ExfinApi.exe"
  Delete "$R0\nssm.exe"
  Delete "$R0\cloudflared.exe"
  Delete "$R0\Uninstall.exe"
  Delete "$R0\PAYLOAD_VERSION.txt"
  StrCpy $R4 "$R0\ExfinApi.Setup.exe"
  Call StashLockedFile
  StrCpy $R4 "$R0\ExfinApi.exe"
  Call StashLockedFile
  StrCpy $R4 "$R0\app\clients\logo_object_adapter.py"
  Call StashLockedFile
  StrCpy $R4 "$R0\app\clients\mssql.py"
  Call StashLockedFile
  clear_payload_keep_done:
FunctionEnd

; $R0 = candidate. $R6 = 1 when folder is writable and has no payload leftovers.
Function TryReadyInstallDir
  CreateDirectory "$PROGRAMFILES64\EXFIN"
  CreateDirectory "$R0"
  Call StopLockingProcesses
  Call RepairInstallDirAcl
  Call ClearPayloadKeepSettings
  Call ProbeInstallDirWritable
  Call DirHasPayloadLeftovers
  IntCmp $R5 0 try_ready_check_write try_ready_fail try_ready_fail
  try_ready_check_write:
    IntCmp $R6 1 try_ready_done try_ready_fail try_ready_fail
  try_ready_fail:
    StrCpy $R6 0
    DetailPrint "Folder not ready for extract: $R0"
  try_ready_done:
FunctionEnd

; Never extract onto the broken InsightAPI tree or leftover payload files.
Function ChooseCleanInstallDir
  StrCpy $PrevInstDir $INSTDIR
  StrCpy $R1 "STEP previous dir $PrevInstDir"
  Call AppendSetupLog

  ${If} $INSTDIR == "${INSIGHT_DIR}"
    DetailPrint "InsightAPI leftover tree detected; installing into a clean folder."
    Goto choose_try_api
  ${EndIf}

  StrCpy $R0 "$INSTDIR"
  Call TryReadyInstallDir
  IntCmp $R6 1 choose_keep choose_try_api choose_try_api

  choose_try_api:
    StrCpy $R0 "${CLEAN_API_DIR}"
    Call TryReadyInstallDir
    IntCmp $R6 1 choose_use_api choose_use_version choose_use_version

  choose_use_api:
    StrCpy $INSTDIR "${CLEAN_API_DIR}"
    Goto choose_done

  choose_use_version:
    StrCpy $INSTDIR "${VERSION_API_DIR}"
    CreateDirectory "$INSTDIR"
    StrCpy $R0 "$INSTDIR"
    Call TryReadyInstallDir
    Goto choose_done

  choose_keep:
    StrCpy $INSTDIR "$PrevInstDir"

  choose_done:
    CreateDirectory "$INSTDIR"
    SetOutPath "$INSTDIR"
    StrCpy $R1 "STEP install dir $INSTDIR"
    Call AppendSetupLog
    DetailPrint "Install folder: $INSTDIR"
FunctionEnd

Function DeleteLeftoverOldFiles
  Delete "$INSTDIR\ExfinApi.Setup.exe.old"
  Delete "$INSTDIR\ExfinApi.exe.old"
  Delete "$INSTDIR\nssm.exe.old"
  Delete "$INSTDIR\cloudflared.exe.old"
  Delete "$INSTDIR\app\clients\logo_object_adapter.py.old"
  Delete "$INSTDIR\app\clients\mssql.py.old"
  RMDir /r "$INSTDIR\app.old"
  RMDir /r "$INSTDIR\config.old"
  RMDir /r "$INSTDIR\fixtures.old"
  RMDir /r "$INSTDIR\scripts.old"
FunctionEnd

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
  Call PrepareInstallTree
  Sleep 400
FunctionEnd

; $R4 = source folder. Keep the first .env found.
Function BackupEnvFromDir
  IfFileExists "${ENV_BACKUP}" backup_env_from_done
  IfFileExists "$R4\.env" 0 backup_env_from_done
    DetailPrint "Backing up .env from $R4"
    CopyFiles /SILENT "$R4\.env" "${ENV_BACKUP}"
  backup_env_from_done:
FunctionEnd

Function BackupEnvFile
  Delete "${ENV_BACKUP}"
  StrCpy $R4 "$INSTDIR"
  Call BackupEnvFromDir
  StrCpy $R4 "${INSIGHT_DIR}"
  Call BackupEnvFromDir
  StrCpy $R4 "${CLEAN_API_DIR}"
  Call BackupEnvFromDir
  StrCpy $R4 "${VERSION_API_DIR}"
  Call BackupEnvFromDir
FunctionEnd

; Restore ${ENV_BACKUP} to $INSTDIR\.env after payload copy.
Function RestoreEnvFile
  IfFileExists "${ENV_BACKUP}" 0 restore_done
    DetailPrint "Restoring .env from backup (keep MSSQL settings)"
    CopyFiles /SILENT "${ENV_BACKUP}" "$INSTDIR\.env"
    Delete "${ENV_BACKUP}"
  restore_done:
FunctionEnd

; $R4 = source folder. Keep the first data tree found.
Function BackupDataFromDir
  IfFileExists "${DATA_BACKUP}\*.*" backup_data_from_done
  IfFileExists "$R4\data\*.*" 0 backup_data_from_done
    DetailPrint "Backing up data folder from $R4..."
    RMDir /r "${DATA_BACKUP}"
    CreateDirectory "${DATA_BACKUP}"
    ${DisableX64FSRedirection}
    nsExec::ExecToLog '"$SYSDIR\robocopy.exe" "$R4\data" "${DATA_BACKUP}" /E /R:2 /W:1 /NFL /NDL /NP'
    Pop $0
    ${EnableX64FSRedirection}
  backup_data_from_done:
FunctionEnd

Function BackupDataDir
  RMDir /r "${DATA_BACKUP}"
  StrCpy $R4 "$INSTDIR"
  Call BackupDataFromDir
  StrCpy $R4 "${INSIGHT_DIR}"
  Call BackupDataFromDir
  StrCpy $R4 "${CLEAN_API_DIR}"
  Call BackupDataFromDir
  StrCpy $R4 "${VERSION_API_DIR}"
  Call BackupDataFromDir
FunctionEnd

Function RestoreDataDir
  IfFileExists "${DATA_BACKUP}\*.*" 0 restore_data_done
    DetailPrint "Restoring data folder..."
    CreateDirectory "$INSTDIR\data"
    ${DisableX64FSRedirection}
    nsExec::ExecToLog '"$SYSDIR\robocopy.exe" "${DATA_BACKUP}" "$INSTDIR\data" /E /R:2 /W:1 /NFL /NDL /NP'
    Pop $0
    ${EnableX64FSRedirection}
    RMDir /r "${DATA_BACKUP}"
  restore_data_done:
FunctionEnd

; Kill leftover API processes, then run the previous uninstaller and WAIT.
; Never launch Uninstall.exe /S without _?= — that returns immediately and can
; delete files after the new copy starts.
Function RunPreviousUninstaller
  StrCpy $R3 ""
  IfFileExists "$INSTDIR\Uninstall.exe" 0 uninst_try_api
    StrCpy $R3 "$INSTDIR\Uninstall.exe"
    Goto uninst_run
  uninst_try_api:
  IfFileExists "${CLEAN_API_DIR}\Uninstall.exe" 0 uninst_try_insight
    StrCpy $R3 "${CLEAN_API_DIR}\Uninstall.exe"
    Goto uninst_run
  uninst_try_insight:
  IfFileExists "${INSIGHT_DIR}\Uninstall.exe" 0 uninst_missing
    StrCpy $R3 "${INSIGHT_DIR}\Uninstall.exe"
    Goto uninst_run

  uninst_missing:
    DetailPrint "Previous Uninstall.exe not found; cleaning install folder after kill."
    Goto uninst_force_clean

  uninst_run:
    DetailPrint "Copying previous uninstaller to TEMP..."
    CopyFiles /SILENT "$R3" "$TEMP\ExfinApi-Uninstall.exe"
    IfFileExists "$TEMP\ExfinApi-Uninstall.exe" 0 uninst_force_clean
    StrCpy $R8 "$INSTDIR"
    System::Call 'kernel32::GetShortPathNameW(w "$INSTDIR", w .R8, i 1024) i .r9'
    ${If} $R8 == ""
      StrCpy $R8 "$INSTDIR"
    ${EndIf}
    DetailPrint "Running previous uninstaller and waiting..."
    ; _?= must be last and unquoted. ExecWait blocks until uninstall finishes.
    ExecWait '"$TEMP\ExfinApi-Uninstall.exe" /S _?=$R8' $0
    DetailPrint "Previous uninstaller exit=$0"
    Sleep 1000
    Delete "$TEMP\ExfinApi-Uninstall.exe"

  uninst_force_clean:
    StrCpy $R0 "$INSTDIR"
    Call StopLockingProcesses
    Call ClearPayloadKeepSettings
FunctionEnd

; $R1 = log line
Function AppendSetupLog
  CreateDirectory "$COMMONPROGRAMDATA\EXFIN"
  FileOpen $R2 "${SETUP_LOG}" a
  FileWrite $R2 "$R1$\r$\n"
  FileClose $R2
  DetailPrint "$R1"
FunctionEnd

Function RunPreExtractRepair
  InitPluginsDir
  SetOutPath "$PLUGINSDIR"
  File "pre-extract-repair.ps1"
  StrCpy $R1 "STEP repair $INSTDIR"
  Call AppendSetupLog
  nsExec::ExecToLog '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "$PLUGINSDIR\pre-extract-repair.ps1" -InstallDir "$INSTDIR" -LogPath "${SETUP_LOG}"'
  Pop $RepairExit
  StrCpy $R1 "STEP repair exit=$RepairExit"
  Call AppendSetupLog
FunctionEnd

; Write packed payload into $INSTDIR, then force the WinForms exe last.
Function ExtractPackedPayload
  SetOutPath "$INSTDIR"
  SetOverwrite on
  File /r "__STAGE_DIR__\*.*"
  SetOutPath "$INSTDIR"
  SetOverwrite on
  File "__STAGE_DIR__\ExfinApi.Setup.exe"
  File "__STAGE_DIR__\ExfinApi.exe"
  Sleep 800
FunctionEnd

Function EnsureWinFormsExe
  Call VerifyInstSetupExe
  IntCmp $R5 1 winforms_ok winforms_rewrite winforms_rewrite
  winforms_rewrite:
    DetailPrint "Rewriting ExfinApi.Setup.exe into $INSTDIR..."
    StrCpy $R4 "$INSTDIR\ExfinApi.Setup.exe"
    Call StashLockedFile
    SetOutPath "$INSTDIR"
    SetOverwrite on
    File "__STAGE_DIR__\ExfinApi.Setup.exe"
    Sleep 1000
    Call VerifyInstSetupExe
  winforms_ok:
FunctionEnd

Function VerifyPayloadComplete
  StrCpy $PayloadOk 0
  Call VerifyInstSetupExe
  IntCmp $R5 1 0 payload_incomplete payload_incomplete
  IfFileExists "$INSTDIR\ExfinApi.exe" 0 payload_incomplete
  IfFileExists "$INSTDIR\nssm.exe" 0 payload_incomplete
  IfFileExists "$INSTDIR\install-service.ps1" 0 payload_incomplete
  IfFileExists "$INSTDIR\app\clients\logo_object_adapter.py" 0 payload_incomplete
  IfFileExists "$INSTDIR\app\clients\logo_rest.py" 0 payload_incomplete
  IfFileExists "$INSTDIR\app\clients\mssql.py" 0 payload_incomplete
  IfFileExists "$INSTDIR\app\clients\object_catalog.py" 0 payload_incomplete
  IfFileExists "$INSTDIR\app\clients\odbc_driver.py" 0 payload_incomplete
  IfFileExists "$INSTDIR\app\clients\rest_catalog.py" 0 payload_incomplete
  StrCpy $PayloadOk 1
  payload_incomplete:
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
  ${DisableX64FSRedirection}
  UserInfo::GetAccountType
  Pop $0
  ${If} $0 != "Admin"
    MessageBox MB_OK|MB_ICONSTOP "EXFIN API Setup requires Administrator. Right-click the Setup EXE and choose Run as administrator."
    Abort
  ${EndIf}
  SetRegView 64
  ; Upgrade: remember previous folder, but extract happens in a clean dir later.
  ReadRegStr $R2 HKLM "${UNINSTKEY}" "InstallLocation"
  ${If} $R2 != ""
    StrCpy $INSTDIR $R2
  ${Else}
    IfFileExists "${INSIGHT_DIR}\ExfinApi.exe" 0 keep_api_dir
      StrCpy $INSTDIR "${INSIGHT_DIR}"
    keep_api_dir:
  ${EndIf}
FunctionEnd

Function un.onInit
  SetRegView 64
  ${DisableX64FSRedirection}
FunctionEnd

Section "EXFIN API" SecMain
  SectionIn RO
  SetOutPath "$INSTDIR"

  CreateDirectory "$COMMONPROGRAMDATA\EXFIN"
  Delete "${SETUP_LOG}"
  StrCpy $R1 "EXFIN API ${PRODUCT_VERSION} setup start INSTDIR=$INSTDIR"
  Call AppendSetupLog

  StrCpy $R1 "STEP backup settings"
  Call AppendSetupLog
  Call BackupEnvFile
  Call BackupDataDir

  StrCpy $R1 "STEP kill API processes"
  Call AppendSetupLog
  StrCpy $R0 "$INSTDIR"
  Call StopAndRemoveExfinService
  Call StopLockingProcesses

  ReadRegStr $R2 HKLM "${UNINSTKEY}" "InstallLocation"
  ${If} $R2 != ""
  ${AndIf} $R2 != "$INSTDIR"
    StrCpy $R0 "$R2"
    Call StopAndRemoveExfinService
    Call StopLockingProcesses
  ${EndIf}

  StrCpy $R0 "${INSIGHT_DIR}"
  Call StopLockingProcesses
  StrCpy $R0 "${CLEAN_API_DIR}"
  Call StopLockingProcesses

  StrCpy $R1 "STEP uninstall previous version and wait"
  Call AppendSetupLog
  Call RunPreviousUninstaller
  Call ChooseCleanInstallDir
  Call RunPreExtractRepair

  StrCpy $R0 "$INSTDIR"
  Call DirHasPayloadLeftovers
  IntCmp $R5 0 check_repair_exit switch_version_dir switch_version_dir
  check_repair_exit:
  IntCmp $RepairExit 2 switch_version_dir extract_ready extract_ready

  switch_version_dir:
    StrCpy $R1 "STEP leftovers remain; switching to ${VERSION_API_DIR}"
    Call AppendSetupLog
    StrCpy $INSTDIR "${VERSION_API_DIR}"
    CreateDirectory "$INSTDIR"
    StrCpy $R0 "$INSTDIR"
    Call TryReadyInstallDir

  extract_ready:
  StrCpy $R0 "$INSTDIR"
  Call StopLockingProcesses
  CreateDirectory "$INSTDIR"
  SetOutPath "$INSTDIR"

  DetailPrint "Unlocking install folder $INSTDIR..."
  Call PrepareInstallTree
  IntCmp $R6 1 extract_payload canary_unwritable canary_unwritable
  canary_unwritable:
    StrCpy $R1 "FAIL folder not writable $INSTDIR log=${SETUP_LOG}"
    Call AppendSetupLog
    StrCpy $INSTDIR "${VERSION_API_DIR}"
    CreateDirectory "$INSTDIR"
    StrCpy $R0 "$INSTDIR"
    Call PrepareInstallTree
    IntCmp $R6 1 extract_payload extract_abort_acl extract_abort_acl
  extract_abort_acl:
    MessageBox MB_OK|MB_ICONSTOP "Cannot write to $INSTDIR (ACL). Log: ${SETUP_LOG}"
    Abort

  extract_payload:
  StrCpy $R1 "STEP extract into $INSTDIR"
  Call AppendSetupLog
  Call ExtractPackedPayload
  Call EnsureWinFormsExe
  Call VerifyPayloadComplete
  IntCmp $PayloadOk 1 extract_ok extract_retry extract_retry

  extract_retry:
    StrCpy $R1 "STEP extract incomplete; retry in ${VERSION_API_DIR}"
    Call AppendSetupLog
    StrCpy $INSTDIR "${VERSION_API_DIR}"
    CreateDirectory "$INSTDIR"
    StrCpy $R0 "$INSTDIR"
    Call TryReadyInstallDir
    Call PrepareInstallTree
    Call ExtractPackedPayload
    Call EnsureWinFormsExe
    Call VerifyPayloadComplete
    IntCmp $PayloadOk 1 extract_ok extract_fail extract_fail

  extract_fail:
    StrCpy $R1 "FAIL payload incomplete in $INSTDIR log=${SETUP_LOG}"
    Call AppendSetupLog
    MessageBox MB_OK|MB_ICONSTOP "Install did not write a complete payload (ExfinApi.Setup.exe or app\clients files missing). Log: ${SETUP_LOG}"
    Abort

  extract_ok:
    StrCpy $R1 "STEP extract ok $INSTDIR"
    Call AppendSetupLog

  Call VerifyInstSetupExe
  IntCmp $R5 1 setup_exe_present setup_exe_missing setup_exe_missing
  setup_exe_missing:
    MessageBox MB_OK|MB_ICONSTOP "ExfinApi.Setup.exe missing after install in $INSTDIR. Restore it from Windows Security Protection history if quarantined. Then run Setup as Administrator."
    Abort
  setup_exe_present:
  IfFileExists "$INSTDIR\ExfinApi.exe" api_exe_present
    MessageBox MB_OK|MB_ICONSTOP "ExfinApi.exe missing after install. Close EXFIN API, then run Setup as Administrator."
    Abort
  api_exe_present:

  Call DeleteLeftoverOldFiles
  Call RestoreEnvFile
  Call RestoreDataDir
  RMDir /r "${STAGE_DIR}"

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
  nsExec::ExecToLog '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -Command "Get-ChildItem -LiteralPath ''$INSTDIR'' -Recurse -Include *.exe,*.ps1,*.cmd,*.dll -File -EA SilentlyContinue | ForEach-Object { Unblock-File -LiteralPath $$_.FullName -EA SilentlyContinue }"'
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
    nsExec::ExecToLog '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "$INSTDIR\install-service.ps1" -NonInteractive -OpenFirewall'
    Pop $0
    DetailPrint "Service install exit=$0"
    Goto svc_done
  svc_skip:
    DetailPrint "install-service.ps1 missing (skip)"
  svc_done:

  ; Launch WinForms setup wizard after files are on disk
  DetailPrint "Launching configuration wizard..."
  Call EnsureWinFormsExe
  Call VerifyInstSetupExe
  IntCmp $R5 1 launch_ok launch_missing launch_missing
  launch_ok:
    ExecShell "open" "$INSTDIR\ExfinApi.Setup.exe"
    Goto launch_done
  launch_missing:
    MessageBox MB_OK|MB_ICONSTOP "ExfinApi.Setup.exe missing. Allow this folder in antivirus, then run Setup again."
  launch_done:
SectionEnd

Section "Uninstall"
  nsExec::ExecToLog 'cmd /c taskkill /F /IM ExfinApi.Setup.exe /T >nul 2>&1'
  Pop $0
  nsExec::ExecToLog 'cmd /c taskkill /F /IM ExfinApi.exe /T >nul 2>&1'
  Pop $0
  nsExec::ExecToLog 'cmd /c taskkill /F /IM nssm.exe /T >nul 2>&1'
  Pop $0
  nsExec::ExecToLog 'cmd /c taskkill /F /IM cloudflared.exe /T >nul 2>&1'
  Pop $0
  nsExec::ExecToLog 'cmd /c attrib -R "$INSTDIR\*.*" /S /D >nul 2>&1'
  Pop $0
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

  Delete "$DESKTOP\EXFIN API.lnk"
  Delete "$DESKTOP\EXFIN Insight API.lnk"
  Delete "$DESKTOP\EXFIN API Setup.lnk"
  RMDir /r "$SMPROGRAMS\EXFIN Insight"
  RMDir /r "$SMPROGRAMS\EXFIN API"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir /r "$INSTDIR"

  DeleteRegKey HKLM "${UNINSTKEY}"
SectionEnd
