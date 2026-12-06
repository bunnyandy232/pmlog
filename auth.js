/* Auth: Supabase when configured, otherwise localStorage demo */
window.PMLOG = window.PMLOG || {};

(function (PMLOG) {
  var SESSION_KEY = "pmlog_local_session_v3";

  function setLocalSession(session) {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    localStorage.setItem("pmlog_user", session.userId);
    return session;
  }

  function clearLocalSession() {
    try {
      localStorage.removeItem(SESSION_KEY);
      localStorage.removeItem("pmlog_user");
      localStorage.removeItem("pmlog_supabase_auth");
    } catch (e) { /* ignore */ }
  }

  function withTimeout(promise, ms) {
    return new Promise(function (resolve, reject) {
      var done = false;
      var timer = setTimeout(function () {
        if (done) return;
        done = true;
        reject(new Error("timeout"));
      }, ms);
      Promise.resolve(promise).then(
        function (v) {
          if (done) return;
          done = true;
          clearTimeout(timer);
          resolve(v);
        },
        function (e) {
          if (done) return;
          done = true;
          clearTimeout(timer);
          reject(e);
        }
      );
    });
  }

  function mapProfile(row) {
    if (!row) return null;
    return {
      id: row.id,
      username: row.username,
      loginName: row.login_name || row.username,
      name: row.display_name || row.name || "",
      line: row.line || "",
      role: row.role,
      mustChangePassword: !!row.must_change_password,
      active: row.active !== false
    };
  }

  async function resolveTechnicalUsername(loginOrUsername) {
    var input = String(loginOrUsername || "").trim().toLowerCase();
    if (!input) return "";
    var sb = PMLOG.getSupabase();
    try {
      var rpc = await sb.rpc("pmlog_resolve_login", { p_login: input });
      if (!rpc.error && rpc.data) return String(rpc.data).toLowerCase();
    } catch (e) { /* ignore */ }
    return input;
  }

  async function fetchProfileById(userId) {
    var sb = PMLOG.getSupabase();
    var res = await sb.from("profiles").select("*").eq("id", userId).maybeSingle();
    if (res.error) throw res.error;
    return mapProfile(res.data);
  }

  async function loadCloudUsers() {
    var sb = PMLOG.getSupabase();
    var res = await sb.from("profiles").select("*").eq("active", true).order("display_name");
    if (res.error) throw res.error;
    PMLOG.USERS = (res.data || []).map(mapProfile);
    return PMLOG.USERS;
  }

  var LocalAuth = {
    getSession: function () {
      try {
        var raw = localStorage.getItem(SESSION_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (e) {
        return null;
      }
    },
    clearSession: async function () {
      clearLocalSession();
    },
    restoreSession: async function () {
      await this.loadUsers();
      var s = this.getSession();
      if (!s || !s.userId) return null;
      var u = PMLOG.userById(s.userId);
      if (!u || u.active === false) {
        await this.clearSession();
        return null;
      }
      return s;
    },
    login: async function (loginOrUsername, password) {
      await this.loadUsers();
      var input = String(loginOrUsername || "").trim().toLowerCase();
      var pwd = String(password || "");
      var user = (PMLOG.USERS || []).find(function (u) {
        return u.loginName === input || u.username === input || u.name === loginOrUsername;
      });
      if (!user || user.password !== pwd) throw new Error("登录名或密码错误");
      if (user.active === false) throw new Error("账号已停用，请联系管理员");
      var localSess = setLocalSession({
        userId: user.id,
        username: user.username,
        loginName: user.loginName,
        name: user.name,
        role: user.role,
        at: Date.now()
      });
      try {
        var sid = "lg_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
        if (PMLOG.Audit && PMLOG.Audit.recordLocalLogin) {
          PMLOG.Audit.recordLocalLogin(localSess, { sessionId: sid, ip: "本机", country: "本机" });
        }
        if (PMLOG.Audit && PMLOG.Audit.attachSessionId) PMLOG.Audit.attachSessionId(localSess, sid);
        else localSess.auditSessionId = sid;
      } catch (e) { /* ignore */ }
      return localSess;
    },
    loadUsers: async function () {
      if (PMLOG.LocalUsers && PMLOG.LocalUsers.load) return PMLOG.LocalUsers.load();
      PMLOG.USERS = (PMLOG.PEOPLE || []).slice();
      return PMLOG.USERS;
    }
  };

  var CloudAuth = {
    getSession: function () {
      try {
        var raw = localStorage.getItem(SESSION_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (e) {
        return null;
      }
    },
    clearSession: async function () {
      // 先清本地，保证即使 signOut 挂起也能退出
      clearLocalSession();
      try {
        await withTimeout(
          PMLOG.getSupabase().auth.signOut({ scope: "local" }),
          1500
        );
      } catch (e) { /* ignore hang / network */ }
      clearLocalSession();
    },
    restoreSession: async function () {
      var sb = PMLOG.getSupabase();
      function delay(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
      var session = null;
      try {
        var sess = await sb.auth.getSession();
        session = sess.data && sess.data.session;
      } catch (e) { /* ignore */ }
      if (!session) {
        await delay(80);
        try {
          var sess2 = await sb.auth.getSession();
          session = sess2.data && sess2.data.session;
        } catch (e2) { /* ignore */ }
      }
      if (!session || !session.access_token) {
        clearLocalSession();
        return null;
      }

      // getSession 只读本地缓存；过期/失效 token 仍可能有 user。
      // 用 getUser(jwt) 或 refresh 校验，避免首页像已登录但权限接口报「登录已失效」。
      var authUser = null;
      var now = Math.floor(Date.now() / 1000);
      var nearExpire = !session.expires_at || session.expires_at <= now + 60;
      try {
        if (nearExpire && session.refresh_token) {
          var refreshed = await withTimeout(sb.auth.refreshSession(), 8000);
          if (refreshed && refreshed.data && refreshed.data.session) {
            session = refreshed.data.session;
          }
        }
      } catch (e) { /* continue to getUser check */ }
      try {
        var gu = await withTimeout(sb.auth.getUser(session.access_token), 8000);
        authUser = gu && gu.data && gu.data.user;
        if (gu && gu.error) authUser = null;
      } catch (e) {
        authUser = null;
      }
      if (!authUser) {
        try {
          await withTimeout(sb.auth.signOut({ scope: "local" }), 1000);
        } catch (e) { /* ignore */ }
        clearLocalSession();
        return null;
      }

      var profile = await fetchProfileById(authUser.id);
      if (!profile || !profile.active) {
        try {
          await withTimeout(sb.auth.signOut({ scope: "local" }), 1000);
        } catch (e) { /* ignore */ }
        clearLocalSession();
        return null;
      }
      await loadCloudUsers();
      var prev = this.getSession() || {};
      return setLocalSession({
        username: profile.username,
        loginName: profile.loginName,
        userId: profile.id,
        role: profile.role,
        name: profile.name,
        mustChangePassword: !!profile.mustChangePassword,
        at: Date.now(),
        auditSessionId: prev.auditSessionId || ""
      });
    },
    login: async function (username, password) {
      var name = String(username || "").trim().toLowerCase();
      if (!name || !password) throw new Error("请输入登录名和密码");
      var sb = PMLOG.getSupabase();
      var res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ login: name, password: password })
      });
      var data = null;
      try { data = await res.json(); } catch (e) { /* ignore */ }
      if (!res.ok || !data || !data.ok) {
        throw new Error((data && data.error) || ("登录失败 " + res.status));
      }
      if (!data.access_token || !data.refresh_token) {
        throw new Error("登录响应无效");
      }
      var set = await sb.auth.setSession({
        access_token: data.access_token,
        refresh_token: data.refresh_token
      });
      if (set.error) throw new Error(set.error.message || "会话写入失败");
      var row = data.profile || {};
      var profile = mapProfile(row) || await fetchProfileById(row.id || (data.user && data.user.id));
      if (!profile || !profile.active) {
        await sb.auth.signOut();
        throw new Error("账号未激活或未建档，请联系管理员");
      }
      await loadCloudUsers();
      var cloudSess = setLocalSession({
        username: profile.username,
        loginName: profile.loginName,
        userId: profile.id,
        role: profile.role,
        name: profile.name,
        mustChangePassword: !!profile.mustChangePassword,
        at: Date.now(),
        auditSessionId: data.session_id || ""
      });
      try {
        if (PMLOG.Audit && PMLOG.Audit.attachSessionId && data.session_id) {
          PMLOG.Audit.attachSessionId(cloudSess, data.session_id);
        }
      } catch (e) { /* ignore */ }
      return cloudSess;
    },
    loadUsers: async function () {
      return loadCloudUsers();
    }
  };

  PMLOG.Auth = {
    getSession: function () {
      return (PMLOG.hasCloud && PMLOG.hasCloud() ? CloudAuth : LocalAuth).getSession();
    },
    clearSession: async function () {
      return (PMLOG.hasCloud && PMLOG.hasCloud() ? CloudAuth : LocalAuth).clearSession();
    },
    restoreSession: async function () {
      return (PMLOG.hasCloud && PMLOG.hasCloud() ? CloudAuth : LocalAuth).restoreSession();
    },
    login: async function (a, b) {
      return (PMLOG.hasCloud && PMLOG.hasCloud() ? CloudAuth : LocalAuth).login(a, b);
    },
    loadUsers: async function () {
      return (PMLOG.hasCloud && PMLOG.hasCloud() ? CloudAuth : LocalAuth).loadUsers();
    }
  };
})(window.PMLOG);
