/**
 * Storage-backed audit logs (login sessions + operation text).
 * No DDL required; same pmlog-spa bucket as IP guard.
 */
import { createClient } from "@supabase/supabase-js";

const BUCKET = "pmlog-spa";
const OBJECT = "audit_logs.json";
const MAX_LOGIN = 2000;
const MAX_OPS = 4000;

export function adminClient(url, service) {
  return createClient(url, service, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}

async function ensureBucket(admin) {
  const listed = await admin.storage.listBuckets();
  if (listed.error) throw listed.error;
  const exists = (listed.data || []).some((b) => b.name === BUCKET);
  if (!exists) {
    const created = await admin.storage.createBucket(BUCKET, {
      public: false,
      fileSizeLimit: 4 * 1024 * 1024
    });
    if (created.error && !/already exists/i.test(created.error.message || "")) {
      throw created.error;
    }
  }
}

function emptyStore() {
  return { login: [], ops: [] };
}

export async function loadAudit(admin) {
  await ensureBucket(admin);
  const dl = await admin.storage.from(BUCKET).download(OBJECT);
  if (dl.error) {
    if (/not found|404/i.test(dl.error.message || "")) return emptyStore();
    throw dl.error;
  }
  try {
    const parsed = JSON.parse(await dl.data.text());
    return {
      login: Array.isArray(parsed && parsed.login) ? parsed.login : [],
      ops: Array.isArray(parsed && parsed.ops) ? parsed.ops : []
    };
  } catch (e) {
    return emptyStore();
  }
}

export async function saveAudit(admin, store) {
  await ensureBucket(admin);
  const body = Buffer.from(JSON.stringify({
    login: (store.login || []).slice(-MAX_LOGIN),
    ops: (store.ops || []).slice(-MAX_OPS)
  }), "utf8");
  const up = await admin.storage.from(BUCKET).upload(OBJECT, body, {
    contentType: "application/json",
    upsert: true
  });
  if (up.error) throw up.error;
}

export function uid(prefix) {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export async function lookupCountry(ip) {
  const s = String(ip || "").replace(/^::ffff:/, "").trim();
  if (!s || s === "unknown" || s === "::1" || s === "127.0.0.1") return "内网/未知";
  if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.|169\.254\.)/.test(s)) return "内网/未知";
  const ctrl = typeof AbortSignal !== "undefined" && AbortSignal.timeout
    ? AbortSignal.timeout(2500)
    : undefined;
  try {
    const res = await fetch(`https://ipapi.co/${encodeURIComponent(s)}/json/`, { signal: ctrl });
    if (res.ok) {
      const j = await res.json();
      const name = String(j.country_name || j.country || "").trim();
      if (name && name !== "undefined") return name;
    }
  } catch (e) { /* try next */ }
  try {
    const res2 = await fetch(`http://ip-api.com/json/${encodeURIComponent(s)}?fields=status,country`, { signal: ctrl });
    if (res2.ok) {
      const j2 = await res2.json();
      if (j2 && j2.status === "success" && j2.country) return String(j2.country);
    }
  } catch (e2) { /* ignore */ }
  return "未知";
}
