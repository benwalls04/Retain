import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        plugins: [
          cloudflareTest(async () => ({
            wrangler: { configPath: "./wrangler.jsonc" },
            miniflare: {
              bindings: {
                APP_PASSWORD: "test-password",
                TEST_MIGRATIONS: await readD1Migrations("migrations"),
              },
            },
          })),
        ],
        test: {
          name: "worker",
          include: ["test/*.test.ts"],
          setupFiles: ["test/setup.ts"],
        },
      },
      {
        // App logic runs in Node, because the Workers runtime only knows UTC and days are local.
        test: {
          name: "app",
          include: ["test/app/*.test.ts"],
          env: { TZ: "America/New_York" },
        },
      },
    ],
  },
});
