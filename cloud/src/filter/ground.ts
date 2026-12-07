/**
 * Preview grounds, drawn in a canvas (our own art, no game screenshots): dark, bright, snowy and
 * busy scenes. Framework-free, shared by the website (React) and the editor. Browser only.
 */
export const BACKGROUNDS: Record<string, { name: string; base: string; light: string; dark: string; feature: "stones" | "leaves" | "dunes" | "snow" | "embers" }> = {
  cave: { name: "Dark cave", base: "#1b1d22", light: "#2d3038", dark: "#0c0d10", feature: "stones" },
  woods: { name: "Woods", base: "#1f2417", light: "#323a22", dark: "#10130b", feature: "leaves" },
  desert: { name: "Bright desert", base: "#8f7752", light: "#b39a6e", dark: "#5f4c33", feature: "dunes" },
  snow: { name: "Snow", base: "#c3cad3", light: "#eef2f6", dark: "#8d97a3", feature: "snow" },
  jungle: { name: "Jungle", base: "#18321f", light: "#2c5735", dark: "#0b1a10", feature: "leaves" },
  fight: { name: "Busy fight", base: "#231816", light: "#3c2622", dark: "#0f0908", feature: "embers" },
};

const cache = new Map<string, string>();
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
  x.fillStyle = g.base;
  x.fillRect(0, 0, S, S);
  // Soil grain.
  for (let i = 0; i < 9000; i++) {
    x.fillStyle = rnd() > 0.5 ? g.light : g.dark;
    x.globalAlpha = 0.05 + rnd() * 0.2;
    x.beginPath();
    x.arc(rnd() * S, rnd() * S, 0.6 + rnd() * 3.5, 0, Math.PI * 2);
    x.fill();
  }
  // Large soft patches (light and shade).
  for (let i = 0; i < 18; i++) {
    const gx = rnd() * S, gy = rnd() * S, r = 40 + rnd() * 110;
    const grad = x.createRadialGradient(gx, gy, 0, gx, gy, r);
    grad.addColorStop(0, rnd() > 0.5 ? `${g.light}55` : `${g.dark}66`);
    grad.addColorStop(1, "transparent");
    x.globalAlpha = 1;
    x.fillStyle = grad;
    x.fillRect(gx - r, gy - r, r * 2, r * 2);
  }
  // Scene features.
  for (let i = 0; i < 70; i++) {
    const px = rnd() * S, py = rnd() * S;
    x.save();
    x.translate(px, py);
    x.rotate(rnd() * Math.PI * 2);
    if (g.feature === "leaves") {
      x.globalAlpha = 0.35 + rnd() * 0.4;
      x.fillStyle = rnd() > 0.4 ? g.light : "#3f6b33";
      for (let k = 0; k < 5; k++) {
        x.rotate((Math.PI * 2) / 5);
        x.beginPath();
        x.ellipse(10 + rnd() * 6, 0, 12 + rnd() * 10, 4 + rnd() * 3, 0, 0, Math.PI * 2);
        x.fill();
      }
    } else if (g.feature === "stones") {
      x.globalAlpha = 0.45;
      x.fillStyle = rnd() > 0.5 ? g.light : "#3a3e48";
      x.beginPath();
      const n = 5 + Math.floor(rnd() * 3), r = 4 + rnd() * 12;
      for (let k = 0; k < n; k++) x.lineTo(Math.cos((k / n) * Math.PI * 2) * r * (0.7 + rnd() * 0.5), Math.sin((k / n) * Math.PI * 2) * r * (0.7 + rnd() * 0.5));
      x.closePath();
      x.fill();
    } else if (g.feature === "dunes") {
      x.globalAlpha = 0.18;
      x.strokeStyle = g.dark;
      x.lineWidth = 2 + rnd() * 3;
      x.beginPath();
      x.moveTo(-60, 0);
      x.bezierCurveTo(-20, -12, 20, 12, 60, 0);
      x.stroke();
    } else if (g.feature === "snow") {
      x.globalAlpha = 0.5;
      x.fillStyle = rnd() > 0.5 ? "#ffffff" : "#a9b8c8";
      x.beginPath();
      x.ellipse(0, 0, 10 + rnd() * 30, 4 + rnd() * 10, 0, 0, Math.PI * 2);
      x.fill();
    } else {
      x.globalAlpha = 0.25 + rnd() * 0.5;
      x.fillStyle = rnd() > 0.6 ? "#e0601f" : rnd() > 0.5 ? "#7a1a12" : "#ffb347";
      x.fillRect(0, 0, 1 + rnd() * 3, 1 + rnd() * 3);
      if (rnd() > 0.8) {
        x.globalAlpha = 0.3;
        x.fillStyle = "#5a0d08";
        x.beginPath();
        x.ellipse(0, 0, 6 + rnd() * 14, 3 + rnd() * 6, 0, 0, Math.PI * 2);
        x.fill();
      }
    }
    x.restore();
  }
  x.globalAlpha = 1;
  const url = c.toDataURL();
  cache.set(key, url);
  return url;
}
