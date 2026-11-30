/* PMLog local SPA — login + home + detail on index */
(async function () {
  var THEME_KEY = "pmlog_theme";
  function getTheme() {
    return localStorage.getItem(THEME_KEY) === "light" ? "light" : "dark";
  }
  function applyTheme(theme) {
    var t = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", t);
    localStorage.setItem(THEME_KEY, t);
    document.querySelectorAll(".theme-select").forEach(function (sel) {
      sel.value = t;
    });
  }
  // 每次进入/刷新默认深色；会话内仍可手动切换
  applyTheme("dark");
  document.querySelectorAll(".theme-select").forEach(function (sel) {
    sel.addEventListener("change", function () {
      applyTheme(sel.value);
    });
  });

  var viewLogin = document.getElementById("view-login");
  var viewApp = document.getElementById("view-app");
  var bootSplash = document.getElementById("boot-splash");
  var hashRouteHandler = null;
  var cloud = !!(PMLOG.hasCloud && PMLOG.hasCloud());
  var loginLead = document.getElementById("login-lead");
  var loginPath = document.getElementById("login-path");
  if (cloud) {
    if (loginLead) {
      loginLead.innerHTML = "技术部门工作日志与项目管理。账号由管理员分配。<br />管理员 <code>admin001</code> · 领导 <code>wr</code> · 员工 <code>lzy</code>";
    }
    if (loginPath) loginPath.textContent = "已连接 Supabase · 项目数据在线同步";
  } else {
    if (loginLead) {
      loginLead.innerHTML = "本地演示环境 · 不连接云端<br />管理员 <code>admin001</code> / <code>xxjs@zyzq</code> · 领导 <code>wr</code> · 员工 <code>lzy</code> · 密码 <code>Pmlog@123</code>";
    }
    if (loginPath) loginPath.textContent = "数据保存在本机浏览器 localStorage";
  }

  function hideBootSplash() {
    if (bootSplash) bootSplash.classList.add("hidden");
  }

  async function bootApp(session) {
    hideBootSplash();
    viewLogin.classList.add("hidden");
    viewApp.classList.remove("hidden");
    document.body.classList.remove("is-login");

    await PMLOG.Auth.loadUsers();
    await PMLOG.Store.reload();

    // 刷新/关闭前尽力把未推送的本地变更刷上云，避免导入后首次加任务被旧包冲掉
    if (!window.__pmlogFlushBound) {
      window.__pmlogFlushBound = true;
      window.addEventListener("pagehide", function () {
        if (PMLOG.Store && typeof PMLOG.Store.beaconFlush === "function") {
          PMLOG.Store.beaconFlush();
        }
      });
    }

    var me = PMLOG.userById(session.userId);
    if (!me) {
      await PMLOG.Auth.clearSession();
      showLogin();
      return;
    }

    var isSuperAdmin = me.username === "admin001";
    var isAdmin = isSuperAdmin || me.role === "admin";
    var isLeader = me.role === "leader" || isAdmin;
    document.body.classList.toggle("is-employee", !isLeader);
    document.body.classList.toggle("is-admin", isAdmin);

    var selectedIds = isLeader ? [] : [me.id];
    var viewHome = document.getElementById("view-home");
    var viewDetail = document.getElementById("view-detail");
    var viewUsers = document.getElementById("view-users");
    var currentDetailId = null;
    var basicEditMode = false;
    var taskEditMode = false;
    var adminUsers = [];

    var LINE_ORDER = PMLOG.LINE_ORDER || ["中心主管", "财富条线", "自营资管条线", "中后台", "风控合规"];

    function pad(n) { return String(n).padStart(2, "0"); }
    function nowStr() {
      var d = new Date();
      var week = ["日", "一", "二", "三", "四", "五", "六"][d.getDay()];
      return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " 周" + week + " " + pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
    }
    function escapeHtml(s) {
      return String(s == null ? "" : s)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }
    function userName(id) {
      var u = PMLOG.userById(id);
      return u ? u.name : id;
    }
    function assigneeText(p) {
      var leads = (p.leadIds || []).map(userName);
      var collabs = (p.collabIds || []).map(userName);
      var parts = [];
      if (leads.length) parts.push("牵头：" + leads.join("、"));
      if (collabs.length) parts.push("协同：" + collabs.join("、"));
      return parts.join("；") || "—";
    }
    function assigneeHtml(p) {
      var leads = (p.leadIds || []).map(userName);
      var collabs = (p.collabIds || []).map(userName);
      if (!leads.length && !collabs.length) return "—";
      var html = "<div class=\"assignee-cell\">";
      if (leads.length) {
        html += "<div class=\"assignee-line\"><span class=\"assignee-role lead\">牵头</span>" +
          "<span class=\"assignee-names\">" + escapeHtml(leads.join("、")) + "</span></div>";
      }
      if (collabs.length) {
        // 协同超过 2 人时，第三人起用 … 收起，避免责任人列过宽
        var shown = collabs.slice(0, 2);
        var collabText = shown.join("、") + (collabs.length > 2 ? "…" : "");
        var titleAttr = collabs.length > 2
          ? " title=\"" + escapeHtml("协同：" + collabs.join("、")) + "\""
          : "";
        html += "<div class=\"assignee-line\"" + titleAttr + "><span class=\"assignee-role collab\">协同</span>" +
          "<span class=\"assignee-names\">" + escapeHtml(collabText) + "</span></div>";
      }
      return html + "</div>";
    }
    function tasksNewestFirst(tasks) {
      return (tasks || []).slice().sort(function (a, b) {
        var da = String(a.createdAt || "");
        var db = String(b.createdAt || "");
        if (da !== db) return db.localeCompare(da);
        return String(b.id || "").localeCompare(String(a.id || ""));
      });
    }
    function taskSummaryHtml(p) {
      var tasks = tasksNewestFirst(p.tasks || []).filter(function (t) {
        return (t.matter && String(t.matter).trim()) || (t.progressDesc && String(t.progressDesc).trim());
      });
      if (!tasks.length) return "—";
      return "<div class=\"task-summary\">" + tasks.map(function (t) {
        var matter = String(t.matter || "").trim() || "—";
        var desc = String(t.progressDesc || "").trim() || "—";
        // 近 3 天新任务：仅加粗 [New] 前缀，不再对事项/完成情况着色
        var isNew = !!PMLOG.Store.highlightClass({ createdAt: t.createdAt });
        var newTag = isNew ? "<span class=\"new-tag\">[New]</span>" : "";
        return "<div class=\"task-summary-item\">" +
          newTag +
          "<span class=\"task-matter\">" + escapeHtml(matter) +
          "</span><span class=\"task-sep\">：</span><span class=\"task-desc\">" + escapeHtml(desc) + "</span></div>";
      }).join("") + "</div>";
    }
    function taskSummaryText(p) {
      var tasks = tasksNewestFirst(p.tasks || []).filter(function (t) {
        return (t.matter && String(t.matter).trim()) || (t.progressDesc && String(t.progressDesc).trim());
      });
      if (!tasks.length) return "";
      return tasks.map(function (t) {
        var matter = String(t.matter || "").trim() || "—";
        var desc = String(t.progressDesc || "").trim() || "—";
        return matter + "：" + desc;
      }).join("；");
    }
    function fillCategorySelect(sel, value) {
      sel.innerHTML = PMLOG.CATEGORIES.map(function (c) {
        return "<option value=\"" + escapeHtml(c) + "\"" + (c === value ? " selected" : "") + ">" + escapeHtml(c) + "</option>";
      }).join("");
    }
    function fillOptionSelect(sel, options, value, blankLabel) {
      var opts = ["<option value=\"\">" + escapeHtml(blankLabel || "请选择") + "</option>"].concat(
        (options || []).map(function (c) {
          return "<option value=\"" + escapeHtml(c) + "\"" + (c === value ? " selected" : "") + ">" + escapeHtml(c) + "</option>";
        })
      );
      sel.innerHTML = opts.join("");
    }

    function usersByLine() {
      var map = {};
      (PMLOG.FILTER_ROSTER || []).forEach(function (r) {
        var u = PMLOG.userByName(r.name) || { id: "missing_" + r.name, name: r.name, line: r.line };
        var line = u.line || r.line || "其他";
        if (!map[line]) map[line] = [];
        map[line].push(u);
      });
      var lines = LINE_ORDER.filter(function (l) { return map[l] && map[l].length; });
      Object.keys(map).forEach(function (l) {
        if (lines.indexOf(l) < 0) lines.push(l);
      });
      return { map: map, lines: lines };
    }

    /** 芯片式责任人选择（按条线；牵头/协同互斥） */
    function renderChipPicker(el, selected, disabled) {
      selected = (selected || []).slice();
      var role = el.getAttribute("data-picker") || "";
      var scope = el.closest("form") || document;
      var other = role === "leads" ? scope.querySelector('[data-picker="collabs"]')
        : role === "collabs" ? scope.querySelector('[data-picker="leads"]') : null;
      var grouped = usersByLine();
      el.innerHTML = "";
      grouped.lines.forEach(function (line) {
        var wrap = document.createElement("div");
        wrap.className = "chip-line";
        wrap.innerHTML = "<div class=\"chip-line-title\">" + escapeHtml(line) + "</div>";
        var list = document.createElement("div");
        list.className = "chip-line-list";
        grouped.map[line].forEach(function (u) {
          var btn = document.createElement("button");
          btn.type = "button";
          btn.className = "person-chip" + (selected.indexOf(u.id) >= 0 ? " active" : "");
          btn.setAttribute("data-uid", u.id);
          btn.textContent = u.name;
          if (disabled) btn.disabled = true;
          else {
            btn.addEventListener("click", function () {
              btn.classList.toggle("active");
              if (btn.classList.contains("active") && other) {
                var peer = other.querySelector('.person-chip[data-uid="' + u.id + '"]');
                if (peer) peer.classList.remove("active");
              }
            });
          }
          list.appendChild(btn);
        });
        wrap.appendChild(list);
        el.appendChild(wrap);
      });
    }
    function readChipPicker(el) {
      return Array.prototype.slice.call(el.querySelectorAll(".person-chip.active")).map(function (b) {
        return b.getAttribute("data-uid");
      });
    }

    /** 简洁多选下拉：整行点选切换；旁侧清空；存值为顿号拼接 */
    function splitDeptValues(text) {
      return String(text || "")
        .split(/[、,，;；]+/)
        .map(function (x) { return x.trim(); })
        .filter(Boolean);
    }
    function renderMultiSelect(el, options, selectedText) {
      if (!el) return;
      var opts = (options || []).slice();
      var selected = splitDeptValues(selectedText);
      selected.forEach(function (name) {
        if (opts.indexOf(name) < 0) opts.push(name);
      });
      var placeholder = el.getAttribute("data-placeholder") || "请选择";

      // 外层：下拉 + 清空
      var row = el.parentElement;
      if (!row || !row.classList.contains("ms-select-row")) {
        row = document.createElement("div");
        row.className = "ms-select-row";
        el.parentNode.insertBefore(row, el);
        row.appendChild(el);
      }
      var clearBtn = row.querySelector(".ms-select-clear");
      if (!clearBtn) {
        clearBtn = document.createElement("button");
        clearBtn.type = "button";
        clearBtn.className = "ms-select-clear";
        clearBtn.textContent = "清空";
        clearBtn.title = "清空已选部门";
        row.appendChild(clearBtn);
      }

      el.classList.add("ms-select");
      el.classList.remove("open");
      el.innerHTML = "";

      var trigger = document.createElement("button");
      trigger.type = "button";
      trigger.className = "ms-select-trigger";
      var valueEl = document.createElement("span");
      valueEl.className = "ms-select-value";
      var caret = document.createElement("span");
      caret.className = "ms-select-caret";
      caret.textContent = "▾";
      trigger.appendChild(valueEl);
      trigger.appendChild(caret);

      var panel = document.createElement("div");
      panel.className = "ms-select-panel";
      var optionButtons = [];

      function syncOptions() {
        optionButtons.forEach(function (btn) {
          var on = selected.indexOf(btn.getAttribute("data-value")) >= 0;
          btn.classList.toggle("on", on);
          btn.setAttribute("aria-pressed", on ? "true" : "false");
        });
      }
      function syncLabel() {
        clearBtn.disabled = !selected.length;
        if (!selected.length) {
          valueEl.textContent = placeholder;
          valueEl.classList.add("is-placeholder");
          trigger.removeAttribute("title");
          valueEl.removeAttribute("title");
        } else {
          var full = selected.join("、");
          valueEl.textContent = full;
          valueEl.classList.remove("is-placeholder");
          trigger.setAttribute("title", full);
          valueEl.setAttribute("title", full);
        }
        syncOptions();
      }
      function setSelected(next) {
        selected = opts.filter(function (o) { return next.indexOf(o) >= 0; });
        syncLabel();
      }

      opts.forEach(function (name) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "ms-select-option";
        btn.setAttribute("data-value", name);
        btn.innerHTML = "<span class=\"ms-select-mark\">✓</span><span class=\"ms-select-option-text\"></span>";
        btn.querySelector(".ms-select-option-text").textContent = name;
        btn.addEventListener("click", function (e) {
          e.preventDefault();
          e.stopPropagation();
          var next = selected.slice();
          var idx = next.indexOf(name);
          if (idx >= 0) next.splice(idx, 1);
          else next.push(name);
          setSelected(next);
        });
        optionButtons.push(btn);
        panel.appendChild(btn);
      });

      trigger.addEventListener("click", function (e) {
        e.preventDefault();
        e.stopPropagation();
        var willOpen = !el.classList.contains("open");
        document.querySelectorAll(".ms-select.open").forEach(function (node) {
          if (node !== el) node.classList.remove("open");
        });
        if (willOpen) el.classList.add("open");
        else el.classList.remove("open");
      });
      panel.addEventListener("click", function (e) { e.stopPropagation(); });
      clearBtn.onclick = function (e) {
        e.preventDefault();
        e.stopPropagation();
        setSelected([]);
        el.classList.remove("open");
      };

      el.appendChild(trigger);
      el.appendChild(panel);
      el._msGetValue = function () { return selected.join("、"); };
      el._msSetValue = function (text) {
        setSelected(splitDeptValues(text));
      };
      syncLabel();

      if (!document._msSelectDocBound) {
        document._msSelectDocBound = true;
        document.addEventListener("click", function () {
          document.querySelectorAll(".ms-select.open").forEach(function (node) {
            node.classList.remove("open");
          });
        });
      }
    }
    function readMultiSelect(el) {
      if (!el) return "";
      if (typeof el._msGetValue === "function") return el._msGetValue();
      return "";
    }

    document.getElementById("top-name").textContent = me.name;
    document.getElementById("top-line").textContent = me.line || "—";
    document.getElementById("top-role").textContent = isSuperAdmin ? "特殊管理员" : (isAdmin ? "管理员" : (isLeader ? "领导" : "员工"));
    document.getElementById("btn-users").classList.toggle("hidden", !isAdmin);
    function tick() { document.getElementById("top-datetime").textContent = nowStr(); }
    tick();
    setInterval(tick, 1000);
    document.getElementById("btn-logout").onclick = async function () {
      await PMLOG.Auth.clearSession();
      location.hash = "";
      // 整页重载，避免多次 boot 残留的 hashchange / interval 监听
      location.reload();
    };
    function rosterUsers() {
      return (PMLOG.FILTER_ROSTER || []).map(function (r) {
        return PMLOG.userByName(r.name) || { id: "missing_" + r.name, name: r.name, line: r.line };
      });
    }

    function renderRoster() {
      var grid = document.getElementById("roster-grid");
      var hint = document.getElementById("filter-hint");
      var actions = document.getElementById("filter-actions");
      if (isLeader) {
        hint.textContent = "可单选或多选；空选表示全员。勾选后同步更新数据视图与项目明细。";
        actions.classList.remove("hidden");
      } else {
        hint.textContent = "员工可查看名单但不可操作；默认仅本人。";
        actions.classList.add("hidden");
      }
      var grouped = usersByLine();
      grid.innerHTML = grouped.lines.map(function (line) {
        var people = grouped.map[line] || [];
        var chips = people.map(function (u) {
          var checked = selectedIds.indexOf(u.id) >= 0;
          var locked = !isLeader;
          return "<label class=\"roster-chip" + (checked ? " on" : "") + (locked ? " locked" : "") + "\">" +
            "<input type=\"checkbox\" data-uid=\"" + u.id + "\"" + (checked ? " checked" : "") + (locked ? " disabled" : "") + " />" +
            escapeHtml(u.name) + "</label>";
        }).join("");
        return "<div class=\"line-group\"><div class=\"line-group-title\">" +
          escapeHtml(line) + " <span class=\"line-count\">" + people.length + "人</span></div>" +
          "<div class=\"line-chips\">" + chips + "</div></div>";
      }).join("");

      if (isLeader) {
        grid.querySelectorAll("input[data-uid]").forEach(function (input) {
          input.addEventListener("change", function () {
            var lab = input.closest(".roster-chip");
            if (lab) lab.classList.toggle("on", input.checked);
            selectedIds = Array.prototype.slice.call(grid.querySelectorAll("input[data-uid]:checked")).map(function (i) {
              return i.getAttribute("data-uid");
            });
            refreshHome();
          });
        });
      }
    }

    document.getElementById("btn-filter-clear").onclick = function () {
      selectedIds = [];
      renderRoster();
      refreshHome();
    };
    document.getElementById("btn-filter-all").onclick = function () {
      selectedIds = rosterUsers().map(function (u) { return u.id; });
      renderRoster();
      refreshHome();
    };

    var nameQuery = "";

    function projectDateKey(p) {
      return String(p.createdAt || p.start || p.end || "");
    }

    function sortProjectsNewestFirst(list) {
      return list.slice().sort(function (a, b) {
        var da = projectDateKey(a);
        var db = projectDateKey(b);
        if (da !== db) return db.localeCompare(da);
        return (b.seq || 0) - (a.seq || 0);
      });
    }

    function filteredProjects() {
      var all = sortProjectsNewestFirst(PMLOG.Store.projects || []);
      if (isLeader) {
        if (!selectedIds.length) return all;
        return all.filter(function (p) {
          var people = (p.leadIds || []).concat(p.collabIds || []);
          return people.some(function (id) { return selectedIds.indexOf(id) >= 0; });
        });
      }
      return all.filter(function (p) { return PMLOG.Store.relatedToUser(p, me.id); });
    }

    function listedProjects() {
      var list = filteredProjects();
      var q = String(nameQuery || "").trim().toLowerCase();
      if (!q) return list;
      return list.filter(function (p) {
        return String(p.name || "").toLowerCase().indexOf(q) >= 0;
      });
    }

    function rosterLineCounts() {
      var grouped = usersByLine();
      var counts = {};
      var total = 0;
      LINE_ORDER.forEach(function (line) {
        var n = (grouped.map[line] || []).length;
        counts[line] = n;
        total += n;
      });
      return { counts: counts, total: total };
    }

    function renderKpis(list) {
      var byCat = {};
      PMLOG.CATEGORIES.forEach(function (c) { byCat[c] = { p: 0, t: 0 }; });
      list.forEach(function (p) {
        if (!byCat[p.category]) byCat[p.category] = { p: 0, t: 0 };
        byCat[p.category].p += 1;
        byCat[p.category].t += (p.tasks || []).length;
      });
      document.getElementById("kpi-projects").textContent = String(list.length);
      document.getElementById("kpi-tasks").textContent = String(list.reduce(function (s, p) { return s + (p.tasks || []).length; }, 0));
      // 团队成员 = 各条线筛选名单人数合计（不含管理员兼职）
      document.getElementById("kpi-team").textContent = String(rosterLineCounts().total);
      function catHtml(key) {
        return PMLOG.CATEGORIES.map(function (c) {
          var n = (byCat[c] && byCat[c][key]) || 0;
          return "<div class=\"row\"><span>" + escapeHtml(c) + "</span><span>" + n + "</span></div>";
        }).join("");
      }
      document.getElementById("kpi-projects-by-cat").innerHTML = catHtml("p");
      document.getElementById("kpi-tasks-by-cat").innerHTML = catHtml("t");
    }

    function renderTable(list) {
      var tb = document.getElementById("project-tbody");
      if (!list.length) {
        var emptyMsg = String(nameQuery || "").trim() ? "未找到匹配的项目" : "暂无项目";
        tb.innerHTML = "<tr><td colspan=\"7\" class=\"empty-cell\">" + emptyMsg + "</td></tr>";
        return;
      }
      tb.innerHTML = list.map(function (p, idx) {
        var hl = PMLOG.Store.highlightClass(p);
        var newTag = hl ? "<span class=\"new-tag\">[New]</span>" : "";
        return "<tr>" +
          "<td>" + (idx + 1) + "</td>" +
          "<td>" + escapeHtml(p.category) + "</td>" +
          "<td><a href=\"#/project/" + p.id + "\" class=\"project-link " + hl + "\">" +
          newTag + escapeHtml(p.name) + "</a></td>" +
          "<td>" + assigneeHtml(p) + "</td>" +
          "<td>" + taskSummaryHtml(p) + "</td>" +
          "<td>" + escapeHtml(p.end || "—") + "</td>" +
          "<td>" + escapeHtml(p.createdAt || "—") + "</td></tr>";
      }).join("");
    }

    function refreshHome() {
      renderKpis(filteredProjects());
      renderTable(listedProjects());
    }

    var searchInput = document.getElementById("project-search");
    if (searchInput) {
      searchInput.value = nameQuery;
      searchInput.oninput = function () {
        nameQuery = searchInput.value || "";
        renderTable(listedProjects());
      };
    }

    function scrollPageTop() {
      window.scrollTo(0, 0);
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    }
    function hideAllViews() {
      viewHome.classList.add("hidden");
      viewDetail.classList.add("hidden");
      viewUsers.classList.add("hidden");
    }
    function showHome() {
      currentDetailId = null;
      basicEditMode = false;
      taskEditMode = false;
      hideAllViews();
      viewHome.classList.remove("hidden");
      refreshHome();
      scrollPageTop();
    }
    function showDetail(id) {
      var p = PMLOG.Store.byId(id);
      if (!p) { location.hash = "#/"; return; }
      currentDetailId = id;
      basicEditMode = false;
      taskEditMode = false;
      hideAllViews();
      viewDetail.classList.remove("hidden");
      fillDetail(p);
      scrollPageTop();
      requestAnimationFrame(scrollPageTop);
    }
    function showUsers() {
      if (!isAdmin) {
        if (location.hash.indexOf("#/users") === 0) location.hash = "#/";
        return;
      }
      if (!viewUsers) {
        alert("权限管理页面未加载，请强制刷新（Ctrl+F5）后重试");
        return;
      }
      currentDetailId = null;
      hideAllViews();
      viewUsers.classList.remove("hidden");
      if (typeof renderUserAdmin === "function") renderUserAdmin();
      scrollPageTop();
    }
    function route() {
      var hash = location.hash || "#/";
      if (hash === "#/users" || hash.indexOf("#/users?") === 0) {
        showUsers();
        return;
      }
      var m = hash.match(/^#\/project\/([^/]+)/);
      if (m) showDetail(m[1]);
      else showHome();
    }
    if (hashRouteHandler) window.removeEventListener("hashchange", hashRouteHandler);
    hashRouteHandler = route;
    window.addEventListener("hashchange", hashRouteHandler);
    document.getElementById("btn-back-home").onclick = function () { location.hash = "#/"; };
    document.getElementById("btn-back-home-users").onclick = function () { location.hash = "#/"; };
    var brandHome = document.getElementById("brand-home");
    if (brandHome) {
      brandHome.onclick = async function (e) {
        e.preventDefault();
        // 点击 Logo：先刷云再刷新，避免未推送的任务/周报丢失
        try {
          if (PMLOG.Store && typeof PMLOG.Store.flushCloud === "function") {
            await PMLOG.Store.flushCloud();
          }
        } catch (err) { /* ignore */ }
        if (location.hash !== "#/") location.hash = "#/";
        location.reload();
      };
    }
    document.getElementById("btn-users").onclick = function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (!isAdmin) {
        alert("仅管理员可进入权限管理");
        return;
      }
      // 直接打开：避免 hash 已是 #/users 时不触发 hashchange 导致“点击无效”
      if (location.hash !== "#/users") location.hash = "#/users";
      showUsers();
    };

    var modal = document.getElementById("modal-new");
    function syncNewFormRequired() {
      var need = !isLeader;
      ["n-matter", "n-start", "n-end"].forEach(function (id) {
        var el = document.getElementById(id);
        if (need) el.setAttribute("required", "required");
        else el.removeAttribute("required");
      });
    }
    var creatingProject = false;
    function openModal() {
      creatingProject = false;
      document.getElementById("new-form").reset();
      fillCategorySelect(document.getElementById("n-category"), PMLOG.CATEGORIES[0]);
      renderChipPicker(document.getElementById("n-leads"), isLeader ? [] : [me.id]);
      renderChipPicker(document.getElementById("n-collabs"), []);
      syncNewFormRequired();
      modal.classList.remove("hidden");
    }
    function closeModal() { modal.classList.add("hidden"); }
    document.getElementById("btn-new-project").onclick = openModal;
    document.getElementById("modal-close").onclick = closeModal;
    document.getElementById("modal-cancel").onclick = closeModal;

    /* ---------- 导入项目（xlsx，不含序号列；导出仍保留序号） ---------- */
    var IMPORT_HEADERS = [
      "项目类别", "项目名称", "创建人", "项目创建时间",
      "牵头责任人", "协同责任人", "功能描述",
      "需求提出部门", "需求部门对接人",
      "计划开始时间", "计划完成时间", "实际开发时间", "厂商",
      "预计成本（万元）", "分摊成本（万元）", "建设总投入（万元）", "年运维费用（万元）",
      "是否有年度合同", "系统性质"
    ];
    function normHeader(h) {
      return String(h == null ? "" : h)
        .replace(/\s+/g, "")
        .replace(/\*+$/g, "")
        .replace(/（/g, "(")
        .replace(/）/g, ")");
    }
    function cellStr(v) {
      if (v == null) return "";
      if (typeof v === "string") return v.trim();
      if (typeof v === "number" && isFinite(v)) return String(v);
      if (v instanceof Date && !isNaN(v.getTime())) {
        return v.getFullYear() + "-" + pad(v.getMonth() + 1) + "-" + pad(v.getDate());
      }
      return String(v).trim();
    }
    function parseDateCell(v) {
      if (v == null || v === "") return "";
      if (v instanceof Date && !isNaN(v.getTime())) {
        return v.getFullYear() + "-" + pad(v.getMonth() + 1) + "-" + pad(v.getDate());
      }
      if (typeof v === "number" && isFinite(v) && typeof XLSX !== "undefined" && XLSX.SSF && XLSX.SSF.parse_date_code) {
        var parsed = XLSX.SSF.parse_date_code(v);
        if (parsed) {
          return parsed.y + "-" + pad(parsed.m) + "-" + pad(parsed.d);
        }
      }
      var s = cellStr(v).replace(/[./]/g, "-");
      var m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
      if (m) return m[1] + "-" + pad(+m[2]) + "-" + pad(+m[3]);
      return s;
    }
    function splitPeople(text) {
      return cellStr(text)
        .split(/[、,，;；/｜|]+/)
        .map(function (x) { return x.trim(); })
        .filter(Boolean);
    }
    function resolveUserIds(text) {
      var ids = [];
      var unknown = [];
      splitPeople(text).forEach(function (name) {
        var u = PMLOG.userByName(name);
        if (u) {
          if (ids.indexOf(u.id) < 0) ids.push(u.id);
        } else {
          unknown.push(name);
        }
      });
      return { ids: ids, unknown: unknown };
    }
    function matchCategory(raw) {
      var s = cellStr(raw);
      if (!s) return "";
      var hit = (PMLOG.CATEGORIES || []).find(function (c) { return c === s; });
      if (hit) return hit;
      hit = (PMLOG.CATEGORIES || []).find(function (c) {
        return normHeader(c) === normHeader(s);
      });
      return hit || s;
    }
    function matchEnum(raw, list) {
      var s = cellStr(raw);
      if (!s) return "";
      var hit = (list || []).find(function (x) { return x === s; });
      if (hit) return hit;
      hit = (list || []).find(function (x) { return normHeader(x) === normHeader(s); });
      return hit || s;
    }
    function rowGet(row, aliases) {
      var keys = Object.keys(row || {});
      for (var i = 0; i < aliases.length; i++) {
        var want = normHeader(aliases[i]);
        for (var j = 0; j < keys.length; j++) {
          if (normHeader(keys[j]) === want) return row[keys[j]];
        }
      }
      return "";
    }
    function normalizeReqDepts(raw) {
      var allowed = {};
      (PMLOG.REQ_DEPTS || []).forEach(function (d) { allowed[d] = true; });
      var parts = splitPeople(raw);
      var ok = [];
      var unknown = [];
      parts.forEach(function (d) {
        if (allowed[d]) {
          if (ok.indexOf(d) < 0) ok.push(d);
        } else {
          unknown.push(d);
        }
      });
      return { text: ok.join("、"), unknown: unknown, parts: parts };
    }
    function buildImportPayload(row, actor) {
      var category = matchCategory(rowGet(row, ["项目类别"]));
      var name = cellStr(rowGet(row, ["项目名称"]));
      var funcDesc = cellStr(rowGet(row, ["功能描述"]));
      var leadRaw = rowGet(row, ["牵头责任人"]);
      var lead = resolveUserIds(leadRaw);
      var reqRaw = cellStr(rowGet(row, ["需求提出部门"]));
      var req = normalizeReqDepts(reqRaw);

      if (!category) return { error: "缺少项目类别" };
      if (!name) return { error: "缺少项目名称" };
      if (!cellStr(leadRaw)) return { error: "缺少牵头责任人" };
      if (!lead.ids.length) return { error: "牵头责任人未匹配到系统人员" };
      if (!funcDesc) return { error: "缺少功能描述" };
      if (!reqRaw) return { error: "缺少需求提出部门" };
      if (!req.text) return { error: "需求提出部门未匹配到通讯录部门" };

      // 协同责任人：一人，或多人用中文顿号「、」分隔（姓名须与系统人员一致）
      var collab = resolveUserIds(rowGet(row, ["协同责任人"]));
      // 协同不得包含牵头：重叠则整批导入拦截（见 importProjectsFromWorkbook）
      var overlapIds = (collab.ids || []).filter(function (id) {
        return (lead.ids || []).indexOf(id) >= 0;
      });
      if (overlapIds.length) {
        return {
          error: "请删除协同与牵头重叠责任人",
          overlap: true,
          name: name
        };
      }
      var creatorName = cellStr(rowGet(row, ["创建人"]));
      var creator = creatorName ? PMLOG.userByName(creatorName) : null;
      var warnings = [];
      if (lead.unknown.length) warnings.push("未识别牵头：" + lead.unknown.join("、"));
      if (collab.unknown.length) warnings.push("未识别协同：" + collab.unknown.join("、"));
      if (creatorName && !creator) warnings.push("未识别创建人：" + creatorName);
      if (req.unknown.length) warnings.push("未识别需求提出部门：" + req.unknown.join("、"));
      // 导入忽略「序号」列（即使表格带了也不使用）
      return {
        payload: {
          category: category,
          name: name,
          funcDesc: funcDesc,
          matter: funcDesc,
          createdAt: parseDateCell(rowGet(row, ["项目创建时间"])) || undefined,
          createdBy: creator ? creator.id : undefined,
          leadIds: lead.ids.slice(),
          collabIds: collab.ids,
          reqDept: req.text || reqRaw,
          reqContact: cellStr(rowGet(row, ["需求部门对接人"])),
          start: parseDateCell(rowGet(row, ["计划开始时间"])),
          end: parseDateCell(rowGet(row, ["计划完成时间"])),
          actualDev: parseDateCell(rowGet(row, ["实际开发时间"])),
          vendor: cellStr(rowGet(row, ["厂商"])),
          costEstimate: cellStr(rowGet(row, ["预计成本（万元）", "预计成本(万元)"])),
          costShare: cellStr(rowGet(row, ["分摊成本（万元）", "分摊成本(万元)"])),
          totalInvest: cellStr(rowGet(row, ["建设总投入（万元）", "建设总投入(万元)"])),
          annualOpsCost: cellStr(rowGet(row, ["年运维费用（万元）", "年运维费用(万元)"])),
          hasAnnualContract: matchEnum(rowGet(row, ["是否有年度合同"]), PMLOG.YES_NO || ["是", "否"]),
          systemNature: matchEnum(rowGet(row, ["系统性质"]), PMLOG.SYSTEM_NATURES || [])
        },
        warnings: warnings
      };
    }
    function pickImportSheet(wb) {
      var names = wb.SheetNames || [];
      if (names.indexOf("导入数据") >= 0) return "导入数据";
      for (var i = 0; i < names.length; i++) {
        var ws = wb.Sheets[names[i]];
        var rows = XLSX.utils.sheet_to_json(ws, { defval: "", raw: true, range: 0 });
        if (!rows.length) continue;
        var headers = Object.keys(rows[0] || {}).map(normHeader);
        if (headers.indexOf(normHeader("项目名称")) >= 0) return names[i];
      }
      return names[0] || "";
    }
    function importProjectsFromWorkbook(wb) {
      var sheetName = pickImportSheet(wb);
      if (!sheetName) throw new Error("Excel 中没有工作表");
      var ws = wb.Sheets[sheetName];
      var rows = XLSX.utils.sheet_to_json(ws, { defval: "", raw: true });
      if (!rows.length) throw new Error("表格没有数据行");
      var headers = Object.keys(rows[0] || {}).map(normHeader);
      var hasName = headers.some(function (h) { return h === normHeader("项目名称"); });
      if (!hasName) throw new Error("未找到表头「项目名称」，请按模板字段导入（无需序号列）");
      var payloads = [];
      var skipped = [];
      var warnAll = [];
      var overlapMsgs = [];
      rows.forEach(function (row, idx) {
        var built = buildImportPayload(row, me);
        if (built.error) {
          if (built.overlap) {
            overlapMsgs.push("“" + (built.name || "未命名") + "项目”：“请删除协同与牵头重叠责任人”");
          } else {
            skipped.push("第 " + (idx + 2) + " 行：" + built.error);
          }
          return;
        }
        payloads.push(built.payload);
        if (built.warnings && built.warnings.length) {
          warnAll.push("第 " + (idx + 2) + " 行：" + built.warnings.join("；"));
        }
      });
      // 任一项目牵头/协同重叠 → 整批禁止导入
      if (overlapMsgs.length) {
        throw new Error("[" + overlapMsgs.join("，") + "]");
      }
      if (!payloads.length) {
        throw new Error("没有可导入的有效行（必填：项目类别、项目名称、牵头责任人、功能描述、需求提出部门）");
      }
      var created = PMLOG.Store.importProjects(payloads, me);
      return { created: created.length, skipped: skipped, warnings: warnAll };
    }

    function rosterNamesForTemplate() {
      var names = [];
      var seen = {};
      (PMLOG.FILTER_ROSTER || []).forEach(function (r) {
        if (!r || !r.name || seen[r.name]) return;
        seen[r.name] = true;
        names.push(r.name);
      });
      if (!names.length) {
        (PMLOG.USERS || []).forEach(function (u) {
          if (!u || !u.name || u.username === "admin001" || u.role === "admin") return;
          if (seen[u.name]) return;
          seen[u.name] = true;
          names.push(u.name);
        });
      }
      return names;
    }
    function ensureExcelJs() {
      if (typeof ExcelJS !== "undefined") return Promise.resolve();
      return new Promise(function (resolve, reject) {
        var s = document.createElement("script");
        s.src = "https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js";
        s.async = true;
        s.onload = function () { resolve(); };
        s.onerror = function () { reject(new Error("Excel 模板组件加载失败")); };
        document.head.appendChild(s);
      });
    }
    function listFormula(sheetName, count) {
      return "=" + sheetName + "!$A$1:$A$" + count;
    }
    async function buildImportTemplateWorkbook() {
      await ensureExcelJs();
      var people = rosterNamesForTemplate();
      var categories = (PMLOG.CATEGORIES || []).slice();
      var natures = (PMLOG.SYSTEM_NATURES || ["监管刚性", "业务赋能", "业务连续性"]).slice();
      var yesNo = (PMLOG.YES_NO || ["是", "否"]).slice();
      var depts = (PMLOG.REQ_DEPTS || []).slice();
      var required = {
        "项目类别": true,
        "项目名称": true,
        "牵头责任人": true,
        "功能描述": true,
        "需求提出部门": true
      };
      var headers = IMPORT_HEADERS.slice();
      var wb = new ExcelJS.Workbook();
      wb.creator = "PMLog";

      var guide = wb.addWorksheet("填写说明");
      guide.getColumn(1).width = 96;
      [
        "PMLog 项目导入模板使用说明",
        "",
        "1. 在「导入数据」表按表头填写，勿改表头。",
        "2. 无需「序号」列；导出时系统会自动生成全量序号。",
        "3. 必填项（表头带*）：项目类别、项目名称、牵头责任人、功能描述、需求提出部门。",
        "4. 创建人、牵头责任人：下拉单选（姓名取自人员名单）。",
        "5. 协同责任人：可下拉选一人；多人请用中文顿号「、」分隔，姓名须与人员名单一致；不得与牵头责任人重复，否则整批无法导入。",
        "6. 需求提出部门：可下拉选一个；多部门请用中文顿号「、」分隔，名称须与部门名单一致。",
        "7. 项目类别 / 是否有年度合同 / 系统性质：请下拉选择。",
        "8. 日期建议 YYYY-MM-DD。"
      ].forEach(function (t, i) {
        var cell = guide.getCell(i + 1, 1);
        cell.value = t;
        cell.font = i === 0 ? { bold: true, size: 14 } : { size: 11 };
      });

      var peopleSheet = wb.addWorksheet("人员名单");
      people.forEach(function (name, i) { peopleSheet.getCell(i + 1, 1).value = name; });
      var deptSheet = wb.addWorksheet("部门名单");
      depts.forEach(function (name, i) { deptSheet.getCell(i + 1, 1).value = name; });
      var catSheet = wb.addWorksheet("选项_项目类别");
      categories.forEach(function (v, i) { catSheet.getCell(i + 1, 1).value = v; });
      catSheet.state = "hidden";
      var ynSheet = wb.addWorksheet("选项_是否合同");
      yesNo.forEach(function (v, i) { ynSheet.getCell(i + 1, 1).value = v; });
      ynSheet.state = "hidden";
      var natureSheet = wb.addWorksheet("选项_系统性质");
      natures.forEach(function (v, i) { natureSheet.getCell(i + 1, 1).value = v; });
      natureSheet.state = "hidden";

      var sheet = wb.addWorksheet("导入数据");
      headers.forEach(function (h, i) {
        var cell = sheet.getCell(1, i + 1);
        var isReq = !!required[h];
        cell.value = isReq ? h + "*" : h;
        cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: isReq ? "FFB45309" : "FF0B6E71" }
        };
        sheet.getColumn(i + 1).width = Math.min(20, Math.max(12, h.length + 4));
      });
      sheet.getRow(1).height = 28;
      sheet.views = [{ state: "frozen", ySplit: 1 }];

      var colIndex = {};
      headers.forEach(function (h, i) { colIndex[h] = i + 1; });
      var rows = 80;
      function applyList(col, formula, opts) {
        opts = opts || {};
        var strict = opts.strict !== false;
        for (var r = 2; r <= rows + 1; r++) {
          var dv = {
            type: "list",
            allowBlank: true,
            formulae: [formula],
            showErrorMessage: strict,
            showInputMessage: !!opts.prompt
          };
          if (strict) {
            dv.errorTitle = "请选择列表中的值";
            dv.error = "请从下拉名单中选择，或留空。";
          }
          if (opts.prompt) {
            dv.promptTitle = opts.promptTitle || "";
            dv.prompt = opts.prompt;
          }
          sheet.getCell(r, col).dataValidation = dv;
        }
      }
      applyList(colIndex["项目类别"], listFormula("选项_项目类别", categories.length));
      applyList(colIndex["创建人"], listFormula("人员名单", people.length));
      applyList(colIndex["牵头责任人"], listFormula("人员名单", people.length));
      applyList(colIndex["协同责任人"], listFormula("人员名单", people.length), {
        strict: false,
        promptTitle: "协同责任人",
        prompt: "可下拉选一人；多人请用中文顿号「、」分隔，姓名须与人员名单一致。"
      });
      applyList(colIndex["需求提出部门"], listFormula("部门名单", depts.length), {
        strict: false,
        promptTitle: "需求提出部门",
        prompt: "可下拉选一个部门；多部门请用中文顿号「、」分隔，名称须与部门名单一致。"
      });
      applyList(colIndex["是否有年度合同"], listFormula("选项_是否合同", yesNo.length));
      applyList(colIndex["系统性质"], listFormula("选项_系统性质", natures.length));
      if (colIndex["协同责任人"]) sheet.getColumn(colIndex["协同责任人"]).width = 24;
      if (colIndex["需求提出部门"]) sheet.getColumn(colIndex["需求提出部门"]).width = 26;
      if (colIndex["功能描述"]) sheet.getColumn(colIndex["功能描述"]).width = 28;
      return wb;
    }

    var importFileInput = document.getElementById("import-project-file");
    var importingProjects = false;
    var btnDownloadTpl = document.getElementById("btn-download-import-template");
    if (btnDownloadTpl) {
      btnDownloadTpl.onclick = function () {
        buildImportTemplateWorkbook().then(function (wb) {
          return wb.xlsx.writeBuffer();
        }).then(function (buf) {
          var blob = new Blob([buf], {
            type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          });
          var url = URL.createObjectURL(blob);
          var a = document.createElement("a");
          a.href = url;
          a.download = "PMLog项目导入模板.xlsx";
          document.body.appendChild(a);
          a.click();
          a.remove();
          URL.revokeObjectURL(url);
        }).catch(function (err) {
          // 回退：静态模板
          var a = document.createElement("a");
          a.href = "/PMLog项目导入模板.xlsx";
          a.download = "PMLog项目导入模板.xlsx";
          document.body.appendChild(a);
          a.click();
          a.remove();
          if (err) console.warn(err);
        });
      };
    }
    document.getElementById("btn-import-project").onclick = function () {
      if (importingProjects) return;
      if (importFileInput) {
        importFileInput.value = "";
        importFileInput.click();
      }
    };
    if (importFileInput) {
      importFileInput.onchange = function () {
        var file = importFileInput.files && importFileInput.files[0];
        if (!file) return;
        if (!/\.xlsx$/i.test(file.name)) {
          alert("请上传 .xlsx 格式文件");
          return;
        }
        importingProjects = true;
        ensureXlsx().then(function () {
          return file.arrayBuffer();
        }).then(function (buf) {
          var wb = XLSX.read(buf, { type: "array", cellDates: true });
          var result = importProjectsFromWorkbook(wb);
          refreshHome();
          var msg = "成功导入 " + result.created + " 个项目。";
          if (result.skipped.length) msg += "\n跳过 " + result.skipped.length + " 行：\n" + result.skipped.slice(0, 8).join("\n");
          if (result.warnings.length) msg += "\n注意：\n" + result.warnings.slice(0, 8).join("\n");
          msg += "\n（导入不使用序号列；导出项目明细仍保留序号）";
          alert(msg);
        }).catch(function (err) {
          alert((err && err.message) || String(err));
        }).finally(function () {
          importingProjects = false;
          importFileInput.value = "";
        });
      };
    }

    document.getElementById("new-form").onsubmit = function (e) {
      e.preventDefault();
      if (creatingProject || modal.classList.contains("hidden")) return;
      var name = document.getElementById("n-name").value.trim();
      if (!name) return alert("项目名称为必填");
      var leadIds = readChipPicker(document.getElementById("n-leads"));
      if (!leadIds.length) return alert("请至少选择一位牵头责任人");
      var matter = document.getElementById("n-matter").value.trim();
      var start = document.getElementById("n-start").value;
      var end = document.getElementById("n-end").value;
      if (!isLeader) {
        if (!matter) return alert("事项/功能为必填");
        if (!start) return alert("计划开始时间为必填");
        if (!end) return alert("计划完成时间为必填");
      }
      creatingProject = true;
      try {
        PMLOG.Store.createProject({
          category: document.getElementById("n-category").value,
          name: name,
          matter: matter,
          start: start,
          end: end,
          leadIds: leadIds,
          collabIds: readChipPicker(document.getElementById("n-collabs"))
        }, me);
        closeModal();
        refreshHome();
      } finally {
        creatingProject = false;
      }
    };

    function namesHtml(ids) {
      if (!ids || !ids.length) return "—";
      return "<span class=\"person-tags\">" + ids.map(function (id) {
        return "<span class=\"person-tag\">" + escapeHtml(userName(id)) + "</span>";
      }).join("") + "</span>";
    }
    /** 只读态多选展示：超过 3 项显示前 3 项 + …，悬停看全部 */
    function truncateMultiHtml(items, limit) {
      limit = limit == null ? 3 : limit;
      var list = (items || []).map(function (x) { return String(x || "").trim(); }).filter(Boolean);
      if (!list.length) return "—";
      var full = list.join("、");
      var shown = list.length > limit ? list.slice(0, limit).join("、") + "…" : full;
      if (list.length > limit) {
        return "<span class=\"trunc-tip\" title=\"" + escapeHtml(full) + "\">" + escapeHtml(shown) + "</span>";
      }
      return "<span class=\"trunc-tip\">" + escapeHtml(shown) + "</span>";
    }
    function dash(v) { return v ? escapeHtml(v) : "—"; }

    function setBasicMode(editing) {
      basicEditMode = !!editing;
      document.getElementById("basic-actions-view").classList.toggle("hidden", basicEditMode);
      document.getElementById("basic-actions-edit").classList.toggle("hidden", !basicEditMode);
      document.getElementById("basic-view").classList.toggle("hidden", basicEditMode);
      document.getElementById("basic-form").classList.toggle("hidden", !basicEditMode);
    }
    function setTaskMode(editing) {
      taskEditMode = !!editing;
      document.getElementById("task-actions-view").classList.toggle("hidden", taskEditMode);
      document.getElementById("task-actions-edit").classList.toggle("hidden", !taskEditMode);
    }

    function fillBasicView(p) {
      document.getElementById("v-category").textContent = p.category || "—";
      document.getElementById("v-name").textContent = p.name || "—";
      document.getElementById("v-creator").textContent = p.createdBy ? userName(p.createdBy) : "—";
      document.getElementById("v-created").textContent = p.createdAt || "—";
      document.getElementById("v-leads").innerHTML = namesHtml(p.leadIds);
      document.getElementById("v-collabs").innerHTML = truncateMultiHtml(
        (p.collabIds || []).map(userName),
        3
      );
      document.getElementById("v-func-desc").textContent = p.funcDesc || "—";
      document.getElementById("v-req-dept").innerHTML = truncateMultiHtml(
        String(p.reqDept || "").split(/[、,，;；]+/),
        3
      );
      document.getElementById("v-req-contact").textContent = p.reqContact || "—";
      document.getElementById("v-start").textContent = p.start || "—";
      document.getElementById("v-end").textContent = p.end || "—";
      document.getElementById("v-actual").textContent = p.actualDev || "—";
      document.getElementById("v-vendor").textContent = p.vendor || "—";
      document.getElementById("v-cost").textContent = p.costEstimate || "—";
      document.getElementById("v-share").textContent = p.costShare || "—";
      document.getElementById("v-total-invest").textContent = p.totalInvest || "—";
      document.getElementById("v-ops-cost").textContent = p.annualOpsCost || "—";
      document.getElementById("v-annual-contract").textContent = p.hasAnnualContract || "—";
      document.getElementById("v-system-nature").textContent = p.systemNature || "—";
    }
    function fillBasicForm(p) {
      fillCategorySelect(document.getElementById("d-category"), p.category);
      document.getElementById("d-name").value = p.name || "";
      document.getElementById("d-creator").value = p.createdBy ? userName(p.createdBy) : "";
      document.getElementById("d-created").value = p.createdAt || "";
      document.getElementById("d-func-desc").value = p.funcDesc || "";
      renderMultiSelect(document.getElementById("d-req-dept"), PMLOG.REQ_DEPTS || [], p.reqDept || "");
      document.getElementById("d-req-contact").value = p.reqContact || "";
      document.getElementById("d-start").value = p.start || "";
      document.getElementById("d-end").value = p.end || "";
      document.getElementById("d-actual").value = p.actualDev || "";
      document.getElementById("d-vendor").value = p.vendor || "";
      document.getElementById("d-cost").value = p.costEstimate || "";
      document.getElementById("d-share").value = p.costShare || "";
      document.getElementById("d-total-invest").value = p.totalInvest || "";
      document.getElementById("d-ops-cost").value = p.annualOpsCost || "";
      fillOptionSelect(document.getElementById("d-annual-contract"), PMLOG.YES_NO, p.hasAnnualContract || "", "请选择");
      fillOptionSelect(document.getElementById("d-system-nature"), PMLOG.SYSTEM_NATURES, p.systemNature || "", "请选择");
      renderChipPicker(document.getElementById("d-leads"), p.leadIds || []);
      renderChipPicker(document.getElementById("d-collabs"), p.collabIds || []);
    }

    function fillDetail(p) {
      // 导入项目 progress 为空时，旧逻辑会连续 save 两次，易与加任务推送竞态丢数据
      if (typeof PMLOG.Store.ensureDetailProgress === "function") {
        PMLOG.Store.ensureDetailProgress(p.id);
      } else {
        PMLOG.Store.ensureWeekSingleton(p.id, "week_done");
        PMLOG.Store.ensureWeekSingleton(p.id, "week_plan");
      }
      p = PMLOG.Store.byId(p.id);

      document.getElementById("d-id").value = p.id;
      document.getElementById("d-created-label").textContent = p.createdAt || "—";

      fillBasicView(p);
      fillBasicForm(p);
      setBasicMode(basicEditMode);
      setTaskMode(taskEditMode);
      renderTasks(p);
      renderProgress(p);
    }

    document.getElementById("btn-edit-basic").onclick = function () {
      if (!currentDetailId) return;
      basicEditMode = true;
      fillBasicForm(PMLOG.Store.byId(currentDetailId));
      setBasicMode(true);
    };
    document.getElementById("btn-cancel-basic").onclick = function () {
      if (!currentDetailId) return;
      basicEditMode = false;
      fillBasicView(PMLOG.Store.byId(currentDetailId));
      setBasicMode(false);
    };
    document.getElementById("btn-save-basic").onclick = function () {
      if (!currentDetailId) return;
      var leadIds = readChipPicker(document.getElementById("d-leads"));
      if (!leadIds.length) return alert("请至少选择一位牵头责任人");
      var actual = document.getElementById("d-actual").value;
      if (!isLeader && !actual) return alert("实际开发时间为必填");
      PMLOG.Store.updateProject(currentDetailId, {
        category: document.getElementById("d-category").value,
        name: document.getElementById("d-name").value.trim(),
        funcDesc: document.getElementById("d-func-desc").value.trim(),
        reqDept: readMultiSelect(document.getElementById("d-req-dept")),
        reqContact: document.getElementById("d-req-contact").value.trim(),
        start: document.getElementById("d-start").value,
        end: document.getElementById("d-end").value,
        actualDev: actual,
        vendor: document.getElementById("d-vendor").value.trim(),
        hasAnnualContract: document.getElementById("d-annual-contract").value,
        systemNature: document.getElementById("d-system-nature").value,
        leadIds: leadIds,
        collabIds: readChipPicker(document.getElementById("d-collabs"))
      });
      basicEditMode = false;
      alert("基础信息已保存");
      fillDetail(PMLOG.Store.byId(currentDetailId));
    };

    function cellOrInput(edit, field, value, type) {
      if (!edit) {
        if (field === "progressDesc") {
          return "<td class=\"task-desc-cell\">" + (value ? "<div class=\"task-desc-view\">" + escapeHtml(value) + "</div>" : "—") + "</td>";
        }
        return "<td>" + dash(value) + "</td>";
      }
      if (field === "progressDesc") {
        return "<td class=\"task-desc-cell\"><textarea class=\"task-edit task-edit-tall\" data-f=\"progressDesc\" rows=\"5\" placeholder=\"请填写完成情况描述\">" +
          escapeHtml(value || "") + "</textarea></td>";
      }
      if (field === "matter" || field === "deliverable") {
        var ph = field === "matter" ? "请填写事项/功能" : "请填写交付物";
        return "<td><textarea class=\"task-edit task-edit-tall\" data-f=\"" + field + "\" rows=\"5\" placeholder=\"" + ph + "\">" +
          escapeHtml(value || "") + "</textarea></td>";
      }
      if (type === "date") {
        return "<td class=\"task-mid-cell\"><input type=\"date\" class=\"task-edit task-edit-date\" data-f=\"" + field + "\" value=\"" + escapeHtml(value || "") + "\" /></td>";
      }
      return "<td><input type=\"text\" class=\"task-edit task-edit-text\" data-f=\"" + field + "\" value=\"" + escapeHtml(value || "") + "\" /></td>";
    }
    function weekTextarea(field, value, placeholder, wide) {
      return "<td><textarea class=\"week-edit" + (wide ? " week-mid" : "") + "\" data-f=\"" + field +
        "\" rows=\"3\" placeholder=\"" + escapeHtml(placeholder) + "\">" + escapeHtml(value || "") + "</textarea></td>";
    }

    function renderTasks(p) {
      var tb = document.getElementById("task-tbody");
      var rows = tasksNewestFirst(p.tasks || []);
      var edit = taskEditMode;
      document.getElementById("task-table").classList.toggle("task-editing", !!edit);
      if (!rows.length) {
        tb.innerHTML = "<tr><td colspan=\"5\" class=\"empty-cell\">" + (edit ? "暂无任务，可点击添加" : "暂无任务") + "</td></tr>";
        return;
      }
      tb.innerHTML = rows.map(function (t) {
        return "<tr data-tid=\"" + t.id + "\">" +
          cellOrInput(edit, "matter", t.matter) +
          cellOrInput(edit, "progressDesc", t.progressDesc) +
          cellOrInput(edit, "deliverable", t.deliverable) +
          cellOrInput(edit, "createdAt", t.createdAt, "date") +
          "<td class=\"task-mid-cell task-creator-cell\">" + dash(t.createdBy ? userName(t.createdBy) : "") + "</td>" +
          "</tr>";
      }).join("");
    }

    function flushTaskEdits() {
      document.querySelectorAll("#task-tbody tr[data-tid]").forEach(function (tr) {
        var patch = {};
        tr.querySelectorAll("[data-f]").forEach(function (input) {
          patch[input.getAttribute("data-f")] = input.value;
        });
        if (Object.keys(patch).length) PMLOG.Store.updateTask(currentDetailId, tr.getAttribute("data-tid"), patch);
      });
    }

    document.getElementById("btn-edit-tasks").onclick = function () {
      if (!currentDetailId) return;
      taskEditMode = true;
      renderTasks(PMLOG.Store.byId(currentDetailId));
      setTaskMode(true);
    };
    document.getElementById("btn-cancel-tasks").onclick = function () {
      if (!currentDetailId) return;
      taskEditMode = false;
      renderTasks(PMLOG.Store.byId(currentDetailId));
      setTaskMode(false);
    };
    document.getElementById("btn-save-tasks").onclick = function () {
      if (!currentDetailId) return;
      flushTaskEdits();
      taskEditMode = false;
      alert("任务信息已保存");
      fillDetail(PMLOG.Store.byId(currentDetailId));
      // 回到首页时列表立即反映；并尽量刷云，降低刷新丢数
      if (typeof PMLOG.Store.flushCloud === "function") PMLOG.Store.flushCloud();
    };
    document.getElementById("btn-add-task").onclick = function () {
      if (!currentDetailId || !taskEditMode) return;
      flushTaskEdits();
      PMLOG.Store.addTask(currentDetailId, {
        matter: "新任务",
        progressDesc: "",
        deliverable: "",
        createdBy: me.id
      });
      renderTasks(PMLOG.Store.byId(currentDetailId));
      setTaskMode(true);
    };

    function renderHistory(rows) {
      if (!rows.length) {
        return "<tr><td colspan=\"5\" class=\"empty-cell\">暂无归档记录</td></tr>";
      }
      return rows.map(function (g, idx) {
        return "<tr data-gid=\"" + g.id + "\">" +
          "<td>" + (idx + 1) + "</td>" +
          "<td>" + dash(g.matter) + "</td>" +
          "<td>" + dash(g.progressDesc) + "</td>" +
          "<td>" + dash(g.deliverable) + "</td>" +
          "<td>" + dash(g.archivedAt || g.createdAt) + "</td>" +
          "</tr>";
      }).join("");
    }

    function renderWeekCompare(weekDone, weekPlan) {
      function row(label, rowData, bucket, withArchive) {
        if (!rowData) {
          return "<tr><td>" + escapeHtml(label) + "</td><td colspan=\"4\" class=\"empty-cell\">—</td></tr>";
        }
        var midField = bucket === "week_plan" ? "targetDesc" : "progressDesc";
        var midVal = bucket === "week_plan" ? rowData.targetDesc : rowData.progressDesc;
        var phMid = bucket === "week_plan" ? "请填写下周工作计划" : "请填写本周已完成工作";
        var buttons = "<button type=\"button\" class=\"btn btn-primary btn-sm btn-save-week\" data-save-week>保存</button>";
        if (withArchive) {
          buttons += "<button type=\"button\" class=\"btn btn-ghost btn-sm\" id=\"btn-archive-week\">归档</button>";
        }
        return "<tr data-gid=\"" + rowData.id + "\" data-bucket=\"" + bucket + "\">" +
          "<td>" + escapeHtml(label) + "</td>" +
          weekTextarea("matter", rowData.matter, "") +
          weekTextarea(midField, midVal, phMid, true) +
          weekTextarea("deliverable", rowData.deliverable, "") +
          "<td class=\"archive-cell week-actions\">" + buttons + "</td>" +
          "</tr>";
      }
      return row("本周已完成工作", weekDone, "week_done", true) + row("下周工作计划", weekPlan, "week_plan", false);
    }

    function flushWeekRow(tr) {
      if (!tr || !currentDetailId) return false;
      var gid = tr.getAttribute("data-gid");
      if (!gid) return false;
      var patch = {};
      tr.querySelectorAll("[data-f]").forEach(function (input) {
        patch[input.getAttribute("data-f")] = input.value;
      });
      if (!Object.keys(patch).length) return false;
      PMLOG.Store.updateProgress(currentDetailId, gid, patch);
      return true;
    }

    function collectWeekLivePatches() {
      var patches = {};
      document.querySelectorAll("#prog-week-compare tr[data-gid]").forEach(function (tr) {
        var gid = tr.getAttribute("data-gid");
        if (!gid) return;
        var patch = {};
        tr.querySelectorAll("[data-f]").forEach(function (input) {
          patch[input.getAttribute("data-f")] = input.value;
        });
        if (Object.keys(patch).length) patches[gid] = patch;
      });
      return patches;
    }

    function flushWeekEdits() {
      document.querySelectorAll("#prog-week-compare tr[data-gid]").forEach(function (tr) {
        flushWeekRow(tr);
      });
    }

    function renderProgress(p) {
      var all = p.progress || [];
      var history = all.filter(function (g) { return g.bucket === "history"; })
        .sort(function (a, b) {
          return String(a.archivedAt || a.createdAt || "").localeCompare(String(b.archivedAt || b.createdAt || ""));
        });
      document.getElementById("prog-history").innerHTML = renderHistory(history);
      // 仅读取/补齐，不在渲染时 save，避免与加任务/保存周报抢写
      var weekDone = PMLOG.Store.ensureWeekSingleton(p.id, "week_done", { skipSave: true });
      var weekPlan = PMLOG.Store.ensureWeekSingleton(p.id, "week_plan", { skipSave: true });
      document.getElementById("prog-week-compare").innerHTML = renderWeekCompare(weekDone, weekPlan);
    }

    document.getElementById("prog-week-compare").onclick = function (e) {
      if (!currentDetailId) return;
      var saveBtn = e.target.closest("[data-save-week]");
      if (saveBtn) {
        var tr = saveBtn.closest("tr[data-gid]");
        if (!flushWeekRow(tr)) return;
        var bucket = tr.getAttribute("data-bucket");
        if (typeof PMLOG.Store.flushCloud === "function") PMLOG.Store.flushCloud();
        alert(bucket === "week_plan" ? "下周工作计划已保存" : "本周已完成工作已保存");
        return;
      }
      if (!e.target.closest("#btn-archive-week")) return;
      try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch (err) { /* ignore */ }
      if (!confirm("确认归档？\n将自动保存当前文本框改动，然后：\n本周已完成 → 写入历史进度；\n下周计划 → 调整为本周已完成；\n新的下周计划清空。")) return;
      var livePatches = collectWeekLivePatches();
      PMLOG.Store.archiveWeek(currentDetailId, livePatches);
      alert("已自动保存并归档");
      fillDetail(PMLOG.Store.byId(currentDetailId));
    };

    function exportList() {
      return listedProjects();
    }
    function downloadSheet(rows, sheetName, fileName) {
      ensureXlsx().then(function () {
        var ws = XLSX.utils.aoa_to_sheet(rows);
        var wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, sheetName);
        XLSX.writeFile(wb, fileName);
      }).catch(function (err) {
        alert((err && err.message) || "Excel 组件未加载，请检查网络后刷新");
      });
    }

    document.getElementById("btn-export-detail").onclick = function () {
      var list = exportList();
      var rows = [[
        "序号",
        "项目类别", "项目名称", "创建人", "项目创建时间",
        "牵头责任人", "协同责任人", "功能描述",
        "需求提出部门", "需求部门对接人",
        "计划开始时间", "计划完成时间", "实际开发时间", "厂商",
        "预计成本（万元）", "分摊成本（万元）", "建设总投入（万元）", "年运维费用（万元）",
        "是否有年度合同", "系统性质"
      ]];
      list.forEach(function (p, idx) {
        rows.push([
          idx + 1,
          p.category || "",
          p.name || "",
          p.createdBy ? userName(p.createdBy) : "",
          p.createdAt || "",
          (p.leadIds || []).map(userName).join("、"),
          (p.collabIds || []).map(userName).join("、"),
          p.funcDesc || "",
          p.reqDept || "",
          p.reqContact || "",
          p.start || "",
          p.end || "",
          p.actualDev || "",
          p.vendor || "",
          p.costEstimate || "",
          p.costShare || "",
          p.totalInvest || "",
          p.annualOpsCost || "",
          p.hasAnnualContract || "",
          p.systemNature || ""
        ]);
      });
      downloadSheet(rows, "项目明细", "项目明细.xlsx");
    };

    document.getElementById("btn-export-week").onclick = function () {
      var list = exportList();
      var rows = [[
        "序号", "项目名称", "本周/下周", "事项/功能", "完成情况/目标",
        "交付物", "项目任务", "计划完成时间", "创建时间", "责任人"
      ]];
      function assigneeText(p) {
        var leads = (p.leadIds || []).map(userName).filter(Boolean);
        var collabs = (p.collabIds || []).map(userName).filter(Boolean);
        var parts = [];
        if (leads.length) parts.push("牵头 " + leads.join("、"));
        if (collabs.length) parts.push("协同 " + collabs.join("、"));
        return parts.join("；");
      }
      list.forEach(function (p, idx) {
        var seqNo = idx + 1;
        var taskText = taskSummaryText(p);
        var owners = assigneeText(p);
        var weekDone = (p.progress || []).find(function (g) { return g.bucket === "week_done"; }) || {};
        var weekPlan = (p.progress || []).find(function (g) { return g.bucket === "week_plan"; }) || {};
        // 每个系统项目固定导出本周、下周两行，序号与首页明细一致
        rows.push([
          seqNo,
          p.name || "",
          "本周",
          weekDone.matter || "",
          weekDone.progressDesc || "",
          weekDone.deliverable || "",
          taskText,
          p.end || "",
          p.createdAt || "",
          owners
        ]);
        rows.push([
          seqNo,
          p.name || "",
          "下周",
          weekPlan.matter || "",
          weekPlan.targetDesc || weekPlan.progressDesc || "",
          weekPlan.deliverable || "",
          taskText,
          p.end || "",
          p.createdAt || "",
          owners
        ]);
      });
      if (rows.length === 1) {
        rows.push(["", "", "", "暂无项目可导出", "", "", "", "", "", ""]);
      }
      downloadSheet(rows, "项目周报", "项目周报.xlsx");
    };

    /* ---------- 权限管理（沿用 prototypes 用户管理） ---------- */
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
      sel.innerHTML = LINE_ORDER.map(function (line) {
        return "<option value=\"" + escapeHtml(line) + "\">" + escapeHtml(line) + "</option>";
      }).join("");
    }
    function openUserForm(u) {
      if (u && !canManageUser(u)) { alert("无权编辑该账号"); return; }
      document.getElementById("user-form-wrap").classList.remove("hidden");
      document.getElementById("user-form-title").textContent = u ? "编辑用户" : "新增用户";
      document.getElementById("uf-id").value = u ? u.id : "";
      var roleSel = document.getElementById("uf-role");
      var lockSuper = !!(u && u.username === "admin001");
      if (lockSuper) roleSel.innerHTML = "<option value=\"admin\">特殊管理员</option>";
      else if (isSuperAdmin) {
        roleSel.innerHTML = "<option value=\"employee\">员工</option><option value=\"leader\">领导</option><option value=\"admin\">管理员</option>";
      } else {
        roleSel.innerHTML = "<option value=\"employee\">员工</option><option value=\"leader\">领导</option>";
      }
      roleSel.value = u ? (u.username === "admin001" ? "admin" : u.role) : "employee";
      roleSel.disabled = lockSuper;
      document.getElementById("uf-username").value = u ? u.username : "";
      document.getElementById("uf-username").disabled = lockSuper;
      document.getElementById("uf-name").value = u ? (u.display_name || u.name || "") : "";
      document.getElementById("uf-login").value = u ? (u.login_name || u.loginName || "") : "";
      document.getElementById("uf-login").disabled = lockSuper;
      fillUserLineOptions();
      document.getElementById("uf-line").value = u ? (u.line || LINE_ORDER[0]) : LINE_ORDER[0];
      var pwdRow = document.getElementById("uf-password-row");
      var pwd = document.getElementById("uf-password");
      if (u) { pwdRow.classList.add("hidden"); pwd.required = false; pwd.value = ""; }
      else { pwdRow.classList.remove("hidden"); pwd.required = true; pwd.value = "Pmlog@123"; }
    }
    async function renderIpBlocks() {
      var body = document.getElementById("ip-blocks-body");
      var sec = document.getElementById("sec-ip-blocks");
      if (!body || !sec) return;
      if (!isAdmin || !PMLOG.AdminApi || !PMLOG.AdminApi.listIpBlocks) {
        sec.classList.add("hidden");
        return;
      }
      sec.classList.remove("hidden");
      try {
        var res = await PMLOG.AdminApi.listIpBlocks();
        var blocks = res.blocks || [];
        body.innerHTML = blocks.map(function (b) {
          return "<tr>" +
            "<td><code>" + escapeHtml(b.ip) + "</code></td>" +
            "<td>" + (b.fail_count || 0) + "</td>" +
            "<td>" + escapeHtml(b.blocked_until ? String(b.blocked_until).replace("T", " ").slice(0, 19) : "—") + "</td>" +
            "<td>" + (b.remaining_minutes != null ? b.remaining_minutes + " 分钟" : "—") + "</td>" +
            "<td><button type=\"button\" class=\"btn btn-ghost btn-sm\" data-ip-unblock=\"" +
            escapeHtml(b.ip) + "\">解除封锁</button></td></tr>";
        }).join("") || "<tr><td colspan=\"5\" class=\"empty-cell\">当前无封锁 IP</td></tr>";
      } catch (err) {
        body.innerHTML = "<tr><td colspan=\"5\" class=\"empty-cell\">加载失败：" +
          escapeHtml(err.message || String(err)) + "</td></tr>";
      }
    }

    async function renderUserAdmin() {
      if (!isAdmin || !PMLOG.AdminApi) return;
      var body = document.getElementById("user-admin-body");
      try {
        var res = await PMLOG.AdminApi.list();
        adminUsers = res.users || [];
        body.innerHTML = adminUsers.map(function (u) {
          var status = u.active
            ? "<span class=\"pill ok\">启用</span>"
            : "<span class=\"pill danger\">停用</span>";
          var manage = canManageUser(u);
          var actions = manage
            ? "<button type=\"button\" class=\"btn btn-ghost btn-sm\" data-user-edit=\"" + u.id + "\">编辑</button>" +
              "<button type=\"button\" class=\"btn btn-ghost btn-sm\" data-user-reset=\"" + u.id + "\">重置密码</button>" +
              (u.username === "admin001" ? "" :
                "<button type=\"button\" class=\"btn btn-ghost btn-sm\" data-user-active=\"" + u.id + "\" data-next=\"" + (u.active ? "0" : "1") + "\">" +
                (u.active ? "停用" : "启用") + "</button>" +
                "<button type=\"button\" class=\"btn btn-ghost btn-sm\" data-user-del=\"" + u.id + "\">删除</button>")
            : "<span class=\"muted\">无权操作</span>";
          return "<tr><td><strong>" + escapeHtml(u.login_name || u.loginName || "—") + "</strong></td>" +
            "<td class=\"muted\">" + escapeHtml(u.username) + "</td>" +
            "<td>" + escapeHtml(u.display_name || u.name || "") + "</td>" +
            "<td>" + roleLabel(u.role, u.username) + "</td>" +
            "<td>" + escapeHtml(u.line || "—") + "</td>" +
            "<td>" + status + "</td>" +
            "<td>" + (u.must_change_password || u.mustChangePassword ? "待改密" : "已改密") + "</td>" +
            "<td class=\"user-actions\">" + actions + "</td></tr>";
        }).join("") || "<tr><td colspan=\"8\" class=\"empty-cell\">暂无用户</td></tr>";
      } catch (err) {
        body.innerHTML = "<tr><td colspan=\"8\" class=\"empty-cell\">加载失败：" + escapeHtml(err.message || String(err)) + "</td></tr>";
      }
      await renderIpBlocks();
    }
    if (isAdmin) {
      fillUserLineOptions();
      document.getElementById("btn-user-new").onclick = function () { openUserForm(null); };
      document.getElementById("uf-cancel").onclick = function () {
        document.getElementById("user-form-wrap").classList.add("hidden");
      };
      document.getElementById("user-form").onsubmit = async function (e) {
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
          renderRoster();
        } catch (err) {
          alert(err.message || String(err));
        }
      };
      document.getElementById("user-admin-body").onclick = async function (e) {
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
            renderRoster();
          }
        } catch (err) {
          alert(err.message || String(err));
        }
      };
      var btnIpRefresh = document.getElementById("btn-ip-refresh");
      if (btnIpRefresh) btnIpRefresh.onclick = function () { renderIpBlocks(); };
      var ipBody = document.getElementById("ip-blocks-body");
      if (ipBody) {
        ipBody.onclick = async function (e) {
          var btn = e.target.closest("[data-ip-unblock]");
          if (!btn) return;
          var ip = btn.getAttribute("data-ip-unblock");
          if (!ip || !confirm("确认解除 IP " + ip + " 的登录封锁？")) return;
          try {
            await PMLOG.AdminApi.unblockIp(ip);
            alert("已解除封锁");
            await renderIpBlocks();
          } catch (err) {
            alert(err.message || String(err));
          }
        };
      }
    }

    renderRoster();
    route();
  }

  function showLogin() {
    hideBootSplash();
    viewApp.classList.add("hidden");
    viewLogin.classList.remove("hidden");
    document.body.classList.add("is-login");
  }

  function ensureXlsx() {
    if (typeof XLSX !== "undefined") return Promise.resolve();
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = "https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js";
      s.async = true;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error("Excel 组件加载失败")); };
      document.head.appendChild(s);
    });
  }

  var form = document.getElementById("login-form");
  var err = document.getElementById("login-error");
  var loginBtn = document.getElementById("login-submit") || (form && form.querySelector('button[type="submit"]'));
  var loginUser = document.getElementById("login-username");
  var loginPwd = document.getElementById("login-password");
  var loginInFlight = false;
  var sessionReady = null;

  function setLoginBusy(busy, label) {
    if (!loginBtn) return;
    loginBtn.disabled = !!busy;
    loginBtn.setAttribute("aria-busy", busy ? "true" : "false");
    loginBtn.classList.toggle("is-loading", !!busy);
    loginBtn.textContent = label || (busy ? "登录中…" : "登录");
    if (loginUser) loginUser.disabled = !!busy;
    if (loginPwd) loginPwd.disabled = !!busy;
  }

  function enableLoginButton() {
    if (!loginBtn || loginInFlight) return;
    loginBtn.disabled = false;
    loginBtn.setAttribute("aria-busy", "false");
    loginBtn.classList.remove("is-loading");
    loginBtn.textContent = "登录";
    if (loginUser) loginUser.disabled = false;
    if (loginPwd) loginPwd.disabled = false;
  }

  if (form) {
    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (loginInFlight) return;
      loginInFlight = true;
      if (err) err.classList.add("hidden");
      setLoginBusy(true, "登录中…");
      try {
        // 等首屏会话恢复结束，避免与 restoreSession / bootApp 抢跑
        if (sessionReady) await sessionReady;
        setLoginBusy(true, "登录中…");
        var session = await PMLOG.Auth.login(
          loginUser ? loginUser.value : "",
          loginPwd ? loginPwd.value : ""
        );
        setLoginBusy(true, "进入中…");
        await bootApp(session);
      } catch (ex) {
        if (err) {
          err.textContent = ex.message || String(ex);
          err.classList.remove("hidden");
        }
        loginInFlight = false;
        enableLoginButton();
        return;
      }
      loginInFlight = false;
    });
  }

  // 有本地会话痕迹时先露出应用壳，避免长时间空白
  try {
    if (localStorage.getItem("pmlog_local_session_v3") || localStorage.getItem("pmlog_supabase_auth")) {
      viewLogin.classList.add("hidden");
      viewApp.classList.remove("hidden");
      document.body.classList.remove("is-login");
    } else {
      hideBootSplash();
      document.body.classList.add("is-login");
    }
  } catch (e) {
    hideBootSplash();
  }

  sessionReady = (async function () {
    var existing = await PMLOG.Auth.restoreSession();
    if (existing && existing.userId) {
      await bootApp(existing);
      return true;
    }
    showLogin();
    enableLoginButton();
    return false;
  })();
  await sessionReady;

  (function bindBackTop() {
    var btn = document.getElementById("btn-back-top");
    if (!btn) return;
    var threshold = 280;
    function sync() {
      if (document.body.classList.contains("is-login")) {
        btn.classList.add("hidden");
        return;
      }
      var y = window.scrollY || document.documentElement.scrollTop || 0;
      btn.classList.toggle("hidden", y < threshold);
    }
    btn.addEventListener("click", function () {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
    window.addEventListener("scroll", sync, { passive: true });
    sync();
  })();
})();
