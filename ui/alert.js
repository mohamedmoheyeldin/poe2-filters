// The Reload Alert's corner window. It shows text and plays one short sound; it has no buttons,
// takes no input and calls nothing in the app. The app closes it after the chosen time.
(() => {
  let p = {};
  try { p = JSON.parse(decodeURIComponent(location.hash.slice(1))); } catch { /* shows empty */ }
  const set = (id, text) => { document.getElementById(id).textContent = text || ""; };
  set("title", p.title);
  set("path", p.path);
  set("line", p.line);
  const secs = Math.min(60, Math.max(3, Number(p.seconds) || 8));
  setTimeout(() => document.querySelector(".alert").classList.add("out"), (secs - 0.6) * 1000);
  if (!p.sound) return;
  try {
    // Two soft rising notes, made here: no sound file needed.
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const vol = Math.min(1, Math.max(0, (Number(p.volume) || 0) / 100)) * 0.35;
    [[660, 0], [880, 0.18]].forEach(([freq, at]) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = freq;
      g.gain.setValueAtTime(0, ctx.currentTime + at);
      g.gain.linearRampToValueAtTime(vol, ctx.currentTime + at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + 0.45);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + at);
      o.stop(ctx.currentTime + at + 0.5);
    });
    if (ctx.state === "suspended") ctx.resume().catch(() => { /* stays silent: the other layers still tell the player */ });
  } catch { /* no sound on this system: the other layers still tell the player */ }
})();
