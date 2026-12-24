// Replaces the local database with a backup. It never touches production.
// Usage: npm run restore -- <backup.sql>
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const TABLES = ["cards", "days", "settings", "tags"];
const D1_FOLDER = ".wrangler/state/v3/d1";

const file = process.argv[2] && resolve(process.argv[2]);
process.chdir(fileURLToPath(new URL("..", import.meta.url)));

if (!file || !existsSync(file)) {
  console.error("Give the path of a backup: npm run restore -- <backup.sql>");
  process.exit(1);
}

const wrangler = (...args) =>
  execFileSync(
    process.execPath,
    ["node_modules/wrangler/bin/wrangler.js", "d1", ...args],
    {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "inherit"],
      env: { ...process.env, CI: "true", WRANGLER_SEND_METRICS: "false" },
    },
  );

const execute = (...args) => wrangler("execute", "retain", "--local", ...args);

try {
  rmSync(D1_FOLDER, { recursive: true, force: true });
  // Any query makes Wrangler create the empty database file.
  execute("--command", "SELECT 1");
  const databases = readdirSync(D1_FOLDER, { recursive: true }).filter(
    (name) => name.endsWith(".sqlite") && !name.endsWith("metadata.sqlite"),
  );
  if (databases.length !== 1) throw new Error("Could not find the local database file");

  // Loaded with SQLite directly. Wrangler's --file removes words like BEGIN TRANSACTION from card
  // text, and refuses long cards.
  const database = new DatabaseSync(join(D1_FOLDER, databases[0]));
  database.exec("BEGIN");
  database.exec(readFileSync(file, "utf8"));
  database.exec("COMMIT");
  database.close();

  // Production, and so its backup, stays behind main until the next Deploy.
  wrangler("migrations", "apply", "retain", "--local");

  // Read back through Wrangler, as the app would. Fails if a table is missing, so an incomplete
  // backup does not pass.
  const counts = TABLES.map((table) => `(SELECT count(*) FROM ${table}) AS ${table}`).join(", ");
  const [{ results }] = JSON.parse(execute("--json", "--command", `SELECT ${counts}`));
  const [row] = results;
  if (row.settings !== 1) throw new Error("The settings row is missing");
  console.log(`Restored ${TABLES.map((table) => `${row[table]} ${table}`).join(", ")}.`);
} catch (error) {
  console.error(error.stdout || error.message);
  console.error("The restore failed. Run npm run setup to get a working local database again.");
  process.exit(1);
}
