/**
 * POST { action: list | appendOp | logout, ... } + Bearer
 * list: super admin admin001 only
 */
import { createClient } from "@supabase/supabase-js";
import { adminClient, loadAudit, saveAudit, uid } from "./_audit.mjs";
import { clientIp } from "./_ip-guard.mjs";

const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;

function bad(res, status, error) {
  return res.status(status).json({ ok: false, error });
}

function isSuperAdmin(profile) {
  return !!profile && profile.active !== false && String(profile.username || "") === "admin001";
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return bad(res, 405, "仅支持 POST");
  if (!url || !anon || !service) return bad(res, 500, "服务器未配置 Supabase");

  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return bad(res, 401, "未登录");

  const userClient = createClient(url, anon, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const me = await userClient.auth.getUser(token);
  if (me.error || !me.data?.user) return bad(res, 401, "登录已失效");

  const admin = adminClient(url, service);
  const { data: profile, error: profileErr } = await admin
    .from("profiles")
    .select("*")
    .eq("id", me.data.user.id)
    .maybeSingle();
  if (profileErr || !profile || profile.active === false) return bad(res, 403, "无权限");

  const action = String(req.body?.action || "list");
  let store;
  try {
    store = await loadAudit(admin);
  } catch (e) {
    console.error("audit load", e);
    return bad(res, 500, "读取日志失败");
  }

  if (action === "list") {
    if (!isSuperAdmin(profile)) return bad(res, 403, "仅特殊管理员可查看日志");
    const login = (store.login || []).slice().reverse();
    const ops = (store.ops || []).slice().reverse();
    return res.status(200).json({ ok: true, login, ops });
  }

  if (action === "appendOp") {
    const text = String(req.body?.text || "").trim();
    if (!text) return bad(res, 400, "缺少操作内容");
    store.ops.push({
      id: uid("op"),
      at: new Date().toISOString(),
      userId: profile.id,
      username: profile.username,
      loginName: profile.login_name,
      name: profile.display_name || profile.username,
      text
    });
    try {
      await saveAudit(admin, store);
    } catch (e) {
      console.error("audit save op", e);
      return bad(res, 500, "写入操作日志失败");
    }
    return res.status(200).json({ ok: true });
  }

  if (action === "logout") {
    const sid = String(req.body?.sessionId || "").trim();
    const now = new Date().toISOString();
    let hit = false;
    if (sid) {
      store.login.forEach((row) => {
        if (row && row.id === sid && !row.logoutAt) {
          row.logoutAt = now;
          hit = true;
        }
      });
    }
    if (!hit) {
      for (let i = store.login.length - 1; i >= 0; i--) {
        const row = store.login[i];
        if (row && row.userId === profile.id && !row.logoutAt) {
          row.logoutAt = now;
          hit = true;
          break;
        }
      }
    }
    if (!hit) {
      store.login.push({
        id: sid || uid("lg"),
        userId: profile.id,
        username: profile.username,
        loginName: profile.login_name,
        name: profile.display_name || profile.username,
        loginAt: now,
        logoutAt: now,
        ip: clientIp(req),
        country: "未知"
      });
    }
    try {
      await saveAudit(admin, store);
    } catch (e) {
      console.error("audit save logout", e);
    }
    return res.status(200).json({ ok: true });
  }

  return bad(res, 400, "未知操作");
}
