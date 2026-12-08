/**
 * Strip removed system fields from SYSTEMS_SEED (data.js) and spa cloud projects.
 * Fields: authorizedUsers, annualOpsCost, sysImportance, buildMode, systemNature, dataSizeGb, dbBrand
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync, writeFileSync, existsSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DROP = [
  "authorizedUsers",
  "annualOpsCost",
  "sysImportance",
  "buildMode",
  "systemNature",
  "dataSizeGb",
  "dbBrand"
];

function loadEnv() {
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
  return env;
}

function stripObj(o) {
  if (!o || typeof o !== "object") return o;
  DROP.forEach((k) => { delete o[k]; });
  return o;
}

// Rewrite SYSTEMS_SEED entries in data.js via JSON regenerate of keep fields
const dataPath = resolve(root, "local/data.js");
let dataSrc = readFileSync(dataPath, "utf8");
const seedMatch = dataSrc.match(/PMLOG\.SYSTEMS_SEED = (\[[\s\S]*?\]);/);
if (!seedMatch) throw new Error("SYSTEMS_SEED not found");
// eslint-disable-next-line no-eval
const systems = eval("(" + seedMatch[1] + ")");
const cleaned = systems.map((s) => {
  const row = Object.assign({}, s);
  DROP.forEach((k) => delete row[k]);
  return row;
});
function jsString(s) {
  return JSON.stringify(String(s == null ? "" : s));
}
const lines = cleaned.map((s) => {
  const fields = Object.keys(s)
    .filter((k) => s[k] != null && String(s[k]).trim() !== "")
    .map((k) => `${k}: ${jsString(s[k])}`);
  return `    { ${fields.join(", ")} }`;
});
const seedBlock = `PMLOG.SYSTEMS_SEED = [\n${lines.join(",\n")}\n  ];`;
dataSrc = dataSrc.replace(/PMLOG\.SYSTEMS_SEED = \[[\s\S]*?\];/, seedBlock);
writeFileSync(dataPath, dataSrc);
console.log("data.js systems cleaned", cleaned.length);

const env = loadEnv();
const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false }
});
const BUCKET = "pmlog-spa";
const OBJECT = "projects_v7.json";
const dl = await admin.storage.from(BUCKET).download(OBJECT);
if (dl.error) throw dl.error;
const projects = JSON.parse(await dl.data.text());
projects.forEach((p) => stripObj(p));
const body = Buffer.from(JSON.stringify(projects), "utf8");
const up = await admin.storage.from(BUCKET).upload(OBJECT, body, {
  upsert: true,
  contentType: "application/json"
});
if (up.error) throw up.error;
console.log("cloud projects stripped", projects.length);
console.log("done");
