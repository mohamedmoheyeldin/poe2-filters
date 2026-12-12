# 04 · Characters and switching

The log names a character only in its level-up line (research/log-file.md). Everything here follows from that.

## Local state (`adaptive.json`, app data folder, never uploaded)

Per character name: class as shown, base class, ascendancy (if any), level, last counted area level, last seen
time, optional per-character intensity and pin. Plus: active character, how sure (`confirmed` / `assumed` /
`unknown`), session counters, last decision, history (last 50 changes).

## Rules

The app never guesses who plays (Eldin, 2026-12-12). Only a level-up line or the player's own choice says it.

1. **Level-up line for name X**
   - X joined the area this session (`: X has joined the area.`) → a party member: remembered, not followed.
   - Same session, active is confirmed by an earlier level-up and X is someone else → a party member.
   - Otherwise X becomes the active character, `confirmed`. A name never seen before counts too: that is how a
     new character is found (before this rule, a new 1.0 Duelist was taken for a party member).
   - "Follow one character" set → only that name ever becomes active.
   - Stored level higher than the new level, or a different base class → a new character with an old name
     (deleted and remade, or another league): its record is reset.
2. **Session boundary** (`LOG FILE OPENING`, connection to the login server) → `unknown`: Class Awareness off,
   no level offset, phase from the area level alone, status "Character not detected yet", quick picker of
   every character seen in the log. With "Follow one character" set, that character is `confirmed` at once
   (the player's own word). Hysteresis counters and the party list reset.
3. **Picker** → the chosen character becomes `confirmed` until the next boundary.
4. Every switch regenerates immediately (no cooldown).
5. `assumed` is no longer produced (kept in the format so older `adaptive.json` files load).

## Cases

| Case | Result |
|---|---|
| Level 80 Warrior → new level 1 Druid | Login → unknown: early campaign, relaxed, class off. At level 2 the Druid is confirmed and gets the Druid profile. |
| Back to a known character | Unknown until its next level-up, or until the player picks it or follows it. |
| Same class twice (two Witches) | Told apart by name; each has its own record. |
| Deleted character, same name remade | Level drops → record reset. |
| Same name in another league | Same as remade (level/class mismatch) or simply continues if identical. |
| Party member levels up | Ignored when they joined the area this session or the active character is confirmed; with "follow one character" always ignored. |
| Several installs | Newest-written log wins; the player can choose the file. State is per log path. |
| App starts while the game runs | Last 1 MB of the log is replayed silently (no alerts for the past), then followed. |
| Log cleared/rotated | Tail restarts from the top; remembered characters stay. |
| Non-English client | Level-up may not parse → `unknown` rules: still area-level adaptive and safe. |
