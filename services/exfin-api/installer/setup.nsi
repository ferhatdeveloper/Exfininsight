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

Name "${PRODUCT_NAME} ${PRODUCT_VERSION}"
OutFile "__OUTFILE__"
InstallDir "$PROGRAMFILES64\EXFIN\API"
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

; $R4 = original path. Put .old back when the replacement is missing.
Function RestoreStashedFile
  IfFileExists "$R4" restore_done
    IfFileExists "$R4.old" 0 restore_done
      ClearErrors
      Rename "$R4.old" "$R4"
      DetailPrint "Restored previous file: $R4"
  restore_done:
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

; $R5 = 1 when staged Setup.exe (>= 5 MiB) and logo_object_adapter.py exist.
; $R9 = missing path when $R5 = 0.
Function VerifyStageCanaries
  StrCpy $R5 0
  StrCpy $R9 "${STAGE_DIR}\ExfinApi.Setup.exe"
  IfFileExists "${STAGE_DIR}\ExfinApi.Setup.exe" 0 verify_stage_done
    ClearErrors
    FileOpen $R7 "${STAGE_DIR}\ExfinApi.Setup.exe" r
    IfErrors verify_stage_done
      FileSeek $R7 0 END $R8
      FileClose $R7
      IntCmp $R8 5242880 verify_stage_small verify_stage_py verify_stage_py
    verify_stage_small:
      DetailPrint "Staged ExfinApi.Setup.exe too small: $R8"
      Goto verify_stage_done
    verify_stage_py:
      StrCpy $R9 "${STAGE_DIR}\app\clients\logo_object_adapter.py"
      IfFileExists "${STAGE_DIR}\app\clients\logo_object_adapter.py" 0 verify_stage_done
        StrCpy $R5 1
        StrCpy $R9 ""
  verify_stage_done:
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
  ; Targeted python stop: only processes whose image lives under $R0.
  nsExec::ExecToLog '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -Command "& { $$d = [string]''$R0''; if ([string]::IsNullOrWhiteSpace($$d)) { return }; Get-CimInstance Win32_Process -EA SilentlyContinue | Where-Object { ($$_.Name -eq ''python.exe'' -or $$_.Name -eq ''pythonw.exe'' -or $$_.Name -eq ''py.exe'') -and ( (($$_.ExecutablePath) -and $$_.ExecutablePath.StartsWith($$d, [StringComparison]::OrdinalIgnoreCase)) -or (($$_.CommandLine) -and $$_.CommandLine.ToLower().Contains($$d.ToLower())) ) } | ForEach-Object { Stop-Process -Id $$_.ProcessId -Force -EA SilentlyContinue } }"'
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

; Unlock $R0 so File /r can overwrite exes and app\*.py without Abort/Retry/Ignore.
Function PrepareInstallTree
  Call StopLockingProcesses
  Call RepairInstallDirAcl
  Call ProbeInstallDirWritable
  IntCmp $R6 1 prepare_tree_done prepare_tree_retry prepare_tree_retry
  prepare_tree_retry:
    DetailPrint "Retrying permissions on $R0..."
    Call StopLockingProcesses
    Call RepairInstallDirAcl
    Call TakeInstallDirOwnership
    Call RepairInstallDirAcl
    Call ProbeInstallDirWritable
  prepare_tree_done:
FunctionEnd

; Move leftover payload dirs aside so File /r writes a fresh tree.
; Never touches .env or data.
Function RelocateOnePayloadDir
  IfFileExists "$R0\$R8" 0 relocate_one_done
    RMDir /r "$R0\$R8.old"
    ClearErrors
    Rename "$R0\$R8" "$R0\$R8.old"
    IfFileExists "$R0\$R8" 0 relocate_one_done
      RMDir /r "$R0\$R8"
  relocate_one_done:
FunctionEnd

Function RelocatePayloadTrees
  DetailPrint "Moving previous app/config trees aside (keep .env and data)..."
  StrCpy $R8 "app"
  Call RelocateOnePayloadDir
  StrCpy $R8 "config"
  Call RelocateOnePayloadDir
  StrCpy $R8 "fixtures"
  Call RelocateOnePayloadDir
  StrCpy $R8 "scripts"
  Call RelocateOnePayloadDir
FunctionEnd

