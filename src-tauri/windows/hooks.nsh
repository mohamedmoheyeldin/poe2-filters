; Extra steps for the Windows installer (Tauri NSIS hooks).

; Uninstall: remove the "start at login" entry the app created, so nothing points at
; the deleted program. Filters in the game folder are left as they are; use
; "Remove everything" in the app first to delete them too.
!macro NSIS_HOOK_POSTUNINSTALL
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "PoE2 Filter Updater"
!macroend
