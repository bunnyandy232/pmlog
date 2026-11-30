/**
 * Vercel Serverless: list / unblock login IP blocks (admin only).
 * POST { action: "list" | "unblock", ip? } + Authorization Bearer
 */
import { createClient } from "@supabase/supabase-js";
import {
  adminClient,
  loadGuardMap,
  saveGuardMap,
  listBlocked
} from "./_ip-guard.mjs";

const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;

function bad(res, status, error) {
  return res.status(status).json({ ok: false, error });
}

function isAdminUser(profile) {
  return !!profile && profile.active && (profile.role === "admin" || profile.username === "admin001");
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
  if (profileErr || !isAdminUser(profile)) return bad(res, 403, "仅管理员可操作");

  const action = String(req.body?.action || "list");
  let map = {};
  try {
    map = await loadGuardMap(admin);
  } catch (e) {
    console.error("admin-ip-blocks load", e);
    return bad(res, 500, "读取封锁列表失败");
  }

  if (action === "list") {
    return res.status(200).json({ ok: true, blocks: listBlocked(map) });
  }

  if (action === "unblock") {
    const ip = String(req.body?.ip || "").trim();
    if (!ip) return bad(res, 400, "缺少 IP");
    const prev = map[ip] || {};
    map[ip] = {
      fail_count: 0,
      blocked_until: null,
      last_fail_at: prev.last_fail_at || null,
      last_login_at: prev.last_login_at || null,
      updated_at: new Date().toISOString(),
      unblocked_at: new Date().toISOString(),
      unblocked_by: profile.username
    };
    try {
      await saveGuardMap(admin, map);
    } catch (e) {
      console.error("admin-ip-blocks save", e);
      return bad(res, 500, "解除封锁失败");
    }
    return res.status(200).json({ ok: true, blocks: listBlocked(map) });
  }

  return bad(res, 400, "未知操作");
}
