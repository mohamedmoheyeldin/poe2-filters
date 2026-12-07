/**
 * Preview grounds, drawn in a canvas (our own art, no game screenshots, which Grinding Gear
 * Games' terms don't let us republish): mine, forest, desert, snow, jungle and burning-village
 * scenes in PoE2's dark tones. Framework-free, shared by the website (React) and the editor. Browser only.
 */
export const BACKGROUNDS: Record<string, { name: string; base: string; light: string; dark: string; feature: "stones" | "leaves" | "dunes" | "snow" | "embers" }> = {
  // Named after the kinds of places PoE2's acts take you through, in its dark, washed-out tones.
  // Keys stay the same so a player's saved choice still works.
  cave: { name: "Mine depths", base: "#1a1a1c", light: "#2b2a2c", dark: "#08080a", feature: "stones" },
  woods: { name: "Ogham forest", base: "#1d1f16", light: "#2e3122", dark: "#0b0c08", feature: "leaves" },
  desert: { name: "Vastiri sands", base: "#6e5b40", light: "#8d7654", dark: "#3d3122", feature: "dunes" },
  snow: { name: "Frozen peaks", base: "#8c939b", light: "#b9c0c7", dark: "#4d545c", feature: "snow" },
  jungle: { name: "Jungle ruins", base: "#16251a", light: "#25402b", dark: "#08110b", feature: "leaves" },
  fight: { name: "Burning village", base: "#1f1513", light: "#33211c", dark: "#0b0606", feature: "embers" },
};

const cache = new Map<string, string>();

/** Tileable value noise (lattice wraps every `period` cells), smooth-stepped. */
function noiseField(seed: number) {
  const P = 256;
  const perm = new Uint8Array(P * 2);
  const vals = new Float32Array(P);
  let s = seed || 1;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < P; i++) { perm[i] = i; vals[i] = rnd(); }
  for (let i = P - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  for (let i = 0; i < P; i++) perm[P + i] = perm[i];
  const at = (x: number, y: number) => vals[perm[(perm[x & 255] + y) & 255]];
  const sm = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number, period: number) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const fx = sm(x - xi), fy = sm(y - yi);
    const x0 = ((xi % period) + period) % period, y0 = ((yi % period) + period) % period;
    const x1 = (x0 + 1) % period, y1 = (y0 + 1) % period;
    const a = at(x0, y0), b = at(x1, y0), c = at(x0, y1), d = at(x1, y1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}

const hexRgb = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

/**
 * A 512px tile of ground: layered noise for soil and light, ridged noise for cracks, then shaded
 * stones / leaves / snow drifts / embers on top.
 */
