/**
 * Shared IP login guard helpers (Storage-backed; no DDL required).
 * 5 consecutive failures → block 6 hours.
 */
import { createClient } from "@supabase/supabase-js";

const BUCKET = "pmlog-spa";
const OBJECT = "login_ip_guard.json";
export const MAX_FAILS = 5;
export const BLOCK_HOURS = 6;

export function adminClient(url, service) {
  return createClient(url, service, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}

function isLikelyPublicIp(ip) {
  const s = String(ip || "").replace(/^::ffff:/, "").trim();
  if (!s || s === "unknown" || s === "::1" || s === "127.0.0.1") return false;
  // Private / link-local / CGNAT
  if (/^10\./.test(s)) return false;
  if (/^192\.168\./.test(s)) return false;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(s)) return false;
  if (/^169\.254\./.test(s)) return false;
  if (/^100\.(6[4-9]|[7-9]\d|1[0-2]\d)\./.test(s)) return false;
  // Cloudflare anycast / edge commonly seen when CF-Connecting-IP is missing
  if (/^104\.1[6-9]\./.test(s) || /^104\.2[0-9]\./.test(s) || /^172\.6[4-9]\./.test(s) || /^172\.7[0-1]\./.test(s)) {
    return false;
  }
  return true;
}

export function clientIp(req) {
  const h = req.headers || {};
  const candidates = [
    h["cf-connecting-ip"],
    h["true-client-ip"],
    h["x-real-ip"],
    h["x-vercel-forwarded-for"],
    ...(String(h["x-forwarded-for"] || "").split(",")),
    req.socket?.remoteAddress
  ];
  for (const raw of candidates) {
    const ip = String(raw || "").replace(/^::ffff:/, "").trim();
    if (isLikelyPublicIp(ip)) return ip;
  }
  for (const raw of candidates) {
    const ip = String(raw || "").replace(/^::ffff:/, "").trim();
    if (ip) return ip;
  }
  return "unknown";
}

async function ensureBucket(admin) {
  const listed = await admin.storage.listBuckets();
  if (listed.error) throw listed.error;
  const exists = (listed.data || []).some((b) => b.name === BUCKET);
  if (!exists) {
    const created = await admin.storage.createBucket(BUCKET, {
      public: false,
      fileSizeLimit: 1024 * 1024
    });
    if (created.error && !/already exists/i.test(created.error.message || "")) {
      throw created.error;
    }
  }
}

export async function loadGuardMap(admin) {
  await ensureBucket(admin);
  const dl = await admin.storage.from(BUCKET).download(OBJECT);
  if (dl.error) {
    if (/not found|404/i.test(dl.error.message || "")) return {};
    throw dl.error;
  }
  try {
    const text = await dl.data.text();
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (e) {
    return {};
  }
}

export async function saveGuardMap(admin, map) {
  await ensureBucket(admin);
  const body = Buffer.from(JSON.stringify(map || {}, null, 0), "utf8");
  const up = await admin.storage.from(BUCKET).upload(OBJECT, body, {
    contentType: "application/json",
    upsert: true
  });
  if (up.error) throw up.error;
}

export function isBlocked(entry, now = Date.now()) {
  if (!entry || !entry.blocked_until) return false;
  const until = Date.parse(entry.blocked_until);
  return Number.isFinite(until) && until > now;
}

export function remainingMinutes(entry, now = Date.now()) {
  if (!entry || !entry.blocked_until) return 0;
  const until = Date.parse(entry.blocked_until);
  if (!Number.isFinite(until) || until <= now) return 0;
  return Math.ceil((until - now) / 60000);
}

export function recordFailure(map, ip, now = new Date()) {
  const cur = map[ip] || { fail_count: 0 };
  const fail_count = Number(cur.fail_count || 0) + 1;
  const next = {
    ...cur,
    fail_count,
    last_fail_at: now.toISOString(),
    updated_at: now.toISOString()
  };
  if (fail_count >= MAX_FAILS) {
    next.blocked_until = new Date(now.getTime() + BLOCK_HOURS * 3600 * 1000).toISOString();
  }
  map[ip] = next;
  return next;
}

export function clearGuard(map, ip, now = new Date()) {
  if (!map[ip]) return;
  map[ip] = {
    ...map[ip],
    fail_count: 0,
    blocked_until: null,
    last_login_at: now.toISOString(),
    updated_at: now.toISOString()
  };
}

export function listBlocked(map, now = Date.now()) {
  return Object.keys(map || {})
    .map((ip) => {
      const e = map[ip] || {};
      return {
        ip,
        fail_count: Number(e.fail_count || 0),
        blocked_until: e.blocked_until || null,
        last_fail_at: e.last_fail_at || null,
        last_login_at: e.last_login_at || null,
        active: isBlocked(e, now),
        remaining_minutes: remainingMinutes(e, now)
      };
    })
    .filter((x) => x.active)
    .sort((a, b) => String(b.blocked_until || "").localeCompare(String(a.blocked_until || "")));
}
