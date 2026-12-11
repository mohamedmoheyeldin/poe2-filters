/**
 * Preview grounds, painted in a canvas: our own art, no game screenshots (Grinding Gear Games'
 * terms don't let us republish those). Six places in PoE2's dark tones: a mine, a forest floor,
 * desert sand, a snowfield, a jungle and a burning village's road.
 *
 * Each ground is a height map (stones, roots, ripples...) lit from the top left with ambient
 * occlusion, so it reads as a real surface, then strewn with drawn debris (twigs, leaves, pebbles,
 * bones, grass, charred planks). Tiles wrap seamlessly. Framework-free, shared by the website
 * (React) and the editor. Browser only.
 */

type Particles = "dust" | "leaves" | "sand" | "snow" | "spores" | "embers";

export interface Ground {
  name: string;
  /** Color behind the tile while it is painted. */
  base: string;
  /** Light around the player (a torch, the sun, cold daylight...). */
  light: string;
  /** Mist drifting over the ground. */
  fog: string;
  /** How thick the mist is, 0 to 1. */
  fogAmount: number;
  /** What floats in the air. */
  particles: Particles;
  /** Particle color. */
  mote: string;
}

// Keys stay the same so a player's saved choice still works.
export const BACKGROUNDS: Record<string, Ground> = {
  cave: { name: "Mine depths", base: "#17161a", light: "255, 190, 120", fog: "120, 110, 100", fogAmount: 0.35, particles: "dust", mote: "255, 214, 160" },
  woods: { name: "Ogham forest", base: "#191a12", light: "255, 200, 130", fog: "130, 140, 120", fogAmount: 0.45, particles: "leaves", mote: "196, 150, 70" },
  desert: { name: "Vastiri sands", base: "#5a4630", light: "255, 214, 150", fog: "210, 170, 110", fogAmount: 0.3, particles: "sand", mote: "240, 210, 160" },
  snow: { name: "Frozen peaks", base: "#6d757e", light: "200, 225, 255", fog: "220, 232, 245", fogAmount: 0.5, particles: "snow", mote: "255, 255, 255" },
  jungle: { name: "Jungle ruins", base: "#122016", light: "210, 255, 170", fog: "120, 170, 120", fogAmount: 0.5, particles: "spores", mote: "200, 255, 150" },
  fight: { name: "Burning village", base: "#1c1311", light: "255, 140, 70", fog: "80, 60, 55", fogAmount: 0.45, particles: "embers", mote: "255, 150, 60" },
};

// ---------- noise ----------

type Rng = () => number;
const rng = (seed: number): Rng => {
  let s = seed % 2147483647 || 7;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

/** Tileable value noise: n(x, y, period) wraps every `period` lattice cells. */
function noiseField(seed: number) {
  const P = 256;
  const perm = new Uint8Array(P * 2);
  const vals = new Float32Array(P);
  const rnd = rng(seed);
  for (let i = 0; i < P; i++) { perm[i] = i; vals[i] = rnd(); }
  for (let i = P - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  for (let i = 0; i < P; i++) perm[P + i] = perm[i];
  const at = (x: number, y: number) => vals[perm[(perm[x & 255] + y) & 255]];
  return (x: number, y: number, period: number) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    let fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const x0 = ((xi % period) + period) % period, y0 = ((yi % period) + period) % period;
    const x1 = x0 + 1 === period ? 0 : x0 + 1, y1 = y0 + 1 === period ? 0 : y0 + 1;
    const a = at(x0, y0), b = at(x1, y0), c = at(x0, y1), d = at(x1, y1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}
type Noise = ReturnType<typeof noiseField>;

/** Fractal noise over the tile (u, v in 0..1), `f` cells across at the first octave. 0..1. */
function fbm(n: Noise, u: number, v: number, f: number, oct: number): number {
  let sum = 0, amp = 0.5, norm = 0;
  for (let o = 0; o < oct; o++, f *= 2, amp *= 0.5) { sum += amp * n(u * f, v * f, f); norm += amp; }
  return sum / norm;
}

/** Tileable cell noise: distance to the nearest and second nearest point, and the cell's id. */
function cells(seed: number, N: number) {
  const r = rng(seed);
  const px = new Float32Array(N * N), py = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) { px[i] = 0.15 + r() * 0.7; py[i] = 0.15 + r() * 0.7; }
  const out = { f1: 0, f2: 0, id: 0, dx: 0, dy: 0 };
  return (u: number, v: number) => {
    const x = u * N, y = v * N, xi = Math.floor(x), yi = Math.floor(y);
    let f1 = 9, f2 = 9, id = 0, dx = 0, dy = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = xi + i, cy = yi + j;
      const k = (((cy % N) + N) % N) * N + (((cx % N) + N) % N);
      const ddx = cx + px[k] - x, ddy = cy + py[k] - y;
      const d = Math.sqrt(ddx * ddx + ddy * ddy);
      if (d < f1) { f2 = f1; f1 = d; id = k; dx = ddx; dy = ddy; } else if (d < f2) f2 = d;
    }
    out.f1 = f1; out.f2 = f2; out.id = id; out.dx = dx; out.dy = dy;
    return out;
  };
}

const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);
const smooth = (a: number, b: number, t: number) => { const k = clamp01((t - a) / (b - a)); return k * k * (3 - 2 * k); };
const hex = (h: string): [number, number, number] => [Number.parseInt(h.slice(1, 3), 16), Number.parseInt(h.slice(3, 5), 16), Number.parseInt(h.slice(5, 7), 16)];
const mix = (a: number[], b: number[], t: number, o: number[]) => { o[0] = a[0] + (b[0] - a[0]) * t; o[1] = a[1] + (b[1] - a[1]) * t; o[2] = a[2] + (b[2] - a[2]) * t; return o; };
const hashId = (id: number) => { let h = Math.imul(id ^ 0x5bd1e995, 0x27d4eb2d); h ^= h >>> 15; return ((h >>> 0) % 1000) / 1000; };

