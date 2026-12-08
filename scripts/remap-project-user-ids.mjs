/**
 * Remap local seed user ids (u_*) in spa projects to cloud profile UUIDs.
 * Usage: node scripts/remap-project-user-ids.mjs
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync, existsSync, writeFileSync } from "fs";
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
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
        v = v.slice(1, -1);
      }
      if (!env[m[1]]) env[m[1]] = v;
    });
  }
  return env;
}

function loadLocalPeople() {
  const src = readFileSync(resolve(root, "local/data.js"), "utf8");
  const people = [];
  const re = /\{\s*id:\s*"([^"]+)"[\s\S]*?username:\s*"([^"]+)"[\s\S]*?\bname:\s*"([^"]+)"/g;
  let m;
  while ((m = re.exec(src))) {
    people.push({ id: m[1], username: m[2], name: m[3] });
  }
  return people;
}

const env = loadEnv();
const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false }
});

const localPeople = loadLocalPeople();
const { data: profiles, error } = await admin.from("profiles").select("id,username,display_name,login_name");
if (error) throw error;

const byUsername = {};
const byName = {};
(profiles || []).forEach((p) => {
  if (p.username) byUsername[p.username] = p.id;
  if (p.display_name) byName[p.display_name] = p.id;
});

const localToCloud = {};
localPeople.forEach((lp) => {
  const cloudId = byUsername[lp.username] || byName[lp.name];
  if (cloudId) localToCloud[lp.id] = cloudId;
});
console.log("mapped local ids", Object.keys(localToCloud).length, "/", localPeople.length);

function mapId(id) {
  if (!id) return id;
  return localToCloud[id] || byName[id] || id;
}
function mapIds(arr) {
  return (arr || []).map(mapId).filter(Boolean);
}

const BUCKET = "pmlog-spa";
const OBJECT = "projects_v7.json";
const dl = await admin.storage.from(BUCKET).download(OBJECT);
if (dl.error) throw dl.error;
const text = await dl.data.text();
const projects = JSON.parse(text);
let changed = 0;
projects.forEach((p) => {
  const before = JSON.stringify([p.leadIds, p.collabIds, p.createdBy]);
  p.leadIds = mapIds(p.leadIds);
  p.collabIds = mapIds(p.collabIds);
  p.createdBy = mapId(p.createdBy);
  (p.tasks || []).forEach((t) => {
    t.leadIds = mapIds(t.leadIds);
    t.collabIds = mapIds(t.collabIds);
    t.createdBy = mapId(t.createdBy);
  });
  (p.progress || []).forEach((g) => {
    g.createdBy = mapId(g.createdBy);
  });
  const after = JSON.stringify([p.leadIds, p.collabIds, p.createdBy]);
  if (before !== after) changed += 1;
});

const body = Buffer.from(JSON.stringify(projects), "utf8");
const up = await admin.storage.from(BUCKET).upload(OBJECT, body, {
  upsert: true,
  contentType: "application/json"
});
if (up.error) throw up.error;

writeFileSync(resolve(root, "scripts/generated/projects-remapped.json"), JSON.stringify(projects, null, 2));
console.log("projects", projects.length, "changed", changed);
console.log("sample", projects[0] && { name: projects[0].name, leadIds: projects[0].leadIds });
console.log("done");
