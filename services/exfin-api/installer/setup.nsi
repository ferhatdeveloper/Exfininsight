; EXFIN Insight API — veri sunucusu kurulum paketi (RetailEX NSIS modeli)
; Placeholders (build.ps1): __VERSION__ __OUTFILE__ __STAGE_DIR__ __ICON__
; MessageBox: ASCII (NSIS Turkce UTF-8 bozulmasin)

Unicode true
RequestExecutionLevel admin
SetCompressor /SOLID lzma
SilentInstall normal
ShowInstDetails show

!include "MUI2.nsh"
!include "x64.nsh"
!include "LogicLib.nsh"

!define PRODUCT_NAME "EXFIN Insight API"
!define PRODUCT_VERSION "__VERSION__"
!define PRODUCT_PUBLISHER "EXFIN"
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\ExfinInsightApi"

Name "${PRODUCT_NAME} ${PRODUCT_VERSION}"
OutFile "__OUTFILE__"
InstallDir "$PROGRAMFILES64\EXFIN\InsightAPI"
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

Function .onInit
  ClearErrors
  FileOpen $R9 "$TEMP\exfin_api_setup.log" w
  IfErrors skip_log
    FileWrite $R9 "EXFIN Insight API setup onInit OK$\r$\n"
    FileWrite $R9 "Version=${PRODUCT_VERSION}$\r$\n"
    FileClose $R9
  skip_log:

  ${IfNot} ${RunningX64}
    MessageBox MB_OK|MB_ICONSTOP "EXFIN Insight API requires 64-bit Windows."
    Abort
  ${EndIf}
  SetRegView 64
FunctionEnd

Section "EXFIN Insight API" SecMain
  SectionIn RO
  SetOutPath "$INSTDIR"

  ; Stop existing service if any
  nsExec::ExecToLog 'cmd /c net stop ExfinApi /y'
  Pop $0
  Sleep 400

  File /r "__STAGE_DIR__\*.*"

  FileOpen $0 "$INSTDIR\exfin_install_prefix.txt" w
  FileWrite $0 "$INSTDIR"
  FileClose $0

  DetailPrint "Unblocking downloaded files..."
  nsExec::ExecToLog '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -Command "Get-ChildItem -LiteralPath ''$INSTDIR'' -Recurse -Include *.exe,*.ps1,*.cmd,*.dll -File -EA SilentlyContinue | ForEach-Object { Unblock-File -LiteralPath $_.FullName -EA SilentlyContinue }"'
  Pop $0

  WriteUninstaller "$INSTDIR\Uninstall.exe"

  WriteRegStr HKLM "${UNINSTKEY}" "DisplayName" "EXFIN Insight API ${PRODUCT_VERSION}"
  WriteRegStr HKLM "${UNINSTKEY}" "DisplayVersion" "${PRODUCT_VERSION}"
  WriteRegStr HKLM "${UNINSTKEY}" "Publisher" "${PRODUCT_PUBLISHER}"
  WriteRegStr HKLM "${UNINSTKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKLM "${UNINSTKEY}" "DisplayIcon" "$INSTDIR\ExfinApi.Setup.exe"
  WriteRegStr HKLM "${UNINSTKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKLM "${UNINSTKEY}" "NoModify" 1
  WriteRegDWORD HKLM "${UNINSTKEY}" "NoRepair" 1

  CreateDirectory "$SMPROGRAMS\EXFIN Insight"
  CreateShortCut "$SMPROGRAMS\EXFIN Insight\API Setup.lnk" "$INSTDIR\ExfinApi.Setup.exe"
  CreateShortCut "$SMPROGRAMS\EXFIN Insight\Install Service.lnk" "$INSTDIR\install-service.cmd"
  CreateShortCut "$SMPROGRAMS\EXFIN Insight\Uninstall.lnk" "$INSTDIR\Uninstall.exe"
  CreateShortCut "$DESKTOP\EXFIN API Setup.lnk" "$INSTDIR\ExfinApi.Setup.exe"

  ; Launch WinForms setup wizard after files are on disk
  DetailPrint "Launching configuration wizard..."
  Exec '"$INSTDIR\ExfinApi.Setup.exe"'
SectionEnd

Section "Uninstall"
  nsExec::ExecToLog '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "$INSTDIR\uninstall-service.ps1" -NonInteractive'
  Pop $0
  nsExec::ExecToLog 'cmd /c net stop ExfinApi /y'
  Pop $0

  Delete "$DESKTOP\EXFIN API Setup.lnk"
  RMDir /r "$SMPROGRAMS\EXFIN Insight"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir /r "$INSTDIR"

  DeleteRegKey HKLM "${UNINSTKEY}"
SectionEnd
