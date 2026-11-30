/**
 * Vercel Serverless: shared SPA project JSON (service_role server-side).
 * GET  Authorization: Bearer <access_token> → { ok, payload }
 * PUT  Authorization: Bearer <access_token> + { payload: [...] }
 *
 * Prefers spa_bundles table; falls back to Storage bucket pmlog-spa.
 */
import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
const BUNDLE_ID = "projects_v7";
const BUCKET = "pmlog-spa";
const OBJECT = "projects_v7.json";

function bad(res, status, error) {
  return res.status(status).json({ ok: false, error });
}

async function userClient(token) {
  return createClient(url, anon, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
}

async function adminClient() {
  return createClient(url, service, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}

async function requireUser(req) {
  const auth = req.headers.authorization || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token) return { error: "未登录", status: 401 };
  const sb = await userClient(token);
  const gu = await sb.auth.getUser(token);
  if (gu.error || !gu.data?.user) return { error: "会话无效", status: 401 };
  return { user: gu.data.user, token };
}

async function ensureBucket(admin) {
  const listed = await admin.storage.listBuckets();
  if (listed.error) throw listed.error;
  const exists = (listed.data || []).some((b) => b.name === BUCKET);
  if (!exists) {
    const created = await admin.storage.createBucket(BUCKET, {
      public: false,
      fileSizeLimit: 5 * 1024 * 1024
    });
    if (created.error && !/already exists/i.test(created.error.message || "")) {
      throw created.error;
    }
  }
}

async function readTable(admin) {
  const res = await admin.from("spa_bundles").select("payload").eq("id", BUNDLE_ID).maybeSingle();
  if (res.error) {
    if (/relation|does not exist|schema cache/i.test(res.error.message || "")) {
      return { missingTable: true };
    }
    throw res.error;
  }
  return { payload: res.data?.payload ?? null };
}

async function writeTable(admin, payload) {
  const res = await admin.from("spa_bundles").upsert({
    id: BUNDLE_ID,
    payload,
    updated_at: new Date().toISOString()
  });
  if (res.error) {
    if (/relation|does not exist|schema cache/i.test(res.error.message || "")) {
      return { missingTable: true };
    }
    throw res.error;
  }
  return { ok: true };
}

async function readStorage(admin) {
  await ensureBucket(admin);
  const dl = await admin.storage.from(BUCKET).download(OBJECT);
  if (dl.error) {
    if (/not found|404/i.test(dl.error.message || "")) return { payload: null };
    throw dl.error;
  }
  const text = await dl.data.text();
  const parsed = JSON.parse(text);
  return { payload: Array.isArray(parsed) ? parsed : null, bytes: text.length };
}

function payloadFingerprint(payload) {
  if (!Array.isArray(payload)) return { len: 0, taskCount: 0, tailId: "" };
  const ids = payload.map((p) => p && p.id).filter(Boolean);
  let taskCount = 0;
  payload.forEach((p) => {
    taskCount += Array.isArray(p && p.tasks) ? p.tasks.length : 0;
  });
  return {
    len: payload.length,
    taskCount,
    tailId: ids.length ? ids[ids.length - 1] : ""
  };
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function writeStorage(admin, payload) {
  await ensureBucket(admin);
  const text = JSON.stringify(payload);
  const body = Buffer.from(text, "utf8");
  const opts = {
    contentType: "application/json",
    upsert: true,
    cacheControl: "0"
  };
  const want = payloadFingerprint(payload);

  let lastErr = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const up = await admin.storage.from(BUCKET).upload(OBJECT, body, opts);
    if (up.error) {
      // upsert 冲突时再试一次 update 语义：删后传（仅失败路径）
      lastErr = up.error;
      try {
        await admin.storage.from(BUCKET).remove([OBJECT]);
      } catch (e) {
        /* ignore */
      }
      const retry = await admin.storage.from(BUCKET).upload(OBJECT, body, opts);
      if (retry.error) {
        lastErr = retry.error;
        await sleep(80 * attempt);
        continue;
      }
    }

    // 轻量回读：不因短暂并发读到旧包而直接 500；成功上传即视为 ok
    await sleep(40 * attempt);
    try {
      const got = payloadFingerprint((await readStorage(admin)).payload);
      return {
        ok: true,
        wrote: want,
        verified: got,
        matched:
          got.len === want.len &&
          got.taskCount === want.taskCount &&
          got.tailId === want.tailId,
        bytes: body.length,
        attempts: attempt
      };
    } catch (e) {
      return { ok: true, wrote: want, bytes: body.length, attempts: attempt, verifySkipped: true };
    }
  }

  throw lastErr || new Error("storage write failed");
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  res.setHeader("Pragma", "no-cache");

  if (!url || !anon || !service) {
    return bad(res, 500, "服务端未配置 Supabase");
  }
  if (req.method !== "GET" && req.method !== "PUT" && req.method !== "POST") {
    return bad(res, 405, "Method not allowed");
  }

  try {
    const auth = await requireUser(req);
    if (auth.error) return bad(res, auth.status, auth.error);

    const admin = await adminClient();

    if (req.method === "GET") {
      const table = await readTable(admin);
      if (!table.missingTable) {
        return res.status(200).json({ ok: true, payload: table.payload || [], source: "table" });
      }
      const storage = await readStorage(admin);
      return res.status(200).json({
        ok: true,
        payload: storage.payload || [],
        source: "storage"
      });
    }

    const payload = req.body && req.body.payload;
    if (!Array.isArray(payload)) return bad(res, 400, "payload 须为数组");

    const table = await writeTable(admin, payload);
    if (!table.missingTable) {
      return res.status(200).json({
        ok: true,
        source: "table",
        wrote: payloadFingerprint(payload)
      });
    }
    const stored = await writeStorage(admin, payload);
    return res.status(200).json({
      ok: true,
      source: "storage",
      wrote: stored.wrote,
      verified: stored.verified,
      matched: stored.matched,
      bytes: stored.bytes,
      attempts: stored.attempts
    });
  } catch (e) {
    console.error("spa-bundle", e);
    return bad(res, 500, e.message || String(e));
  }
}
