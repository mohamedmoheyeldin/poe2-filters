# Client.txt samples for the log reader

The app's Adaptive features read Path of Exile 2's `logs/Client.txt` to learn the character's class
and level and the area level. These samples keep that reading honest: when the game changes a
log line, a test here fails before players notice.

Tests: `src-tauri/src/log_fixture_tests.rs`, which feed the lines to the Adaptive Filtering engine (`src-tauri/adaptive/`) through its public interface (run `cargo test log_fixture` in `src-tauri/`).

## What is here

| Path | What |
|---|---|
| `sessions/real-*.txt` | Parts of a real Client.txt (Steam, Windows, December 2026), made anonymous with `scripts/anonymize-client-log.mjs`. Line shapes, order, times and CRLF endings are exactly the game's. |
| `sessions/modeled-*.txt` | Sessions written by hand from the real line shapes, for cases the real log doesn't have yet (ascendancies, a party, chat that copies system lines, switching characters, LF endings, long gaps, other languages, a class the app doesn't know). |
| `sessions/<name>.expected.json` | The golden result for that session: what was counted, what the reader knows at the end, and each line where the decision changed (strictness 0 to 6, class, ascendancy, stage of the game, how sure the reader is about who plays). `"follow"` is an input: the character the player chose to follow ("" = whoever leveled up last). |
| `lines/must-ignore.txt` | One line per row that must be read as nothing: noise, NPC talk, every chat channel copying a system line, and system-looking lines with senseless values. |

What the tests check: the golden results; that CRLF and LF give the same result; that following
the file while the game writes it (any chunk size, lines cut in half) equals reading it whole;
log rotation, truncation and a vanished file; that damaged and random lines never crash the
reader or produce a senseless event (about 100,000 lines per run, fixed seed); and that nothing
typed in chat is ever read as a level-up or an area.

## When the game changes a log line (for example on a patch day)

1. Play until the game writes the new line, then copy it out of `Client.txt`
   (`...\Path of Exile 2\logs\Client.txt`).
2. Make it anonymous. For a whole session:
   `node scripts/anonymize-client-log.mjs <Client.txt> src-tauri/tests/fixtures/client-logs/sessions/real-<what-happens>.txt --from <first line> --to <last line>`.
   For one line, replace the names by hand (`Character1`, `Player1`, `Guild1`).
   **Read the result before committing**: no character, account or guild names, no chat text.
3. Say what you expect. Write `sessions/real-<what-happens>.expected.json` by hand (copy a
   neighbor and change the values), or for a line that must be ignored, add it to
   `lines/must-ignore.txt`.
4. Run `cargo test log_fixture`. It fails and prints "expected" next to "got".
5. Fix the reader until the test passes, then ship (a data-pack or app update, see `docs/RELEASE.md`).

Shortcut for step 3, once the reader is already right: `UPDATE_GOLDEN=1 cargo test log_fixture`
rewrites every expected file from what the reader does now. Read the `git diff` afterwards: every
changed value is a changed decision for players.

## Rules

- No real names, ever. Character names become `Character1…`, chat senders `Player1…`, the guild
  `Guild1`; chat text becomes `chat text N`; Windows user folders become `Player`; addresses
  become `192.0.2.1`; lines that describe the computer (graphics card, screen) are dropped.
- Keep the line endings as the game wrote them (`.gitattributes` in this folder stops git from
  changing them).
- A `modeled-` file is a guess about the game. When a real line for the same case turns up, add
  it as a `real-` file and delete the guess if they disagree.

## Known gaps (the goldens record today's behavior)

- `[SCENE] Set Source [Atlas]` and `[Interlude]` are read as place names (seen in
  `real-hideout-chat-and-vendor` and `real-act-3-town-and-bog`). The engine doesn't use place
  names for any decision, so this changes nothing in the filter.
- Party members who level up (or joined the area) are remembered by name but don't take over from the player's own
  character (`modeled-party-members-level-up`, `modeled-party-following-one-character`). Who the
  engine treats as "mine" is its own logic; these samples only record the outcome.
- Whether level-up lines are translated in the game's other languages isn't confirmed. If they
  are, they aren't read (`modeled-other-languages`); area lines are engine lines and stay English.
