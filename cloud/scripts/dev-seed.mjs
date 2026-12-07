// Local development only: makes a few publisher profiles (publisher keys) on a local `wrangler dev`
// and publishes sample community filters through the real publish API, so the community pages
// have something to show. Never point this at production.
//   node scripts/dev-seed.mjs [http://localhost:8788]
const BASE = process.argv[2] ?? "http://localhost:8788";
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) throw new Error("dev-seed only runs against localhost");

const fields = (o) => ({ purpose: ["leveling"], classes: ["Any"], ascendancies: [], buildTags: [], strictness: "strict", gameVersion: "0.5", ...o });
const SAMPLES = [
  ["DeadeyeDan", "class:Ranger", { name: "Deadeye Bow Leveling", description: "Bow and quiver friendly levelling filter with louder exalts and calmer shards.", classes: ["Ranger"], ascendancies: ["Deadeye"], buildTags: ["bow"], strictness: "regular" },
    { v: 1, base: { level: 1, style: "NORMAL" }, tiers: { currency: { "Exalted Orb": "a" } }, styles: { "currency|s": { sound: { id: "6", vol: 300 } } } }],
  ["WitchyWoo", "class:Witch", { name: "Minion Witch Mapping", description: "Strict mapping filter for minion witches: bigger unique labels, no beams below the B tier.", classes: ["Witch"], ascendancies: ["Infernalist"], purpose: ["mapping"], buildTags: ["minions"] },
    { v: 1, base: { level: 3, style: "DARKMODE" }, styles: { "uniques|t1": { size: 45, effect: { color: "Purple", temp: false } } }, fontShift: 2 }],
  ["MonkMan", "ident", { name: "Monk Endgame Clean", description: "Very strict endgame filter that hides small gold piles and keeps the screen clean.", classes: ["Monk"], ascendancies: ["Invoker"], purpose: ["endgame"], strictness: "very-strict" },
    { v: 1, base: { level: 4, style: "VAAL" }, styles: { "currency|a": { size: 45, sound: { id: "3", vol: 250 } } }, tiers: { currency: { "Chaos Orb": "s" } } }],
];

// fetch() drops the Origin header (browsers send it, and the API checks it), so POST with node:http.
import { request } from "node:http";
function post(path, json, key) {
  return new Promise((ok, bad) => {
    const body = JSON.stringify(json);
    const headers = { "content-type": "application/json", "content-length": Buffer.byteLength(body), origin: BASE };
    if (key) headers["x-publisher-key"] = key;
    const req = request(new URL(path, BASE), { method: "POST", headers }, (res) => {
      let data = "";
      res.on("data", (c) => (data += c));
      res.on("end", () => ok({ status: res.statusCode, body: JSON.parse(data || "{}") }));
    });
    req.on("error", bad);
    req.end(body);
  });
}

for (const [who, avatar, f, recipe] of SAMPLES) {
  const made = await post("/api/publishers", { displayName: who, avatar });
  if (!made.body.key) throw new Error(`couldn't make publisher ${who}: ${JSON.stringify(made.body)}`);
  const { status, body } = await post("/api/publish", { fields: fields(f), recipe, confirmNear: true }, made.body.key);
  console.log(who, status, body.manifest ? `${body.manifest.id} ${body.manifest.name}` : JSON.stringify(body.error ?? body));
}