; If extract/copy failed, put app/config back so the previous install still starts.
Function RestoreRelocatedTrees
  IfFileExists "$INSTDIR\app" restore_config
    IfFileExists "$INSTDIR\app.old" 0 restore_config
      Rename "$INSTDIR\app.old" "$INSTDIR\app"
  restore_config:
  IfFileExists "$INSTDIR\config" restore_fixtures
    IfFileExists "$INSTDIR\config.old" 0 restore_fixtures
      Rename "$INSTDIR\config.old" "$INSTDIR\config"
  restore_fixtures:
  IfFileExists "$INSTDIR\fixtures" restore_scripts
    IfFileExists "$INSTDIR\fixtures.old" 0 restore_scripts
      Rename "$INSTDIR\fixtures.old" "$INSTDIR\fixtures"
  restore_scripts:
  IfFileExists "$INSTDIR\scripts" restore_bins
    IfFileExists "$INSTDIR\scripts.old" 0 restore_bins
      Rename "$INSTDIR\scripts.old" "$INSTDIR\scripts"
  restore_bins:
  StrCpy $R4 "$INSTDIR\ExfinApi.Setup.exe"
  Call RestoreStashedFile
  StrCpy $R4 "$INSTDIR\ExfinApi.exe"
  Call RestoreStashedFile
FunctionEnd

; Last resort when Program Files folder is not writable after icacls.
; Folder-scoped only. Turkish Windows takeown uses /D E.
Function TakeInstallDirOwnership
  DetailPrint "Taking ownership of $R0..."
  nsExec::ExecToLog 'cmd /c takeown /F "$R0" /A'
  Pop $0
  nsExec::ExecToLog 'cmd /c takeown /F "$R0" /A /R /D Y'
  Pop $0
  nsExec::ExecToLog 'cmd /c takeown /F "$R0" /A /R /D E'
  Pop $0
  nsExec::ExecToLog 'cmd /c icacls "$R0" /grant *S-1-5-32-544:(OI)(CI)F /T /C /Q'
  Pop $0
  nsExec::ExecToLog 'cmd /c icacls "$R0" /grant *S-1-5-18:(OI)(CI)F /T /C /Q'
  Pop $0
FunctionEnd

Function DeleteLeftoverOldFiles
  Delete "$INSTDIR\ExfinApi.Setup.exe.old"
  Delete "$INSTDIR\ExfinApi.exe.old"
  Delete "$INSTDIR\nssm.exe.old"
  Delete "$INSTDIR\cloudflared.exe.old"
  Delete "$INSTDIR\app\clients\logo_object_adapter.py.old"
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

Function BackupDataDir
  IfFileExists "$INSTDIR\data\*.*" 0 backup_data_done
    DetailPrint "Backing up data folder..."
    RMDir /r "${DATA_BACKUP}"
    CreateDirectory "${DATA_BACKUP}"
    ${DisableX64FSRedirection}
    nsExec::ExecToLog '"$SYSDIR\robocopy.exe" "$INSTDIR\data" "${DATA_BACKUP}" /E /R:2 /W:1 /NFL /NDL /NP'
    Pop $0
    ${EnableX64FSRedirection}
  backup_data_done:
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
  IfFileExists "$PROGRAMFILES64\EXFIN\API\Uninstall.exe" 0 uninst_try_insight
    StrCpy $R3 "$PROGRAMFILES64\EXFIN\API\Uninstall.exe"
    Goto uninst_run
  uninst_try_insight:
  IfFileExists "$PROGRAMFILES64\EXFIN\InsightAPI\Uninstall.exe" 0 uninst_missing
    StrCpy $R3 "$PROGRAMFILES64\EXFIN\InsightAPI\Uninstall.exe"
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
    nsExec::ExecToLog 'cmd /c attrib -R "$INSTDIR\*.*" /S /D >nul 2>&1'
    Pop $0
    ; If uninstall left locked leftovers, drop payload trees so copy is clean.
    IfFileExists "$INSTDIR\ExfinApi.exe" 0 uninst_clean_setup
      Delete "$INSTDIR\ExfinApi.exe"
    uninst_clean_setup:
    IfFileExists "$INSTDIR\ExfinApi.Setup.exe" 0 uninst_clean_app
      Delete "$INSTDIR\ExfinApi.Setup.exe"
    uninst_clean_app:
    RMDir /r "$INSTDIR\app"
    RMDir /r "$INSTDIR\config"
    RMDir /r "$INSTDIR\fixtures"
    RMDir /r "$INSTDIR\scripts"
FunctionEnd

