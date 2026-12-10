# Alerts over a fullscreen game (research 1D)

Checked 2026-12-10.

| Platform | What works | What doesn't | Sources |
|---|---|---|---|
| Windows 10/11 | A top-most, non-activating window shows over **borderless windowed** games. Tauri 2.13 builder: `always_on_top(true)`, `focused(false)`, `focusable(false)`, `skip_taskbar(true)`, `decorations(false)`; `set_ignore_cursor_events(true)` makes it click-through. | Exclusive fullscreen: nothing draws over it. Toasts are held by Do not disturb / Focus Assist automatic rules ("When I'm playing a game", "when using an app in full-screen mode"). Eldin's PC has toasts off entirely. | docs.rs tauri 2 `WebviewWindowBuilder` (2026-12-09 copy); https://support.microsoft.com/windows/notifications-and-do-not-disturb-in-windows ;  |
| macOS | An always-on-top window that joins all spaces (`visible_on_all_workspaces(true)`) shows over normal and full-screen-windowed apps. | A native full-screen Space may hide it (needs the full-screen-auxiliary behavior, not exposed by Tauri; **unverified**). Focus modes silence notifications. | docs.rs tauri 2 |
| Linux X11 | `_NET_WM_STATE_ABOVE` (always on top) works with most window managers. | — | |
| Linux Wayland | Many compositors ignore always-on-top for normal clients (GNOME has no API; KDE honors it or via window rules). | Gamescope (Steam Deck Game Mode) shows only the focused app: no overlay possible. | https://discourse.gnome.org/t/any-way-to-set-window-always-on-top-programmatically/31579 ; https://discuss.kde.org/t/kde-plasma-support-for-qt-windowstaysontophint-flag-in-wayland/3106 ; https://wiki.archlinux.org/title/Gamescope |

PoE2 itself: Eldin's config has `borderless_windowed_fullscreen=true` (the game's "Windowed Fullscreen"), which is
what the app recommends. Existing PoE tools (Awakened PoE Trade, Exile-UI) draw over the game the same way and also
ask for borderless.

## Decision

Layers, all optional and on by default except where noted:

1. Corner alert window (top-most, never focused, click-through, auto-dismiss 8 s, corner chosen by the player).
2. Short sound cue made in the app (WebAudio in the alert window), volume slider, can be off.
3. Tray badge: tray tooltip "Reload needed" and a tray menu line until dismissed or the next change.
4. OS notification (existing `notify`), so Focus-off players still get it in the notification center.
5. The app window's own reload banner (exists: `reload_at`).

Limits are written in the app (Settings → Reload Alert) and on /adaptive: use Windowed Fullscreen (borderless);
exclusive fullscreen and Steam Deck Game Mode can't show the corner alert, so the sound and the tray/notification
layers carry it there.
