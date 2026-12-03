/**
 * Serverless-local copy of login-name helpers (kept under api/ for Vercel bundling).
 */
import { pinyin } from "pinyin-pro";

/** 姓名 → 拼音首字母（仅 a-z） */
export function initialsOf(displayName) {
  const raw = String(displayName || "").trim();
  if (!raw) return "";
  return pinyin(raw, { pattern: "first", toneType: "none", type: "array" })
    .join("")
    .toLowerCase()
    .replace(/[^a-z]/g, "");
}

/**
 * 在已占用集合中分配登录名：首个用裸首字母，冲突则 base001、base002…
 */
export function allocateLoginName(displayName, takenLower, opts = {}) {
  const username = String(opts.username || "").toLowerCase();
  if (username === "admin001" || opts.keepAdmin001) return "admin001";

  let prefer = String(opts.prefer || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  let base = prefer || initialsOf(displayName);
  if (!base) {
    base = username.replace(/^(leader_|employee_|admin_)/, "") || "user";
    base = base.replace(/[^a-z0-9]/g, "") || "user";
  }

  const taken = takenLower instanceof Set ? takenLower : new Set(takenLower || []);
  if (!taken.has(base)) return base;
  let n = 1;
  while (n < 1000) {
    const suffix = String(n).padStart(3, "0");
    const candidate = base + suffix;
    if (!taken.has(candidate)) return candidate;
    n += 1;
  }
  throw new Error("无法分配唯一登录名");
}
