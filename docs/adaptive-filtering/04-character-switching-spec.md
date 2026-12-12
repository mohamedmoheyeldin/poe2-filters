# 04 · Characters and switching

The log names a character only in its level-up line (research/log-file.md). Everything here follows from that.

## Local state (`adaptive.json`, app data folder, never uploaded)

Per character name: class as shown, base class, ascendancy (if any), level, last counted area level, last seen
time. (Per-character intensity, pin and look existed until Beta V14; they are cleared once on load.) Plus: active character, how sure (`confirmed` / `assumed` /
`unknown`), session counters, last decision, history (last 50 changes).

## Rules

The app never guesses who plays, and it shows no characters: no list, no picker, no names anywhere in the
app (Eldin, 2026-12-12). It follows whoever plays, in the background; only a level-up line says who that is.
A "follow" name saved by an older version is ignored.

1. **Level-up line for name X**
   - X joined the area this session (`: X has joined the area.`) → a party member: remembered, not followed.
   - Same session, active is confirmed by an earlier level-up and X is someone else → a party member.
   - Otherwise X becomes the active character, `confirmed`. A name never seen before counts too: that is how a
     new character is found (before this rule, a new 1.0 Duelist was taken for a party member).
   - Stored level higher than the new level, or a different base class → a new character with an old name
     (deleted and remade, or another league): its record is reset.
2. **Session boundary** (`LOG FILE OPENING`, connection to the login server) → `unknown`: Class Awareness off,
   no level offset, phase from the area level alone, status "Character not detected yet: it shows after your
   next level-up". Hysteresis counters and the party list reset.
3. Every switch regenerates immediately (no cooldown).
4. `assumed` is no longer produced (kept in the format so older `adaptive.json` files load).
5. The status line shows class (ascendancy), level, stage and strictness, never the character's name.

## Cases

| Case | Result |
|---|---|
| Level 80 Warrior → new level 1 Druid | Login → unknown: early campaign, relaxed, class off. At level 2 the Druid is confirmed and gets the Druid profile. |
| Back to a known character | Unknown until its next level-up. |
| New character, not leveled yet | Unknown (area level only, class off) until level 2. |
| Same class twice (two Witches) | Told apart by name; each has its own record. |
| Deleted character, same name remade | Level drops → record reset. |
| Same name in another league | Same as remade (level/class mismatch) or simply continues if identical. |
| Party member levels up | Ignored when they joined the area this session or the active character is confirmed. |
| Several installs | Newest-written log wins; the player can choose the file. State is per log path. |
| App starts while the game runs | Last 1 MB of the log is replayed silently (no alerts for the past), then followed. |
| Log cleared/rotated | Tail restarts from the top; remembered characters stay. |
| Non-English client | Level-up may not parse → `unknown` rules: still area-level adaptive and safe. |
