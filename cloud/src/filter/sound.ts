/**
 * Preview sounds. The game's alert sounds belong to Grinding Gear Games and can't be shipped, so
 * each alert number (1-16) gets its own short synthesized chime: same number, same chime, every
 * time, on the website and in the app. Volume follows the filter's 0-300 scale. Browser only.
 */
import { dropAlerts, DROP_SOUNDS_MAX, DROP_SOUND_GAP } from "./drop-sound";

/** Chime recipe per alert id: notes (Hz), note length (s), waveform. */
const CHIMES: Record<string, { notes: number[]; len: number; wave: OscillatorType }> = {
  "1": { notes: [880, 1320], len: 0.12, wave: "triangle" },
  "2": { notes: [660, 990], len: 0.12, wave: "triangle" },
  "3": { notes: [523, 784, 1047], len: 0.1, wave: "sine" },
  "4": { notes: [440, 660], len: 0.14, wave: "square" },
  "5": { notes: [392, 587], len: 0.14, wave: "triangle" },
  "6": { notes: [1047, 1319, 1568, 2093], len: 0.09, wave: "sine" },
  "7": { notes: [349, 523], len: 0.16, wave: "sawtooth" },
  "8": { notes: [294, 440], len: 0.16, wave: "triangle" },
  "9": { notes: [740, 554], len: 0.12, wave: "sine" },
  "10": { notes: [622, 932], len: 0.12, wave: "square" },
  "11": { notes: [831, 1245], len: 0.1, wave: "triangle" },
  "12": { notes: [988, 740, 988], len: 0.09, wave: "sine" },
  "13": { notes: [262, 392, 523], len: 0.12, wave: "triangle" },
  "14": { notes: [1175, 880], len: 0.11, wave: "sawtooth" },
  "15": { notes: [587, 880, 1175], len: 0.1, wave: "sine" },
  "16": { notes: [196, 294], len: 0.2, wave: "triangle" },
};

let ctx: AudioContext | null = null;

/** Play the preview chime for an alert id at a filter volume (0-300). Safe to call often. */
export function playAlert(id: string, volume = 300, master = 1): void {
  if (typeof window === "undefined") return;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  ctx ??= new AC();
  if (ctx.state === "suspended") void ctx.resume();
  const chime = CHIMES[id] ?? CHIMES["1"];
  const gainLevel = Math.max(0, Math.min(1, (volume / 300) * master)) * 0.25;
  const start = ctx.currentTime + 0.01;
  chime.notes.forEach((freq, i) => {
    const t = start + i * chime.len * 0.8;
    const osc = ctx!.createOscillator();
    const g = ctx!.createGain();
    osc.type = chime.wave;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gainLevel, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + chime.len * 1.6);
    osc.connect(g).connect(ctx!.destination);
    osc.start(t);
    osc.stop(t + chime.len * 1.7);
  });
}

/** One of our own library sounds (sound-library.ts), as the website serves it; null for a player's own file. */
function libraryUrl(file: string | undefined): string | null {
  if (!file) return null;
  const parts = file.split(";").map((f) => f.trim()).filter((f) => /^p2f-[a-z]+-[a-z]+(-\d)?\.mp3$/.test(f));
  // Several files: the game picks one at random each drop, and so does the preview.
  return parts.length ? `/sounds/${parts[Math.floor(Math.random() * parts.length)]}` : null;
}

/**
 * Play what a rule's sound plays in game: our own library sound when the rule names one (the
 * real file), else the preview chime for its game alert. Volume follows the filter's 0-300 scale.
 */
export function playSound(sound: { id: string; vol: number; file?: string } | null | undefined, master = 1): void {
  if (!sound || typeof window === "undefined") return;
  const url = libraryUrl(sound.file);
  if (!url || typeof Audio === "undefined") { if (sound.id !== "file") playAlert(sound.id, sound.vol, master); return; }
  const a = new Audio(url);
  a.volume = Math.max(0, Math.min(1, (sound.vol / 300) * master));
  a.play().catch(() => { if (sound.id !== "file") playAlert(sound.id, sound.vol, master); });
}

export { dropAlerts, DROP_SOUNDS_MAX, DROP_SOUND_GAP };

let dropTimers: ReturnType<typeof setTimeout>[] = [];
/** Play a drop's alerts one after another. A newer drop cuts off the one before. */
export function playDrop(looks: Parameters<typeof dropAlerts>[0]): void {
  dropTimers.forEach(clearTimeout);
  dropTimers = dropAlerts(looks).map((a, i) => setTimeout(() => playSound(a), i * DROP_SOUND_GAP));
}

export const ALERT_IDS = Object.keys(CHIMES);
