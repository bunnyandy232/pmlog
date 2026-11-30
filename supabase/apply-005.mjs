/**
 * Ensure spa_bundles exists. Applies DDL when DATABASE_URL / SUPABASE_DB_PASSWORD is set.
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync, existsSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function loadEnv() {
  const env = { ...process.env };
  for (const file of [resolve(root, ".env.local"), resolve(root, ".env")]) {
    if (!existsSync(file)) continue;
    readFileSync(file, "utf8").split(/\r?\n/).forEach((line) => {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
      if (!m) return;
      let v = m[2].trim();
      if (
        (v.startsWith('"') && v.endsWith('"')) ||
        (v.startsWith("'") && v.endsWith("'"))
      ) {
        v = v.slice(1, -1);
      }
      if (!env[m[1]]) env[m[1]] = v;
    });
  }
  return env;
}

const env = loadEnv();
const url = env.SUPABASE_URL;
const service = env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !service) {
  console.error("Missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const sb = createClient(url, service, {
  auth: { persistSession: false, autoRefreshToken: false }
});

const probe = await sb.from("spa_bundles").select("id").limit(1);
if (!probe.error) {
  console.log("spa_bundles already exists");
  process.exit(0);
}

console.log("spa_bundles missing:", probe.error.message || probe.error);
const ref = new URL(url).hostname.split(".")[0];
const sqlPath = "supabase/migrations/RUN_005_spa_bundles.sql";
console.error(
  `Apply ${sqlPath} in SQL Editor:\nhttps://supabase.com/dashboard/project/${ref}/sql/new`
);
process.exit(2);
