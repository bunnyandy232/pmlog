/* Supabase browser client — requires config.js + CDN @supabase/supabase-js */
window.PMLOG = window.PMLOG || {};

(function (PMLOG) {
  var EMAIL_DOMAIN = "pmlog.local";

  function config() {
    return window.PMLOG_CONFIG || {};
  }

  function hasCloud() {
    var cfg = config();
    return !!(cfg.supabaseUrl && cfg.supabaseAnonKey && cfg.supabaseAnonKey.indexOf("YOUR_") !== 0);
  }

  function emailOfUsername(username) {
    return String(username || "").trim().toLowerCase() + "@" + EMAIL_DOMAIN;
  }

  function getClient() {
    if (!hasCloud()) throw new Error("未配置 Supabase");
    if (PMLOG._supabase) return PMLOG._supabase;
    if (!window.supabase || !window.supabase.createClient) {
      throw new Error("未加载 @supabase/supabase-js");
    }
    var cfg = config();
    PMLOG._supabase = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        storageKey: "pmlog_supabase_auth"
      }
    });
    return PMLOG._supabase;
  }

  PMLOG.hasCloud = hasCloud;
  PMLOG.emailOfUsername = emailOfUsername;
  PMLOG.getSupabase = getClient;
})(window.PMLOG);
