import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";

// Safe to run more than once: only migrations not applied yet are applied.
await applyD1Migrations((env as any).DB, (env as any).TEST_MIGRATIONS);
