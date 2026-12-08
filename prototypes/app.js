/* PMLog app — 项目管理 / 我的项目 v2 */
(async function () {
  var bootError = document.createElement("div");
  bootError.style.cssText = "padding:24px;font-family:sans-serif;color:#b42318";
  var session = null;
  function loginHref() {
    return window.PMLOG_BASE === "/" ? "/" : ((window.PMLOG_BASE || "") + "index.html");
  }
  function goLogin(msg) {
    try { sessionStorage.setItem("pmlog_block_auto_enter", "1"); } catch (e) { /* ignore */ }
    document.body.innerHTML = "";
    bootError.innerHTML = "";
    bootError.appendChild(document.createTextNode(msg || "登录状态已失效。"));
    var link = document.createElement("a");
    link.href = loginHref();
    link.textContent = "返回登录";
    link.style.marginLeft = "8px";
    bootError.appendChild(link);
    document.body.appendChild(bootError);
  }
  try {
    if (!window.PMLOG_CONFIG || !PMLOG_CONFIG.supabaseAnonKey) {
      throw new Error("缺少 Supabase anon key");
    }
    session = await PMLOG.Auth.restoreSession();
    if (!session || !session.userId) {
      goLogin("未检测到有效登录会话。");
      return;
    }
    if (session.mustChangePassword) {
      location.replace(loginHref());
      return;
    }
    await PMLOG.Auth.loadUsers();
  } catch (err) {
    goLogin("启动失败：" + (err.message || String(err)));
    return;
  }

  var currentUser = PMLOG.userById(session.userId);
  if (!currentUser) {
    await PMLOG.Auth.clearSession();
    goLogin("账号档案不存在或未激活。");
    return;
  }
  try { sessionStorage.removeItem("pmlog_block_auto_enter"); } catch (e) { /* ignore */ }
  localStorage.setItem("pmlog_user", currentUser.id);

  var isSuperAdmin = currentUser.username === "admin001";
  var isAdmin = isSuperAdmin || currentUser.role === "admin";
  var isLeader = isAdmin || currentUser.role === "leader";

  var items = [];
  function syncFromStore() { items = PMLOG.Store.items.slice(); }
  async function loadStore() {
    await PMLOG.Store.reload();
    syncFromStore();
  }
  try {
    await loadStore();
  } catch (err) {
    var msg = (err && err.message) || String(err);
    goLogin("业务数据加载失败（可能尚未执行 004_pm_v2.sql）：" + msg);
    return;
  }

  function today() {
    var d = new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }
  function pad(n) { return String(n).padStart(2, "0"); }
  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function userName(id) {
    var u = PMLOG.userById(id);
    return u ? u.name : id;
  }
  function assigneeText(item) {
    var leads = (item.leadIds || []).map(userName);
    var collabs = (item.collabIds || []).map(userName);
    var parts = [];
    if (leads.length) parts.push("牵头：" + leads.join("、"));
    if (collabs.length) parts.push("协同：" + collabs.join("、"));
    return parts.join("；") || "—";
  }
  function isMine(item) {
    return (item.leadIds || []).indexOf(currentUser.id) >= 0
      || (item.collabIds || []).indexOf(currentUser.id) >= 0;
  }
  function myItems() {
    return items.filter(isMine);
  }
  function itemById(id) {
    return items.find(function (i) { return i.id === id; }) || null;
  }
  function seqSortKey(item) {
    return item.seqMajor * 1000 + (item.seqMinor || 0);
  }
  function sortValue(item, key) {
    switch (key) {
      case "seq": return seqSortKey(item);
      case "category": return item.category || "";
      case "name": return item.name || "";
      case "matter": return item.matter || "";
      case "progressDesc": return item.progressDesc || "";
      case "deliverable": return item.deliverable || "";
      case "targetDesc": return item.targetDesc || "";
      case "assignedAt": return item.assignedAt || "";
      case "start": return item.start || "";
      case "end": return item.end || "";
      case "assignees": return assigneeText(item);
      default: return "";
    }
  }

  /* shell */
  document.getElementById("top-name").textContent = currentUser.name;
  document.getElementById("top-line").textContent = currentUser.line || "—";
  document.title = "PMLog — " + currentUser.name;
  document.getElementById("side-role").innerHTML =
    "当前角色<br><strong>" +
    (isSuperAdmin ? "特殊管理员" : (isAdmin ? "管理员" : (isLeader ? "领导" : "普通员工"))) +
    "</strong><br>" +
    (isLeader ? "项目管理看全员；我的项目维护本人承接项" : "仅本人项目与任务");

  document.querySelectorAll(".leader-only").forEach(function (el) {
    if (!isLeader) el.classList.add("hidden");
  });
  document.querySelectorAll(".admin-only").forEach(function (el) {
    if (!isAdmin) el.classList.add("hidden");
  });

  function tickClock() {
    var el = document.getElementById("top-datetime");
    if (!el) return;
    var d = new Date();
    var week = ["日", "一", "二", "三", "四", "五", "六"][d.getDay()];
    el.textContent = d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) +
      " 周" + week + " " + pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
  }
  tickClock();
  setInterval(tickClock, 1000);

  var sidebar = document.getElementById("sidebar");
  var toggle = document.getElementById("sidebar-toggle");
  if (toggle) {
    toggle.addEventListener("click", function () {
      sidebar.classList.toggle("collapsed");
      toggle.textContent = sidebar.classList.contains("collapsed") ? "展开" : "收起";
    });
  }

  function showSection(name, opts) {
    opts = opts || {};
    document.querySelectorAll(".section").forEach(function (s) {
      s.classList.toggle("active", s.getAttribute("data-section") === name);
    });
    document.querySelectorAll(".nav-link").forEach(function (a) {
      a.classList.toggle("active", a.getAttribute("data-section") === name);
    });
    var title = document.getElementById("page-title");
    var sub = document.getElementById("page-subtitle");
    if (name === "monitor") {
      title.textContent = "项目管理";
      sub.textContent = "全员系统项目与项目任务总览；新建/编辑/删除。";
    } else if (name === "users") {
      title.textContent = "用户管理";
      sub.textContent = "管理员维护账号。";
    } else {
      title.textContent = "我的项目";
      sub.textContent = "接收并维护本人名下的系统项目与项目任务。";
    }
    if (!opts.keepHash) location.hash = name === "work" ? "sec-work" : (name === "monitor" ? "sec-monitor" : "sec-users");
  }

  document.querySelectorAll(".nav-link, .nav-anchor").forEach(function (a) {
    a.addEventListener("click", function (e) {
      e.preventDefault();
      var section = a.getAttribute("data-section");
      if (section === "monitor" && !isLeader) return;
      if (section === "users" && !isAdmin) return;
      showSection(section);
      var anchor = a.getAttribute("data-anchor");
      if (anchor) {
        setTimeout(function () {
          var el = document.getElementById(anchor);
          if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 50);
      }
    });
  });

  var hash = (location.hash || "").replace(/^#/, "");
  if (hash.indexOf("sec-") === 0) hash = hash.slice(4);
  if (hash === "monitor" && !isLeader) hash = "work";
  if (hash === "users" && !isAdmin) hash = "work";
  showSection(hash === "monitor" || hash === "users" || hash === "work" ? hash : (isLeader ? "monitor" : "work"), { keepHash: true });

  async function refreshAll() {
    await loadStore();
    renderMgmt();
    renderMine();
    if (isAdmin) await renderUserAdmin();
  }

  /* ---------- shared table helpers ---------- */
  function fillCategorySelect(sel, includeEmpty) {
    if (!sel) return;
    var opts = (includeEmpty ? "<option value=''>全部类别</option>" : "") +
      PMLOG.CATEGORIES.map(function (c) {
        return "<option value='" + escapeHtml(c) + "'>" + escapeHtml(c) + "</option>";
      }).join("");
    sel.innerHTML = opts;
  }

  function fillEmployeePicker(box, selected) {
    selected = selected || [];
    var employees = PMLOG.USERS.filter(function (u) {
      return u.role === "employee" || u.role === "leader";
    });
    var html = "";
    PMLOG.LINE_ORDER.forEach(function (line) {
      var list = employees.filter(function (u) { return u.line === line; });
      if (!list.length) return;
      html += "<div class='member-group'><div class='member-group-title'>" + escapeHtml(line) + "</div><div class='member-group-body'>";
      list.forEach(function (u) {
        var checked = selected.indexOf(u.id) >= 0 ? " checked" : "";
        html += "<label class='member-chip'><input type='checkbox' value='" + u.id + "'" + checked + ">" +
          "<span>" + escapeHtml(u.name) + "</span></label>";
      });
      html += "</div></div>";
    });
    box.innerHTML = html || "<p class='muted'>暂无可选责任人</p>";
  }

  function checkedIds(box) {
    return Array.prototype.map.call(box.querySelectorAll("input:checked"), function (el) { return el.value; });
  }

  function itemRowHtml(item, opts) {
    opts = opts || {};
    var indent = item.itemType === "task" ? " class='is-task'" : "";
    var nameCell = (item.itemType === "task" ? "<span class='task-indent'>↳ </span>" : "") +
      "<span class='item-name'>" + escapeHtml(item.name) + "</span>" +
      (item.itemType === "task" ? " <span class='pill pending'>任务</span>" : " <span class='pill q3'>项目</span>");
    var actions = "";
    if (opts.mgmt) {
      actions = "<td>" +
        "<button type='button' class='btn btn-ghost' data-edit-item='" + item.id + "'>编辑</button>" +
        "<button type='button' class='btn btn-ghost' data-del-item='" + item.id + "'>删除</button>" +
        "</td>";
    }
    return "<tr id='item-row-" + item.id + "'" + indent + " data-item-id='" + item.id + "'>" +
      "<td>" + escapeHtml(item.seqLabel) + "</td>" +
      "<td>" + escapeHtml(item.category) + "</td>" +
      "<td>" + nameCell + "</td>" +
      "<td>" + escapeHtml(item.matter || "—") + "</td>" +
      "<td>" + escapeHtml(item.progressDesc || "—") + "</td>" +
      "<td>" + escapeHtml(item.deliverable || "—") + "</td>" +
      "<td>" + escapeHtml(item.targetDesc || "—") + "</td>" +
      "<td>" + (item.assignedAt || "—") + "</td>" +
      "<td>" + (item.start || "—") + "</td>" +
      "<td>" + (item.end || "—") + "</td>" +
      "<td>" + escapeHtml(assigneeText(item)) + "</td>" +
      actions +
      "</tr>";
  }

  function sortList(list, sortState) {
    return list.slice().sort(function (a, b) {
      var va = sortValue(a, sortState.key);
      var vb = sortValue(b, sortState.key);
      if (va < vb) return -1 * sortState.dir;
      if (va > vb) return 1 * sortState.dir;
      return seqSortKey(a) - seqSortKey(b);
    });
  }

  function bindSortable(tableId, sortState, onChange) {
    var table = document.getElementById(tableId);
    if (!table || table._sortBound) return;
    table._sortBound = true;
    table.querySelector("thead").addEventListener("click", function (e) {
      var th = e.target.closest("th.sortable");
      if (!th) return;
      var key = th.getAttribute("data-sort");
      if (sortState.key === key) sortState.dir *= -1;
      else { sortState.key = key; sortState.dir = 1; }
      onChange();
    });
  }

  function paintSortHeaders(tableId, sortState) {
    document.querySelectorAll("#" + tableId + " th.sortable").forEach(function (th) {
      th.classList.remove("asc", "desc");
      if (th.getAttribute("data-sort") === sortState.key) {
        th.classList.add(sortState.dir === 1 ? "asc" : "desc");
      }
    });
  }

  function exportItems(list, filename) {
    if (!list.length) { alert("暂无导出数据"); return; }
    var headers = ["序号", "项目类别", "项目名称", "事项/功能", "完成情况描述", "交付物", "预计目标描述", "项目分配时间", "计划开始时间", "计划完成时间", "责任人"];
    function cell(v) {
      return "<td>" + String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;") + "</td>";
    }
    var rows = list.map(function (item) {
      return "<tr>" +
        cell(item.seqLabel) + cell(item.category) + cell(item.name) +
        cell(item.matter) + cell(item.progressDesc) + cell(item.deliverable) +
        cell(item.targetDesc) + cell(item.assignedAt) + cell(item.start) +
        cell(item.end) + cell(assigneeText(item)) + "</tr>";
    }).join("");
    var html = "<html><head><meta charset='UTF-8'></head><body><table border='1'><thead><tr>" +
      headers.map(function (h) { return "<th>" + h + "</th>"; }).join("") +
      "</tr></thead><tbody>" + rows + "</tbody></table></body></html>";
    var blob = new Blob(["\ufeff" + html], { type: "application/vnd.ms-excel;charset=utf-8;" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  /* ---------- 项目管理 ---------- */
  var mgmtSort = { key: "seq", dir: 1 };
  var mgmtFilter = { category: "", text: "" };

  function openMgmtForm(kind, item) {
    document.getElementById("mgmt-form-wrap").classList.remove("hidden");
    document.getElementById("mf-kind").value = kind;
    document.getElementById("mf-id").value = item ? item.id : "";
    document.getElementById("mgmt-form-title").textContent =
      (item ? "编辑" : "新增") + (kind === "task" ? "项目任务" : "系统项目");
    document.getElementById("mf-name-label").textContent = kind === "task" ? "任务名称" : "项目名称";
    document.getElementById("mf-parent-row").classList.toggle("hidden", kind !== "task");
    fillCategorySelect(document.getElementById("mf-category"), false);
    var parentSel = document.getElementById("mf-parent");
    parentSel.innerHTML = PMLOG.Store.projects().map(function (p) {
      return "<option value='" + p.id + "'>" + escapeHtml(p.seqLabel + " · " + p.name) + "</option>";
    }).join("") || "<option value=''>暂无系统项目</option>";
    if (item) {
      document.getElementById("mf-category").value = item.category;
      document.getElementById("mf-name").value = item.name;
      document.getElementById("mf-assigned").value = item.assignedAt || today();
      document.getElementById("mf-start").value = item.start || item.assignedAt || today();
      if (kind === "task" && item.parentId) parentSel.value = item.parentId;
      fillEmployeePicker(document.getElementById("mf-leads"), item.leadIds);
      fillEmployeePicker(document.getElementById("mf-collabs"), item.collabIds);
    } else {
      document.getElementById("mf-name").value = "";
      document.getElementById("mf-assigned").value = today();
      document.getElementById("mf-start").value = today();
      fillEmployeePicker(document.getElementById("mf-leads"), []);
      fillEmployeePicker(document.getElementById("mf-collabs"), []);
    }
    document.getElementById("mgmt-form-wrap").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function closeMgmtForm() {
    document.getElementById("mgmt-form-wrap").classList.add("hidden");
  }

  document.getElementById("mf-assigned").addEventListener("change", function () {
    var start = document.getElementById("mf-start");
    if (!start.dataset.touched) start.value = this.value;
  });
  document.getElementById("mf-start").addEventListener("change", function () {
    this.dataset.touched = "1";
  });

  document.getElementById("btn-mgmt-new-project").addEventListener("click", function () {
    openMgmtForm("project", null);
  });
  document.getElementById("btn-mgmt-new-task").addEventListener("click", function () {
    if (!PMLOG.Store.projects().length) {
      alert("请先新增系统项目，再创建项目任务");
      return;
    }
    openMgmtForm("task", null);
  });
  document.getElementById("mgmt-form-cancel").addEventListener("click", closeMgmtForm);
  document.getElementById("mgmt-form-cancel-2").addEventListener("click", closeMgmtForm);

  document.getElementById("mgmt-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    var kind = document.getElementById("mf-kind").value;
    var id = document.getElementById("mf-id").value || null;
    var payload = {
      category: document.getElementById("mf-category").value,
      name: document.getElementById("mf-name").value.trim(),
      assignedAt: document.getElementById("mf-assigned").value,
      start: document.getElementById("mf-start").value,
      leadIds: checkedIds(document.getElementById("mf-leads")),
      collabIds: checkedIds(document.getElementById("mf-collabs"))
    };
    if (!payload.name) return;
    if (!payload.leadIds.length && !payload.collabIds.length) {
      alert("请至少选择一名责任人");
      return;
    }
    try {
      if (kind === "task") {
        payload.parentId = document.getElementById("mf-parent").value;
        if (!payload.parentId) { alert("请选择上级系统项目"); return; }
        var existing = id ? itemById(id) : null;
        if (existing) {
          payload.matter = existing.matter;
          payload.progressDesc = existing.progressDesc;
          payload.deliverable = existing.deliverable;
          payload.targetDesc = existing.targetDesc;
          payload.end = existing.end;
        }
        await PMLOG.Store.upsertTask(payload, id);
      } else {
        var existingP = id ? itemById(id) : null;
        if (existingP) {
          payload.matter = existingP.matter;
          payload.progressDesc = existingP.progressDesc;
          payload.deliverable = existingP.deliverable;
          payload.targetDesc = existingP.targetDesc;
          payload.end = existingP.end;
        }
        await PMLOG.Store.upsertProject(payload, id);
      }
      closeMgmtForm();
      await refreshAll();
    } catch (err) {
      alert("保存失败：" + (err.message || String(err)));
    }
  });

  function filteredMgmtList() {
    var list = PMLOG.Store.treeRows(items);
    if (mgmtFilter.category) {
      list = list.filter(function (i) { return i.category === mgmtFilter.category; });
    }
    var q = (mgmtFilter.text || "").trim().toLowerCase();
    if (q) {
      list = list.filter(function (i) {
        return [i.name, i.matter, i.progressDesc, i.deliverable, i.targetDesc, assigneeText(i)]
          .join(" ").toLowerCase().indexOf(q) >= 0;
      });
    }
    return sortList(list, mgmtSort);
  }

  function renderMgmt() {
    if (!isLeader) return;
    document.getElementById("kpi-projects").textContent = String(PMLOG.Store.projects().length);
    document.getElementById("kpi-tasks").textContent = String(PMLOG.Store.tasks().length);
    var team = PMLOG.USERS.filter(function (u) {
      return u.active !== false && (u.role === "leader" || u.role === "employee");
    });
    document.getElementById("kpi-team").textContent = String(team.length);

    fillCategorySelect(document.getElementById("mgmt-filter-category"), true);
    document.getElementById("mgmt-filter-category").value = mgmtFilter.category || "";
    document.getElementById("mgmt-filter-text").value = mgmtFilter.text || "";

    var list = filteredMgmtList();
    paintSortHeaders("mgmt-table", mgmtSort);
    document.getElementById("mgmt-body").innerHTML = list.map(function (i) {
      return itemRowHtml(i, { mgmt: true });
    }).join("") || "<tr><td colspan='12' class='muted'>暂无项目</td></tr>";
  }

  bindSortable("mgmt-table", mgmtSort, renderMgmt);
  document.getElementById("mgmt-filter-category").addEventListener("change", function () {
    mgmtFilter.category = this.value;
    renderMgmt();
  });
  document.getElementById("mgmt-filter-text").addEventListener("input", function () {
    mgmtFilter.text = this.value;
    renderMgmt();
  });
  document.getElementById("mgmt-filter-reset").addEventListener("click", function () {
    mgmtFilter = { category: "", text: "" };
    renderMgmt();
  });
  document.getElementById("btn-export-mgmt").addEventListener("click", function () {
    exportItems(filteredMgmtList(), "项目明细_" + today() + ".xls");
  });
  document.getElementById("mgmt-body").addEventListener("click", async function (e) {
    var edit = e.target.closest("[data-edit-item]");
    var del = e.target.closest("[data-del-item]");
    if (edit) {
      var item = itemById(edit.getAttribute("data-edit-item"));
      if (!item) return;
      openMgmtForm(item.itemType, item);
      return;
    }
    if (del) {
      var id = del.getAttribute("data-del-item");
      var it = itemById(id);
      if (!it) return;
      if (!confirm("确认删除「" + it.seqLabel + " " + it.name + "」？" + (it.itemType === "project" ? "其下任务将一并删除。" : ""))) return;
      try {
        await PMLOG.Store.deleteItem(id);
        await refreshAll();
      } catch (err) {
        alert("删除失败：" + (err.message || String(err)));
      }
    }
  });

  /* ---------- 我的项目 ---------- */
  var mineSort = { key: "seq", dir: 1 };
  var calCursor = new Date();
  calCursor.setDate(1);

  function renderMineCalendar() {
    var y = calCursor.getFullYear();
    var m = calCursor.getMonth();
    document.getElementById("mine-cal-title").textContent = y + "年" + (m + 1) + "月 · " + currentUser.name;
    var byDate = {};
    myItems().forEach(function (item) {
      if (!item.end) return;
      if (!byDate[item.end]) byDate[item.end] = [];
      byDate[item.end].push(item);
    });
    var firstDow = new Date(y, m, 1).getDay();
    var startOffset = (firstDow + 6) % 7;
    var daysInMonth = new Date(y, m + 1, 0).getDate();
    var html = "<div class='cal-grid cal-head'>" +
      ["一", "二", "三", "四", "五", "六", "日"].map(function (d) { return "<div>" + d + "</div>"; }).join("") +
      "</div><div class='cal-grid'>";
    var todayStr = today();
    for (var i = 0; i < startOffset; i++) html += "<div class='cal-cell empty'></div>";
    for (var day = 1; day <= daysInMonth; day++) {
      var ds = y + "-" + pad(m + 1) + "-" + pad(day);
      var list = byDate[ds] || [];
      var dow = new Date(y, m, day).getDay();
      var weekend = dow === 0 || dow === 6;
      var past = ds < todayStr;
      var cls = "cal-cell" + (weekend ? " weekend" : "") + (past ? " past" : "") + (ds === todayStr ? " today" : "");
      if (list.length) cls += " has-log";
      html += "<button type='button' class='" + cls + "' data-cal-date='" + ds + "'" +
        (list.length ? "" : " disabled") + ">" +
        "<span class='cal-day" + (weekend ? " weekend-num" : "") + "'>" + day + "</span>" +
        (list.length ? "<span class='cal-dot'></span><span class='cal-count'>" + list.length + "项</span>" : "") +
        "</button>";
    }
    html += "</div>";
    document.getElementById("mine-calendar").innerHTML = html;
    document.getElementById("mine-cal-popup").classList.add("hidden");
  }

  document.getElementById("mine-cal-prev").addEventListener("click", function () {
    calCursor.setMonth(calCursor.getMonth() - 1);
    renderMineCalendar();
  });
  document.getElementById("mine-cal-next").addEventListener("click", function () {
    calCursor.setMonth(calCursor.getMonth() + 1);
    renderMineCalendar();
  });
  document.getElementById("mine-cal-today").addEventListener("click", function () {
    calCursor = new Date();
    calCursor.setDate(1);
    renderMineCalendar();
  });
  document.getElementById("mine-calendar").addEventListener("click", function (e) {
    var btn = e.target.closest("[data-cal-date]");
    if (!btn || btn.disabled) return;
    var ds = btn.getAttribute("data-cal-date");
    var list = myItems().filter(function (i) { return i.end === ds; });
    var popup = document.getElementById("mine-cal-popup");
    if (!list.length) {
      popup.classList.add("hidden");
      return;
    }
    popup.innerHTML = "<div class='cal-popup-title'>" + ds + " 计划完成</div><ul>" +
      list.map(function (i) {
        return "<li><button type='button' class='cal-jump' data-jump-item='" + i.id + "'>" +
          escapeHtml(i.seqLabel + " · " + i.name) + "</button></li>";
      }).join("") + "</ul>";
    popup.classList.remove("hidden");
  });
  document.getElementById("mine-cal-popup").addEventListener("click", function (e) {
    var btn = e.target.closest("[data-jump-item]");
    if (!btn) return;
    jumpToMineItem(btn.getAttribute("data-jump-item"));
  });

  function jumpToMineItem(id) {
    showSection("work");
    var row = document.getElementById("item-row-" + id);
    if (!row) {
      renderMine();
      row = document.getElementById("item-row-" + id);
    }
    if (!row) return;
    row.classList.add("is-flash");
    try { row.scrollIntoView({ behavior: "smooth", block: "center" }); } catch (err) { row.scrollIntoView(true); }
    setTimeout(function () { row.classList.remove("is-flash"); }, 1400);
    var sel = document.getElementById("mq-item");
    if (sel) {
      sel.value = id;
      fillQuickForm(id);
    }
    document.getElementById("mine-cal-popup").classList.add("hidden");
  }

  function fillQuickForm(id) {
    var item = itemById(id);
    if (!item) return;
    document.getElementById("mq-matter").value = item.matter || "";
    document.getElementById("mq-progress").value = item.progressDesc || "";
    document.getElementById("mq-deliverable").value = item.deliverable || "";
    document.getElementById("mq-target").value = item.targetDesc || "";
    document.getElementById("mq-end").value = item.end || "";
  }

  function renderMineQuick() {
    var sel = document.getElementById("mq-item");
    var list = PMLOG.Store.treeRows(myItems());
    var prev = sel.value;
    sel.innerHTML = list.map(function (i) {
      return "<option value='" + i.id + "'>" + escapeHtml(i.seqLabel + " · " + i.name) + "</option>";
    }).join("") || "<option value=''>暂无承接项</option>";
    if (prev && list.some(function (i) { return i.id === prev; })) sel.value = prev;
    if (sel.value) fillQuickForm(sel.value);
  }

  document.getElementById("mq-item").addEventListener("change", function () {
    fillQuickForm(this.value);
  });
  document.getElementById("mine-quick-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    var id = document.getElementById("mq-item").value;
    if (!id) return;
    try {
      await PMLOG.Store.updateAssigneeFields(id, {
        matter: document.getElementById("mq-matter").value.trim(),
        progressDesc: document.getElementById("mq-progress").value.trim(),
        deliverable: document.getElementById("mq-deliverable").value.trim(),
        targetDesc: document.getElementById("mq-target").value.trim(),
        end: document.getElementById("mq-end").value || null
      });
      await refreshAll();
      alert("已保存");
    } catch (err) {
      alert("保存失败：" + (err.message || String(err)));
    }
  });

  function renderMineTable() {
    var list = sortList(PMLOG.Store.treeRows(myItems()), mineSort);
    paintSortHeaders("mine-table", mineSort);
    document.getElementById("mine-body").innerHTML = list.map(function (i) {
      return itemRowHtml(i, { mgmt: false });
    }).join("") || "<tr><td colspan='11' class='muted'>暂无本人项目/任务</td></tr>";
  }

  function renderMine() {
    renderMineCalendar();
    renderMineQuick();
    renderMineTable();
  }

  bindSortable("mine-table", mineSort, renderMineTable);
  document.getElementById("btn-export-mine").addEventListener("click", function () {
    exportItems(PMLOG.Store.treeRows(myItems()), "我的项目_" + currentUser.name + "_" + today() + ".xls");
  });

  /* ---------- users (admin) ---------- */
  var adminUsers = [];
  function roleLabel(role, username) {
    if (username === "admin001") return "特殊管理员";
    if (role === "admin") return "管理员";
    if (role === "leader") return "领导";
    return "员工";
  }
  function isAdminAccount(u) {
    return !!u && (u.username === "admin001" || u.role === "admin");
  }
  function canManageUser(u) {
    if (!u) return false;
    if (isSuperAdmin) return true;
    return !isAdminAccount(u);
  }
  function fillUserLineOptions() {
    var sel = document.getElementById("uf-line");
    if (!sel) return;
    sel.innerHTML = (PMLOG.LINE_ORDER || []).map(function (line) {
      return "<option value='" + escapeHtml(line) + "'>" + escapeHtml(line) + "</option>";
    }).join("");
  }
  function openUserForm(u) {
    if (u && !canManageUser(u)) { alert("无权编辑该账号"); return; }
    document.getElementById("user-form-wrap").classList.remove("hidden");
    document.getElementById("user-form-title").textContent = u ? "编辑用户" : "新增用户";
    document.getElementById("uf-id").value = u ? u.id : "";
    var roleSel = document.getElementById("uf-role");
    var lockSuper = !!(u && u.username === "admin001");
    if (lockSuper) roleSel.innerHTML = "<option value='admin'>特殊管理员</option>";
    else if (isSuperAdmin) {
      roleSel.innerHTML = "<option value='employee'>员工</option><option value='leader'>领导</option><option value='admin'>管理员</option>";
    } else {
      roleSel.innerHTML = "<option value='employee'>员工</option><option value='leader'>领导</option>";
    }
    roleSel.value = u ? (u.username === "admin001" ? "admin" : u.role) : "employee";
    roleSel.disabled = lockSuper;
    document.getElementById("uf-username").value = u ? u.username : "";
    document.getElementById("uf-username").disabled = lockSuper;
    document.getElementById("uf-name").value = u ? u.display_name : "";
    document.getElementById("uf-login").value = u ? (u.login_name || u.loginName || "") : "";
    document.getElementById("uf-login").disabled = lockSuper;
    fillUserLineOptions();
    document.getElementById("uf-line").value = u ? (u.line || PMLOG.LINE_ORDER[0]) : PMLOG.LINE_ORDER[0];
    var pwdRow = document.getElementById("uf-password-row");
    var pwd = document.getElementById("uf-password");
    if (u) { pwdRow.classList.add("hidden"); pwd.required = false; pwd.value = ""; }
    else { pwdRow.classList.remove("hidden"); pwd.required = true; pwd.value = "Pmlog@123"; }
  }
  async function renderUserAdmin() {
    if (!isAdmin || !PMLOG.AdminApi) return;
    var body = document.getElementById("user-admin-body");
    try {
      var res = await PMLOG.AdminApi.list();
      adminUsers = res.users || [];
      body.innerHTML = adminUsers.map(function (u) {
        var status = u.active ? "<span class='pill q3'>启用</span>" : "<span class='pill danger'>停用</span>";
        var manage = canManageUser(u);
        var actions = manage
          ? "<button type='button' class='btn btn-ghost' data-user-edit='" + u.id + "'>编辑</button>" +
            "<button type='button' class='btn btn-ghost' data-user-reset='" + u.id + "'>重置密码</button>" +
            (u.username === "admin001" ? "" :
              "<button type='button' class='btn btn-ghost' data-user-active='" + u.id + "' data-next='" + (u.active ? "0" : "1") + "'>" +
              (u.active ? "停用" : "启用") + "</button>" +
              "<button type='button' class='btn btn-ghost' data-user-del='" + u.id + "'>删除</button>")
          : "<span class='muted'>无权操作</span>";
        return "<tr><td><strong>" + escapeHtml(u.login_name || "—") + "</strong></td>" +
          "<td class='muted'>" + escapeHtml(u.username) + "</td>" +
          "<td>" + escapeHtml(u.display_name) + "</td>" +
          "<td>" + roleLabel(u.role, u.username) + "</td>" +
          "<td>" + escapeHtml(u.line || "—") + "</td>" +
          "<td>" + status + "</td>" +
          "<td>" + (u.must_change_password ? "待改密" : "已改密") + "</td>" +
          "<td class='user-actions'>" + actions + "</td></tr>";
      }).join("") || "<tr><td colspan='8' class='muted'>暂无用户</td></tr>";
    } catch (err) {
      body.innerHTML = "<tr><td colspan='8' class='muted'>加载失败：" + escapeHtml(err.message || String(err)) + "</td></tr>";
    }
  }
  if (isAdmin) {
    fillUserLineOptions();
    document.getElementById("btn-user-new").addEventListener("click", function () { openUserForm(null); });
    document.getElementById("uf-cancel").addEventListener("click", function () {
      document.getElementById("user-form-wrap").classList.add("hidden");
    });
    document.getElementById("user-form").addEventListener("submit", async function (e) {
      e.preventDefault();
      var id = document.getElementById("uf-id").value;
      var payload = {
        username: document.getElementById("uf-username").value.trim().toLowerCase(),
        loginName: document.getElementById("uf-login").value.trim().toLowerCase(),
        displayName: document.getElementById("uf-name").value.trim(),
        line: document.getElementById("uf-line").value,
        role: document.getElementById("uf-role").value
      };
      try {
        if (id) {
          payload.id = id;
          if (payload.username === "admin001") payload.role = "admin";
          await PMLOG.AdminApi.update(payload);
        } else {
          payload.password = document.getElementById("uf-password").value;
          await PMLOG.AdminApi.create(payload);
        }
        document.getElementById("user-form-wrap").classList.add("hidden");
        await PMLOG.Auth.loadUsers();
        await renderUserAdmin();
      } catch (err) {
        alert(err.message || String(err));
      }
    });
    document.getElementById("user-admin-body").addEventListener("click", async function (e) {
      var btn = e.target.closest("[data-user-edit],[data-user-reset],[data-user-active],[data-user-del]");
      if (!btn) return;
      var id = btn.getAttribute("data-user-edit") || btn.getAttribute("data-user-reset") ||
        btn.getAttribute("data-user-active") || btn.getAttribute("data-user-del");
      var u = adminUsers.find(function (x) { return x.id === id; });
      if (!u || !canManageUser(u)) return;
      try {
        if (btn.getAttribute("data-user-edit")) { openUserForm(u); return; }
        if (btn.getAttribute("data-user-reset")) {
          var pwd = prompt("临时密码（至少 6 位）", "Pmlog@123");
          if (!pwd) return;
          await PMLOG.AdminApi.resetPassword(id, pwd);
          alert("已重置");
          await renderUserAdmin();
          return;
        }
        if (btn.getAttribute("data-user-active")) {
          var next = btn.getAttribute("data-next") === "1";
          if (!confirm(next ? "确认启用？" : "确认停用？")) return;
          await PMLOG.AdminApi.setActive(id, next);
          await renderUserAdmin();
          return;
        }
        if (btn.getAttribute("data-user-del")) {
          if (!confirm("确认删除用户？")) return;
          await PMLOG.AdminApi.remove(id);
          await PMLOG.Auth.loadUsers();
          await renderUserAdmin();
        }
      } catch (err) {
        alert(err.message || String(err));
      }
    });
  }

  document.getElementById("btn-logout").addEventListener("click", async function () {
    if (PMLOG.Auth) await PMLOG.Auth.clearSession();
    location.replace(loginHref());
  });

  var backTop = document.getElementById("btn-back-top");
  var scrollRoot = document.querySelector(".main");
  function updateBackTop() {
    if (!backTop) return;
    var y = Math.max(scrollRoot ? scrollRoot.scrollTop : 0, window.scrollY || 0);
    backTop.classList.toggle("visible", y > 240);
  }
  if (backTop) {
    backTop.addEventListener("click", function () {
      if (scrollRoot) scrollRoot.scrollTo({ top: 0, behavior: "smooth" });
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }
  if (scrollRoot) scrollRoot.addEventListener("scroll", updateBackTop, { passive: true });
  window.addEventListener("scroll", updateBackTop, { passive: true });

  await refreshAll();
})();
