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
    var token = sess.data && sess.data.session && sess.data.session.access_token;
    if (!token) throw new Error("未登录或会话已失效");
    return token;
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
      throw new Error((data && data.error) || ("请求失败 " + res.status));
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
      throw new Error((data && data.error) || ("请求失败 " + res.status));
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
