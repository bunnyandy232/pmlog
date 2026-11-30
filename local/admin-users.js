/* Local user admin API — mirrors prototypes AdminApi against localStorage */
window.PMLOG = window.PMLOG || {};

(function (PMLOG) {
  var USERS_KEY = "pmlog_local_users_v1";

  function uid(prefix) {
    return (prefix || "u") + "_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  }

  function normalize(u) {
    return {
      id: u.id,
      username: u.username,
      loginName: u.loginName || u.login_name || u.username,
      login_name: u.loginName || u.login_name || u.username,
      name: u.name || u.display_name || "",
      display_name: u.name || u.display_name || "",
      line: u.line || "",
      role: u.role || "employee",
      password: u.password || "Pmlog@123",
      active: u.active !== false,
      mustChangePassword: !!(u.mustChangePassword || u.must_change_password),
      must_change_password: !!(u.mustChangePassword || u.must_change_password)
    };
  }

  function persist(list) {
    localStorage.setItem(USERS_KEY, JSON.stringify(list));
    PMLOG.USERS = list.map(normalize);
    return PMLOG.USERS;
  }

  function ensureAdmin(list) {
    var has = list.some(function (u) { return u.username === "admin001"; });
    if (has) return list;
    var seed = (PMLOG.PEOPLE || []).find(function (u) { return u.username === "admin001"; });
    if (seed) list.unshift(normalize(seed));
    return list;
  }

  function loadList() {
    try {
      var raw = localStorage.getItem(USERS_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length) return ensureAdmin(parsed.map(normalize));
      }
    } catch (e) { /* ignore */ }
    return ensureAdmin((PMLOG.PEOPLE || []).map(normalize));
  }

  function validateUsername(username, role) {
    var u = String(username || "").trim().toLowerCase();
    if (!u || u.length < 3) return "用户名至少 3 位";
    if (!/^[a-z0-9_]+$/.test(u)) return "用户名仅允许小写字母、数字、下划线";
    if (role === "admin") {
      if (u !== "admin001" && !u.startsWith("admin_")) return "管理员用户名须为 admin001 或 admin_ 前缀";
    } else if (role === "leader") {
      if (!u.startsWith("leader_")) return "领导用户名须以 leader_ 开头";
    } else if (role === "employee") {
      if (!u.startsWith("employee_")) return "员工用户名须以 employee_ 开头";
    } else return "角色无效";
    return null;
  }

  PMLOG.LocalUsers = {
    load: function () {
      return persist(loadList());
    },
    list: function () {
      return loadList();
    },
    saveAll: function (list) {
      return persist(list.map(normalize));
    }
  };

  // 仅离线演示时提供本地 AdminApi；云端由 admin-api.js 覆盖
  var LocalAdminApi = {
    list: async function () {
      return { users: loadList() };
    },
    create: async function (payload) {
      var list = loadList();
      var role = payload.role || "employee";
      var username = String(payload.username || "").trim().toLowerCase();
      var err = validateUsername(username, role);
      if (err) throw new Error(err);
      if (list.some(function (u) { return u.username === username; })) throw new Error("库内账号已存在");
      var loginName = String(payload.loginName || payload.login_name || "").trim().toLowerCase();
      if (!loginName) throw new Error("登录名必填");
      if (list.some(function (u) { return String(u.loginName).toLowerCase() === loginName; })) {
        throw new Error("登录名已存在");
      }
      var pwd = String(payload.password || "Pmlog@123");
      if (pwd.length < 6) throw new Error("密码至少 6 位");
      list.push(normalize({
        id: uid("u"),
        username: username,
        loginName: loginName,
        name: payload.displayName || payload.display_name || payload.name || "",
        line: payload.line || "",
        role: role,
        password: pwd,
        active: true,
        mustChangePassword: true
      }));
      persist(list);
      return { ok: true };
    },
    update: async function (payload) {
      var list = loadList();
      var id = payload.id;
      var idx = list.findIndex(function (u) { return u.id === id; });
      if (idx < 0) throw new Error("用户不存在");
      var cur = list[idx];
      if (cur.username === "admin001") {
        cur.name = payload.displayName || payload.display_name || cur.name;
        cur.display_name = cur.name;
        cur.line = payload.line || cur.line;
        cur.role = "admin";
      } else {
        var role = payload.role || cur.role;
        var username = String(payload.username || cur.username).trim().toLowerCase();
        var err = validateUsername(username, role);
        if (err) throw new Error(err);
        var loginName = String(payload.loginName || payload.login_name || cur.loginName).trim().toLowerCase();
        if (list.some(function (u) { return u.id !== id && u.username === username; })) throw new Error("库内账号已存在");
        if (list.some(function (u) { return u.id !== id && String(u.loginName).toLowerCase() === loginName; })) {
          throw new Error("登录名已存在");
        }
        cur.username = username;
        cur.loginName = loginName;
        cur.login_name = loginName;
        cur.name = payload.displayName || payload.display_name || cur.name;
        cur.display_name = cur.name;
        cur.line = payload.line || cur.line;
        cur.role = role;
      }
      list[idx] = normalize(cur);
      persist(list);
      return { ok: true };
    },
    resetPassword: async function (id, password) {
      var list = loadList();
      var u = list.find(function (x) { return x.id === id; });
      if (!u) throw new Error("用户不存在");
      var pwd = String(password || "");
      if (pwd.length < 6) throw new Error("密码至少 6 位");
      u.password = pwd;
      u.mustChangePassword = true;
      u.must_change_password = true;
      persist(list);
      return { ok: true };
    },
    setActive: async function (id, active) {
      var list = loadList();
      var u = list.find(function (x) { return x.id === id; });
      if (!u) throw new Error("用户不存在");
      if (u.username === "admin001") throw new Error("不可停用特殊管理员");
      u.active = !!active;
      persist(list);
      return { ok: true };
    },
    remove: async function (id) {
      var list = loadList();
      var u = list.find(function (x) { return x.id === id; });
      if (!u) throw new Error("用户不存在");
      if (u.username === "admin001") throw new Error("不可删除特殊管理员");
      persist(list.filter(function (x) { return x.id !== id; }));
      return { ok: true };
    }
  };

  if (!PMLOG.hasCloud || !PMLOG.hasCloud()) {
    PMLOG.AdminApi = LocalAdminApi;
  }
})(window.PMLOG);
