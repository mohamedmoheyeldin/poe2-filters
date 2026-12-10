/**
 * A filter's text for PlayStation and Xbox. A console gets its filter from the player's
 * pathofexile.com account, which stores the filter's text and nothing else, and a console has no
 * filter folder to put sound files in. So a custom sound (CustomAlertSound, CustomAlertSoundOptional)
 * can never play there: the console copy uses the game's built-in sounds only.
 */
const CUSTOM = /^\s*CustomAlertSound(?:Optional)?\b/;
const BUILT_IN = /^\s*PlayAlertSound(?:Positional)?\s+(?:[1-9]|1[0-6])\b/;

/** True when the text plays a sound from a file. */
export const usesSoundFiles = (text: string): boolean => text.split("\n").some((l) => CUSTOM.test(l));

/** The same filter with every sound file taken out; a rule left without any alert gets a built-in one. */
export function consoleFilter(text: string): string {
  if (!usesSoundFiles(text) && !/\+lib=[a-z]+/.test(text.slice(0, 6000))) return text;
  const out: string[] = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    // The header's note about the extra sound pack (layout.ts soundsLines): two lines about its files follow it.
    if (/^#  sounds \.+ .*sound pack/.test(l)) {
      out.push("#  sounds ......... the game's own built-in alerts (console copy: sound files can't be used on consoles)");
      while (/^#\s{10,}\S/.test(lines[i + 1] ?? "")) i++;
      continue;
    }
    if (!CUSTOM.test(l)) { out.push(i < 40 ? l.replace(/(\[look:[^\]]*?)\+lib=[a-z]+/, "$1") : l); continue; }
    // Our own rules always write the game's alert right before the file. A rule with only a file gets alert 2.
    let hasAlert = false;
    for (let j = out.length - 1; j >= 0 && !/^\s*(Show|Hide|Minimal)\b/.test(out[j]); j--) if (BUILT_IN.test(out[j])) { hasAlert = true; break; }
    for (let j = i + 1; !hasAlert && j < lines.length && !/^\s*(Show|Hide|Minimal)\b/.test(lines[j]); j++) if (BUILT_IN.test(lines[j])) hasAlert = true;
    if (!hasAlert) {
      const vol = /"\s+(\d+)\s*$/.exec(l)?.[1];
      out.push(`${/^\s*/.exec(l)![0]}PlayAlertSound 2${vol ? ` ${vol}` : ""}`);
    }
  }
  return out.join("\n");
}
