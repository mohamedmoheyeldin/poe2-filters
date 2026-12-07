// Make a private-beta tester code.
//
//   npm run tester-code -- <name>
//
// Prints the code (give it to the tester privately) and the `name:hash` entry for the
// BETA_TESTERS secret. Only the hash goes into Cloudflare; the code itself is never stored.
// 30 random characters from a 32-letter alphabet = 150 bits: it can't be guessed.
import { createHash, randomInt } from "node:crypto";

const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // Crockford base32: no I, L, O, U
const name = (process.argv[2] || "").trim();
if (!/^[A-Za-z0-9_-]{1,32}$/.test(name)) {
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

console.log(`\nTester:  ${name}`);
console.log(`Code:    ${code}      <- give this to the tester (privately)`);
console.log(`Entry:   ${name}:${hash}`);
console.log(`\nBETA_TESTERS is all entries joined with commas, e.g. "eldin:<hash>,friend:<hash>".`);
console.log(`Set it with: npx wrangler secret put BETA_TESTERS   (add --env staging for staging)\n`);
