/* Admin user-management API client (calls /api/admin-users) */
window.PMLOG = window.PMLOG || {};

(function (PMLOG) {
  function apiBase() {
    if (location.protocol === "file:") return "";
    return "";
  }

  async function getAccessToken() {
    var sb = PMLOG.getSupabase();
    var sess = await sb.auth.getSession();
    var session = sess.data && sess.data.session;
    if (!session || !session.access_token) throw new Error("未登录或会话已失效，请重新登录");

    var now = Math.floor(Date.now() / 1000);
    if (!session.expires_at || session.expires_at <= now + 60) {
      var refreshed = await sb.auth.refreshSession();
      if (refreshed.error || !refreshed.data || !refreshed.data.session) {
        throw new Error("登录已失效，请重新登录");
      }
      session = refreshed.data.session;
    }
    return session.access_token;
  }

  async function handleAuthFailure(errorMessage) {
    var msg = String(errorMessage || "");
    if (/登录已失效|未登录|会话已失效|重新登录/i.test(msg)) {
      try {
        if (PMLOG.Auth && typeof PMLOG.Auth.clearSession === "function") {
          await PMLOG.Auth.clearSession();
        }
      } catch (e) { /* ignore */ }
    }
  }

  async function call(action, payload) {
    var token = await getAccessToken();
    var res = await fetch(apiBase() + "/api/admin-users", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token
      },
      body: JSON.stringify(Object.assign({ action: action }, payload || {}))
    });
    var data = null;
    try {
      data = await res.json();
    } catch (e) {
      throw new Error("接口响应无效（" + res.status + "）");
    }
    if (!res.ok || !data.ok) {
      var errMsg = (data && data.error) || ("请求失败 " + res.status);
      if (res.status === 401) {
        await handleAuthFailure(errMsg);
        throw new Error(errMsg.indexOf("重新登录") >= 0 ? errMsg : (errMsg + "，请重新登录"));
      }
      throw new Error(errMsg);
    }
    return data;
  }

  async function callIpBlocks(action, payload) {
    var token = await getAccessToken();
    var res = await fetch(apiBase() + "/api/admin-ip-blocks", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token
      },
      body: JSON.stringify(Object.assign({ action: action }, payload || {}))
    });
    var data = null;
    try {
      data = await res.json();
    } catch (e) {
      throw new Error("接口响应无效（" + res.status + "）");
    }
    if (!res.ok || !data.ok) {
      var errMsg = (data && data.error) || ("请求失败 " + res.status);
      if (res.status === 401) {
        await handleAuthFailure(errMsg);
        throw new Error(errMsg.indexOf("重新登录") >= 0 ? errMsg : (errMsg + "，请重新登录"));
      }
      throw new Error(errMsg);
    }
    return data;
  }

  if (PMLOG.hasCloud && PMLOG.hasCloud()) {
    PMLOG.AdminApi = {
      list: function () { return call("list"); },
      create: function (payload) { return call("create", payload); },
      update: function (payload) { return call("update", payload); },
      setActive: function (id, active) { return call("setActive", { id: id, active: active }); },
      resetPassword: function (id, password) { return call("resetPassword", { id: id, password: password }); },
      remove: function (id) { return call("delete", { id: id }); },
      listIpBlocks: function () { return callIpBlocks("list"); },
      unblockIp: function (ip) { return callIpBlocks("unblock", { ip: ip }); }
    };
  }
})(window.PMLOG);
