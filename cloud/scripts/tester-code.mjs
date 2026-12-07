// Private-beta tester codes.
//
//   npm run tester-code -- <name>            new code for <name> (replaces their old one)
//   npm run tester-code -- --remove <name>   lock <name> out
//   npm run tester-code -- --list            show tester names
//   add --local-only to skip uploading (e.g. for `npm run dev`)
//
// The code is printed once: give it to the tester privately. Only its SHA-256 hash is kept,
// in cloud/.testers.local (git-ignored, one `name:hash` per line), and the whole list is
// uploaded as the BETA_TESTERS secret to staging and production with wrangler, so nothing
// has to be copied by hand. 30 random characters from a 32-letter alphabet = 150 bits.
import { spawnSync } from "node:child_process";
import { createHash, randomInt } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const LIST_FILE = fileURLToPath(new URL("../.testers.local", import.meta.url));
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // Crockford base32: no I, L, O, U
const NAME_RE = /^[A-Za-z0-9_-]{1,32}$/;

const args = process.argv.slice(2);
const localOnly = args.includes("--local-only");
const rest = args.filter((a) => a !== "--local-only");

function readList() {
  const map = new Map();
  if (!existsSync(LIST_FILE)) return map;
  for (const line of readFileSync(LIST_FILE, "utf8").split(/\r?\n/)) {
    const [name, hash] = line.trim().split(":");
    if (name && /^[0-9a-f]{64}$/.test(hash || "")) map.set(name, hash);
  }
  return map;
}

function writeList(map) {
  writeFileSync(LIST_FILE, [...map].map(([n, h]) => `${n}:${h}`).join("\n") + "\n");
}

function upload(map) {
  if (localOnly) return console.log("(--local-only: not uploaded)");
  if (!map.size) {
    console.error("The list is empty; not uploading (it would lock everyone out). Add a tester first.");
    process.exit(1);
  }
  const value = [...map].map(([n, h]) => `${n}:${h}`).join(",");
  for (const env of ["staging", ""]) {
    const label = env || "production";
    process.stdout.write(`Uploading BETA_TESTERS to ${label}... `);
    const r = spawnSync("npx", ["wrangler", "secret", "put", "BETA_TESTERS", `--env=${env}`], {
      input: value,
      encoding: "utf8",
      shell: process.platform === "win32",
    });
    if (r.status !== 0) {
      console.log("FAILED");
      console.error((r.stderr || r.stdout || "").trim());
      console.error("\nIs wrangler logged in? Run: npx wrangler login");
      process.exit(1);
    }
    console.log("ok");
  }
}

const list = readList();

if (rest[0] === "--list") {
  console.log(list.size ? [...list.keys()].join("\n") : "(no testers yet)");
} else if (rest[0] === "--remove") {
  const name = rest[1];
  if (!list.delete(name)) {
    console.error(`No tester called "${name}".`);
    process.exit(1);
  }
  writeList(list);
  upload(list);
  console.log(`\n${name} is locked out.`);
} else {
  const name = (rest[0] || "").trim();
  if (!NAME_RE.test(name)) {
    console.error("Usage: npm run tester-code -- <name>   (letters, digits, - or _, up to 32)");
    process.exit(1);
  }
  const groups = [];
  for (let g = 0; g < 6; g++) {
    let s = "";
    for (let i = 0; i < 5; i++) s += ALPHABET[randomInt(ALPHABET.length)];
    groups.push(s);
  }
  const code = `P2F-${groups.join("-")}`;
  // Same normal form as the server (src/util/beta.ts): no spaces, upper case.
  const hash = createHash("sha256").update(code.replace(/\s+/g, "").toUpperCase()).digest("hex");
  list.set(name, hash);
  writeList(list);
  upload(list);
  console.log(`\nTester: ${name}`);
  console.log(`Code:   ${code}`);
  console.log(`\nSave the code now (password manager) and give it to ${name} privately.`);
  console.log("It isn't stored anywhere; if it's lost, run this again for a new one.");
  console.log(`Testers now: ${[...list.keys()].join(", ")}`);
}