// ---------- surfaces: height, color and glow for one point of the tile ----------

interface Px { h: number; c: number[]; e: number[] }
type Surface = (u: number, v: number, o: Px) => void;

function surfaceFor(key: string, seed: number): Surface {
  const n1 = noiseField(seed + 1), n2 = noiseField(seed + 2), n3 = noiseField(seed + 3);
  const t = [0, 0, 0], t2 = [0, 0, 0];
  const warp = (u: number, v: number, f: number, amt: number): [number, number] =>
    [u + (n3(u * f, v * f, f) - 0.5) * amt, v + (n3(u * f + 17.3, v * f + 5.1, f) - 0.5) * amt];

  switch (key) {
    case "woods": {
      // Dark loam under leaf litter, patches of moss, roots running through.
      const soil = [hex("#140f0a"), hex("#2a2016"), hex("#3e3122")], moss = [hex("#1c2412"), hex("#34401d")];
      return (u, v, o) => {
        const [wu, wv] = warp(u, v, 4, 0.08);
        const b = fbm(n1, wu, wv, 6, 6);
        const ridge = 1 - Math.abs(2 * fbm(n2, wu, wv, 3, 3) - 1);
        const root = smooth(0.95, 0.99, ridge) * smooth(0.45, 0.6, fbm(n3, u + 0.2, v, 3, 2));
        const m = smooth(0.52, 0.66, fbm(n2, u + 0.3, v, 4, 4));
        const grit = n3(u * 128, v * 128, 128);
        o.h = b * 0.7 + root * 0.25 + grit * 0.025;
        mix(soil[0], soil[1], clamp01(b * 1.6 - 0.2), t);
        if (b > 0.6) mix(t, soil[2], (b - 0.6) * 2, t);
        mix(t, mix(moss[0], moss[1], grit, t2), m * 0.85, t);
        mix(t, [58, 42, 28], root * 0.8, o.c);
        o.e[0] = o.e[1] = o.e[2] = 0;
      };
    }
    case "desert": {
      // Wind ripples over dunes, cracked hardpan in the hollows, rock poking through.
      const sand = [hex("#6a5236"), hex("#9a7c54"), hex("#c09b68")], rock = [hex("#4a3b2c"), hex("#6d5841")];
      const cl = cells(seed + 9, 7), cr = cells(seed + 10, 14);
      return (u, v, o) => {
        const dune = fbm(n1, u, v, 2, 4);
        const [wu, wv] = warp(u, v, 3, 0.25);
        const rip = Math.sin((wv * 30 + wu * 8 + dune * 4) * Math.PI * 2) * 0.5 + 0.5;
        const grit = n2(u * 160, v * 160, 160);
        const pan = smooth(0.38, 0.3, dune);
        const c = cr(u, v);
        const crack = pan * smooth(0.06, 0.0, c.f2 - c.f1);
        const r = cl(u, v);
        const rk = (hashId(r.id) < 0.3 ? 1 : 0) * smooth(0.5, 0.62, fbm(n3, u, v, 3, 3)) * smooth(0.0, 0.07, r.f2 - r.f1);
        const ripAmt = smooth(0.3, 0.7, fbm(n2, u + 0.4, v, 3, 3)) * (1 - pan);
        o.h = dune * 0.6 + rip * 0.035 * ripAmt + rk * 0.5 + grit * 0.02 - crack * 0.12;
        mix(sand[0], sand[1], clamp01(dune * 1.4 - 0.1), t);
        mix(t, sand[2], clamp01(rip * 0.25 * ripAmt + grit * 0.25 - 0.05), t);
        mix(t, [88, 66, 44], pan * 0.5, t);
        mix(t, [40, 28, 18], crack, t);
        mix(t, mix(rock[0], rock[1], grit, t2), rk, o.c);
        o.e[0] = o.e[1] = o.e[2] = 0;
      };
    }
    case "snow": {
      // Drifts with wind ripples, blue shade in the hollows, dark rock showing through.
      const snow = [hex("#7c8796"), hex("#b8c4d2"), hex("#e8eef6")], rock = [hex("#2a2d33"), hex("#474c55")];
      const cl = cells(seed + 4, 9);
      return (u, v, o) => {
        const d = fbm(n1, u, v, 3, 6);
        const [wu, wv] = warp(u, v, 3, 0.2);
        const rip = Math.sin((wu * 22 + wv * 6 + d * 3) * Math.PI * 2) * 0.5 + 0.5;
        const r = cl(u, v);
        const rk = (hashId(r.id) < 0.35 ? 1 : 0) * smooth(0.52, 0.64, fbm(n2, u, v, 3, 4)) * smooth(0.0, 0.08, r.f2 - r.f1);
        const grit = n3(u * 200, v * 200, 200);
        o.h = d * 0.8 + rip * 0.018 * smooth(0.35, 0.7, fbm(n3, u + 0.6, v, 3, 3)) + rk * (0.4 + hashId(r.id) * 0.3) + grit * 0.012;
        mix(snow[0], snow[1], clamp01(d * 1.5 - 0.15), t);
        mix(t, snow[2], clamp01(d * 2 - 1), t);
        mix(t, mix(rock[0], rock[1], grit, t2), rk * smooth(0.0, 0.3, 1 - d * 0.6), o.c);
        o.e[0] = o.e[1] = o.e[2] = 0;
      };
    }
    case "jungle": {
      // Wet mud between mossy stones and the slabs of a ruined floor, puddles in the low spots.
      const mud = [hex("#0e140c"), hex("#1f2a16")], green = [hex("#1c3318"), hex("#3a5a24")], slab = [hex("#2f3530"), hex("#4b524a")];
      const cl = cells(seed + 5, 5);
      return (u, v, o) => {
        const [wu, wv] = warp(u, v, 4, 0.1);
        const b = fbm(n1, wu, wv, 5, 6);
        const r = cl(wu, wv);
        const ruin = smooth(0.56, 0.66, fbm(n2, u, v, 2, 3));
        const edge = smooth(0.0, 0.05, r.f2 - r.f1);
        const s = ruin * edge;
        const grit = n3(u * 140, v * 140, 140);
        const wet = smooth(0.36, 0.3, b) * (1 - s);
        o.h = b * 0.6 + s * (0.3 + hashId(r.id) * 0.15) + grit * 0.025 - wet * 0.15;
        mix(mud[0], mud[1], clamp01(b * 1.5 - 0.2), t);
        mix(t, mix(green[0], green[1], grit, t2), smooth(0.45, 0.7, b), t);
        mix(t, mix(slab[0], slab[1], hashId(r.id) * 0.6 + grit * 0.4, t2), s, t);
        mix(t, green[1], s * smooth(0.55, 0.75, fbm(n3, u + 0.5, v, 6, 3)) * 0.7, t);
        mix(t, [8, 12, 10], wet * 0.8, o.c);
        o.e[0] = o.e[1] = o.e[2] = 0;
      };
    }
    case "fight": {
      // A cobbled road in ash and soot, scorch marks, blood, and embers glowing between the stones.
      const stone = [hex("#2a2321"), hex("#4a3f39")], ash = hex("#3a3532"), mortar = hex("#120c0a");
      const cl = cells(seed + 6, 12);
      return (u, v, o) => {
        const [wu, wv] = warp(u, v, 5, 0.03);
        const r = cl(wu, wv);
        const gap = smooth(0.11, 0.02, r.f2 - r.f1);
        const dome = 1 - clamp01(r.f1 * 1.6);
        const grit = n3(u * 128, v * 128, 128);
        const b = fbm(n1, u, v, 4, 5);
        const scorch = smooth(0.55, 0.7, fbm(n2, u, v, 3, 4));
        const blood = smooth(0.72, 0.78, fbm(n2, u + 0.37, v + 0.71, 5, 4));
        const ashy = smooth(0.4, 0.62, b);
        o.h = (1 - gap) * (0.4 + dome * 0.25 + hashId(r.id) * 0.08) * (1 - ashy * 0.5) + grit * 0.025;
        mix(stone[0], stone[1], clamp01(hashId(r.id) * 0.7 + grit * 0.3 + dome * 0.2), t);
        mix(t, mortar, gap, t);
        mix(t, ash, ashy * 0.65, t);
        mix(t, [10, 7, 6], scorch * 0.75, t);
        mix(t, [70, 8, 6], blood * 0.7, o.c);
        const glow = gap * scorch * smooth(0.7, 0.9, n2(u * 24, v * 24, 24)) * 0.8;
        o.e[0] = glow * 255; o.e[1] = glow * 90; o.e[2] = glow * 20;
      };
    }
    default: {
      // Mine depths: broken flagstones and rubble over packed dark earth.
      const rock = [hex("#26252a"), hex("#434149")], dirt = [hex("#0d0c0e"), hex("#1e1c1f")];
      const cl = cells(seed + 7, 7);
      return (u, v, o) => {
        const [wu, wv] = warp(u, v, 5, 0.12);
        const r = cl(wu, wv);
        const gap = smooth(0.05 + fbm(n3, u, v, 8, 2) * 0.05, 0.0, r.f2 - r.f1);
        const broken = smooth(0.48, 0.58, fbm(n2, u, v, 4, 4));
        const tilt = (r.dx * 0.6 + r.dy) * 0.12;
        const grit = n3(u * 150, v * 150, 150);
        const b = fbm(n1, u, v, 6, 6);
        const slab = (1 - gap) * (1 - broken);
        o.h = slab * (0.35 + tilt + hashId(r.id) * 0.1) + b * 0.35 + grit * 0.03;
        mix(dirt[0], dirt[1], clamp01(b * 1.5 - 0.2 + grit * 0.2), t);
        mix(t, mix(rock[0], rock[1], clamp01(hashId(r.id) * 0.6 + grit * 0.4), t2), slab, o.c);
        o.e[0] = o.e[1] = o.e[2] = 0;
      };
    }
  }
}

