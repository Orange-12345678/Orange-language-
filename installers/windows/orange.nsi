; The Orange installer for Windows (Orange-Setup.exe): installs the orange command for this user
; (no admin needed) and puts it on the PATH. Built on GitHub with:  makensis -DVERSION=0.6.0 orange.nsi
; (orange.exe must be next to this file).
Unicode true
!ifndef VERSION
  !define VERSION "0.0.0"
!endif
!include "MUI2.nsh"

Name "Orange ${VERSION}"
OutFile "Orange-Setup.exe"
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\Orange"
SetCompressor /SOLID lzma
BrandingText "Orange ${VERSION}"

!define MUI_ICON "orange.ico"
!define MUI_UNICON "orange.ico"
!define MUI_WELCOMEPAGE_TITLE "Install Orange"
!define MUI_WELCOMEPAGE_TEXT "This installs the orange command, so Orange and Orange+ become part of your computer.$\r$\n$\r$\nWrite programs in Notepad or any text editor, save them as .orange or .orangeplus, and run them in Command Prompt or PowerShell:$\r$\n$\r$\n    orange hello.orange$\r$\n$\r$\nOrange Studio, the app made for Orange, is a separate, optional download."
!define MUI_FINISHPAGE_TITLE "Orange is installed"
!define MUI_FINISHPAGE_TEXT "Open a NEW Command Prompt or PowerShell window and try:$\r$\n$\r$\n    orange new hello$\r$\n    orange hello.orange$\r$\n$\r$\nTo remove Orange, use Settings > Apps."
!define MUI_FINISHPAGE_LINK "Learn Orange on the website"
!define MUI_FINISHPAGE_LINK_LOCATION "https://orange-12345678.github.io/Orange-language-/"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

!define UNINST "Software\Microsoft\Windows\CurrentVersion\Uninstall\Orange"

Section "Orange"
  SetOutPath "$INSTDIR\bin"
  File "orange.exe"
  File "orangeplus.cmd"
  SetOutPath "$INSTDIR"
  File "path.ps1"
  File "orange.ico"
  WriteUninstaller "$INSTDIR\Uninstall Orange.exe"
  DetailPrint "Adding Orange to your PATH..."
  nsExec::ExecToLog 'powershell -NoProfile -ExecutionPolicy Bypass -File "$INSTDIR\path.ps1" add "$INSTDIR\bin"'
  WriteRegStr HKCU "${UNINST}" "DisplayName" "Orange"
  WriteRegStr HKCU "${UNINST}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINST}" "Publisher" "The Orange team"
  WriteRegStr HKCU "${UNINST}" "DisplayIcon" "$INSTDIR\orange.ico"
  WriteRegStr HKCU "${UNINST}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINST}" "URLInfoAbout" "https://orange-12345678.github.io/Orange-language-/"
  WriteRegStr HKCU "${UNINST}" "UninstallString" '"$INSTDIR\Uninstall Orange.exe"'
  WriteRegStr HKCU "${UNINST}" "QuietUninstallString" '"$INSTDIR\Uninstall Orange.exe" /S'
  WriteRegDWORD HKCU "${UNINST}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINST}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  nsExec::ExecToLog 'powershell -NoProfile -ExecutionPolicy Bypass -File "$INSTDIR\path.ps1" remove "$INSTDIR\bin"'
  Delete "$INSTDIR\bin\orange.exe"
  Delete "$INSTDIR\bin\orangeplus.cmd"
  RMDir "$INSTDIR\bin"
  Delete "$INSTDIR\path.ps1"
  Delete "$INSTDIR\orange.ico"
  Delete "$INSTDIR\Uninstall Orange.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${UNINST}"
SectionEnd
