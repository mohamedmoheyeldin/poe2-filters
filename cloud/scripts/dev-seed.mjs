// Local development only: signs in a few practice (demo mode) accounts on a local `wrangler dev`
// and publishes sample community filters through the real publish API, so the community pages
// have something to show. Never point this at production.
//   node scripts/dev-seed.mjs [http://localhost:8788]
const BASE = process.argv[2] ?? "http://localhost:8788";
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) throw new Error("dev-seed only runs against localhost");

const jar = new Map();
const cookieHeader = (who) => [...(jar.get(who) ?? new Map())].map(([k, v]) => `${k}=${v}`).join("; ");
function keep(who, res) {
  const m = jar.get(who) ?? new Map();
  for (const c of res.headers.getSetCookie?.() ?? []) {
    const [kv] = c.split(";");
    const i = kv.indexOf("=");
    m.set(kv.slice(0, i), kv.slice(i + 1));
  }
  jar.set(who, m);
}
async function go(who, path, init = {}) {
  const res = await fetch(new URL(path, BASE), { ...init, redirect: "manual", headers: { ...(init.headers ?? {}), cookie: cookieHeader(who) } });
  keep(who, res);
  return res;
}

async function signIn(name) {
  let res = await go(name, "/oauth/start?flow=web");
  let loc = res.headers.get("location");
  const auth = new URL(loc, BASE);
  const form = new URLSearchParams(auth.searchParams);
  form.set("name", name);
  form.set("decision", "allow");
  res = await go(name, "/demo/authorize", { method: "POST", body: form, headers: { "content-type": "application/x-www-form-urlencoded" } });
  for (let i = 0; i < 5 && res.status >= 300 && res.status < 400; i++) {
    loc = res.headers.get("location");
    res = await go(name, new URL(loc, BASE).pathname + new URL(loc, BASE).search);
  }
  const me = await (await go(name, "/api/me")).json();
  if (!me.csrf) throw new Error(`sign-in failed for ${name}`);
  return me.csrf;
}

const fields = (o) => ({ purpose: ["leveling"], classes: ["Any"], ascendancies: [], buildTags: [], strictness: "strict", gameVersion: "0.5", ...o });
const SAMPLES = [
  ["DeadeyeDan", { name: "Deadeye Bow Leveling", description: "Bow and quiver friendly levelling filter with louder exalts and calmer shards.", classes: ["Ranger"], ascendancies: ["Deadeye"], buildTags: ["bow"], strictness: "regular" },
    { v: 1, base: { level: 1, style: "NORMAL" }, tiers: { currency: { "Exalted Orb": "a" } }, styles: { "currency|s": { sound: { id: "6", vol: 300 } } } }],
  ["WitchyWoo", { name: "Minion Witch Mapping", description: "Strict mapping filter for minion witches: bigger unique labels, no beams below the B tier.", classes: ["Witch"], ascendancies: ["Infernalist"], purpose: ["mapping"], buildTags: ["minions"] },
    { v: 1, base: { level: 3, style: "DARKMODE" }, styles: { "uniques|t1": { size: 45, effect: { color: "Purple", temp: false } } }, fontShift: 2 }],
  ["MonkMan", { name: "Monk Endgame Clean", description: "Very strict endgame filter that hides small gold piles and keeps the screen clean.", classes: ["Monk"], ascendancies: ["Invoker"], purpose: ["endgame"], strictness: "very-strict" },
    { v: 1, base: { level: 4, style: "VAAL" }, styles: { "currency|a": { size: 45, sound: { id: "3", vol: 250 } } }, tiers: { currency: { "Chaos Orb": "s" } } }],
];

// fetch() drops the Origin header (browsers send it, and the API checks it), so POST with node:http.
import { request } from "node:http";
function post(who, path, csrf, json) {
  return new Promise((ok, bad) => {
    const body = JSON.stringify(json);
    const req = request(new URL(path, BASE), {
      method: "POST",
      headers: { "content-type": "application/json", "content-length": Buffer.byteLength(body), "x-csrf-token": csrf, origin: BASE, cookie: cookieHeader(who) },
    }, (res) => {
      let data = "";
      res.on("data", (c) => (data += c));
      res.on("end", () => ok({ status: res.statusCode, body: JSON.parse(data || "{}") }));
    });
    req.on("error", bad);
    req.end(body);
  });
}

for (const [who, f, recipe] of SAMPLES) {
  const csrf = await signIn(who);
  const { status, body } = await post(who, "/api/publish", csrf, { fields: fields(f), recipe, confirmNear: true });
  console.log(who, status, body.manifest ? `${body.manifest.id} ${body.manifest.name}` : JSON.stringify(body.error ?? body));
}
