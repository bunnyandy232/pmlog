/**
 * Clear PMLog test project data (spa_bundles + legacy work_items).
 * Does NOT touch users/profiles or non-system presets in data.js.
 * Usage: node scripts/clear-test-data.mjs
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync, existsSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const env = { ...process.env };
for (const file of [resolve(root, ".env.local"), resolve(root, ".env")]) {
  if (!existsSync(file)) continue;
  readFileSync(file, "utf8").split(/\r?\n/).forEach((line) => {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m) return;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    if (!env[m[1]]) env[m[1]] = v;
  });
}

const url = env.SUPABASE_URL;
const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error("Missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const admin = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false }
});

const BUNDLE_ID = "projects_v7";
const BUCKET = "pmlog-spa";
const OBJECT = "projects_v7.json";

async function clearSpaBundle() {
  const up = await admin.from("spa_bundles").upsert({
    id: BUNDLE_ID,
    payload: [],
    updated_at: new Date().toISOString()
  });
  if (up.error) {
    console.warn("spa_bundles upsert", up.error.message);
  } else {
    console.log("spa_bundles cleared -> []");
  }

  try {
    const listed = await admin.storage.listBuckets();
    const exists = (listed.data || []).some((b) => b.name === BUCKET);
    if (exists) {
      const body = Buffer.from(JSON.stringify([]), "utf8");
      const upStorage = await admin.storage.from(BUCKET).upload(OBJECT, body, {
        upsert: true,
        contentType: "application/json"
      });
      if (upStorage.error) console.warn("storage upload", upStorage.error.message);
      else console.log("storage", OBJECT, "cleared -> []");
    } else {
      console.log("storage bucket missing, skipped");
    }
  } catch (e) {
    console.warn("storage clear skipped", e && e.message ? e.message : e);
  }
}

async function clearWorkItems() {
  const a = await admin.from("work_item_assignees")
    .delete()
    .neq("user_id", "00000000-0000-0000-0000-000000000000");
  if (a.error) console.warn("clear assignees", a.error.message);
  else console.log("work_item_assignees cleared");

  const w = await admin.from("work_items")
    .delete()
    .neq("id", "00000000-0000-0000-0000-000000000000");
  if (w.error) console.warn("clear work_items", w.error.message);
  else console.log("work_items cleared");
}

async function counts() {
  const bundle = await admin.from("spa_bundles").select("payload").eq("id", BUNDLE_ID).maybeSingle();
  const payload = bundle.data && bundle.data.payload;
  const n = Array.isArray(payload) ? payload.length : null;
  const wi = await admin.from("work_items").select("id", { count: "exact", head: true });
  console.log("verify spa_bundles projects:", n, "work_items count:", wi.count);
}

await clearSpaBundle();
await clearWorkItems();
await counts();
console.log("done");
