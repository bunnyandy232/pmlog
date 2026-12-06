/**
 * Vercel Serverless: IP-guarded login.
 * POST { login, password } → { ok, access_token, refresh_token, user, profile }
 * On 5 consecutive failures from same IP → block 6 hours.
 */
import { createClient } from "@supabase/supabase-js";
import {
  adminClient,
  clientIp,
  loadGuardMap,
  saveGuardMap,
  isBlocked,
  remainingMinutes,
  recordFailure,
  clearGuard,
  MAX_FAILS,
  BLOCK_HOURS
} from "./_ip-guard.mjs";
import { loadAudit, saveAudit, uid as auditUid, lookupCountry } from "./_audit.mjs";

const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
const EMAIL_DOMAIN = "pmlog.local";

function bad(res, status, error, extra) {
  return res.status(status).json(Object.assign({ ok: false, error }, extra || {}));
}

function emailOf(username) {
  return `${String(username || "").trim().toLowerCase()}@${EMAIL_DOMAIN}`;
}

/** Resolve short login_name (e.g. wr) → technical username (leader_wangrui). */
async function resolveTechnicalUsername(admin, login) {
  const q = String(login || "").trim().toLowerCase();
  if (!q) return q;

  // Prefer direct profiles lookup — service_role may lack EXECUTE on the RPC.
  try {
    const { data, error } = await admin
      .from("profiles")
      .select("username, login_name")
      .eq("active", true)
      .or(`login_name.eq.${q},username.eq.${q}`)
      .limit(8);
    if (!error && Array.isArray(data) && data.length) {
      const byLogin = data.find(
        (r) => String(r.login_name || "").toLowerCase() === q
      );
      const row = byLogin || data[0];
      if (row?.username) return String(row.username).toLowerCase();
    }
  } catch (e) {
    console.error("resolve login via profiles", e);
  }

  try {
    const rpc = await admin.rpc("pmlog_resolve_login", { p_login: q });
    if (!rpc.error && rpc.data) return String(rpc.data).toLowerCase();
  } catch (e) { /* ignore */ }

  return q;
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return bad(res, 405, "仅支持 POST");
  if (!url || !anon || !service) return bad(res, 500, "服务器未配置 Supabase");

  const login = String(req.body?.login || req.body?.username || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  if (!login || !password) return bad(res, 400, "请输入登录名和密码");

  const ip = clientIp(req);
  const admin = adminClient(url, service);

  let map = {};
  try {
    map = await loadGuardMap(admin);
  } catch (e) {
    console.error("login_ip_guard load", e);
    return bad(res, 500, "登录防护暂不可用，请稍后重试");
  }

  const entry = map[ip];
  if (isBlocked(entry)) {
    const mins = remainingMinutes(entry);
    return bad(res, 429, `该 IP 因连续输错密码已被封锁，约 ${mins} 分钟后自动解除（或联系管理员提前解除）`, {
      blocked: true,
      ip,
      remaining_minutes: mins,
      blocked_until: entry.blocked_until
    });
  }

  const technical = await resolveTechnicalUsername(admin, login);

  const authClient = createClient(url, anon, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const signed = await authClient.auth.signInWithPassword({
    email: emailOf(technical),
    password
  });

  if (signed.error || !signed.data?.session || !signed.data?.user) {
    const next = recordFailure(map, ip);
    try {
      await saveGuardMap(admin, map);
    } catch (e) {
      console.error("login_ip_guard save", e);
    }
    if (isBlocked(next)) {
      return bad(res, 429, `连续 ${MAX_FAILS} 次密码错误，该 IP 已封锁 ${BLOCK_HOURS} 小时`, {
        blocked: true,
        ip,
        remaining_minutes: remainingMinutes(next),
        blocked_until: next.blocked_until,
        fail_count: next.fail_count
      });
    }
    return bad(res, 401, "登录名或密码错误", {
      fail_count: next.fail_count,
      remain_attempts: Math.max(0, MAX_FAILS - next.fail_count)
    });
  }

  const uid = signed.data.user.id;
  const { data: profile, error: profileErr } = await admin
    .from("profiles")
    .select("*")
    .eq("id", uid)
    .maybeSingle();
  if (profileErr || !profile || profile.active === false) {
    try {
      await authClient.auth.signOut();
    } catch (e) { /* ignore */ }
    const next = recordFailure(map, ip);
    try {
      await saveGuardMap(admin, map);
    } catch (e) {
      console.error("login_ip_guard save", e);
    }
    return bad(res, 403, "账号未激活或未建档，请联系管理员", {
      fail_count: next.fail_count
    });
  }

  clearGuard(map, ip);
  try {
    await saveGuardMap(admin, map);
  } catch (e) {
    console.error("login_ip_guard clear", e);
  }

  const session = signed.data.session;
  const sessionId = auditUid("lg");
  let country = "未知";
  try {
    country = await lookupCountry(ip);
  } catch (e) {
    country = "未知";
  }
  try {
    const audit = await loadAudit(admin);
    audit.login.push({
      id: sessionId,
      userId: profile.id,
      username: profile.username,
      loginName: profile.login_name,
      name: profile.display_name || profile.username,
      loginAt: new Date().toISOString(),
      logoutAt: "",
      ip,
      country
    });
    await saveAudit(admin, audit);
  } catch (e) {
    console.error("audit login save", e);
  }

  return res.status(200).json({
    ok: true,
    session_id: sessionId,
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_at: session.expires_at,
    user: { id: uid, email: signed.data.user.email },
    profile: {
      id: profile.id,
      username: profile.username,
      login_name: profile.login_name,
      display_name: profile.display_name,
      line: profile.line,
      role: profile.role,
      must_change_password: !!profile.must_change_password,
      active: profile.active !== false
    }
  });
}