; Copy critical files from the Program Files stage. Do not delete a good destination
; file before the replacement is verified.
Function WriteCriticalPayloadFiles
  CreateDirectory "$INSTDIR"
  SetOutPath "$INSTDIR"
  Call VerifyInstSetupExe
  IntCmp $R5 1 write_api_exe write_setup_copy write_setup_copy
  write_setup_copy:
    DetailPrint "Copying ExfinApi.Setup.exe into $INSTDIR..."
    StrCpy $R4 "$INSTDIR\ExfinApi.Setup.exe"
    Call StashLockedFile
    ClearErrors
    CopyFiles /SILENT "${STAGE_DIR}\ExfinApi.Setup.exe" "$INSTDIR\ExfinApi.Setup.exe"
    Sleep 600
    Call VerifyInstSetupExe
    IntCmp $R5 1 write_api_exe write_setup_retry write_setup_retry
  write_setup_retry:
    DetailPrint "Retrying ExfinApi.Setup.exe copy..."
    StrCpy $R0 "$INSTDIR"
    Call PrepareInstallTree
    CopyFiles /SILENT "${STAGE_DIR}\ExfinApi.Setup.exe" "$INSTDIR\ExfinApi.Setup.exe"
    Sleep 800
    Call VerifyInstSetupExe
    IntCmp $R5 1 write_api_exe write_setup_restore write_setup_restore
  write_setup_restore:
    StrCpy $R4 "$INSTDIR\ExfinApi.Setup.exe"
    Call RestoreStashedFile

  write_api_exe:
  IfFileExists "$INSTDIR\ExfinApi.exe" write_adapter_py write_api_copy
  write_api_copy:
    StrCpy $R4 "$INSTDIR\ExfinApi.exe"
    Call StashLockedFile
    CopyFiles /SILENT "${STAGE_DIR}\ExfinApi.exe" "$INSTDIR\ExfinApi.exe"
    IfFileExists "$INSTDIR\ExfinApi.exe" write_adapter_py write_api_restore
  write_api_restore:
    StrCpy $R4 "$INSTDIR\ExfinApi.exe"
    Call RestoreStashedFile

  write_adapter_py:
  CreateDirectory "$INSTDIR\app\clients"
  IfFileExists "$INSTDIR\app\clients\logo_object_adapter.py" write_crit_done write_adapter_copy
  write_adapter_copy:
    CopyFiles /SILENT "${STAGE_DIR}\app\clients\logo_object_adapter.py" "$INSTDIR\app\clients\logo_object_adapter.py"
  write_crit_done:
  SetOutPath "$INSTDIR"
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
  UserInfo::GetAccountType
  Pop $0
  ${If} $0 != "Admin"
    MessageBox MB_OK|MB_ICONSTOP "EXFIN API Setup requires Administrator. Right-click the Setup EXE and choose Run as administrator."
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

  ; Unpack first so a later uninstall cannot leave Setup without payload files.
  DetailPrint "Extracting payload to ${STAGE_DIR}..."
  RMDir /r "${STAGE_DIR}"
  CreateDirectory "$PROGRAMFILES64\EXFIN"
  CreateDirectory "${STAGE_DIR}"
  SetOutPath "${STAGE_DIR}"
  SetOverwrite on
  File /r "__STAGE_DIR__\*.*"
  Call VerifyStageCanaries
  IntCmp $R5 1 stage_ok stage_retry stage_retry
  stage_retry:
    DetailPrint "Stage incomplete ($R9); extracting payload again..."
    Sleep 800
    RMDir /r "${STAGE_DIR}"
    CreateDirectory "$PROGRAMFILES64\EXFIN"
    CreateDirectory "${STAGE_DIR}"
    SetOutPath "${STAGE_DIR}"
    File /r "__STAGE_DIR__\*.*"
    Call VerifyStageCanaries
    IntCmp $R5 1 stage_ok stage_missing stage_missing
  stage_missing:
    DetailPrint "Missing after unpack: $R9"
    MessageBox MB_OK|MB_ICONSTOP "Setup could not unpack $R9. Free disk space on C: and run Setup as Administrator. If ExfinApi.Setup.exe vanished, restore it from Windows Security Protection history."
    Abort
  stage_ok:

  ; Upgrade: keep settings, kill API processes, uninstall old, then install.
  DetailPrint "Preparing upgrade: backup, kill API processes, uninstall old version..."
  Call BackupEnvFile
  Call BackupDataDir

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

  Call RunPreviousUninstaller

  StrCpy $R0 "$INSTDIR"
  Call StopLockingProcesses
  CreateDirectory "$INSTDIR"

  CreateDirectory "$INSTDIR"
  SetOutPath "$INSTDIR"

  ; Unlock the whole tree before copy (exe locks + ReadOnly app\*.py + ACL)
  StrCpy $R0 "$INSTDIR"
  DetailPrint "Pre-extract unlock (folder ACL, ReadOnly, WinForms, API, python)..."
  Call PrepareInstallTree
  IntCmp $R6 1 extract_canaries canary_unwritable canary_unwritable
  canary_unwritable:
    MessageBox MB_OK|MB_ICONSTOP "Cannot write to $INSTDIR (ACL / ownership). Run Setup as Administrator. If this persists, take ownership of the folder and retry. Do not click Ignore."
    Abort

  extract_canaries:
  ; Move app/config aside first so hundreds of .py/.pyc files are not overwritten in place.
  StrCpy $R0 "$INSTDIR"
  Call RelocatePayloadTrees
  ; Stash canary files; restore them if copy cannot write a replacement.
  StrCpy $R4 "$INSTDIR\ExfinApi.Setup.exe"
  Call StashLockedFile
  IntCmp $R5 1 canary_api canary_locked canary_locked
  canary_api:
  StrCpy $R4 "$INSTDIR\ExfinApi.exe"
  Call StashLockedFile
  IntCmp $R5 1 canary_py canary_locked canary_locked
  canary_py:
  StrCpy $R4 "$INSTDIR\nssm.exe"
  Call StashLockedFile
  StrCpy $R4 "$INSTDIR\cloudflared.exe"
  Call StashLockedFile
  Goto copy_payload
  canary_locked:
    Call RestoreRelocatedTrees
    MessageBox MB_OK|MB_ICONSTOP "Install files are locked in $INSTDIR. Close EXFIN API / WinForms, run Setup as Administrator, then retry. Do not click Ignore."
    Abort
  copy_payload:

  DetailPrint "Copying payload into $INSTDIR..."
  ${DisableX64FSRedirection}
  nsExec::ExecToLog '"$SYSDIR\robocopy.exe" "${STAGE_DIR}" "$INSTDIR" /E /IS /IT /R:3 /W:1 /NFL /NDL /NP'
  Pop $0
  ${EnableX64FSRedirection}
  DetailPrint "robocopy exit=$0"

  Call VerifyInstSetupExe
  IntCmp $R5 1 extract_py_check extract_retry extract_retry
  extract_py_check:
  IfFileExists "$INSTDIR\app\clients\logo_object_adapter.py" 0 extract_retry
  IfFileExists "$INSTDIR\app\clients\logo_rest.py" 0 extract_retry
  IfFileExists "$INSTDIR\app\clients\mssql.py" 0 extract_retry
  IfFileExists "$INSTDIR\app\clients\object_catalog.py" 0 extract_retry
  IfFileExists "$INSTDIR\app\clients\odbc_driver.py" 0 extract_retry
  IfFileExists "$INSTDIR\app\clients\rest_catalog.py" extract_ok extract_retry
  extract_retry:
    DetailPrint "Payload incomplete after copy; unlocking and retrying..."
    StrCpy $R0 "$INSTDIR"
    Call PrepareInstallTree
    Call RelocatePayloadTrees
    ${DisableX64FSRedirection}
    nsExec::ExecToLog '"$SYSDIR\robocopy.exe" "${STAGE_DIR}" "$INSTDIR" /E /IS /IT /R:3 /W:1 /NFL /NDL /NP'
    Pop $0
    ${EnableX64FSRedirection}
  extract_ok:

  Call WriteCriticalPayloadFiles
  Sleep 800
  Call VerifyInstSetupExe
  IntCmp $R5 1 setup_exe_present setup_exe_missing setup_exe_missing
  setup_exe_missing:
    Call RestoreRelocatedTrees
    MessageBox MB_OK|MB_ICONSTOP "ExfinApi.Setup.exe missing after install in $INSTDIR. Restore it from Windows Security Protection history if quarantined. If you add an antivirus exclusion, use only this install folder. Then run Setup as Administrator."
    Abort
  setup_exe_present:
  IfFileExists "$INSTDIR\app\clients\logo_object_adapter.py" adapter_py_present
    Call RestoreRelocatedTrees
    MessageBox MB_OK|MB_ICONSTOP "app\clients\logo_object_adapter.py missing after install. Close EXFIN API, allow this folder in antivirus, then run Setup as Administrator."
    Abort
  adapter_py_present:
  IfFileExists "$INSTDIR\app\clients\logo_rest.py" 0 payload_py_missing
  IfFileExists "$INSTDIR\app\clients\mssql.py" 0 payload_py_missing
  IfFileExists "$INSTDIR\app\clients\object_catalog.py" 0 payload_py_missing
  IfFileExists "$INSTDIR\app\clients\odbc_driver.py" 0 payload_py_missing
  IfFileExists "$INSTDIR\app\clients\rest_catalog.py" payload_py_ok
  payload_py_missing:
    Call RestoreRelocatedTrees
    MessageBox MB_OK|MB_ICONSTOP "Payload Python files missing after install (ACL or write failure). Repair folder permissions and run Setup as Administrator. Do not click Ignore."
    Abort
  payload_py_ok:
  IfFileExists "$INSTDIR\ExfinApi.exe" api_exe_present
    Call RestoreRelocatedTrees
    MessageBox MB_OK|MB_ICONSTOP "ExfinApi.exe missing after install. Close EXFIN API, allow this folder in antivirus, then run Setup as Administrator."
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
  IfFileExists "$INSTDIR\ExfinApi.Setup.exe" 0 launch_missing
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
