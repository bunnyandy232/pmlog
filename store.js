/* Local store — projects / tasks / progress in localStorage */
window.PMLOG = window.PMLOG || {};

(function (PMLOG) {
  var DATA_KEY = "pmlog_local_projects_v7";
  var SYSTEMS_KEY = "pmlog_systems_v1";
  /** 一次性清掉历史手工系统档案（各浏览器 localStorage） */
  var SYSTEMS_WIPE_FLAG = "pmlog_systems_wiped_20261208k";

  function wipeLegacySystemsOnce() {
    try {
      if (localStorage.getItem(SYSTEMS_WIPE_FLAG) === "1") return;
      localStorage.setItem(SYSTEMS_KEY, "[]");
      localStorage.setItem(SYSTEMS_WIPE_FLAG, "1");
    } catch (e) { /* ignore */ }
  }

  function resolvePersonId(id) {
    if (!id) return id;
    if (typeof PMLOG.resolveUserId === "function") return PMLOG.resolveUserId(id);
    return id;
  }
  function remapPersonIds(list) {
    return (list || []).map(resolvePersonId).filter(Boolean);
  }
  function normalizeProject(p) {
    if (!p || typeof p !== "object") return p;
    if (p.funcDesc == null) p.funcDesc = p.matter || "";
    if (p.reqDept == null) p.reqDept = "";
    if (p.sysDept == null) p.sysDept = p.reqDept || "";
    if (p.reqContact == null) p.reqContact = "";
    if (p.totalInvest == null) p.totalInvest = "";
    if (p.annualOpsCost == null) p.annualOpsCost = "";
    if (p.hasAnnualContract == null) p.hasAnnualContract = "";
    if (p.isAnnual == null) p.isAnnual = "";
    if (p.systemNature == null) p.systemNature = "";
    if (p.costEstimate == null) p.costEstimate = "";
    if (p.costShare == null) p.costShare = "";
    if (p.vendor == null) p.vendor = "";
    if (p.systemName == null) p.systemName = "";
    if (p.systemShort == null) p.systemShort = "";
    if (p.opsOwner == null) p.opsOwner = "";
    // 导入/云端回传时可能缺数组字段；统一成数组，避免后续写入被竞态旧包覆盖时结构异常
    if (!Array.isArray(p.tasks)) p.tasks = [];
    if (!Array.isArray(p.progress)) p.progress = [];
    if (!p.inbox || typeof p.inbox !== "object") p.inbox = {};
    if (!Array.isArray(p.leadIds)) p.leadIds = [];
    if (!Array.isArray(p.collabIds)) p.collabIds = [];
    p.leadIds = remapPersonIds(p.leadIds);
    p.collabIds = remapPersonIds(p.collabIds);
    if (p.createdBy) p.createdBy = resolvePersonId(p.createdBy);
    if (p.planStart == null) p.planStart = p.start || "";
    if (p.planEnd == null) p.planEnd = p.end || "";
    if (p.actualStart == null) p.actualStart = "";
    if (p.actualEnd == null) p.actualEnd = "";
    if (p.projectDesc == null) p.projectDesc = "";
    if (p.projectRisk == null) p.projectRisk = "";
    if (p.deptContact == null) p.deptContact = p.reqContact || "";
    if (p.sysFuncDesc == null) p.sysFuncDesc = p.funcDesc || "";
    if (p.sysGoLive == null) p.sysGoLive = "";
    if (p.sysImportance == null) p.sysImportance = "";
    if (p.buildMode == null) p.buildMode = "";
    if (p.projectManager == null) p.projectManager = "";
    if (p.sysStatus == null) p.sysStatus = "";
    if (p.builderNature == null) p.builderNature = "";
    if (p.opsOrgName == null) p.opsOrgName = "";
    if (p.opsOrgNature == null) p.opsOrgNature = "";
    if (p.authorizedUsers == null) p.authorizedUsers = "";
    if (p.dataSizeGb == null) p.dataSizeGb = "";
    if (p.dbBrand == null) p.dbBrand = "";
    if (p.updatedAt == null || isNaN(Number(p.updatedAt))) p.updatedAt = 0;
    else p.updatedAt = Number(p.updatedAt);
    (p.tasks || []).forEach(function (t) {
      if (!t || typeof t !== "object") return;
      if (t.planEnd == null) t.planEnd = "";
      if (t.actualEnd == null) t.actualEnd = "";
      if (t.startDate == null) t.startDate = t.createdAt || "";
      if (t.progressDesc == null) t.progressDesc = "";
      if (t.deliverable == null) t.deliverable = "";
      if (t.matter == null) t.matter = "";
      if (!Array.isArray(t.leadIds)) t.leadIds = [];
      if (!Array.isArray(t.collabIds)) t.collabIds = [];
      t.leadIds = remapPersonIds(t.leadIds);
      t.collabIds = remapPersonIds(t.collabIds);
      if (t.createdBy) t.createdBy = resolvePersonId(t.createdBy);
      if (t.kind !== "done") t.kind = t.kind === "plan" ? "plan" : (t.kind || "plan");
      if (t.nature !== "assign" && t.nature !== "self") t.nature = t.nature || "";
      if (t.planStart == null) t.planStart = t.startDate || t.createdAt || "";
      if (t.actualStart == null) t.actualStart = "";
      if (t.isAnnual == null) t.isAnnual = "";
      if (!t.pairId) t.pairId = "";
      t.completed = !!t.completed;
    });
    return p;
  }

  function loadSystemsRaw() {
    try {
      var raw = localStorage.getItem(SYSTEMS_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : null;
    } catch (e) {
      return null;
    }
  }

  function persistSystems(list) {
    localStorage.setItem(SYSTEMS_KEY, JSON.stringify(list || []));
  }

  function normalizeSystemRow(s) {
    if (!s || !s.name) return null;
    return {
      name: String(s.name),
      short: String(s.short || ""),
      sysDept: String(s.sysDept || ""),
      deptContact: String(s.deptContact || ""),
      sysFuncDesc: String(s.sysFuncDesc || ""),
      sysGoLive: String(s.sysGoLive || ""),
      projectManager: String(s.projectManager || ""),
      opsOwner: String(s.opsOwner || ""),
      sysStatus: String(s.sysStatus || ""),
      vendor: String(s.vendor || ""),
      opsOrgName: String(s.opsOrgName || "")
    };
  }
  function mergeSystems(seed, custom) {
    var map = {};
    (seed || []).concat(custom || []).forEach(function (s) {
      var row = normalizeSystemRow(s);
      if (!row) return;
      var prev = map[row.name];
      if (!prev) {
        map[row.name] = row;
        return;
      }
      Object.keys(row).forEach(function (k) {
        if (k === "name") return;
        if (!prev[k] && row[k]) prev[k] = row[k];
        else if (row[k] && (k === "short" || row[k] !== prev[k])) prev[k] = row[k] || prev[k];
      });
    });
    return Object.keys(map).map(function (k) { return map[k]; })
      .sort(function (a, b) { return a.name.localeCompare(b.name, "zh"); });
  }

  function touchProject(p) {
    if (!p || typeof p !== "object") return p;
    p.updatedAt = Date.now();
    return p;
  }

  function projectContentScore(p) {
    if (!p) return 0;
    var score = (p.tasks || []).length * 10;
    (p.progress || []).forEach(function (g) {
      score += 1;
      if (g && (g.matter || g.progressDesc || g.targetDesc || g.deliverable)) score += 5;
    });
    return score;
  }

  /** 按项目合并：updatedAt 新的优先；相同时保留任务/进度更完整的一侧 */
  function preferProject(a, b) {
    normalizeProject(a);
    normalizeProject(b);
    var ta = Number(a.updatedAt) || 0;
    var tb = Number(b.updatedAt) || 0;
    if (ta !== tb) return ta > tb ? a : b;
    var sa = projectContentScore(a);
    var sb = projectContentScore(b);
    if (sa !== sb) return sa > sb ? a : b;
    return b;
  }

  /** 已删除项目墓碑：避免「本地删除 → 推送时与云端合并」把项目（及下属任务）救回 */
  var TOMBSTONE_KEY = "pmlog_project_tombstones_v1";
  function loadTombstones() {
    try {
      var raw = localStorage.getItem(TOMBSTONE_KEY);
      var parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (e) {
      return {};
    }
  }
  var projectTombstones = loadTombstones();
  function saveTombstones() {
    try {
      localStorage.setItem(TOMBSTONE_KEY, JSON.stringify(projectTombstones || {}));
    } catch (e) { /* ignore */ }
  }
  function addProjectTombstone(id) {
    if (!id) return;
    projectTombstones[id] = Date.now();
    saveTombstones();
  }
  function isProjectTombstoned(id) {
    return !!(id && projectTombstones[id]);
  }
  /** 仅按时间过期墓碑；推送成功后不要立刻清，否则其他页签/旧包合并会把项目救回 */
  function pruneExpiredTombstones() {
    var maxAge = 7 * 24 * 60 * 60 * 1000;
    var now = Date.now();
    var changed = false;
    Object.keys(projectTombstones || {}).forEach(function (id) {
      var ts = Number(projectTombstones[id]) || 0;
      if (!ts || now - ts > maxAge) {
        delete projectTombstones[id];
        changed = true;
      }
    });
    if (changed) saveTombstones();
  }

  function stripTombstonedProjects(list) {
    return (list || []).filter(function (p) {
      return !!(p && p.id && !isProjectTombstoned(p.id));
    });
  }

  function mergeProjectLists(cloudList, localList) {
    pruneExpiredTombstones();
    var map = {};
    (cloudList || []).forEach(function (p) {
      if (!p || !p.id) return;
      if (isProjectTombstoned(p.id)) return;
      map[p.id] = normalizeProject(p);
    });
    (localList || []).forEach(function (p) {
      if (!p || !p.id) return;
      if (isProjectTombstoned(p.id)) return;
      normalizeProject(p);
      map[p.id] = map[p.id] ? preferProject(map[p.id], p) : p;
    });
    return Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) {
      return (Number(a.seq) || 0) - (Number(b.seq) || 0);
    });
  }

  function uid(prefix) {
    return (prefix || "id") + "_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  }

  function today() {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  function addDays(iso, n) {
    var d = new Date(iso + "T12:00:00");
    d.setDate(d.getDate() + n);
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  function persist(projects) {
    localStorage.setItem(DATA_KEY, JSON.stringify(projects));
  }

  function loadRaw() {
    try {
      var raw = localStorage.getItem(DATA_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }

  async function accessToken() {
    try {
      var sb = PMLOG.getSupabase();
      var sess = await sb.auth.getSession();
      return (sess.data && sess.data.session && sess.data.session.access_token) || "";
    } catch (e) {
      return "";
    }
  }

  var FETCH_TIMEOUT_MS = 15000;
  var FLUSH_TIMEOUT_MS = 20000;

  function fetchWithTimeout(resource, options, ms) {
    ms = ms == null ? FETCH_TIMEOUT_MS : ms;
    options = options || {};
    if (typeof AbortController === "undefined") {
      return fetch(resource, options);
    }
    var ctrl = new AbortController();
    var timer = setTimeout(function () {
      try { ctrl.abort(); } catch (e) { /* ignore */ }
    }, ms);
    var opts = Object.assign({}, options, { signal: ctrl.signal });
    return fetch(resource, opts).finally(function () {
      clearTimeout(timer);
    });
  }

  function withTimeout(promise, ms, label) {
    return new Promise(function (resolve) {
      var settled = false;
      var timer = setTimeout(function () {
        if (settled) return;
        settled = true;
        console.warn(label || "operation", "timed out after", ms, "ms");
        resolve({ timedOut: true });
      }, ms);
      Promise.resolve(promise).then(
        function (value) {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(value);
        },
        function (err) {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          console.warn(label || "operation", err);
          resolve(null);
        }
      );
    });
  }

  async function pullCloud() {
    if (!PMLOG.hasCloud || !PMLOG.hasCloud()) return null;
    try {
      var token = await accessToken();
      if (!token) return null;
      var res = await fetchWithTimeout("/api/spa-bundle", {
        headers: { Authorization: "Bearer " + token }
      });
      var data = null;
      try { data = await res.json(); } catch (e) { /* ignore */ }
      if (!res.ok || !data || !data.ok) {
        console.warn("spa-bundle pull", (data && data.error) || res.status);
        return null;
      }
      // 空数组 [] 也是合法云端状态（清库后）；仅非数组才视为无效
      if (Array.isArray(data.payload)) return data.payload;
    } catch (e) {
      console.warn("spa-bundle pull failed", e);
    }
    return null;
  }

  /**
   * 串行推送 + 短防抖合并：
   * - 连续 save 只保留最新快照，避免旧 PUT 后完成覆盖新数据（导入项目首次加任务）
   * - 200ms 内多次 save 合并成一次 PUT，缩短「本地已有、云端未到」窗口
   * - reload 前必须 flush，避免刷新时拉到旧包把未推送的任务冲掉
   * - fetch / flush 均有超时，避免首页启动永久卡住
   */
  var pushChain = Promise.resolve();
  var pushPending = null;
  var pushRunning = false;
  var pushWaiters = [];
  var pushDebounceTimer = null;
  var PUSH_DEBOUNCE_MS = 200;
  /** 为 true 时跳过与云端合并，整包覆盖（清库用） */
  var pushReplaceAll = false;

  function resolvePushWaiters() {
    var ws = pushWaiters;
    pushWaiters = [];
    ws.forEach(function (fn) {
      try { fn(); } catch (e) { /* ignore */ }
    });
  }

  function runPushQueue() {
    if (pushRunning) return pushChain;
    pushRunning = true;
    pushChain = pushChain.then(async function () {
      var failStreak = 0;
      while (pushPending) {
        var snapshot = pushPending;
        pushPending = null;
        try {
          var token = await accessToken();
          if (!token) {
            if (!pushPending) pushPending = snapshot;
            break;
          }
          var bodyPayload;
          if (pushReplaceAll) {
            pushReplaceAll = false;
            bodyPayload = JSON.parse(JSON.stringify(snapshot || []));
          } else {
            // 先拉云端再按项目合并，避免整包旧快照把别处刚写入的内容盖掉
            var cloud = null;
            try { cloud = await pullCloud(); } catch (e) { cloud = null; }
            var merged = mergeProjectLists(cloud || [], snapshot || []);
            bodyPayload = JSON.parse(JSON.stringify(merged));
          }
          var res = await fetchWithTimeout("/api/spa-bundle", {
            method: "PUT",
            headers: {
              "Content-Type": "application/json",
              Authorization: "Bearer " + token
            },
            body: JSON.stringify({ payload: bodyPayload })
          }, FETCH_TIMEOUT_MS);
          if (!res.ok) {
            var data = null;
            try { data = await res.json(); } catch (e) { /* ignore */ }
            console.warn("spa-bundle push", (data && data.error) || res.status);
            failStreak += 1;
            if (!pushPending) pushPending = snapshot;
            if (failStreak >= 5) break;
            await new Promise(function (r) { setTimeout(r, 300 * failStreak); });
            continue;
          }
          failStreak = 0;
          pruneExpiredTombstones();
        } catch (e) {
          console.warn("spa-bundle push failed", e);
          failStreak += 1;
          if (!pushPending) pushPending = snapshot;
          if (failStreak >= 5) break;
          await new Promise(function (r) { setTimeout(r, 300 * failStreak); });
        }
      }
    }).catch(function (e) {
      console.warn("spa-bundle push queue", e);
    }).then(function () {
      pushRunning = false;
      resolvePushWaiters();
      if (pushPending) return enqueuePushCloud(pushPending);
    });
    return pushChain;
  }

  function enqueuePushCloud(projects) {
    if (!PMLOG.hasCloud || !PMLOG.hasCloud()) return Promise.resolve();
    pushPending = projects;
    var waiter = new Promise(function (resolve) {
      pushWaiters.push(resolve);
    });
    if (pushDebounceTimer) clearTimeout(pushDebounceTimer);
    pushDebounceTimer = setTimeout(function () {
      pushDebounceTimer = null;
      runPushQueue();
    }, PUSH_DEBOUNCE_MS);
    return waiter;
  }

  /** 等待防抖结束且推送队列排空（reload / 离开页前调用） */
  function flushPushCloud() {
    if (!PMLOG.hasCloud || !PMLOG.hasCloud()) return Promise.resolve();
    if (pushDebounceTimer) {
      clearTimeout(pushDebounceTimer);
      pushDebounceTimer = null;
    }
    if (pushPending || pushRunning) {
      return runPushQueue().then(function () {
        if (pushPending) return flushPushCloud();
      });
    }
    return pushChain;
  }

  /** 带总超时的 flush，避免卡住首页启动 */
  function flushPushCloudBounded(ms) {
    return withTimeout(flushPushCloud(), ms == null ? FLUSH_TIMEOUT_MS : ms, "spa-bundle flush");
  }

  /**
   * 页面卸载时：仅当仍有未推送快照时才 keepalive 发送。
   * 若无条件整页 beacon，旧页会在刷新/跳转时用过期包覆盖新页刚写入的数据。
   */
  function beaconPushCloud(projects) {
    if (!PMLOG.hasCloud || !PMLOG.hasCloud()) return;
    if (!pushPending && !pushRunning) return;
    if (pushDebounceTimer) {
      clearTimeout(pushDebounceTimer);
      pushDebounceTimer = null;
    }
    var snapshot = pushPending || projects;
    if (!snapshot) return;
    pushPending = null;
    try {
      var body = JSON.stringify({ payload: JSON.parse(JSON.stringify(snapshot)) });
      accessToken().then(function (token) {
        if (!token) return;
        fetch("/api/spa-bundle", {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + token
          },
          body: body,
          keepalive: true
        }).catch(function () { /* ignore */ });
      });
    } catch (e) { /* ignore */ }
  }

  async function pushCloud(projects) {
    return enqueuePushCloud(projects);
  }

  function idOf(name) {
    var u = PMLOG.userByName(name);
    return u ? u.id : null;
  }

  function seedIfEmpty() {
    var existing = loadRaw();
    if (existing && Array.isArray(existing) && existing.length) {
      return existing.map(normalizeProject);
    }

    var t0 = today();
    var wr = idOf("王蕊");
    var lzy = idOf("李志远");
    var lyc = idOf("李忆程");
    var zyb = idOf("朱英柏");
    var zjh = idOf("张佳红");
    var wb = idOf("王博");
    var lmc = idOf("林梦成");
    var byq = idOf("毕亚青");
    var lb = idOf("李博");
    var xbw = idOf("许博文");

    function inboxFor(ids, dayOffset) {
      var o = {};
      (ids || []).forEach(function (id) {
        if (id) o[id] = addDays(t0, dayOffset) + "T09:30:00";
      });
      return o;
    }

    var projects = [
      {
        id: uid("p"), seq: 1, category: "财富管理", name: "值班手册改版",
        matter: "梳理值班流程并改版手册", progressDesc: "已完成初稿评审", deliverable: "值班手册 v1",
        targetDesc: "本月内定稿发布", createdAt: addDays(t0, -12), start: addDays(t0, -10), end: addDays(t0, 3),
        actualDev: addDays(t0, -9), leadIds: [lzy], collabIds: [wr, byq], vendor: "内部",
        costEstimate: "2", costShare: "1.2", createdBy: wr, inbox: {},
        tasks: [
          { id: uid("t"), matter: "收集各条线值班差异", progressDesc: "已访谈财富/自营", deliverable: "访谈纪要", createdAt: addDays(t0, -8) },
          { id: uid("t"), matter: "手册章节重构", progressDesc: "完成 1-4 章", deliverable: "章节稿", createdAt: addDays(t0, -5) },
          { id: uid("t"), matter: "排版与发布", progressDesc: "待终审", deliverable: "PDF 定稿", createdAt: addDays(t0, -2) }
        ],
        progress: [
          { id: uid("g"), bucket: "history", matter: "立项与范围确认", progressDesc: "确认改版边界", deliverable: "范围说明", createdAt: addDays(t0, -11) },
          { id: uid("g"), bucket: "history", matter: "初稿提交", progressDesc: "提交业务评审", deliverable: "初稿", createdAt: addDays(t0, -6) },
          { id: uid("g"), bucket: "week_done", matter: "合并评审意见；补充应急案例", progressDesc: "吸收 12 条意见；新增 3 个案例", deliverable: "修订清单；案例附录", createdAt: addDays(t0, -1) },
          { id: uid("g"), bucket: "week_plan", matter: "终审与发布", targetDesc: "完成定稿并挂网", deliverable: "定稿 PDF", createdAt: addDays(t0, 4) }
        ]
      },
      {
        id: uid("p"), seq: 2, category: "自营/资管", name: "条线日报自动化",
        matter: "日报汇总脚本与口径对齐", progressDesc: "字段已确认", deliverable: "字段清单",
        targetDesc: "减少手工填报 50%", createdAt: addDays(t0, -9), start: addDays(t0, -7), end: addDays(t0, 6),
        actualDev: addDays(t0, -6), leadIds: [lyc, wb], collabIds: [lzy], vendor: "",
        costEstimate: "5", costShare: "2", createdBy: lzy, inbox: inboxFor([wr], -1),
        tasks: [
          { id: uid("t"), matter: "梳理字段口径", progressDesc: "已冻结 v1", deliverable: "字段表", createdAt: addDays(t0, -6) },
          { id: uid("t"), matter: "脚本开发", progressDesc: "完成取数模块", deliverable: "脚本 v0.2", createdAt: addDays(t0, -3) },
          { id: uid("t"), matter: "样例联调", progressDesc: "进行中", deliverable: "联调记录", createdAt: addDays(t0, -1) }
        ],
        progress: [
          { id: uid("g"), bucket: "history", matter: "需求调研", progressDesc: "访谈自营条线", deliverable: "调研纪要", createdAt: addDays(t0, -8) },
          { id: uid("g"), bucket: "week_done", matter: "字段口径对齐", progressDesc: "业务签字确认", deliverable: "字段清单", createdAt: addDays(t0, -2) },
          { id: uid("g"), bucket: "week_plan", matter: "全量联调", targetDesc: "覆盖近 20 个交易日", deliverable: "联调报告", createdAt: addDays(t0, 5) }
        ]
      },
      {
        id: uid("p"), seq: 3, category: "合规/风控", name: "客户回访任务闭环",
        matter: "回访工单闭环与看板", progressDesc: "方案评审通过", deliverable: "流程图",
        targetDesc: "上线回访看板", createdAt: addDays(t0, -4), start: addDays(t0, -3), end: addDays(t0, 14),
        actualDev: addDays(t0, -2), leadIds: [zjh], collabIds: [lzy, wr], vendor: "外部厂商A",
        costEstimate: "8", costShare: "3", createdBy: wr, inbox: inboxFor([lzy, zjh], 0),
        tasks: [
          { id: uid("t"), matter: "工单状态机设计", progressDesc: "已评审", deliverable: "状态图", createdAt: addDays(t0, -3) },
          { id: uid("t"), matter: "看板原型", progressDesc: "第一版交互", deliverable: "原型链接", createdAt: addDays(t0, -1) }
        ],
        progress: [
          { id: uid("g"), bucket: "history", matter: "厂商选型", progressDesc: "确认厂商 A", deliverable: "选型纪要", createdAt: addDays(t0, -4) },
          { id: uid("g"), bucket: "week_done", matter: "方案评审", progressDesc: "通过并立项实施", deliverable: "评审纪要", createdAt: addDays(t0, -1) },
          { id: uid("g"), bucket: "week_plan", matter: "开发排期确认", targetDesc: "锁定里程碑", deliverable: "排期表", createdAt: addDays(t0, 6) }
        ]
      },
      {
        id: uid("p"), seq: 4, category: "投行/研究所", name: "研报模板标准化",
        matter: "统一研报章节与附件规范", progressDesc: "模板草案完成", deliverable: "Word 模板",
        targetDesc: "全所统一套用", createdAt: addDays(t0, -15), start: addDays(t0, -14), end: addDays(t0, -1),
        actualDev: addDays(t0, -13), leadIds: [lmc], collabIds: [xbw], vendor: "内部",
        costEstimate: "1.5", costShare: "0.8", createdBy: wr, inbox: {},
        tasks: [
          { id: uid("t"), matter: "收集现有模板", progressDesc: "汇总 6 套", deliverable: "样例包", createdAt: addDays(t0, -14) },
          { id: uid("t"), matter: "形成统一模板", progressDesc: "已发布", deliverable: "标准模板", createdAt: addDays(t0, -4) }
        ],
        progress: [
          { id: uid("g"), bucket: "history", matter: "现状盘点", progressDesc: "差异点清单", deliverable: "差异表", createdAt: addDays(t0, -13) },
          { id: uid("g"), bucket: "history", matter: "模板定稿", progressDesc: "所内宣贯完成", deliverable: "宣贯材料", createdAt: addDays(t0, -3) },
          { id: uid("g"), bucket: "week_done", matter: "试点套用反馈", progressDesc: "收集 8 条建议", deliverable: "反馈表", createdAt: addDays(t0, -2) },
          { id: uid("g"), bucket: "week_plan", matter: "小版本修订", targetDesc: "发布 v1.1", deliverable: "模板 v1.1", createdAt: addDays(t0, 3) }
        ]
      },
      {
        id: uid("p"), seq: 5, category: "中后台", name: "费用分摊规则梳理",
        matter: "条线费用分摊口径与台账", progressDesc: "规则讨论中", deliverable: "规则草案",
        targetDesc: "形成可执行细则", createdAt: addDays(t0, -6), start: addDays(t0, -5), end: addDays(t0, 10),
        actualDev: addDays(t0, -4), leadIds: [zyb, lb], collabIds: [wr], vendor: "",
        costEstimate: "3", costShare: "3", createdBy: zyb, inbox: inboxFor([wr], -2),
        tasks: [
          { id: uid("t"), matter: "现行规则盘点", progressDesc: "完成", deliverable: "现状说明", createdAt: addDays(t0, -5) },
          { id: uid("t"), matter: "新规则草案", progressDesc: "第二稿", deliverable: "草案 v2", createdAt: addDays(t0, -2) }
        ],
        progress: [
          { id: uid("g"), bucket: "history", matter: "跨部门对齐会", progressDesc: "明确争议点", deliverable: "会议纪要", createdAt: addDays(t0, -5) },
          { id: uid("g"), bucket: "week_done", matter: "草案修订", progressDesc: "吸收财务意见", deliverable: "草案 v2", createdAt: addDays(t0, -1) },
          { id: uid("g"), bucket: "week_plan", matter: "试算验证", targetDesc: "完成 3 个月试算", deliverable: "试算表", createdAt: addDays(t0, 5) }
        ]
      },
      {
        id: uid("p"), seq: 6, category: "IT基础设施", name: "值班监控大屏改造",
        matter: "监控指标可视化与告警联动", progressDesc: "指标清单确认", deliverable: "指标字典",
        targetDesc: "上线新版大屏", createdAt: addDays(t0, -3), start: addDays(t0, -2), end: addDays(t0, 20),
        actualDev: "", leadIds: [lb], collabIds: [lzy, lyc], vendor: "外部厂商B",
        costEstimate: "12", costShare: "4", createdBy: wr, inbox: inboxFor([lb, lzy], 0),
        tasks: [
          { id: uid("t"), matter: "指标盘点", progressDesc: "确认 28 项", deliverable: "指标字典", createdAt: addDays(t0, -2) },
          { id: uid("t"), matter: "大屏布局稿", progressDesc: "待评审", deliverable: "布局图", createdAt: addDays(t0, 0) }
        ],
        progress: [
          { id: uid("g"), bucket: "week_done", matter: "厂商启动会", progressDesc: "明确交付节奏", deliverable: "启动纪要", createdAt: addDays(t0, -1) },
          { id: uid("g"), bucket: "week_plan", matter: "原型评审", targetDesc: "通过布局方案", deliverable: "评审结论", createdAt: addDays(t0, 4) }
        ]
      },
      {
        id: uid("p"), seq: 7, category: "财富管理", name: "销售话术知识库",
        matter: "话术沉淀与检索", progressDesc: "分类体系已定", deliverable: "分类树",
        targetDesc: "上线检索页", createdAt: addDays(t0, -8), start: addDays(t0, -7), end: addDays(t0, 8),
        actualDev: addDays(t0, -6), leadIds: [byq, xbw], collabIds: [lzy], vendor: "内部",
        costEstimate: "4", costShare: "1.5", createdBy: lzy, inbox: inboxFor([wr], -1),
        tasks: [
          { id: uid("t"), matter: "话术采集", progressDesc: "已收 120 条", deliverable: "原始库", createdAt: addDays(t0, -6) },
          { id: uid("t"), matter: "审核入库", progressDesc: "完成 80%", deliverable: "审核表", createdAt: addDays(t0, -2) },
          { id: uid("t"), matter: "检索页开发", progressDesc: "进行中", deliverable: "页面原型", createdAt: addDays(t0, 0) }
        ],
        progress: [
          { id: uid("g"), bucket: "history", matter: "分类体系定稿", progressDesc: "四级分类", deliverable: "分类树", createdAt: addDays(t0, -7) },
          { id: uid("g"), bucket: "week_done", matter: "批量审核", progressDesc: "本周审核 40 条", deliverable: "审核记录", createdAt: addDays(t0, -1) },
          { id: uid("g"), bucket: "week_plan", matter: "检索联调", targetDesc: "关键词/标签可用", deliverable: "联调说明", createdAt: addDays(t0, 5) }
        ]
      },
      {
        id: uid("p"), seq: 8, category: "自营/资管", name: "持仓核对工具",
        matter: "日终持仓自动核对", progressDesc: "规则编写中", deliverable: "核对规则",
        targetDesc: "替换手工 Excel", createdAt: addDays(t0, -5), start: addDays(t0, -4), end: addDays(t0, 12),
        actualDev: addDays(t0, -3), leadIds: [wb], collabIds: [lyc, zjh], vendor: "",
        costEstimate: "6", costShare: "2.5", createdBy: wr, inbox: inboxFor([wb], -2),
        tasks: [
          { id: uid("t"), matter: "差异规则定义", progressDesc: "初稿完成", deliverable: "规则说明", createdAt: addDays(t0, -3) },
          { id: uid("t"), matter: "核对引擎", progressDesc: "开发中", deliverable: "", createdAt: addDays(t0, -1) }
        ],
        progress: [
          { id: uid("g"), bucket: "history", matter: "样例差异复盘", progressDesc: "梳理 5 类差异", deliverable: "案例集", createdAt: addDays(t0, -4) },
          { id: uid("g"), bucket: "week_done", matter: "规则初稿评审", progressDesc: "提出 6 项修改", deliverable: "评审意见", createdAt: addDays(t0, -1) },
          { id: uid("g"), bucket: "week_plan", matter: "引擎联调", targetDesc: "跑通日终样例", deliverable: "样例结果", createdAt: addDays(t0, 6) }
        ]
      }
    ];

    var sampleMeta = [
      { reqDept: "财富管理部", reqContact: "张敏", hasAnnualContract: "否", systemNature: "业务连续性", totalInvest: "", annualOpsCost: "" },
      { reqDept: "自营业务部", reqContact: "陈浩", hasAnnualContract: "是", systemNature: "业务赋能", totalInvest: "", annualOpsCost: "" },
      { reqDept: "合规部", reqContact: "刘芳", hasAnnualContract: "是", systemNature: "监管刚性", totalInvest: "", annualOpsCost: "" },
      { reqDept: "研究所", reqContact: "周凯", hasAnnualContract: "否", systemNature: "业务赋能", totalInvest: "", annualOpsCost: "" },
      { reqDept: "财务部", reqContact: "孙倩", hasAnnualContract: "否", systemNature: "业务赋能", totalInvest: "", annualOpsCost: "" },
      { reqDept: "运维部", reqContact: "赵磊", hasAnnualContract: "是", systemNature: "业务连续性", totalInvest: "", annualOpsCost: "" },
      { reqDept: "财富管理部", reqContact: "王倩", hasAnnualContract: "否", systemNature: "业务赋能", totalInvest: "", annualOpsCost: "" },
      { reqDept: "自营业务部", reqContact: "李楠", hasAnnualContract: "否", systemNature: "业务赋能", totalInvest: "", annualOpsCost: "" }
    ];
    projects.forEach(function (p, idx) {
      var meta = sampleMeta[idx] || {};
      p.funcDesc = p.funcDesc || p.matter || "";
      p.reqDept = meta.reqDept || "";
      p.reqContact = meta.reqContact || "";
      p.hasAnnualContract = meta.hasAnnualContract || "";
      p.systemNature = meta.systemNature || "";
      p.totalInvest = meta.totalInvest || "";
      p.annualOpsCost = meta.annualOpsCost || "";
      normalizeProject(p);
      (p.tasks || []).forEach(function (t) {
        if (!t.createdBy) t.createdBy = p.createdBy || (p.leadIds && p.leadIds[0]) || null;
      });
      (p.progress || []).forEach(function (g) {
        if (g.bucket === "history" && !g.archivedAt) g.archivedAt = g.createdAt || today();
      });
    });
    persist(projects);
    return projects;
  }

  /**
   * 修正早期批量导入：Excel「创建人」为空时脚本默认写成王蕊。
   * 一次性改为特殊管理员 admin001；已跑过的浏览器不再重复改写。
   */
  function repairBulkImportCreators(projects) {
    var FLAG = "pmlog_fix_bulk_creator_admin_v1";
    try {
      if (localStorage.getItem(FLAG) === "1") return false;
    } catch (e) { /* ignore */ }
    var admin = (PMLOG.USERS || []).find(function (u) {
      return u && u.username === "admin001";
    });
    if (!admin || !admin.id) return false;
    var wrIds = { u_wr: true };
    (PMLOG.USERS || []).concat(PMLOG.PEOPLE || []).forEach(function (u) {
      if (!u) return;
      if (u.name === "王蕊" || u.username === "leader_wangrui" || u.id === "u_wr") {
        if (u.id) wrIds[u.id] = true;
      }
    });
    if (typeof PMLOG.resolveUserId === "function") {
      wrIds[PMLOG.resolveUserId("u_wr")] = true;
    }
    var changed = 0;
    (projects || []).forEach(function (p) {
      if (!p) return;
      if (p.createdBy && wrIds[p.createdBy]) {
        p.createdBy = admin.id;
        touchProject(p);
        changed += 1;
      }
      (p.tasks || []).forEach(function (t) {
        if (!t || !t.createdBy || !wrIds[t.createdBy]) return;
        t.createdBy = admin.id;
        changed += 1;
      });
    });
    try { localStorage.setItem(FLAG, "1"); } catch (e) { /* ignore */ }
    return changed > 0;
  }

  PMLOG.Store = {
    projects: [],
    systems: [],

    reload: async function () {
      // 先刷本地；再与云端按项目合并（保留 updatedAt 更新、内容更完整的一侧）
      var localBefore = stripTombstonedProjects(
        (this.projects && this.projects.length) ? this.projects : (loadRaw() || [])
      );
      // 启动路径必须可超时退出，否则 spa-bundle PUT 挂起时首页会永久空白
      await flushPushCloudBounded(FLUSH_TIMEOUT_MS);
      var cloud = await pullCloud();
      if (cloud !== null) {
        // 云端明确为空数组：以空为准，不再 seed 演示数据
        if (!cloud.length) {
          this.projects = [];
          persist(this.projects);
        } else {
          this.projects = stripTombstonedProjects(
            mergeProjectLists(cloud, localBefore).map(normalizeProject)
          );
          persist(this.projects);
          // 回写云端：入队即可，不阻塞首页渲染；后台继续带超时重试
          // 若存在墓碑，整包覆盖，防止合并把已删项目写回
          if (Object.keys(projectTombstones || {}).length) pushReplaceAll = true;
          pushCloud(this.projects);
        }
      } else if (localBefore && localBefore.length) {
        this.projects = localBefore.map(normalizeProject);
        persist(this.projects);
        if (Object.keys(projectTombstones || {}).length) pushReplaceAll = true;
        pushCloud(this.projects);
      } else {
        // 无云端且无本地：保持空列表（不再写入演示种子）
        this.projects = [];
        persist(this.projects);
      }
      wipeLegacySystemsOnce();
      this.systems = mergeSystems(PMLOG.SYSTEMS_SEED || [], loadSystemsRaw() || []);
      // 历史批量导入在「创建人」为空时误默认成王蕊；一次性改挂到特殊管理员
      if (repairBulkImportCreators(this.projects)) {
        persist(this.projects);
        pushReplaceAll = true;
        pushCloud(this.projects);
      }
      return this;
    },

    /** 清空全部项目（本地 + 云端），用于清测试数据 */
    clearAllProjects: async function () {
      this.projects = [];
      persist(this.projects);
      await flushPushCloudBounded(FLUSH_TIMEOUT_MS);
      pushReplaceAll = true;
      await enqueuePushCloud([]);
      await flushPushCloudBounded(FLUSH_TIMEOUT_MS);
      return this;
    },

    /** 清空系统档案（本地自定义 + 内存；预设种子另由 data.js 控制） */
    clearAllSystems: function () {
      this.systems = [];
      persistSystems([]);
      return this;
    },

    listSystems: function () {
      if (!this.systems || !this.systems.length) {
        this.systems = mergeSystems(PMLOG.SYSTEMS_SEED || [], loadSystemsRaw() || []);
      }
      return this.systems;
    },

    findSystem: function (name) {
      var n = String(name || "").trim();
      if (!n) return null;
      return (this.listSystems() || []).find(function (s) { return s.name === n; }) || null;
    },

    /** 新建/更新系统档案（简称及扩展属性） */
    upsertSystem: function (name, shortName, extra) {
      var n = String(name || "").trim();
      var s = String(shortName || "").trim();
      if (!n) throw new Error("请填写系统名称");
      if (!s) throw new Error("请填写系统简称");
      extra = extra || {};
      var list = this.listSystems().slice();
      var hit = list.find(function (x) { return x.name === n; });
      var next = normalizeSystemRow(Object.assign({}, hit || {}, extra, { name: n, short: s }));
      if (hit) {
        Object.keys(next).forEach(function (k) { hit[k] = next[k]; });
      } else {
        list.push(next);
      }
      list.sort(function (a, b) { return a.name.localeCompare(b.name, "zh"); });
      this.systems = list;
      persistSystems(list.filter(function (item) {
        return !(PMLOG.SYSTEMS_SEED || []).some(function (seed) {
          return seed.name === item.name && String(seed.short || "") === String(item.short || "") &&
            !item.sysDept && !item.deptContact && !item.sysFuncDesc && !item.sysGoLive &&
            !item.projectManager && !item.opsOwner && !item.sysStatus &&
            !item.vendor && !item.opsOrgName;
        });
      }));
      return next;
    },

    /** 供页面在刷新/跳转前主动刷盘 */
    flushCloud: function () {
      return flushPushCloud();
    },

    /** 页面 pagehide / beforeunload 时尽力推送 */
    beaconFlush: function () {
      beaconPushCloud(this.projects);
    },

    save: function () {
      // 保存前规范化，保证 tasks/progress 始终为数组；并剔除墓碑项目
      this.projects = stripTombstonedProjects((this.projects || []).map(normalizeProject));
      persist(this.projects);
      return pushCloud(this.projects);
    },

    nextSeq: function () {
      var max = 0;
      this.projects.forEach(function (p) { if (p.seq > max) max = p.seq; });
      return max + 1;
    },

    byId: function (id) {
      return this.projects.find(function (p) { return p.id === id; }) || null;
    },

    /** 同名项目归集键：类别+系统名称+系统简称+项目名称 */
    projectIdentityKey: function (p) {
      return [
        String((p && p.category) || "").trim(),
        String((p && p.systemName) || "").trim(),
        String((p && p.systemShort) || "").trim(),
        String((p && p.name) || "").trim()
      ].join("\u0001").toLowerCase();
    },

    findByIdentity: function (payload) {
      var key = this.projectIdentityKey(payload || {});
      if (!key || key === "\u0001\u0001\u0001") return null;
      var self = this;
      return (this.projects || []).find(function (p) {
        return self.projectIdentityKey(p) === key;
      }) || null;
    },

    removeProject: function (id) {
      var before = (this.projects || []).length;
      var target = (this.projects || []).find(function (p) { return p && p.id === id; });
      this.projects = (this.projects || []).filter(function (p) { return p.id !== id; });
      if (this.projects.length === before) throw new Error("项目不存在");
      // 任务寄托在项目下：删项目即连带移除全部 tasks
      // 墓碑 + 整包覆盖推送：避免与云端合并把项目/任务救回，导致二次导入叠出大量任务
      addProjectTombstone(id);
      pushReplaceAll = true;
      if (target) {
        try {
          console.info("[pmlog] removed project", id, "tasks=", ((target.tasks || []).length));
        } catch (e) { /* ignore */ }
      }
      this.save();
      return true;
    },

    createProject: function (payload, actor, opts) {
      opts = opts || {};
      var now = today();
      var inbox = {};
      var recipients = [];
      if (actor.role === "leader") {
        (payload.leadIds || []).concat(payload.collabIds || []).forEach(function (id) {
          var u = PMLOG.userById(id);
          if (u && u.role === "employee" && recipients.indexOf(id) < 0) recipients.push(id);
        });
      } else {
        (PMLOG.USERS || []).forEach(function (u) {
          if (u.role === "leader") recipients.push(u.id);
        });
      }
      recipients.forEach(function (id) {
        inbox[id] = new Date().toISOString();
      });

      var createdBy = payload.createdBy || (actor && actor.id) || "";
      var sysDept = payload.sysDept != null ? payload.sysDept : (payload.reqDept || "");
      var project = normalizeProject({
        id: uid("p"),
        seq: this.nextSeq(),
        category: payload.category || "",
        name: payload.name || "",
        systemName: payload.systemName || "",
        systemShort: payload.systemShort || "",
        matter: payload.matter || "",
        funcDesc: payload.funcDesc || payload.matter || "",
        progressDesc: payload.progressDesc || "",
        deliverable: payload.deliverable || "",
        targetDesc: payload.targetDesc || "",
        createdAt: payload.createdAt || now,
        start: payload.planStart || payload.start || "",
        end: payload.planEnd || payload.end || "",
        actualDev: payload.actualDev || "",
        planStart: payload.planStart || payload.start || "",
        planEnd: payload.planEnd || payload.end || "",
        actualStart: payload.actualStart || "",
        actualEnd: payload.actualEnd || "",
        projectDesc: payload.projectDesc || "",
        projectRisk: payload.projectRisk || "",
        isAnnual: payload.isAnnual || "",
        leadIds: (payload.leadIds || []).slice(),
        collabIds: (payload.collabIds || []).slice(),
        vendor: payload.vendor || "",
        opsOwner: payload.opsOwner || "",
        costEstimate: payload.costEstimate != null ? String(payload.costEstimate) : "",
        costShare: payload.costShare != null ? String(payload.costShare) : "",
        totalInvest: payload.totalInvest != null ? String(payload.totalInvest) : "",
        annualOpsCost: payload.annualOpsCost != null ? String(payload.annualOpsCost) : "",
        reqDept: sysDept,
        sysDept: sysDept,
        reqContact: payload.reqContact || "",
        hasAnnualContract: payload.hasAnnualContract || "",
        systemNature: payload.systemNature || "",
        deptContact: payload.deptContact || payload.reqContact || "",
        sysFuncDesc: payload.sysFuncDesc || payload.funcDesc || "",
        sysGoLive: payload.sysGoLive || "",
        sysImportance: payload.sysImportance || "",
        buildMode: payload.buildMode || "",
        projectManager: payload.projectManager || "",
        sysStatus: payload.sysStatus || "",
        builderNature: payload.builderNature || "",
        opsOrgName: payload.opsOrgName || "",
        opsOrgNature: payload.opsOrgNature || "",
        authorizedUsers: payload.authorizedUsers != null ? String(payload.authorizedUsers) : "",
        dataSizeGb: payload.dataSizeGb != null ? String(payload.dataSizeGb) : "",
        dbBrand: payload.dbBrand || "",
        createdBy: createdBy,
        inbox: inbox,
        tasks: [],
        progress: [],
        updatedAt: Date.now()
      });
      this.projects.push(project);
      if (!opts.skipSave) this.save();
      return project;
    },

    /**
     * 批量导入：只在末尾 save 一次。
     * 同名（类别+系统名称+系统简称+项目名称）归集为一条项目，子任务追加到归档。
     * 若库中已有同名项目，则向其追加子任务，不重复建项。
     */
    importProjects: function (payloads, actor) {
      var self = this;
      var created = [];
      var mergedIntoExisting = 0;
      var tasksAdded = 0;
      var keyToId = {};
      (this.projects || []).forEach(function (p) {
        var k = self.projectIdentityKey(p);
        if (k) keyToId[k] = p.id;
      });
      (payloads || []).forEach(function (raw) {
        var payload = Object.assign({}, raw || {});
        var initialTask = payload.initialTask || null;
        delete payload.initialTask;
        var key = self.projectIdentityKey(payload);
        var existingId = key ? keyToId[key] : null;
        var p = existingId ? self.byId(existingId) : null;
        if (!p) {
          p = self.createProject(payload, actor, { skipSave: true });
          if (key) keyToId[key] = p.id;
          created.push(p);
        } else {
          mergedIntoExisting += 1;
          // 用导入行补齐空字段（不覆盖已有非空值）
          ["vendor", "opsOwner", "sysDept", "reqDept", "planStart", "planEnd", "actualStart", "actualEnd", "projectDesc", "projectRisk", "isAnnual", "deptContact", "sysFuncDesc", "sysGoLive", "sysImportance", "buildMode", "projectManager", "sysStatus", "systemNature", "builderNature", "opsOrgName", "opsOrgNature", "authorizedUsers", "annualOpsCost", "dataSizeGb", "dbBrand"].forEach(function (field) {
            if (!p[field] && payload[field]) p[field] = payload[field];
          });
          function mergeIds(field) {
            var cur = (p[field] || []).slice();
            (payload[field] || []).forEach(function (id) {
              if (id && cur.indexOf(id) < 0) cur.push(id);
            });
            p[field] = cur;
          }
          mergeIds("leadIds");
          mergeIds("collabIds");
          touchProject(p);
        }
        if (initialTask && (initialTask.matter || initialTask.progressDesc)) {
          try {
            self.upsertImportedTask(p.id, Object.assign({
              createdBy: payload.createdBy || (actor && actor.id) || null
            }, initialTask), { skipSave: true });
            tasksAdded += 1;
          } catch (err) {
            /* 子任务校验失败时仍保留项目 */
          }
        }
      });
      if (created.length || mergedIntoExisting || tasksAdded) this.save();
      return {
        projects: created,
        created: created.length,
        mergedRows: mergedIntoExisting,
        tasksAdded: tasksAdded
      };
    },

    updateProject: function (id, patch) {
      var p = this.byId(id);
      if (!p) throw new Error("项目不存在");
      Object.keys(patch).forEach(function (k) {
        if (k === "id" || k === "seq" || k === "tasks" || k === "progress" || k === "inbox" || k === "updatedAt") return;
        p[k] = patch[k];
      });
      touchProject(p);
      this.save();
      return p;
    },

    addTask: function (projectId, task) {
      return this.addSubtaskAndArchive(projectId, task);
    },

    /** 按 pairId 找计划/完成情况一对任务 */
    findTaskPair: function (project, pairId) {
      var plan = null;
      var done = null;
      if (!pairId) return { plan: null, done: null };
      ((project && project.tasks) || []).forEach(function (x) {
        if (!x || x.pairId !== pairId) return;
        if (x.kind === "done") done = x;
        else plan = x;
      });
      return { plan: plan, done: done };
    },

    /**
     * 导入任务：按「事项/功能」配对。
     * 任务类型=计划描述 → 写入/新建计划侧；=完成情况描述 → 写入同事项的完成情况侧。
     */
    upsertImportedTask: function (projectId, task, opts) {
      opts = opts || {};
      var p = this.byId(projectId);
      if (!p) throw new Error("项目不存在");
      var matter = String((task && task.matter) || "").trim();
      var desc = String((task && task.progressDesc) || "").trim();
      if (!matter) throw new Error("请填写事项/功能");
      var kind = (task && task.kind) === "done" ? "done" : "plan";
      var self = this;

      function syncSharedFields(target) {
        if (!target) return;
        if (task.deliverable != null && String(task.deliverable).trim()) target.deliverable = task.deliverable;
        if (task.planEnd) target.planEnd = task.planEnd;
        if (task.planStart || task.startDate) {
          var ps = String(task.planStart || task.startDate || "").trim();
          if (ps) {
            target.planStart = ps;
            target.startDate = ps;
          }
        }
        if (task.nature === "assign" || task.nature === "self") target.nature = task.nature;
        if (task.isAnnual === "是" || task.isAnnual === "否" || task.isAnnual === "") target.isAnnual = task.isAnnual || "";
        if (Array.isArray(task.leadIds) && task.leadIds.length) target.leadIds = task.leadIds.slice();
        if (Array.isArray(task.collabIds)) target.collabIds = task.collabIds.slice();
      }

      function sameSchedule(anchor) {
        if (!anchor) return false;
        var pe = String((task && task.planEnd) || "").trim();
        var ps = String((task && (task.planStart || task.startDate)) || "").trim();
        var xpe = String(anchor.planEnd || "").trim();
        var xps = String(anchor.planStart || anchor.startDate || "").trim();
        if (pe && xpe && pe !== xpe) return false;
        if (ps && xps && ps !== xps) return false;
        return true;
      }
      function findOpenPairByMatter() {
        var pairs = {};
        var order = [];
        (p.tasks || []).forEach(function (x) {
          if (!x || !x.pairId) return;
          if (String(x.matter || "").trim() !== matter) return;
          if (!pairs[x.pairId]) {
            pairs[x.pairId] = true;
            order.push(x.pairId);
          }
        });
        for (var i = order.length - 1; i >= 0; i--) {
          var pair = self.findTaskPair(p, order[i]);
          if (!pair.plan && !pair.done) continue;
          if (kind === "plan") {
            if (pair.plan && !String(pair.plan.progressDesc || "").trim()) return pair;
          } else if (pair.done && !String(pair.done.progressDesc || "").trim()) {
            return pair;
          }
        }
        // 二次导入去重：同事项 + 同计划时间 → 更新已有配对，不新建
        for (var k = order.length - 1; k >= 0; k--) {
          var pairSame = self.findTaskPair(p, order[k]);
          var anchor = pairSame.plan || pairSame.done;
          if (!anchor || !sameSchedule(anchor)) continue;
          if (kind === "plan" && pairSame.plan) return pairSame;
          if (kind === "done" && (pairSame.done || pairSame.plan)) return pairSame;
        }
        // 完成情况：若已有同事项计划侧，优先挂到最近一对
        if (kind === "done") {
          for (var j = order.length - 1; j >= 0; j--) {
            var pair2 = self.findTaskPair(p, order[j]);
            if (pair2.plan && sameSchedule(pair2.plan)) return pair2;
          }
        }
        return null;
      }

      var hit = findOpenPairByMatter();
      if (kind === "plan") {
        if (hit && hit.plan) {
          hit.plan.progressDesc = desc;
          syncSharedFields(hit.plan);
          syncSharedFields(hit.done);
          if (hit.done) {
            hit.done.matter = matter;
            if (hit.plan.leadIds) hit.done.leadIds = hit.plan.leadIds.slice();
            if (hit.plan.collabIds) hit.done.collabIds = hit.plan.collabIds.slice();
            hit.done.planEnd = hit.plan.planEnd;
            hit.done.planStart = hit.plan.planStart;
            hit.done.startDate = hit.plan.startDate;
            hit.done.deliverable = hit.plan.deliverable;
            hit.done.nature = hit.plan.nature;
            hit.done.isAnnual = hit.plan.isAnnual || "";
          }
          touchProject(p);
          if (!opts.skipSave) this.save();
          return hit.plan;
        }
        return this.addSubtaskAndArchive(projectId, Object.assign({}, task, {
          progressDesc: desc,
          kind: "plan"
        }), opts);
      }

      // kind === done
      if (hit && hit.done) {
        hit.done.progressDesc = desc;
        hit.done.matter = matter;
        syncSharedFields(hit.done);
        if (hit.plan) {
          syncSharedFields(hit.plan);
          hit.plan.matter = matter;
          if (hit.done.leadIds) hit.plan.leadIds = hit.done.leadIds.slice();
          if (hit.done.collabIds) hit.plan.collabIds = hit.done.collabIds.slice();
          hit.plan.planEnd = hit.done.planEnd;
          hit.plan.planStart = hit.done.planStart;
          hit.plan.startDate = hit.done.startDate;
          hit.plan.deliverable = hit.done.deliverable;
          hit.plan.nature = hit.done.nature;
          hit.plan.isAnnual = hit.done.isAnnual || "";
        }
        touchProject(p);
        if (!opts.skipSave) this.save();
        return hit.done;
      }

      var planRow = this.addSubtaskAndArchive(projectId, Object.assign({}, task, {
        progressDesc: "",
        kind: "plan"
      }), opts);
      var twin = this.findTaskPair(p, planRow.pairId).done;
      if (twin) {
        twin.progressDesc = desc;
        syncSharedFields(twin);
        syncSharedFields(planRow);
        touchProject(p);
        if (!opts.skipSave) this.save();
      }
      return twin || planRow;
    },

    /**
     * 新建计划任务并生成对应完成情况记录。事项/功能必填；计划描述在分派时可为空。
     */
    addSubtaskAndArchive: function (projectId, task, opts) {
      opts = opts || {};
      var p = this.byId(projectId);
      if (!p) throw new Error("项目不存在");
      var matter = String((task && task.matter) || "").trim();
      var desc = String((task && task.progressDesc) || "").trim();
      if (!matter) throw new Error("请填写事项/功能");
      var createdAt = (task && task.createdAt) || today();
      var planStart = String((task && (task.planStart || task.startDate)) || createdAt).trim() || createdAt;
      var pairId = (task && task.pairId) || uid("pair");
      var leadIds = Array.isArray(task && task.leadIds) ? task.leadIds.slice() : [];
      var collabIds = Array.isArray(task && task.collabIds) ? task.collabIds.slice() : [];
      var row = {
        id: uid("t"),
        pairId: pairId,
        matter: matter,
        progressDesc: desc,
        deliverable: (task && task.deliverable) || "",
        planEnd: (task && task.planEnd) || "",
        actualEnd: "",
        planStart: planStart,
        actualStart: "",
        startDate: planStart,
        createdAt: createdAt,
        createdBy: (task && task.createdBy) || null,
        nature: (task && task.nature) === "assign" ? "assign" : "self",
        kind: "plan",
        isAnnual: (task && (task.isAnnual === "是" || task.isAnnual === "否")) ? task.isAnnual : "",
        completed: false,
        leadIds: leadIds,
        collabIds: collabIds
      };
      var twin = {
        id: uid("t"),
        pairId: pairId,
        matter: matter,
        progressDesc: "",
        deliverable: (task && task.deliverable) || "",
        planEnd: row.planEnd,
        actualEnd: "",
        planStart: planStart,
        actualStart: "",
        startDate: planStart,
        createdAt: createdAt,
        createdBy: row.createdBy,
        nature: row.nature,
        kind: "done",
        isAnnual: row.isAnnual || "",
        completed: false,
        leadIds: leadIds.slice(),
        collabIds: collabIds.slice()
      };
      p.tasks = p.tasks || [];
      p.tasks.push(row);
      p.tasks.push(twin);
      touchProject(p);
      if (!opts.skipSave) this.save();
      return row;
    },

    updateTask: function (projectId, taskId, patch) {
      var p = this.byId(projectId);
      if (!p) throw new Error("项目不存在");
      var t = (p.tasks || []).find(function (x) { return x.id === taskId; });
      if (!t) throw new Error("任务不存在");
      Object.assign(t, patch);
      if (t.pairId) {
        (p.tasks || []).forEach(function (x) {
          if (!x || x.id === t.id || x.pairId !== t.pairId) return;
          x.matter = t.matter;
          x.nature = t.nature;
          x.leadIds = (t.leadIds || []).slice();
          x.collabIds = (t.collabIds || []).slice();
          x.planStart = t.planStart;
          x.planEnd = t.planEnd;
          x.startDate = t.startDate;
          x.deliverable = t.deliverable;
          x.isAnnual = t.isAnnual || "";
        });
      }
      touchProject(p);
      this.save();
      return t;
    },

    completeTask: function (projectId, taskId) {
      var p = this.byId(projectId);
      if (!p) throw new Error("项目不存在");
      var t = (p.tasks || []).find(function (x) { return x.id === taskId; });
      if (!t) throw new Error("任务不存在");
      var now = today();
      (p.tasks || []).forEach(function (x) {
        if (!x) return;
        if (x.id !== t.id && !(t.pairId && x.pairId === t.pairId)) return;
        x.completed = true;
        if (!String(x.actualEnd || "").trim()) x.actualEnd = now;
      });
      touchProject(p);
      this.save();
      return t;
    },

    /** 将已完成任务对改回执行中（清除 completed，并清空实际完成时间） */
    reopenTask: function (projectId, taskId) {
      var p = this.byId(projectId);
      if (!p) throw new Error("项目不存在");
      var t = (p.tasks || []).find(function (x) { return x.id === taskId; });
      if (!t) throw new Error("任务不存在");
      (p.tasks || []).forEach(function (x) {
        if (!x) return;
        if (x.id !== t.id && !(t.pairId && x.pairId === t.pairId)) return;
        x.completed = false;
        x.actualEnd = "";
      });
      touchProject(p);
      this.save();
      return t;
    },

    removeTask: function (projectId, taskId) {
      var p = this.byId(projectId);
      if (!p) return;
      var t = (p.tasks || []).find(function (x) { return x.id === taskId; });
      var pairId = t && t.pairId;
      p.tasks = (p.tasks || []).filter(function (x) {
        if (!x) return false;
        if (x.id === taskId) return false;
        if (pairId && x.pairId === pairId) return false;
        return true;
      });
      touchProject(p);
      this.save();
    },

    addProgress: function (projectId, row) {
      var p = this.byId(projectId);
      if (!p) throw new Error("项目不存在");
      var item = {
        id: uid("g"),
        bucket: row.bucket || "history",
        matter: row.matter || "",
        progressDesc: row.progressDesc || "",
        targetDesc: row.targetDesc || "",
        deliverable: row.deliverable || "",
        createdAt: row.createdAt || today(),
        archivedAt: row.archivedAt || (row.bucket === "history" ? (row.archivedAt || today()) : "")
      };
      p.progress = p.progress || [];
      p.progress.push(item);
      touchProject(p);
      this.save();
      return item;
    },

    /**
     * 归档：本周已完成 → 历史进度；下周计划 → 本周已完成；新下周计划清空。
     * livePatches: { [progressId]: { matter, progressDesc, targetDesc, deliverable } }
     * 用于归档前把页面上未点「保存」的编辑一并写入。
     */
    archiveWeek: function (projectId, livePatches) {
      var p = this.byId(projectId);
      if (!p) throw new Error("项目不存在");
      this.ensureWeekSingleton(projectId, "week_done");
      this.ensureWeekSingleton(projectId, "week_plan");
      p = this.byId(projectId);
      if (livePatches && typeof livePatches === "object") {
        (p.progress || []).forEach(function (g) {
          var patch = livePatches[g.id];
          if (patch && typeof patch === "object") Object.assign(g, patch);
        });
      }
      var weekDone = (p.progress || []).find(function (g) { return g.bucket === "week_done"; });
      var weekPlan = (p.progress || []).find(function (g) { return g.bucket === "week_plan"; });
      var now = today();

      if (weekDone && (weekDone.matter || weekDone.progressDesc || weekDone.deliverable)) {
        p.progress.push({
          id: uid("g"),
          bucket: "history",
          matter: weekDone.matter || "",
          progressDesc: weekDone.progressDesc || "",
          targetDesc: "",
          deliverable: weekDone.deliverable || "",
          createdAt: weekDone.createdAt || now,
          archivedAt: now
        });
      }

      if (weekDone && weekPlan) {
        weekDone.matter = weekPlan.matter || "";
        weekDone.progressDesc = weekPlan.targetDesc || weekPlan.progressDesc || "";
        weekDone.deliverable = weekPlan.deliverable || "";
        weekDone.targetDesc = "";
        weekDone.createdAt = now;
      }

      if (weekPlan) {
        weekPlan.matter = "";
        weekPlan.progressDesc = "";
        weekPlan.targetDesc = "";
        weekPlan.deliverable = "";
        weekPlan.createdAt = now;
      }

      touchProject(p);
      this.save();
      return p;
    },

    updateProgress: function (projectId, progressId, patch) {
      var p = this.byId(projectId);
      if (!p) throw new Error("项目不存在");
      var g = (p.progress || []).find(function (x) { return x.id === progressId; });
      if (!g) throw new Error("进度不存在");
      Object.assign(g, patch);
      touchProject(p);
      this.save();
      return g;
    },

    removeProgress: function (projectId, progressId) {
      var p = this.byId(projectId);
      if (!p) return;
      p.progress = (p.progress || []).filter(function (x) { return x.id !== progressId; });
      touchProject(p);
      this.save();
    },

    /** 本周已完成 / 下周计划：各仅保留一条；若无则创建空行。opts.skipSave 便于批量后只 save 一次 */
    ensureWeekSingleton: function (projectId, bucket, opts) {
      opts = opts || {};
      var p = this.byId(projectId);
      if (!p) return null;
      normalizeProject(p);
      var rows = p.progress.filter(function (g) { return g.bucket === bucket; });
      var changed = false;
      var result = null;
      if (rows.length === 0) {
        var created = {
          id: uid("g"),
          bucket: bucket,
          matter: "",
          progressDesc: "",
          targetDesc: "",
          deliverable: "",
          createdAt: today()
        };
        p.progress.push(created);
        changed = true;
        result = created;
      } else if (rows.length > 1) {
        var keep = rows[0];
        var restIds = {};
        rows.slice(1).forEach(function (r) { restIds[r.id] = true; });
        p.progress = p.progress.filter(function (g) {
          return g.bucket !== bucket || !restIds[g.id];
        });
        changed = true;
        result = keep;
      } else {
        result = rows[0];
      }
      if (changed) {
        touchProject(p);
        if (!opts.skipSave) this.save();
      }
      return result;
    },

    /**
     * 打开详情时补齐本周/下周行。
     * 仅在确有新建/去重时 save，避免「已有进度的项目」每次打开都空推一次抢写。
     */
    ensureDetailProgress: function (projectId) {
      var p = this.byId(projectId);
      if (!p) return { weekDone: null, weekPlan: null };
      normalizeProject(p);
      var needSave = false;
      function ensureBucket(bucket) {
        var rows = p.progress.filter(function (g) { return g.bucket === bucket; });
        if (rows.length === 0) {
          var created = {
            id: uid("g"),
            bucket: bucket,
            matter: "",
            progressDesc: "",
            targetDesc: "",
            deliverable: "",
            createdAt: today()
          };
          p.progress.push(created);
          needSave = true;
          return created;
        }
        if (rows.length > 1) {
          var keep = rows[0];
          var restIds = {};
          rows.slice(1).forEach(function (r) { restIds[r.id] = true; });
          p.progress = p.progress.filter(function (g) {
            return g.bucket !== bucket || !restIds[g.id];
          });
          needSave = true;
          return keep;
        }
        return rows[0];
      }
      var a = ensureBucket("week_done");
      var b = ensureBucket("week_plan");
      if (needSave) {
        touchProject(p);
        this.save();
      }
      return { weekDone: a, weekPlan: b };
    },

    /** 按项目创建日与登录当日的日历日差着色：第1天红、第2天橙、第3天绿，>3天默认 */
    highlightClass: function (project) {
      if (!project || !project.createdAt) return "";
      var created = new Date(String(project.createdAt).slice(0, 10) + "T12:00:00");
      if (isNaN(created.getTime())) return "";
      var a = new Date(created.getFullYear(), created.getMonth(), created.getDate());
      var n = new Date();
      var b = new Date(n.getFullYear(), n.getMonth(), n.getDate());
      var day = Math.floor((b - a) / 86400000) + 1;
      if (day === 1) return "hl-day1";
      if (day === 2) return "hl-day2";
      if (day === 3) return "hl-day3";
      return "";
    },

    isProjectMember: function (project, userId) {
      if (!project || !userId) return false;
      if (project.createdBy === userId) return true;
      if ((project.leadIds || []).indexOf(userId) >= 0) return true;
      if ((project.collabIds || []).indexOf(userId) >= 0) return true;
      return false;
    },
    taskRelatedToUser: function (task, userId) {
      if (!task || !userId) return false;
      if (task.createdBy === userId) return true;
      if ((task.leadIds || []).indexOf(userId) >= 0) return true;
      if ((task.collabIds || []).indexOf(userId) >= 0) return true;
      return false;
    },
    relatedToUser: function (project, userId) {
      if (!project || !userId) return false;
      if (this.isProjectMember(project, userId)) return true;
      return (project.tasks || []).some(function (t) {
        return PMLOG.Store.taskRelatedToUser(t, userId);
      });
    }
  };
})(window.PMLOG);
