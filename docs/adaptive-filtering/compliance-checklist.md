# Compliance checklist (feature → rule → allowed / why)

Rules: [research/ggg-compliance.md](research/ggg-compliance.md). Re-check every row when a feature changes. Result column is filled from the final review (12-review-log.md).

| Feature | Rule(s) | Allowed? | Why / how it stays inside the rule | Result |
|---|---|---|---|---|
| Read `Client.txt` | Policy: logs readable when the user is aware; ToS 7b | Yes | Read-only, shared open, only while Adaptive is on, after the popup says what is read. Nothing written to the log. | Pass |
| Parse level-up / area lines | Same | Yes | Only text the game already writes; chat lines can't fake a level-up (`] : ` prefix check). | Pass |
| Per-character memory | Privacy | Yes | Stored in the app's data folder only; never uploaded. | Pass |
| Write the Adaptive filter file | ToS 7b (game data), policy "interact with game files" | Yes | Only our own `.filter` in the player's filter folder (player content, like saving from a website). Atomic write + backup. Never touches the install folder or game data. | Pass |
| Reload the filter for the player | ToS 7c, macro rules | **No (not built)** | Would need input to the game. The player presses Reload. | Not built |
| Send keys / chat `/itemfilter` | ToS 7c, macro rules | **No (not built)** | Same. | Not built |
| Reload Alert overlay | Policy (no interaction) | Yes | Separate window: never focused, ignores the mouse, no input to the game, auto-dismisses. Gives no gameplay advantage (it only says the file changed). | Pass |
| Sound cue | — | Yes | The app plays a short sound in its own process. | Pass |
| OS notification / tray badge | — | Yes | Normal OS APIs. | Pass |
| Read screen / OCR / memory / packets | ToS 7b, 7i; policy | **No (not built)** | Never. | Not built |
| Read game config (.ini) for display mode | RULE 1 | Not used | Adaptive decides from the log only; the borderless tip is shown as advice. | Not built |
| Data pack download | ToS 7f (website scraping) | Yes | Fetched from poe2filters.com, our own site. No GGG site or API involved. | Pass |
| Kill switch in data pack | Risk control | Yes | Lets Adaptive be switched off remotely if GGG asks. | Pass |
| Report a problem | Privacy | Yes | Player reviews everything; optional short log snippet with character names redacted. | Pass |
| Website wording / SEO | ToS 7g; policy "not official" | Yes | Visible text only, no meta keywords with GGG names; not-affiliated sentence in the footer and app About. | Pass |
| Item art | Design rule (Mohamed, 2026-12-07) | Website only | Not in the app or filters. | Pass |
| Account sync (parked) | Policy (OAuth) | Separate | Off; Adaptive never uses it. | Pass |
