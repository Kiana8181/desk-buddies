; The installer of one character. NAME, ID, APP, VERSION, WORK, PAYLOAD and OUT come from build.js.
Target amd64-unicode ; the app is 64-bit only, so its installer is too
SetCompress off ; the payload is packed already
RequestExecutionLevel user ; installs for this person only, so Windows never asks for an administrator
!include MUI2.nsh
!define UNINSTALL "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP}"

Name "${NAME}"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\${APP}"
BrandingText "Desk Buddies"
VIProductVersion "${VERSION}.0"
VIAddVersionKey ProductName "${NAME}, Desk Buddies"
VIAddVersionKey FileDescription "${NAME}, Desk Buddies"
VIAddVersionKey FileVersion "${VERSION}"
VIAddVersionKey LegalCopyright "Desk Buddies"

!define MUI_ICON "${WORK}/icon.ico"
!define MUI_UNICON "${WORK}/icon.ico"
!define MUI_FINISHPAGE_TITLE "${NAME} is ready"
!define MUI_FINISHPAGE_TEXT "Look in the corner of your screen. Size, place and Quit are in the menu of the moon icon beside the clock."
!define MUI_FINISHPAGE_RUN "$INSTDIR\${APP}.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Start ${NAME} now"
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE English

Section
  nsExec::Exec 'taskkill /F /IM "${APP}.exe"' ; an older copy that is still running
  Pop $0
  InitPluginsDir
  SetOutPath "$PLUGINSDIR"
  File "/oname=payload.exe" "${PAYLOAD}"
  DetailPrint "Unpacking..."
  ExecWait '"$PLUGINSDIR\payload.exe" /S /D=$INSTDIR' $0
  ${If} $0 != 0
    MessageBox MB_ICONSTOP "The files could not be written to $INSTDIR." /SD IDOK
    SetErrorLevel 2
    Abort
  ${EndIf}
  Delete "$PLUGINSDIR\payload.exe"

  SetOutPath "$INSTDIR"
  Delete "$INSTDIR\${APP}.exe"
  Rename "$INSTDIR\desk-buddy.exe" "$INSTDIR\${APP}.exe"
  File "${WORK}/icon.ico"
  SetOutPath "$INSTDIR\resources\app"
  File /r "${WORK}/app/*"

  SetOutPath "$INSTDIR"
  WriteUninstaller "$INSTDIR\uninstall.exe"
  CreateShortcut "$SMPROGRAMS\${NAME}.lnk" "$INSTDIR\${APP}.exe" "" "$INSTDIR\icon.ico"
  WriteRegStr HKCU "${UNINSTALL}" DisplayName "${NAME} (Desk Buddies)"
  WriteRegStr HKCU "${UNINSTALL}" DisplayIcon "$INSTDIR\icon.ico"
  WriteRegStr HKCU "${UNINSTALL}" DisplayVersion "${VERSION}"
  WriteRegStr HKCU "${UNINSTALL}" Publisher "Desk Buddies"
  WriteRegStr HKCU "${UNINSTALL}" UninstallString '"$INSTDIR\uninstall.exe"'
  WriteRegStr HKCU "${UNINSTALL}" QuietUninstallString '"$INSTDIR\uninstall.exe" /S'
  WriteRegDWORD HKCU "${UNINSTALL}" NoModify 1
  WriteRegDWORD HKCU "${UNINSTALL}" NoRepair 1
SectionEnd

Section Uninstall
  nsExec::Exec 'taskkill /F /IM "${APP}.exe"'
  Pop $0
  Sleep 500
  ; Delete a whole folder only when it is certainly ours.
  ${If} ${FileExists} "$INSTDIR\resources\app\characters\${ID}\manifest.json"
    RMDir /r "$INSTDIR"
  ${EndIf}
  Delete "$SMPROGRAMS\${NAME}.lnk"
  DeleteRegKey HKCU "${UNINSTALL}"
SectionEnd
