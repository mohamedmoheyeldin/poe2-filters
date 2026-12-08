import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig(async () => {
  const migrations = await readD1Migrations("./migrations");
  return {
    plugins: [
      cloudflareTest({
        remoteBindings: false,
        wrangler: { configPath: "./wrangler.jsonc" },
        miniflare: {
          bindings: {
            TEST_MIGRATIONS: migrations,
            // Test-only secrets (random, not real). Real ones are Worker secrets.
            TOKEN_KEY_V1: "dGVzdC1rZXktdjEtMzItYnl0ZXMtbG9uZy0xMjM0NTY=",
            TOKEN_KEY_V2: "dGVzdC1rZXktdjItMzItYnl0ZXMtbG9uZy02NTQzMjE=",
            SESSION_PEPPER: "dGVzdC1wZXBwZXI=",
            GGG_CLIENT_ID: "testclient",
            GGG_CLIENT_SECRET: "test-client-secret-value",
            GGG_CONTACT: "test@example.com",
            GITHUB_TOKEN: "test-github-token-value",
            PUBLIC_ORIGIN: "https://poe2fu.test",
            // Most tests exercise the open service; test/beta.test.ts turns the gate on.
            BETA_GATE: "off",
            // Tests exercise the real GGG path against the mock; test/demo.test.ts turns demo mode on.
            GGG_DEMO: "off",
            // The parked pathofexile.com sign-in is still tested; test/features.test.ts turns it off.
            FEATURE_POE_SYNC: "on",
          },
        },
      }),
    ],
    test: {
      setupFiles: ["./test/apply-migrations.ts"],
      restoreMocks: true,
      // Many tests run a whole Worker flow (D1, R2, queue, a day of crons) in workerd. On GitHub's
      // small runners, with every file running at once, some take several seconds, past vitest's
      // 5 s default; locally they take 1-2 s. A real hang still fails, just later.
      testTimeout: 30_000,
      hookTimeout: 30_000,
    },
  };
});
