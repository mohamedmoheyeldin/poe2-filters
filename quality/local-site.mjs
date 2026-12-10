#!/usr/bin/env node
// Starts a local copy of the website for the quality checks (and for looking at it by hand):
// wrangler dev on http://localhost:8788 with an empty local database, throwaway local keys and
// the site's own filters built, so /filters and a filter page have real content.
// Nothing here touches production or needs a secret. Stop it with Ctrl+C.
//   node local-site.mjs
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const cloud = fileURLToPath(new URL('../cloud/', import.meta.url));
const PORT = process.env.PORT ?? '8788';
const SITE = `http://localhost:${PORT}`;

// Local-only keys so sign-in hashing works; made fresh on each machine, never committed (.gitignore).
if (!existsSync(cloud + '.dev.vars')) {
  writeFileSync(cloud + '.dev.vars', `SESSION_PEPPER=${randomBytes(32).toString('hex')}\nTOKEN_KEY_V1=${randomBytes(32).toString('base64')}\n`);
}
if (!existsSync(cloud + 'public/app/index.html')) {
  console.error('The site is not built yet. Run: cd cloud && node scripts/build-editor.mjs');
  process.exit(1);
}
const run = (args) => spawnSync('npx', args, { cwd: cloud, stdio: 'inherit' });
if (run(['wrangler', 'd1', 'migrations', 'apply', 'DB', '--local']).status !== 0) process.exit(1);

const dev = spawn('npx', ['wrangler', 'dev', '--port', PORT, '--local-upstream', `localhost:${PORT}`, '--var', 'BETA_GATE:off', '--test-scheduled'], { cwd: cloud, stdio: 'inherit' });
const stop = () => { dev.kill('SIGTERM'); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
dev.on('exit', (code) => process.exit(code ?? 1));

const ok = async (path) => { try { return (await fetch(SITE + path)).ok; } catch { return false; } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; i < 120 && !(await ok('/api/health')); i++) await wait(1000);
// The 30-minute job builds the site's own filters; run it now, and again until they are there.
for (let i = 0; i < 20; i++) {
  await ok('/__scheduled?cron=*/30+*+*+*+*');
  const list = await fetch(`${SITE}/api/filters?limit=1`).then((r) => r.json()).catch(() => null);
  if (list?.items?.length) break;
  await wait(3000);
}
await ok('/__ready-marker'); // one last request so the log shows when setup finished
console.log(`\nLocal site ready: ${SITE}\n`);