// ---------- debris drawn over the lit surface ----------

function strewDebris(x: CanvasRenderingContext2D, key: string, S: number, rnd: Rng) {
  const k = S / 512;
  const wrap = (px: number, py: number, r: number, draw: () => void) => {
    for (const ox of [0, -S, S]) for (const oy of [0, -S, S]) {
      if (px + ox < -r || px + ox > S + r || py + oy < -r || py + oy > S + r) continue;
      x.save(); x.translate(px + ox, py + oy); draw(); x.restore();
    }
  };
  const shadowed = (blur: number, draw: () => void) => {
    x.shadowColor = "rgba(0,0,0,.75)"; x.shadowBlur = blur * k; x.shadowOffsetX = 1.5 * k; x.shadowOffsetY = 2.5 * k;
    draw();
    x.shadowColor = "transparent"; x.shadowBlur = 0; x.shadowOffsetX = 0; x.shadowOffsetY = 0;
  };
  const pebble = (r: number, colA: string, colB: string) => {
    const pts = Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2; const m = 0.75 + rnd() * 0.35; return [Math.cos(a) * r * m, Math.sin(a) * r * m * 0.75]; });
    const g = x.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.1);
    g.addColorStop(0, colA); g.addColorStop(1, colB);
    shadowed(3, () => { x.fillStyle = g; x.beginPath(); pts.forEach(([a, b]) => x.lineTo(a, b)); x.closePath(); x.fill(); });
  };
  const twig = (len: number, col: string, hi: string) => {
    x.lineCap = "round";
    const seg = 4 + Math.floor(rnd() * 3);
    const pts: [number, number][] = [[0, 0]];
    let ang = 0;
    for (let i = 1; i <= seg; i++) { ang += (rnd() - 0.5) * 0.5; pts.push([pts[i - 1][0] + Math.cos(ang) * len / seg, pts[i - 1][1] + Math.sin(ang) * len / seg]); }
    const w0 = (1.2 + rnd() * 2.2) * k;
    shadowed(2, () => {
      for (let i = 1; i < pts.length; i++) {
        x.strokeStyle = col; x.lineWidth = w0 * (1 - (i / pts.length) * 0.6);
        x.beginPath(); x.moveTo(pts[i - 1][0], pts[i - 1][1]); x.lineTo(pts[i][0], pts[i][1]); x.stroke();
      }
    });
    x.strokeStyle = hi; x.globalAlpha *= 0.6; x.lineWidth = Math.max(0.6, w0 * 0.3);
    x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a - 0.4 * k, b - 0.6 * k) : x.moveTo(a - 0.4 * k, b - 0.6 * k))); x.stroke();
    // A side shoot or two.
    for (let i = 0; i < 2; i++) if (rnd() > 0.45) {
      const p = pts[1 + Math.floor(rnd() * (pts.length - 2))];
      const a = ang + (rnd() > 0.5 ? 1 : -1) * (0.5 + rnd() * 0.6), l = len * (0.15 + rnd() * 0.2);
      x.strokeStyle = col; x.lineWidth = w0 * 0.45;
      x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(p[0] + Math.cos(a) * l, p[1] + Math.sin(a) * l); x.stroke();
    }
  };
  const leaf = (len: number, col: string) => {
    x.fillStyle = col;
    x.beginPath(); x.moveTo(-len / 2, 0); x.quadraticCurveTo(0, -len * 0.38, len / 2, 0); x.quadraticCurveTo(0, len * 0.38, -len / 2, 0); x.fill();
    x.strokeStyle = "rgba(0,0,0,.35)"; x.lineWidth = 0.6 * k; x.beginPath(); x.moveTo(-len / 2, 0); x.lineTo(len / 2, 0); x.stroke();
  };
  const blades = (n: number, len: number, cols: string[]) => {
    x.lineCap = "round";
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (rnd() - 0.5) * 1.6, l = len * (0.5 + rnd() * 0.6), bend = (rnd() - 0.5) * l * 0.6;
      x.strokeStyle = cols[Math.floor(rnd() * cols.length)]; x.lineWidth = (0.8 + rnd() * 0.9) * k;
      x.beginPath(); x.moveTo((rnd() - 0.5) * 4 * k, 0);
      x.quadraticCurveTo(Math.cos(a) * l * 0.5 + bend, Math.sin(a) * l * 0.5, Math.cos(a) * l + bend, Math.sin(a) * l * 0.7); x.stroke();
    }
  };
  const bone = (len: number) => {
    shadowed(2, () => {
      x.strokeStyle = "#b9ad94"; x.lineWidth = 2.6 * k; x.lineCap = "round";
      x.beginPath(); x.moveTo(-len / 2, 0); x.lineTo(len / 2, 0); x.stroke();
      x.fillStyle = "#cfc4ab";
      for (const s of [-1, 1]) for (const d of [-1, 1]) { x.beginPath(); x.arc((s * len) / 2, d * 1.6 * k, 2.1 * k, 0, Math.PI * 2); x.fill(); }
    });
  };
  const plank = (len: number, wid: number, burnt: boolean) => {
    const g = x.createLinearGradient(0, -wid / 2, 0, wid / 2);
    g.addColorStop(0, burnt ? "#3a2a20" : "#5a4430"); g.addColorStop(1, burnt ? "#120b08" : "#2c2017");
    shadowed(4, () => { x.fillStyle = g; x.fillRect(-len / 2, -wid / 2, len, wid); });
    x.strokeStyle = "rgba(0,0,0,.45)"; x.lineWidth = 0.7 * k;
    for (let i = 0; i < 3; i++) { const yy = (rnd() - 0.5) * wid * 0.8; x.beginPath(); x.moveTo(-len / 2, yy); x.lineTo(len / 2, yy + (rnd() - 0.5) * 2 * k); x.stroke(); }
    if (burnt) {
      const e = x.createLinearGradient(len / 2 - len * 0.3, 0, len / 2, 0);
      e.addColorStop(0, "rgba(255,90,20,0)"); e.addColorStop(1, "rgba(255,120,40,.85)");
      x.fillStyle = e; x.fillRect(len / 2 - len * 0.3, -wid / 2, len * 0.3, wid);
    }
  };
  const many = (n: number, f: (i: number) => void) => { for (let i = 0; i < n; i++) f(i); };
  const at = (r: number, draw: () => void) => { const px = rnd() * S, py = rnd() * S, rot = rnd() * Math.PI * 2; wrap(px, py, r, () => { x.rotate(rot); draw(); }); };
  x.globalAlpha = 1;

  switch (key) {
    case "woods":
      many(460, () => at(14 * k, () => { x.globalAlpha = 0.55 + rnd() * 0.4; leaf((7 + rnd() * 9) * k, ["#5a3c1c", "#6e4a1f", "#3f3a1a", "#7a5526", "#4a3016", "#55501e"][Math.floor(rnd() * 6)]); }));
      x.globalAlpha = 1;
      many(120, () => at(60 * k, () => twig((14 + rnd() * 48) * k, rnd() > 0.5 ? "#2a1d12" : "#3a2a1a", "#6e5638")));
      many(30, () => at(10 * k, () => pebble((2 + rnd() * 5) * k, "#5a5448", "#1d1a16")));
      many(25, () => at(12 * k, () => blades(4 + Math.floor(rnd() * 5), 9 * k, ["#3d4a1f", "#53602a", "#2c3617"])));
      break;
    case "desert":
      many(60, () => at(12 * k, () => pebble((1.5 + rnd() * rnd() * 9) * k, "#a58763", "#3c2c1c")));
      many(14, () => at(20 * k, () => blades(5 + Math.floor(rnd() * 6), 11 * k, ["#8d7442", "#6f5a32", "#a88f5a"])));
      many(5, () => at(20 * k, () => bone((10 + rnd() * 12) * k)));
      break;
    case "snow":
      many(26, () => at(14 * k, () => pebble((2 + rnd() * 7) * k, "#59606b", "#1d2026")));
      many(12, () => at(40 * k, () => twig((14 + rnd() * 30) * k, "#2a221c", "#6b6560")));
      x.fillStyle = "#ffffff";
      many(500, () => { x.globalAlpha = 0.25 + rnd() * 0.6; const s = (0.6 + rnd() * 1.1) * k; x.fillRect(rnd() * S, rnd() * S, s, s); });
      break;
    case "jungle":
      many(380, () => at(18 * k, () => blades(6 + Math.floor(rnd() * 9), (9 + rnd() * 10) * k, ["#21401a", "#2f5522", "#3d6a28", "#1a3314", "#4c7430"])));
      many(50, () => at(14 * k, () => { x.globalAlpha = 0.7 + rnd() * 0.3; leaf((8 + rnd() * 12) * k, ["#2a4a1c", "#3f6a26", "#1f3816", "#4f5a1f"][Math.floor(rnd() * 4)]); }));
      x.globalAlpha = 1;
      many(25, () => at(10 * k, () => pebble((2 + rnd() * 5) * k, "#5d6a55", "#151b13")));
      many(14, () => at(40 * k, () => twig((14 + rnd() * 26) * k, "#2a2014", "#5a4a30")));
      break;
    case "fight":
      many(10, () => at(50 * k, () => plank((24 + rnd() * 36) * k, (5 + rnd() * 4) * k, true)));
      many(40, () => at(10 * k, () => pebble((1.5 + rnd() * 5) * k, "#4a3f39", "#100b09")));
      x.shadowColor = "#ff6a1a";
      many(160, () => { x.globalAlpha = 0.4 + rnd() * 0.6; x.fillStyle = rnd() > 0.6 ? "#ff7a2a" : rnd() > 0.5 ? "#ffc04d" : "#b3260f"; x.shadowBlur = 5 * k; const s = (0.8 + rnd() * 1.6) * k; x.fillRect(rnd() * S, rnd() * S, s, s); });
      x.shadowColor = "transparent"; x.shadowBlur = 0;
      break;
    default:
      many(220, () => at(16 * k, () => pebble((1.2 + rnd() * rnd() * 10) * k, "#5f5b63", "#0f0e11")));
      many(6, () => at(50 * k, () => plank((30 + rnd() * 34) * k, (6 + rnd() * 3) * k, false)));
      many(4, () => at(20 * k, () => bone((10 + rnd() * 10) * k)));
      break;
  }
  x.globalAlpha = 1;
}

