/**
 * Vercel Serverless: admin user management (service_role stays server-side).
 * POST JSON: { action, ... } with Authorization: Bearer <user access_token>
 *
 * admin001 = 特殊超级管理员：可管理 admin / leader / employee
 * 其他 role=admin 的普通管理员：仅可管理 leader / employee，不可动 admin001 及其他管理员
 */
import { createClient } from "@supabase/supabase-js";
import { allocateLoginName } from "./_login-name.mjs";

const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;

function emailOf(username) {
  return `${String(username).trim().toLowerCase()}@pmlog.local`;
}

function bad(res, status, error) {
  return res.status(status).json({ ok: false, error });
}

function validateUsername(username, role) {
  const u = String(username || "").trim().toLowerCase();
  if (!u || u.length < 3) return "用户名至少 3 位";
  if (!/^[a-z0-9_]+$/.test(u)) return "用户名仅允许小写字母、数字、下划线";
  if (role === "admin") {
    if (u !== "admin001" && !u.startsWith("admin_")) {
      return "管理员用户名须为 admin001 或 admin_ 前缀";
    }
  } else if (role === "leader") {
    if (!u.startsWith("leader_")) return "领导用户名须以 leader_ 开头";
  } else if (role === "employee") {
    if (!u.startsWith("employee_")) return "员工用户名须以 employee_ 开头";
  } else {
    return "角色无效";
  }
  return null;
}

function isSuperAdmin(profile) {
  return !!profile && profile.active && profile.username === "admin001";
}

function isAdminUser(profile) {
  return !!profile && profile.active && (profile.role === "admin" || profile.username === "admin001");
}

