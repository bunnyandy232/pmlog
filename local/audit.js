/* Client audit helper: cloud API when logged in, else localStorage */
window.PMLOG = window.PMLOG || {};

(function (PMLOG) {
  var LOCAL_KEY = "pmlog_audit_logs_v1";
  var MAX_LOGIN = 500;
  var MAX_OPS = 1000;

  function emptyStore() {
    return { login: [], ops: [] };
  }
  function loadLocal() {
    try {
      var raw = localStorage.getItem(LOCAL_KEY);
      var parsed = raw ? JSON.parse(raw) : null;
      return {
        login: Array.isArray(parsed && parsed.login) ? parsed.login : [],
        ops: Array.isArray(parsed && parsed.ops) ? parsed.ops : []
      };
    } catch (e) {
      return emptyStore();
    }
  }
  function saveLocal(store) {
    try {
      localStorage.setItem(LOCAL_KEY, JSON.stringify({
        login: (store.login || []).slice(-MAX_LOGIN),
        ops: (store.ops || []).slice(-MAX_OPS)
      }));
    } catch (e) { /* ignore */ }
  }
  function uid(prefix) {
    return prefix + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
  function session() {
    try {
      return PMLOG.Auth && PMLOG.Auth.getSession ? PMLOG.Auth.getSession() : null;
    } catch (e) {
      return null;
    }
  }
  async function token() {
    if (!(PMLOG.hasCloud && PMLOG.hasCloud())) return "";
    try {
      var sb = PMLOG.getSupabase();
      var sess = await sb.auth.getSession();
      return (sess.data && sess.data.session && sess.data.session.access_token) || "";
    } catch (e) {
      return "";
    }
  }
  async function call(payload) {
    var t = await token();
    if (!t) throw new Error("local");
    var res = await fetch("/api/audit-logs", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + t
      },
      body: JSON.stringify(payload || {})
    });
    var data = null;
    try { data = await res.json(); } catch (e) { /* ignore */ }
    if (!res.ok || !data || !data.ok) throw new Error((data && data.error) || "日志接口失败");
    return data;
  }

  function recordLocalLogin(s, extra) {
    extra = extra || {};
    var store = loadLocal();
    store.login.push({
      id: extra.sessionId || uid("lg"),
      userId: s.userId,
      username: s.username || "",
      loginName: s.loginName || "",
      name: s.name || "",
      loginAt: extra.loginAt || new Date().toISOString(),
      logoutAt: "",
      ip: extra.ip || "本机",
      country: extra.country || "本机"
    });
    saveLocal(store);
    return extra.sessionId;
  }

  PMLOG.Audit = {
    attachSessionId: function (sess, sid) {
      if (!sess || !sid) return sess;
      sess.auditSessionId = sid;
      try {
        localStorage.setItem("pmlog_local_session_v3", JSON.stringify(sess));
      } catch (e) { /* ignore */ }
      return sess;
    },
    recordLocalLogin: recordLocalLogin,
    logOp: function (text) {
      var t = String(text || "").trim();
      if (!t) return;
      var s = session() || {};
      call({ action: "appendOp", text: t }).catch(function () {
        var store = loadLocal();
        store.ops.push({
          id: uid("op"),
          at: new Date().toISOString(),
          userId: s.userId || "",
          username: s.username || "",
          loginName: s.loginName || "",
          name: s.name || "",
          text: t
        });
        saveLocal(store);
      });
    },
    logout: function () {
      var s = session() || {};
      var sid = s.auditSessionId || "";
      var payload = JSON.stringify({ action: "logout", sessionId: sid });
      token().then(function (t) {
        if (t) {
          fetch("/api/audit-logs", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: "Bearer " + t },
            body: payload,
            keepalive: true
          }).catch(function () { /* ignore */ });
          return;
        }
        var store = loadLocal();
        var hit = false;
        if (sid) {
          store.login.forEach(function (row) {
            if (row && row.id === sid && !row.logoutAt) {
              row.logoutAt = new Date().toISOString();
              hit = true;
            }
          });
        }
        if (!hit) {
          for (var i = store.login.length - 1; i >= 0; i--) {
            if (store.login[i] && store.login[i].userId === s.userId && !store.login[i].logoutAt) {
              store.login[i].logoutAt = new Date().toISOString();
              break;
            }
          }
        }
        saveLocal(store);
      }).catch(function () { /* ignore */ });
    },
    list: async function () {
      try {
        return await call({ action: "list" });
      } catch (e) {
        var store = loadLocal();
        return {
          ok: true,
          login: (store.login || []).slice().reverse(),
          ops: (store.ops || []).slice().reverse()
        };
      }
    }
  };
})(window.PMLOG);
