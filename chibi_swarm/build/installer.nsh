; What electron-builder's installer does besides, for Chibi Swarm (electron-builder.yml, `nsis`).

; The way to the app in the Start menu leads to the one that was just put there. electron-builder leaves alone what
; stands there already, and Electron has it lead to whichever copy of the app last had something to tell: after one was
; started from another folder that one would open from then on, and right after this as well.
!macro leadHere
  ${if} ${FileExists} "$newStartMenuLink"
    ClearErrors
    CreateShortCut "$newStartMenuLink" "$appExe" "" "$appExe" 0 "" "" "${APP_DESCRIPTION}"
    ; Where Windows does not let go of the old one, the app is at least not begun by it.
    ${if} ${Errors}
      StrCpy $launchLink "$appExe"
    ${endIf}
    ClearErrors
    WinShell::SetLnkAUMI "$newStartMenuLink" "${APP_ID}"
  ${endIf}
!macroend

; It keeps a copy of itself, 150 MB, for electron-builder's own way to newer versions. The app has another
; (src/main/updates.ts), and nothing would ever take the copy away again, not even taking the app off.
!macro customInstall
  !insertmacro leadHere
  Delete "$LOCALAPPDATA\${APP_INSTALLER_STORE_FILE}"
  RMDir "$LOCALAPPDATA\${APP_PACKAGE_NAME}-updater"
!macroend