function isAdminAccount(row) {
  return !!row && (row.username === "admin001" || row.role === "admin");
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return bad(res, 405, "仅支持 POST");

  if (!url || !anon || !service) {
    return bad(res, 500, "服务器未配置 Supabase 密钥");
  }

  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return bad(res, 401, "未登录");

  const userClient = createClient(url, anon, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
  // 必须显式传入 jwt：persistSession=false 时无参 getUser() 会误报「登录已失效」
  const me = await userClient.auth.getUser(token);
  if (me.error || !me.data.user) return bad(res, 401, "登录已失效");

  const admin = createClient(url, service, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  const { data: profile, error: profileErr } = await admin
    .from("profiles")
    .select("*")
    .eq("id", me.data.user.id)
    .maybeSingle();
  if (profileErr) return bad(res, 500, profileErr.message);
  if (!isAdminUser(profile)) {
    return bad(res, 403, "仅系统管理员可操作");
  }

  const superAdmin = isSuperAdmin(profile);
  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  const action = body.action;

  function denyNonSuperOnAdminTarget(target) {
    if (!isAdminAccount(target)) return null;
    if (superAdmin) return null;
    return "普通管理员无权操作管理员账号（含 admin001）";
  }

  try {
    if (action === "list") {
      const { data, error } = await admin
        .from("profiles")
        .select("id, username, login_name, display_name, line, role, active, must_change_password, created_at")
        .order("username");
      if (error) return bad(res, 500, error.message);
      return res.status(200).json({ ok: true, users: data || [], superAdmin });
    }

    if (action === "create") {
      let role = body.role;
      const username = String(body.username || "").trim().toLowerCase();
      const displayName = String(body.displayName || "").trim();
      const line = String(body.line || "").trim();
      const password = String(body.password || "");
      let loginName = String(body.loginName || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");

      if (role === "admin" && !superAdmin) {
        return bad(res, 403, "仅特殊管理员 admin001 可新增管理员");
      }
      if (username === "admin001") {
        return bad(res, 400, "不可创建特殊管理员账号 admin001");
      }

      const v = validateUsername(username, role);
      if (v) return bad(res, 400, v);
      if (!displayName) return bad(res, 400, "请填写姓名");
      if (!password || password.length < 6) return bad(res, 400, "初始密码至少 6 位");

      const { data: existingLogins } = await admin.from("profiles").select("login_name");
      const taken = new Set(
        (existingLogins || []).map((r) => String(r.login_name || "").toLowerCase()).filter(Boolean)
      );
      try {
        loginName = allocateLoginName(displayName, taken, {
          prefer: loginName,
          username
        });
      } catch (e) {
        return bad(res, 400, e.message || "登录名分配失败");
      }

      const created = await admin.auth.admin.createUser({
        email: emailOf(username),
        password,
        email_confirm: true,
        user_metadata: { username, display_name: displayName, login_name: loginName }
      });
      if (created.error) return bad(res, 400, created.error.message);
      const id = created.data.user.id;
      const { error } = await admin.from("profiles").upsert({
        id,
        username,
        login_name: loginName,
        display_name: displayName,
        line,
        role,
        must_change_password: true,
        active: true
      });
      if (error) return bad(res, 500, error.message);
      return res.status(200).json({ ok: true, id, loginName });
    }

    if (action === "update") {
      const id = body.id;
      if (!id) return bad(res, 400, "缺少用户 id");
      let role = body.role;
      let username = String(body.username || "").trim().toLowerCase();
      const displayName = String(body.displayName || "").trim();
      const line = String(body.line || "").trim();
      let loginName = String(body.loginName || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");

      const { data: old, error: oldErr } = await admin.from("profiles").select("*").eq("id", id).maybeSingle();
      if (oldErr) return bad(res, 500, oldErr.message);
      if (!old) return bad(res, 404, "用户不存在");

      const denied = denyNonSuperOnAdminTarget(old);
      if (denied) return bad(res, 403, denied);

      if (old.username === "admin001") {
        if (!superAdmin) return bad(res, 403, "无权修改 admin001");
        username = "admin001";
        role = "admin";
        loginName = "admin001";
      } else if (role === "admin" && !superAdmin) {
        return bad(res, 403, "仅特殊管理员 admin001 可将用户设为管理员");
      } else if (old.role === "admin" && role !== "admin" && !superAdmin) {
        return bad(res, 403, "普通管理员不可变更管理员角色");
      }

      if (username === "admin001" && old.username !== "admin001") {
        return bad(res, 400, "不可将账号改为 admin001");
      }

      const v = validateUsername(username, role);
      if (v) return bad(res, 400, v);
      if (!displayName) return bad(res, 400, "请填写姓名");

      if (old.username !== "admin001") {
        const { data: existingLogins } = await admin.from("profiles").select("id, login_name");
        const taken = new Set(
          (existingLogins || [])
            .filter((r) => r.id !== id)
            .map((r) => String(r.login_name || "").toLowerCase())
            .filter(Boolean)
        );
        try {
          loginName = allocateLoginName(displayName, taken, {
            prefer: loginName || old.login_name,
            username
          });
        } catch (e) {
          return bad(res, 400, e.message || "登录名分配失败");
        }
      }

      let { error } = await admin.from("profiles").update({
        username,
        login_name: loginName,
        display_name: displayName,
        line,
        role
      }).eq("id", id);
      if (error && role === "admin" && /profiles_role_check|check constraint/i.test(error.message || "")) {
        ({ error } = await admin.from("profiles").update({
          username,
          login_name: loginName,
          display_name: displayName,
          line,
          role: old.role
        }).eq("id", id));
        if (!error) {
          return bad(res, 500, "数据库尚未支持 admin 角色，请先执行迁移 SQL");
        }
      }
      if (error) return bad(res, 500, error.message);

      if (username !== old.username) {
        await admin.auth.admin.updateUserById(id, {
          email: emailOf(username),
          user_metadata: { username, display_name: displayName }
        });
      } else {
        await admin.auth.admin.updateUserById(id, {
          user_metadata: { username, display_name: displayName }
        });
      }
      return res.status(200).json({ ok: true });
    }

    if (action === "setActive") {
      const id = body.id;
      const active = !!body.active;
      if (!id) return bad(res, 400, "缺少用户 id");
      const { data: old } = await admin.from("profiles").select("username, role").eq("id", id).maybeSingle();
      if (!old) return bad(res, 404, "用户不存在");
      const denied = denyNonSuperOnAdminTarget(old);
      if (denied) return bad(res, 403, denied);
      if (old.username === "admin001" && !active) {
        return bad(res, 400, "不可停用特殊管理员 admin001");
      }
      const { error } = await admin.from("profiles").update({ active }).eq("id", id);
      if (error) return bad(res, 500, error.message);
      try {
        if (!active) {
          await admin.auth.admin.updateUserById(id, { ban_duration: "876000h" });
        } else {
          await admin.auth.admin.updateUserById(id, { ban_duration: "none" });
        }
      } catch (e) { /* ban_duration optional */ }
      return res.status(200).json({ ok: true });
    }

    if (action === "resetPassword") {
      const id = body.id;
      const password = String(body.password || "");
      if (!id) return bad(res, 400, "缺少用户 id");
      if (!password || password.length < 6) return bad(res, 400, "临时密码至少 6 位");
      const { data: old } = await admin.from("profiles").select("username, role").eq("id", id).maybeSingle();
      if (!old) return bad(res, 404, "用户不存在");
      const denied = denyNonSuperOnAdminTarget(old);
      if (denied) return bad(res, 403, denied);
      // Keep Auth email aligned with technical username so login_name → email resolves.
      const upd = await admin.auth.admin.updateUserById(id, {
        password,
        email: emailOf(old.username),
        email_confirm: true,
        ban_duration: "none"
      });
      if (upd.error) return bad(res, 400, upd.error.message);
      const { error } = await admin.from("profiles").update({ must_change_password: true }).eq("id", id);
      if (error) return bad(res, 500, error.message);
      return res.status(200).json({ ok: true });
    }

    if (action === "delete") {
      const id = body.id;
      if (!id) return bad(res, 400, "缺少用户 id");
      const { data: old } = await admin.from("profiles").select("username, role").eq("id", id).maybeSingle();
      if (!old) return bad(res, 404, "用户不存在");
      if (old.username === "admin001") return bad(res, 400, "不可删除特殊管理员 admin001");
      const denied = denyNonSuperOnAdminTarget(old);
      if (denied) return bad(res, 403, denied);
      if (id === me.data.user.id) return bad(res, 400, "不可删除当前登录账号");
      const del = await admin.auth.admin.deleteUser(id);
      if (del.error) return bad(res, 400, del.error.message);
      return res.status(200).json({ ok: true });
    }

    return bad(res, 400, "未知操作");
  } catch (err) {
    return bad(res, 500, err.message || String(err));
  }
}
