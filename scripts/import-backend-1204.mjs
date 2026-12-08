/**
 * Import 后台导入.xlsx + 参考1归口清单:
 * - rebuild SYSTEMS_SEED (full meta from 后台导入; name/short/dept from 参考1 for gaps)
 * - expand SYS_DEPTS with departments appearing in sources
 * - push projects into spa cloud bundle (storage projects_v7.json)
 *
 * Usage: node scripts/import-backend-1204.mjs
 */
import ExcelJS from "exceljs";
import XLSX from "xlsx";
import { createClient } from "@supabase/supabase-js";
import { readFileSync, writeFileSync, existsSync, copyFileSync, mkdirSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import { createHash } from "crypto";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");
const SRC_DIR = "d:/1工作/信息科技部/pmlog/1204";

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

function cellText(v) {
  if (v == null || v === "") return "";
  if (typeof v === "number" && isFinite(v)) return String(v);
  if (v instanceof Date && !isNaN(v.getTime())) {
    return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, "0")}-${String(v.getDate()).padStart(2, "0")}`;
  }
  if (typeof v === "object") {
    if (v.text != null) return String(v.text).trim();
    if (v.result != null) return cellText(v.result);
    if (v.richText) return v.richText.map((x) => x.text || "").join("").trim();
  }
  return String(v).trim();
}

function excelSerialToYmd(n) {
  // Excel 1900 date system
  const epoch = Date.UTC(1899, 11, 30);
  const d = new Date(epoch + Number(n) * 86400000);
  if (isNaN(d.getTime())) return "";
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

function normDate(raw) {
  if (typeof raw === "number" && isFinite(raw)) return excelSerialToYmd(raw);
  const s0 = cellText(raw);
  if (/^\d{4,5}$/.test(s0)) return excelSerialToYmd(Number(s0));
  const s = s0.replace(/[./]/g, "-");
  if (!s) return "";
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = s.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  // year-only
  if (/^\d{4}$/.test(s)) return s;
  return s;
}

function normSizeGb(raw) {
  const s = cellText(raw);
  if (!s) return "";
  const m = s.match(/^([\d.]+)\s*[Gg][Bb]?$/);
  if (m) return m[1];
  return s;
}

function stableId(prefix, key) {
  const h = createHash("sha1").update(String(key)).digest("hex").slice(0, 12);
  return `${prefix}_${h}`;
}

function findSrc(namePart) {
  const files = readdirSync(SRC_DIR);
  const hit = files.find((f) => f.includes(namePart) && f.endsWith(".xlsx") && !f.startsWith("~$"));
  if (!hit) throw new Error("missing file matching " + namePart);
  return resolve(SRC_DIR, hit);
}

async function readBackendRows() {
  const file = findSrc("后台导入");
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  const sh = wb.worksheets[0];
  const headers = [];
  sh.getRow(2).eachCell({ includeEmpty: true }, (c, n) => {
    headers[n] = cellText(c.value);
  });
  const rows = [];
  for (let r = 3; r <= sh.rowCount; r++) {
    const o = {};
    let empty = true;
    sh.getRow(r).eachCell({ includeEmpty: true }, (c, n) => {
      const key = headers[n];
      if (!key) return;
      const v = cellText(c.value);
      if (v) {
        empty = false;
        o[key] = v;
      }
    });
    if (!empty) rows.push(o);
  }
  return rows;
}

function readRefSystems() {
  const file = findSrc("参考1");
  const tmp = resolve(root, "tmp-ref1.xlsx");
  copyFileSync(file, tmp);
  const wb = XLSX.readFile(tmp, { cellDates: true, type: "file" });
  const matrix = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], {
    header: 1,
    defval: "",
    raw: false
  });
  return matrix.slice(2)
    .map((r) => ({
      name: cellText(r[0]),
      short: cellText(r[1]),
      sysDept: cellText(r[2]).replace(/\r\n/g, "\n")
    }))
    .filter((x) => {
      if (!x.name) return false;
      if (/^备注/.test(x.name)) return false;
      if (/^说明/.test(x.name)) return false;
      return true;
    });
}

function systemFromBackendRow(o) {
  const name = cellText(o["系统名称"]);
  if (!name) return null;
  return {
    name,
    short: cellText(o["系统简称"]) || name,
    sysDept: cellText(o["系统管理部门"]),
    deptContact: cellText(o["管理部门对接人"]),
    sysFuncDesc: cellText(o["系统功能描述"]),
    sysGoLive: normDate(o["系统上线日期"]),
    authorizedUsers: cellText(o["授权用户数"]),
    annualOpsCost: cellText(o["年运维费用"]),
    sysImportance: cellText(o["系统重要性"]),
    buildMode: cellText(o["建设方式"]),
    projectManager: cellText(o["项目经理"]),
    opsOwner: cellText(o["运维人员"]),
    sysStatus: cellText(o["系统状态"]),
    systemNature: cellText(o["系统性质"]),
    vendor: cellText(o["系统供应商"]),
    opsOrgName: cellText(o["运维单位"]),
    dataSizeGb: normSizeGb(o["数据存储量大小（GB）"]),
    dbBrand: cellText(o["数据库品牌"])
  };
}

function mergeSystem(prefer, fallback) {
  const out = Object.assign({}, fallback || {}, prefer || {});
  Object.keys(out).forEach((k) => {
    if (out[k] == null || out[k] === "") {
      if (fallback && fallback[k]) out[k] = fallback[k];
    }
  });
  return out;
}

function loadPeople() {
  const dataJs = readFileSync(resolve(root, "local/data.js"), "utf8");
  const people = [];
  // 避免匹配到 username: 中的 name:
  const re = /\{\s*id:\s*"([^"]+)"[\s\S]*?username:\s*"([^"]+)"[\s\S]*?\bname:\s*"([^"]+)"/g;
  let m;
  while ((m = re.exec(dataJs))) {
    people.push({ id: m[1], username: m[2], name: m[3] });
  }
  const byName = {};
  people.forEach((p) => { byName[p.name] = p.id; });
  return { people, byName };
}

async function preferCloudPeopleIds(byName) {
  const env = loadEnv();
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) return byName;
  const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
  const { data, error } = await admin.from("profiles").select("id,username,display_name");
  if (error) {
    console.warn("profiles load failed, keep local ids", error.message);
    return byName;
  }
  const next = Object.assign({}, byName);
  (data || []).forEach((p) => {
    if (p.display_name && p.id) next[p.display_name] = p.id;
  });
  return next;
}

function splitPeople(text) {
  return cellText(text)
    .split(/[、,，;；/｜|]+/)
    .map((x) => x.trim())
    .filter(Boolean);
}

function resolveIds(text, byName, unknown) {
  const ids = [];
  splitPeople(text).forEach((name) => {
    const id = byName[name];
    if (id) {
      if (ids.indexOf(id) < 0) ids.push(id);
    } else if (name) {
      unknown.push(name);
    }
  });
  return ids;
}

function jsString(s) {
  return JSON.stringify(String(s == null ? "" : s));
}

function writeSystemsSeed(systems, depts) {
  const dataPath = resolve(root, "local/data.js");
  let src = readFileSync(dataPath, "utf8");

  const deptBlock = `  /** 系统管理部门（含后台导入/归口清单补充） */\n  PMLOG.REQ_DEPTS = [\n${
    depts.map((d) => `    ${jsString(d)}`).join(",\n")
  }\n  ];\n  PMLOG.SYS_DEPTS = PMLOG.REQ_DEPTS;`;

  src = src.replace(
    /  \/\*\* 系统管理部门[\s\S]*?PMLOG\.SYS_DEPTS = PMLOG\.REQ_DEPTS;/,
    deptBlock
  );

  const sysLines = systems.map((s) => {
    const fields = [
      ["name", s.name],
      ["short", s.short],
      ["sysDept", s.sysDept],
      ["deptContact", s.deptContact],
      ["sysFuncDesc", s.sysFuncDesc],
      ["sysGoLive", s.sysGoLive],
      ["authorizedUsers", s.authorizedUsers],
      ["annualOpsCost", s.annualOpsCost],
      ["sysImportance", s.sysImportance],
      ["buildMode", s.buildMode],
      ["projectManager", s.projectManager],
      ["opsOwner", s.opsOwner],
      ["sysStatus", s.sysStatus],
      ["systemNature", s.systemNature],
      ["vendor", s.vendor],
      ["opsOrgName", s.opsOrgName],
      ["dataSizeGb", s.dataSizeGb],
      ["dbBrand", s.dbBrand]
    ].filter(([, v]) => v != null && String(v).trim() !== "");
    return `    { ${fields.map(([k, v]) => `${k}: ${jsString(v)}`).join(", ")} }`;
  });

  const seedBlock = `  /** 系统名称预设（后台导入全量字段 + 参考1归口清单补缺） */\n  PMLOG.SYSTEMS_SEED = [\n${sysLines.join(",\n")}\n  ];`;

  if (/PMLOG\.SYSTEMS_SEED = \[[\s\S]*?\];/.test(src)) {
    src = src.replace(/  \/\*\* 系统名称预设[\s\S]*?PMLOG\.SYSTEMS_SEED = \[[\s\S]*?\];/, seedBlock);
  } else {
    throw new Error("SYSTEMS_SEED block not found");
  }

  writeFileSync(dataPath, src);
  console.log("wrote SYSTEMS_SEED", systems.length, "depts", depts.length);
}

function buildProjects(rows, byName) {
  const unknown = [];
  const projects = [];
  const seen = new Set();
  const wr = byName["王蕊"] || "";
  rows.forEach((o, idx) => {
    const name = cellText(o["项目名称"]);
    const category = cellText(o["项目类别"]);
    const systemName = cellText(o["系统名称"]);
    if (!name) return;
    const key = [category, systemName, cellText(o["系统简称"]), name].join("||");
    if (seen.has(key)) return;
    seen.add(key);
    const leadIds = resolveIds(o["项目牵头人"], byName, unknown);
    const collabIds = resolveIds(o["项目协同人"], byName, unknown);
    const sys = systemFromBackendRow(o) || {};
    const id = stableId("p", key);
    projects.push({
      id,
      seq: projects.length + 1,
      category,
      name,
      systemName: sys.name || systemName,
      systemShort: sys.short || cellText(o["系统简称"]),
      leadIds,
      collabIds,
      planStart: normDate(o["项目计划开始时间"]),
      planEnd: normDate(o["项目计划完成时间"]),
      start: normDate(o["项目计划开始时间"]),
      end: normDate(o["项目计划完成时间"]),
      actualStart: normDate(o["项目实际开始时间"]),
      actualEnd: normDate(o["项目实际完成时间"]),
      projectDesc: cellText(o["项目描述"]),
      projectRisk: cellText(o["项目风险"]),
      createdAt: normDate(o["创建时间"]) || new Date().toISOString().slice(0, 10),
      createdBy: resolveIds(o["创建人"], byName, [])[0] || wr || leadIds[0] || "",
      sysDept: sys.sysDept || "",
      reqDept: sys.sysDept || "",
      deptContact: sys.deptContact || "",
      reqContact: sys.deptContact || "",
      sysFuncDesc: sys.sysFuncDesc || "",
      funcDesc: sys.sysFuncDesc || "",
      sysGoLive: sys.sysGoLive || "",
      authorizedUsers: sys.authorizedUsers || "",
      annualOpsCost: sys.annualOpsCost || "",
      sysImportance: sys.sysImportance || "",
      buildMode: sys.buildMode || "",
      projectManager: sys.projectManager || "",
      opsOwner: sys.opsOwner || "",
      sysStatus: sys.sysStatus || "",
      systemNature: sys.systemNature || "",
      vendor: sys.vendor || "",
      opsOrgName: sys.opsOrgName || "",
      dataSizeGb: sys.dataSizeGb || "",
      dbBrand: sys.dbBrand || "",
      tasks: [],
      progress: [],
      inbox: {},
      updatedAt: Date.now() + idx
    });
  });
  return { projects, unknown: [...new Set(unknown)] };
}

async function pushProjects(projects) {
  const env = loadEnv();
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Missing SUPABASE credentials");
  }
  const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
  const BUNDLE_ID = "projects_v7";
  const BUCKET = "pmlog-spa";
  const OBJECT = "projects_v7.json";

  const up = await admin.from("spa_bundles").upsert({
    id: BUNDLE_ID,
    payload: projects,
    updated_at: new Date().toISOString()
  });
  if (up.error) console.warn("spa_bundles upsert", up.error.message);
  else console.log("spa_bundles upserted", projects.length);

  const body = Buffer.from(JSON.stringify(projects), "utf8");
  const st = await admin.storage.from(BUCKET).upload(OBJECT, body, {
    upsert: true,
    contentType: "application/json"
  });
  if (st.error) throw new Error("storage upload failed: " + st.error.message);
  console.log("storage uploaded", OBJECT, projects.length);
}

import { readdirSync } from "fs";

const backendRows = await readBackendRows();
const refSystems = readRefSystems();
const loaded = loadPeople();
const byName = await preferCloudPeopleIds(loaded.byName);

const systemMap = new Map();
backendRows.forEach((o) => {
  const sys = systemFromBackendRow(o);
  if (!sys) return;
  const prev = systemMap.get(sys.name);
  systemMap.set(sys.name, mergeSystem(sys, prev));
});
let addedFromRef = 0;
refSystems.forEach((r) => {
  if (systemMap.has(r.name)) {
    const prev = systemMap.get(r.name);
    if (!prev.sysDept && r.sysDept) prev.sysDept = r.sysDept;
    if (!prev.short && r.short) prev.short = r.short;
    return;
  }
  systemMap.set(r.name, {
    name: r.name,
    short: r.short || r.name,
    sysDept: r.sysDept || ""
  });
  addedFromRef += 1;
});

const systems = [...systemMap.values()].sort((a, b) => a.name.localeCompare(b.name, "zh"));

const baseDepts = [
  "财务部", "合规法务部", "风险管理部", "信息技术部", "运营管理部", "清算部",
  "质量控制部", "审计部", "党建工作部", "纪委办公室（党委巡察办）", "工会",
  "财富业务条线", "投行业务条线", "投资交易业务条线", "研究业务条线", "北京资产管理分公司"
];
const deptSet = new Set(baseDepts);
systems.forEach((s) => {
  const d = cellText(s.sysDept);
  if (!d) return;
  // 多行归口说明整段保留为一个选项
  deptSet.add(d.includes("\n") ? d.split("\n")[0].replace(/：$/, "").replace(/:$/, "").trim() || d : d);
  if (!d.includes("\n")) deptSet.add(d);
});
// also add clean single-line depts from ref
refSystems.forEach((r) => {
  const d = cellText(r.sysDept);
  if (!d) return;
  if (d.includes("\n")) {
    d.split(/[\n,，;；]/).map((x) => x.trim()).filter(Boolean).forEach((part) => {
      const cleaned = part.replace(/^[^：:]*[：:]/, "").trim() || part;
      // keep original department heads like 人力资源部
      if (/部|分公司|办公室/.test(part.split(/[：:]/)[0])) {
        deptSet.add(part.split(/[：:]/)[0].trim());
      }
    });
  } else {
    deptSet.add(d);
  }
});
const depts = [...deptSet].filter(Boolean).sort((a, b) => a.localeCompare(b, "zh"));

writeSystemsSeed(systems, depts);

const outDir = resolve(root, "scripts/generated");
mkdirSync(outDir, { recursive: true });
writeFileSync(resolve(outDir, "systems-seed.json"), JSON.stringify(systems, null, 2), "utf8");

const { projects, unknown } = buildProjects(backendRows, byName);
writeFileSync(resolve(outDir, "projects-import.json"), JSON.stringify(projects, null, 2), "utf8");
console.log("projects", projects.length, "systems from backend", systems.length - addedFromRef, "added from ref", addedFromRef);
if (unknown.length) console.warn("unknown people", unknown);

await pushProjects(projects);
console.log("done");
