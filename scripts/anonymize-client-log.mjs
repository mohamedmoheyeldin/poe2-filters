#!/usr/bin/env node
// Turns a real Path of Exile 2 Client.txt (or a part of it) into a sample that is safe to commit:
// no character, account, guild or Windows user names, no chat text, no hardware names, no
// addresses. Line shapes, order, times and line endings stay exactly as the game wrote them,
// which is what the log tests need.
//
//   node scripts/anonymize-client-log.mjs <Client.txt> <out.txt> [--from <line>] [--to <line>]
//
// Always read the result before committing it. docs: src-tauri/tests/fixtures/client-logs/README.md
import { readFileSync, writeFileSync } from 'node:fs';

const [, , input, output, ...rest] = process.argv;
if (!input || !output) {
  console.error('Usage: node scripts/anonymize-client-log.mjs <Client.txt> <out.txt> [--from <line>] [--to <line>]');
  process.exit(2);
}
const opt = (name) => { const i = rest.indexOf(name); return i >= 0 ? Number(rest[i + 1]) : undefined; };
const from = opt('--from') ?? 1;
const to = opt('--to') ?? Infinity;

const raw = readFileSync(input, 'latin1'); // byte for byte; the game writes UTF-8, names are replaced anyway
const parts = raw.split(/(\r\n|\n)/); // keeps every line ending as it was

const names = new Map();
const alias = (kind, real) => {
  const key = `${kind}:${real}`;
  if (!names.has(key)) names.set(key, `${kind}${[...names.keys()].filter((k) => k.startsWith(`${kind}:`)).length + 1}`);
  return names.get(key);
};
let chat = 0;

// Lines that only describe the player's computer: dropped whole.
const HARDWARE = /Enumerated (adapter|device|output)|Found matching adapter|pipeline cache file|\[D3D1[12]\]|\[VULKAN\]|\[STREAMLINE\]|\[MEMORY\]|VRAM|XInput|DPI SCALE|\[Item Filter\]/;

function scrub(line) {
  const m = line.match(/^(\S+ \S+ \d+ \w+ \[\w+ Client \d+\] )(.*)$/);
  if (!m) return line; // "***** LOG FILE OPENING *****" and anything else without the usual start
  let [, head, msg] = m;
  head = head.replace(/Client \d+\]/, 'Client 1000]');
  // Chat: "#global", "$trade", "%party", "&guild", "@From name:", "@To name:". The text is dropped.
  let c = msg.match(/^([#$%&])(?:<[^>]*> )?([^:]+): /);
  if (c) return `${head}${c[1]}${alias('Player', c[2])}: chat text ${++chat}`;
  c = msg.match(/^(@(?:From|To) )(?:<[^>]*> )?([^:]+): /);
  if (c) return `${head}${c[1]}${alias('Player', c[2])}: chat text ${++chat}`;
  // System lines that name a character.
  c = msg.match(/^: (\S+) \(([^)]+)\) is now level (\d+)$/);
  if (c) return `${head}: ${alias('Character', c[1])} (${c[2]}) is now level ${c[3]}`;
  c = msg.match(/^: (\S+) has (joined|left) the (area|party)\.?$/);
  if (c) return `${head}: ${alias('Character', c[1])} has ${c[2]} the ${c[3]}.`;
  c = msg.match(/^: (\S+) has been slain\.?$/);
  if (c) return `${head}: ${alias('Character', c[1])} has been slain.`;
  msg = msg
    .replace(/Joined guild named .* with (\d+) members/, 'Joined guild named Guild1 with $1 members')
    .replace(/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}(:\d+)?/g, '192.0.2.1$1')
    .replace(/([A-Za-z]:[\\/]Users[\\/])[^\\/]+/g, '$1Player')
    .replace(/\/(home|Users)\/[^/\s]+/g, '/$1/player')
    // Signed download links (shop videos): the access key goes.
    .replace(/([?&](?:key|token|sig|signature)=)[^&\s'"]+/gi, '$1redacted')
    .replace(/Instance ID = \d+/, 'Instance ID = 1000000000')
    .replace(/SecurityCode = \d+/, 'SecurityCode = 0');
  // Any other line that names one of the characters (a line shape added in a later patch).
  for (const [key, a] of names) {
    if (key.startsWith('Character:')) msg = msg.split(key.slice('Character:'.length)).join(a);
  }
  // OneDrive folder names, repeated until none are left.
  for (let prev = ''; prev !== msg; ) {
    prev = msg;
    msg = msg.replace(/OneDrive[\\/]/g, '');
  }
  return head + msg;
}

// Character names first, in order of their first level-up, so a line that names one before its
// level-up (or in a shape this script doesn't know) is replaced too.
for (let i = 0, k = 1; i < parts.length; i += 2, k += 1) {
  if (k < from || k > to) continue;
  const c = parts[i].match(/\] : (\S+) \([^)]+\) is now level \d+$/);
  if (c) alias('Character', c[1]);
}

let n = 0;
let out = '';
for (let i = 0; i < parts.length; i += 2) {
  n += 1;
  const line = parts[i];
  const ending = parts[i + 1] ?? '';
  if (n < from || n > to) continue;
  if (line === '' && ending === '') continue;
  if (HARDWARE.test(line)) continue;
  out += scrub(line) + ending;
}
writeFileSync(output, out, 'latin1');
console.log(`Wrote ${output}: ${out.split('\n').length - 1} lines, ${names.size} names replaced, ${chat} chat messages blanked.`);