// ---------- painting a tile ----------

const cache = new Map<string, string>();

/**
 * A tile of ground as a data URL. `size` is the tile's width in pixels (512 by default; the
 * preview scene uses 768 and the area picker 160). Painted once per ground and size, then cached.
 */
export function groundTexture(key: string, size = 512): string {
  const ck = `${key}|${size}`;
  if (cache.has(ck) || typeof document === "undefined") return cache.get(ck) ?? "";
  const S = Math.max(64, Math.round(size));
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const x = c.getContext("2d");
  if (!x) return ""; // no canvas (old or locked-down browsers): plain color background
  const g = BACKGROUNDS[key] ? key : "cave";
  const seed = g.length * 977 + (g.codePointAt(0) ?? 0) * 31 + 13;
  const surf = surfaceFor(g, seed);
  const H = new Float32Array(S * S), R = new Float32Array(S * S), G = new Float32Array(S * S), B = new Float32Array(S * S), E = new Float32Array(S * S * 3);
  const o: Px = { h: 0, c: [0, 0, 0], e: [0, 0, 0] };
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    surf(px / S, py / S, o);
    const i = py * S + px;
    H[i] = o.h; R[i] = o.c[0]; G[i] = o.c[1]; B[i] = o.c[2];
    E[i * 3] = o.e[0]; E[i * 3 + 1] = o.e[1]; E[i * 3 + 2] = o.e[2];
  }
  // Ambient occlusion: how far each point sits below its blurred surroundings (wrapping box blur).
  const blur = (src: Float32Array, r: number) => {
    const tmp = new Float32Array(S * S), out = new Float32Array(S * S), w = 2 * r + 1;
    for (let y = 0; y < S; y++) { let s = 0; for (let k = -r; k <= r; k++) s += src[y * S + ((k + S) % S)]; for (let xx = 0; xx < S; xx++) { tmp[y * S + xx] = s / w; s += src[y * S + ((xx + r + 1) % S)] - src[y * S + ((xx - r + S) % S)]; } }
    for (let xx = 0; xx < S; xx++) { let s = 0; for (let k = -r; k <= r; k++) s += tmp[((k + S) % S) * S + xx]; for (let y = 0; y < S; y++) { out[y * S + xx] = s / w; s += tmp[((y + r + 1) % S) * S + xx] - tmp[((y - r + S) % S) * S + xx]; } }
    return out;
  };
  const near = blur(H, Math.max(2, Math.round(S / 128))), far = blur(H, Math.max(4, Math.round(S / 40)));
  // Light from the top left, a little above the ground.
  const lx = -0.55, ly = -0.65, lz = 0.52, bump = S / 14;
  const img = x.createImageData(S, S);
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const i = py * S + px;
    const hl = H[py * S + ((px - 1 + S) % S)], hr = H[py * S + ((px + 1) % S)], hu = H[((py - 1 + S) % S) * S + px], hd = H[((py + 1) % S) * S + px];
    let nx = (hl - hr) * bump, ny = (hu - hd) * bump, nz = 1;
    const len = Math.sqrt(nx * nx + ny * ny + nz * nz); nx /= len; ny /= len; nz /= len;
    const diff = Math.max(0, nx * lx + ny * ly + nz * lz);
    const ao = clamp01(1 - (near[i] - H[i]) * 2.2) * clamp01(1 - (far[i] - H[i]) * 1.1);
    const spec = Math.pow(Math.max(0, nz * 0.9 + nx * lx * 0.4 + ny * ly * 0.4), 24) * 0.12;
    const shade = (0.38 + diff * 0.95) * (0.35 + ao * 0.65);
    const j = i * 4;
    img.data[j] = Math.min(255, R[i] * shade + spec * 255 + E[i * 3]);
    img.data[j + 1] = Math.min(255, G[i] * shade + spec * 255 + E[i * 3 + 1]);
    img.data[j + 2] = Math.min(255, B[i] * shade + spec * 255 + E[i * 3 + 2]);
    img.data[j + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  strewDebris(x, g, S, rng(seed + 99));
  const url = c.toDataURL("image/jpeg", 0.88);
  cache.set(ck, url);
  return url;
}

