; The app without a character, packed as small as possible. Never started by a person:
; the character's installer runs it silently and says where to unpack.
Target amd64-unicode ; the app is 64-bit only, so its installer is too
SetCompressor /SOLID lzma
RequestExecutionLevel user
SilentInstall silent
Name "Desk Buddies"
OutFile "${OUT}"
Section
  SetOutPath "$INSTDIR"
  File /r "${FILES}/*"
  IfErrors 0 +2
    SetErrorLevel 2
SectionEnd