export function groundTexture(key: string): string {
  if (cache.has(key) || typeof document === "undefined") return cache.get(key) ?? "";
  const g = BACKGROUNDS[key] ?? BACKGROUNDS.cave;
  const S = 512;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const x = c.getContext("2d");
  if (!x) return ""; // no canvas (old or locked-down browsers): plain colour background
  let seed = key.length * 977 + key.charCodeAt(0) * 31;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const n1 = noiseField(seed + 11), n2 = noiseField(seed + 23);
  const dark = hexRgb(g.dark), base = hexRgb(g.base), light = hexRgb(g.light);
  const img = x.createImageData(S, S);
  const crackDepth = g.feature === "snow" ? 0.2 : g.feature === "leaves" ? 0.25 : 0.45;
  for (let py = 0; py < S; py++) {
    for (let px = 0; px < S; px++) {
      // Soil: 6 octaves, period doubling so the tile wraps.
      let v = 0, amp = 0.5, f = 4 / S;
      for (let o = 0, per = 4; o < 6; o++, per *= 2, f *= 2, amp *= 0.5) v += amp * n1(px * f, py * f, per);
      // Cracks: ridged noise, thin dark lines.
      const wx = px + (n1(px * (16 / S), py * (16 / S), 16) - 0.5) * 60, wy = py + (n1(py * (16 / S) + 7, px * (16 / S), 16) - 0.5) * 60;
      const r = 1 - Math.abs(2 * n2(wx * (8 / S), wy * (8 / S), 8) - 1);
      const crack = Math.max(0, (r - 0.975) / 0.025) * (n1(px * (8 / S) + 3, py * (8 / S), 8) > 0.45 ? 1 : 0);
      const grain = (n2(px * (128 / S), py * (128 / S), 128) - 0.5) * 0.18;
      let t = Math.min(1, Math.max(0, (v - 0.22) * 1.8 + grain));
      t *= 1 - crack * crackDepth;
      const lo = t < 0.5 ? dark : base, hi = t < 0.5 ? base : light, k = t < 0.5 ? t * 2 : (t - 0.5) * 2;
      const i = (py * S + px) * 4;
      img.data[i] = lo[0] + (hi[0] - lo[0]) * k;
      img.data[i + 1] = lo[1] + (hi[1] - lo[1]) * k;
      img.data[i + 2] = lo[2] + (hi[2] - lo[2]) * k;
      img.data[i + 3] = 255;
    }
  }
  x.putImageData(img, 0, 0);
  // Features, drawn three times shifted by the tile size so they wrap at the edges.
  const wrapDraw = (px: number, py: number, r: number, draw: () => void) => {
    for (const ox of [0, -S, S]) for (const oy of [0, -S, S]) {
      if (px + ox < -r || px + ox > S + r || py + oy < -r || py + oy > S + r) continue;
      x.save(); x.translate(px + ox, py + oy); draw(); x.restore();
    }
  };
  const count = g.feature === "embers" ? 160 : g.feature === "dunes" ? 30 : g.feature === "stones" ? 45 : 90;
  for (let i = 0; i < count; i++) {
    const px = rnd() * S, py = rnd() * S, rot = rnd() * Math.PI * 2, size = rnd();
    if (g.feature === "stones" || g.feature === "dunes") {
      const r = (g.feature === "dunes" ? 2 : 3) + size * size * 16;
      const pts = Array.from({ length: 7 }, (_, k) => [Math.cos((k / 7) * Math.PI * 2) * r * (0.7 + rnd() * 0.4), Math.sin((k / 7) * Math.PI * 2) * r * (0.55 + rnd() * 0.3)]);
      wrapDraw(px, py, r * 2, () => {
        x.rotate(rot * 0.2);
        // Shadow, body lit from the top left, rim.
        x.globalAlpha = 0.45; x.fillStyle = "#000";
        x.beginPath(); pts.forEach(([a, b]) => x.lineTo(a + r * 0.25, b + r * 0.3)); x.closePath(); x.filter = "blur(2px)"; x.fill(); x.filter = "none";
        const gr = x.createLinearGradient(-r, -r, r, r);
        gr.addColorStop(0, g.light); gr.addColorStop(0.5, g.base); gr.addColorStop(1, g.dark);
        x.globalAlpha = 0.55; x.fillStyle = gr;
        x.beginPath(); pts.forEach(([a, b]) => x.lineTo(a, b)); x.closePath(); x.fill();
      });
    } else if (g.feature === "leaves") {
      wrapDraw(px, py, 30, () => {
        x.rotate(rot);
        for (let k = 0; k < 4 + Math.floor(rnd() * 4); k++) {
          x.rotate(0.5 + rnd() * 0.8);
          x.globalAlpha = 0.35 + rnd() * 0.35;
          x.fillStyle = rnd() > 0.5 ? g.light : "#4a6b2a";
          x.beginPath(); x.ellipse(6 + rnd() * 8, 0, 6 + rnd() * 10, 1.5 + rnd() * 2.5, 0, 0, Math.PI * 2); x.fill();
        }
      });
    } else if (g.feature === "snow") {
      const r = 8 + size * 40;
      wrapDraw(px, py, r, () => {
        x.rotate(rot);
        const gr = x.createRadialGradient(0, 0, 0, 0, 0, r);
        gr.addColorStop(0, rnd() > 0.5 ? "rgba(255,255,255,.55)" : "rgba(120,140,170,.35)"); gr.addColorStop(1, "rgba(255,255,255,0)");
        x.fillStyle = gr; x.scale(1, 0.4); x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.fill();
      });
    } else {
      wrapDraw(px, py, 20, () => {
        if (rnd() > 0.85) {
          const r = 6 + size * 18;
          const gr = x.createRadialGradient(0, 0, 0, 0, 0, r);
          gr.addColorStop(0, "rgba(110,14,8,.6)"); gr.addColorStop(1, "rgba(60,8,4,0)");
          x.fillStyle = gr; x.scale(1, 0.6); x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.fill();
        } else {
          x.globalAlpha = 0.5 + rnd() * 0.5;
          x.fillStyle = rnd() > 0.6 ? "#ff7a2a" : rnd() > 0.5 ? "#ffc04d" : "#b3260f";
          x.shadowColor = "#ff5a1a"; x.shadowBlur = 6;
          x.fillRect(0, 0, 1 + rnd() * 2, 1 + rnd() * 2);
        }
      });
    }
  }
  x.globalAlpha = 1;
  const url = c.toDataURL("image/jpeg", 0.9);
  cache.set(key, url);
  return url;
}
