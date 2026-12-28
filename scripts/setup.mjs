// Prepares local development: the test password, then a fresh database with sample cards
// and no connection to Claude.
import { execFileSync } from "node:child_process";
import { existsSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
process.chdir(root);

if (!existsSync(".dev.vars")) {
  writeFileSync(".dev.vars", "APP_PASSWORD=retain-local-test\n");
}

const wrangler = (...args) =>
  execFileSync(process.execPath, ["node_modules/wrangler/bin/wrangler.js", ...args], {
    stdio: "inherit",
    env: { ...process.env, CI: "true", WRANGLER_SEND_METRICS: "false" },
  });

for (const store of ["d1", "kv"]) {
  rmSync(`.wrangler/state/v3/${store}`, { recursive: true, force: true });
}
wrangler("d1", "migrations", "apply", "retain", "--local");
wrangler("d1", "execute", "retain", "--local", "--yes", "--file", "seed/sample-cards.sql");
