; The Windows installer. VERSION, FILES and OUT come from build.js.
Target amd64-unicode ; the app is 64-bit only, so its installer is too
SetCompressor /SOLID lzma
RequestExecutionLevel user ; installs for this person only, so Windows never asks for an administrator
!include MUI2.nsh
!define NAME "Desk Buddies"
!define ID "desk-buddies"
!define MODEL_ID "app.desk-buddies" ; the same as in main.js: Windows keeps "Run at startup" under this name
!define UNINSTALL "Software\Microsoft\Windows\CurrentVersion\Uninstall\${ID}"
!define RUN "Software\Microsoft\Windows\CurrentVersion"

Name "${NAME}"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\${ID}"
BrandingText "${NAME}"
VIProductVersion "${VERSION}.0"
VIAddVersionKey ProductName "${NAME}"
VIAddVersionKey FileDescription "${NAME} Setup"
VIAddVersionKey FileVersion "${VERSION}"
VIAddVersionKey LegalCopyright "Kiana Hashemi"

!define MUI_ICON "${FILES}/icon.ico"
!define MUI_UNICON "${FILES}/icon.ico"
!define MUI_FINISHPAGE_TITLE "${NAME} is ready"
!define MUI_FINISHPAGE_TEXT "Pick a buddy in the library. Later you find it in the Start menu and behind the moon icon beside the clock."
!define MUI_FINISHPAGE_RUN "$INSTDIR\${NAME}.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Start ${NAME} now"
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE English

; Delete a whole folder only when it is certainly ours.
!macro RemoveApp
  ${If} ${FileExists} "$INSTDIR\resources\app\apps\desktop\main.js"
    RMDir /r "$INSTDIR"
  ${EndIf}
!macroend

Section
  nsExec::Exec 'taskkill /F /IM "${NAME}.exe"' ; an older copy that is still running
  Pop $0
  Sleep 500
  !insertmacro RemoveApp ; characters and settings are somewhere else and stay
  SetOutPath "$INSTDIR"
  File /r "${FILES}/*"
  IfErrors 0 +4
    MessageBox MB_ICONSTOP "The files could not be written to $INSTDIR." /SD IDOK
    SetErrorLevel 2
    Abort
  WriteUninstaller "$INSTDIR\uninstall.exe"
  CreateShortcut "$SMPROGRAMS\${NAME}.lnk" "$INSTDIR\${NAME}.exe" "" "$INSTDIR\icon.ico"
  WriteRegStr HKCU "Software\Classes\${ID}" "" "URL:${NAME}"
  WriteRegStr HKCU "Software\Classes\${ID}" "URL Protocol" ""
  WriteRegStr HKCU "Software\Classes\${ID}\shell\open\command" "" '"$INSTDIR\${NAME}.exe" "%1"'
  WriteRegStr HKCU "${UNINSTALL}" DisplayName "${NAME}"
  WriteRegStr HKCU "${UNINSTALL}" DisplayIcon "$INSTDIR\icon.ico"
  WriteRegStr HKCU "${UNINSTALL}" DisplayVersion "${VERSION}"
  WriteRegStr HKCU "${UNINSTALL}" Publisher "Kiana Hashemi"
  WriteRegStr HKCU "${UNINSTALL}" UninstallString '"$INSTDIR\uninstall.exe"'
  WriteRegStr HKCU "${UNINSTALL}" QuietUninstallString '"$INSTDIR\uninstall.exe" /S'
  WriteRegDWORD HKCU "${UNINSTALL}" NoModify 1
  WriteRegDWORD HKCU "${UNINSTALL}" NoRepair 1
SectionEnd

Section Uninstall
  nsExec::Exec 'taskkill /F /IM "${NAME}.exe"'
  Pop $0
  Sleep 500
  !insertmacro RemoveApp
  Delete "$SMPROGRAMS\${NAME}.lnk"
  DeleteRegValue HKCU "${RUN}\Run" "${MODEL_ID}"
  DeleteRegValue HKCU "${RUN}\Explorer\StartupApproved\Run" "${MODEL_ID}"
  DeleteRegKey HKCU "Software\Classes\${ID}"
  DeleteRegKey HKCU "${UNINSTALL}"
SectionEnd
