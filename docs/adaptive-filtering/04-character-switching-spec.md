# 04 · Characters and switching

The log names a character only in its level-up line (research/log-file.md). Everything here follows from that.

## Local state (`adaptive.json`, app data folder, never uploaded)

Per character name: class as shown, base class, ascendancy (if any), level, last counted area level, last seen
time, optional per-character intensity and pin. Plus: active character, how sure (`confirmed` / `assumed` /
`unknown`), session counters, last decision, history (last 50 changes).

## Rules

1. **Level-up line for name X**
   - Same session, active is confirmed and X is someone else → a party member: remembered, not followed.
   - Otherwise X becomes the active character, `confirmed`.
   - "Follow one character" set → only that name ever becomes active.
   - Stored level higher than the new level, or a different base class → a new character with an old name
     (deleted and remade, or another league): its record is reset.
2. **Session boundary** (`LOG FILE OPENING`, connection to the login server) → the active character becomes `assumed`
   and hysteresis counters reset.
3. **First counted area after a boundary**
   - Fits the assumed character (area level no more than 6 above their level, and not more than 20 below
     min(level, 65)) → keep them, `assumed`. The app shows no "Assuming…" prompt; a wrong guess is fixed with
     "This is my character" in the Characters list, or by the next level-up.
   - Doesn't fit, and exactly one remembered character fits → switch to that one, `assumed`.
   - Otherwise → `unknown`: Class Awareness off, no level offset, phase from the area level alone, status
     "Character not detected yet", quick picker of remembered characters. The next level-up settles it.
4. **Picker** → the chosen character becomes `confirmed` until the next boundary.
5. Every switch regenerates immediately (no cooldown).

## Cases

| Case | Result |
|---|---|
| Level 80 Warrior → new level 1 Druid | Area level 1 doesn't fit the Warrior; no other fit → unknown: early campaign, relaxed, class off. At level 2 the Druid is confirmed and gets the Druid profile. |
| Same class twice (two Witches) | Told apart by name; each has its own record. |
| Deleted character, same name remade | Level drops → record reset. |
| Same name in another league | Same as remade (level/class mismatch) or simply continues if identical. |
| Party member levels up | Ignored while the active character is confirmed; with "follow one character" always ignored. |
| Several installs | Newest-written log wins; the player can choose the file. State is per log path. |
| App starts while the game runs | Last 1 MB of the log is replayed silently (no alerts for the past), then followed. |
| Log cleared/rotated | Tail restarts from the top; remembered characters stay. |
| Non-English client | Level-up may not parse → `unknown` rules: still area-level adaptive and safe. |
