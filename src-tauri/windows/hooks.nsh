; Extra steps for the Windows installer (Tauri NSIS hooks).

; Before Beta V1 the app was called "PoE2 Filter Updater" and installed into its own folder.
; Remove that old copy quietly, so there is only one app. Settings and filters stay.
!macro NSIS_HOOK_PREINSTALL
  IfFileExists "$LOCALAPPDATA\PoE2 Filter Updater\uninstall.exe" 0 +2
    ExecWait '"$LOCALAPPDATA\PoE2 Filter Updater\uninstall.exe" /S _?=$LOCALAPPDATA\PoE2 Filter Updater'
!macroend

; Uninstall: remove the "start at login" entry the app created, so nothing points at
; the deleted program. Filters in the game folder are left as they are; use
; "Remove everything" in the app first to delete them too.
!macro NSIS_HOOK_POSTUNINSTALL
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "PoE2 Filter"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "PoE2 Filter Updater"
!macroend