/** A soft, tileable sheet of mist (white with alpha) to drift over the scene. */
export function fogTexture(size = 512): string {
  const ck = `fog|${size}`;
  if (cache.has(ck) || typeof document === "undefined") return cache.get(ck) ?? "";
  const S = size;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const x = c.getContext("2d");
  if (!x) return "";
  const n = noiseField(4242), m = noiseField(777);
  const img = x.createImageData(S, S);
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const u = px / S, v = py / S;
    const wu = u + (m(u * 3, v * 3, 3) - 0.5) * 0.3;
    const a = smooth(0.42, 0.85, fbm(n, wu, v, 3, 5));
    const j = (py * S + px) * 4;
    img.data[j] = img.data[j + 1] = img.data[j + 2] = 255;
    img.data[j + 3] = a * 255;
  }
  x.putImageData(img, 0, 0);
  const url = c.toDataURL("image/png");
  cache.set(ck, url);
  return url;
}

/**
 * The minimap's layout: our own drawing of an explored area, in the style of an in-game overlay
 * map. Walkable ground is a faint fill, walls are thin light-blue lines, and the edges fade into
 * the unexplored dark. One per ground (each place gets its own shape).
 */
export function minimapTexture(key: string, W = 200, H = 120): string {
  const ck = `map|${key}|${W}x${H}`;
  if (cache.has(ck) || typeof document === "undefined") return cache.get(ck) ?? "";
  const dpr = 2, c = document.createElement("canvas");
  c.width = W * dpr; c.height = H * dpr;
  const x = c.getContext("2d");
  if (!x) return "";
  x.scale(dpr, dpr);
  const seed = (BACKGROUNDS[key] ? key : "cave").split("").reduce((a, ch) => a * 31 + (ch.codePointAt(0) ?? 0), 7) % 100000;
  const n = noiseField(seed + 5), m = noiseField(seed + 9);
  const G = 4, cols = Math.ceil(W / G) + 1, rows = Math.ceil(H / G) + 1;
  const cx = W / 2, cy = H * 0.55;
  // Open ground: noise, opened up around the player and along a winding path, closed at the edges.
  const open = (gx: number, gy: number) => {
    const px = gx * G, py = gy * G;
    const u = px / W, v = py / H;
    const path = Math.abs(v - 0.55 - Math.sin(u * 5.5 + seed) * 0.18) < 0.13 ? 0.22 : 0;
    const near = Math.max(0, 1 - Math.hypot((px - cx) / 38, (py - cy) / 26)) * 0.6;
    const val = n(u * 6, v * 4, 64) * 0.7 + m(u * 14, v * 9, 64) * 0.3 + path + near;
    return val > 0.62;
  };
  const grid: boolean[] = [];
  for (let gy = 0; gy < rows; gy++) for (let gx = 0; gx < cols; gx++) grid.push(open(gx, gy));
  const at = (gx: number, gy: number) => gx >= 0 && gy >= 0 && gx < cols && gy < rows && grid[gy * cols + gx];
  x.fillStyle = "rgba(120, 150, 190, .13)";
  for (let gy = 0; gy < rows; gy++) for (let gx = 0; gx < cols; gx++) if (at(gx, gy)) x.fillRect(gx * G, gy * G, G, G);
  x.strokeStyle = "rgba(170, 205, 245, .85)";
  x.lineWidth = 1;
  x.shadowColor = "rgba(120, 170, 230, .9)";
  x.shadowBlur = 3;
  x.beginPath();
  for (let gy = 0; gy < rows; gy++) for (let gx = 0; gx < cols; gx++) {
    if (!at(gx, gy)) continue;
    const X = gx * G, Y = gy * G;
    if (!at(gx, gy - 1)) { x.moveTo(X, Y); x.lineTo(X + G, Y); }
    if (!at(gx, gy + 1)) { x.moveTo(X, Y + G); x.lineTo(X + G, Y + G); }
    if (!at(gx - 1, gy)) { x.moveTo(X, Y); x.lineTo(X, Y + G); }
    if (!at(gx + 1, gy)) { x.moveTo(X + G, Y); x.lineTo(X + G, Y + G); }
  }
  x.stroke();
  // Fade into the unexplored dark away from the player.
  x.shadowBlur = 0;
  x.globalCompositeOperation = "destination-in";
  const fade = x.createRadialGradient(cx, cy, 10, cx, cy, Math.max(W, H) * 0.62);
  fade.addColorStop(0, "rgba(0,0,0,1)"); fade.addColorStop(0.7, "rgba(0,0,0,.8)"); fade.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = fade; x.fillRect(0, 0, W, H);
  const url = c.toDataURL("image/png");
  cache.set(ck, url);
  return url;
}
