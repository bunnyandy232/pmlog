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
  var loginLead = document.getElementById("login-lead");
  var loginPath = document.getElementById("login-path");
  if (loginLead) {
    loginLead.textContent = "";
    loginLead.hidden = true;
    loginLead.classList.add("hidden");
  }
  if (loginPath) {
    loginPath.textContent = "";
    loginPath.hidden = true;
    loginPath.classList.add("hidden");
  }

  function hideBootSplash() {
    if (bootSplash) bootSplash.classList.add("hidden");
  }

  function confirmDialog(message) {
    return new Promise(function (resolve) {
      var overlay = document.getElementById("confirm-overlay");
      var textEl = document.getElementById("confirm-overlay-text");
      var okBtn = document.getElementById("confirm-ok");
      var cancelBtn = document.getElementById("confirm-cancel");
      if (!overlay || !textEl || !okBtn || !cancelBtn) {
        resolve(window.confirm(message));
        return;
      }
      textEl.textContent = String(message || "");
      overlay.hidden = false;
      overlay.classList.remove("hidden");
      overlay.setAttribute("aria-hidden", "false");
      var done = false;
      function finish(ok) {
        if (done) return;
        done = true;
        overlay.classList.add("hidden");
        overlay.hidden = true;
        overlay.setAttribute("aria-hidden", "true");
        document.removeEventListener("keydown", onKey, true);
        okBtn.removeEventListener("click", onOk);
        cancelBtn.removeEventListener("click", onCancel);
        overlay.removeEventListener("click", onMask);
        resolve(!!ok);
      }
      function onOk(e) { if (e) e.preventDefault(); finish(true); }
      function onCancel(e) { if (e) e.preventDefault(); finish(false); }
      function onMask(e) { if (e.target === overlay) finish(false); }
      function onKey(e) {
        if (e.key === "Escape") { e.preventDefault(); finish(false); }
        else if (e.key === "Enter") { e.preventDefault(); finish(true); }
      }
      okBtn.addEventListener("click", onOk);
      cancelBtn.addEventListener("click", onCancel);
      overlay.addEventListener("click", onMask);
      document.addEventListener("keydown", onKey, true);
      setTimeout(function () { try { okBtn.focus(); } catch (err) { /* ignore */ } }, 0);
    });
  }

  async function bootApp(session) {
    viewLogin.classList.add("hidden");
    viewApp.classList.remove("hidden");
    document.body.classList.remove("is-login");

    try {
      await PMLOG.Auth.loadUsers();
      await PMLOG.Store.reload();
    } finally {
      // 数据就绪（或超时失败）后再揭开 splash，避免空壳卡住
      hideBootSplash();
    }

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
    var viewLogs = document.getElementById("view-logs");
    var viewNew = document.getElementById("view-new");
    var viewNewSystem = document.getElementById("view-new-system");
    var currentDetailId = null;
    var basicEditMode = false;
    var taskEditMode = false;
    var adminUsers = [];

    var LINE_ORDER = PMLOG.LINE_ORDER || ["中心主管", "财富条线", "自营资管条线", "中后台", "风控合规"];
    var HIDDEN_LINES = ["数据管理中心", "软件开发中心", "运维保障中心"];
    function isHiddenLine(line) {
      return HIDDEN_LINES.indexOf(String(line || "")) >= 0;
    }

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
        // 归档默认按任务创建时间倒序（最新在上）
        var ca = String(a.createdAt || "");
        var cb = String(b.createdAt || "");
        if (ca !== cb) return cb.localeCompare(ca);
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
      if (!sel) return;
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
      var lines = LINE_ORDER.filter(function (l) { return map[l] && map[l].length && !isHiddenLine(l); });
      Object.keys(map).forEach(function (l) {
        if (isHiddenLine(l)) return;
        if (lines.indexOf(l) < 0) lines.push(l);
      });
      return { map: map, lines: lines };
    }

    /** 规范化多选选项：string 或 { value, label, keywords? } */
    function normalizeMsOptions(options) {
      return (options || []).map(function (o) {
        if (o && typeof o === "object") {
          var value = String(o.value != null ? o.value : "");
          var label = String(o.label != null ? o.label : value);
          var keywords = String(o.keywords != null ? o.keywords : (label + " " + value));
          return { value: value, label: label, keywords: keywords };
        }
        var s = String(o == null ? "" : o);
        return { value: s, label: s, keywords: s };
      }).filter(function (o) { return o.value; });
    }
    function splitDeptValues(text) {
      return String(text || "")
        .split(/[、,，;；]+/)
        .map(function (x) { return x.trim(); })
        .filter(Boolean);
    }
    function fuzzyMatch(text, query) {
      var q = String(query || "").trim().toLowerCase();
      if (!q) return true;
      var raw = String(text || "").toLowerCase();
      if (raw.indexOf(q) >= 0) return true;
      // 连续字符模糊：按字符顺序命中即可（如「李志」匹配「李志远」）
      var i = 0;
      for (var c = 0; c < raw.length && i < q.length; c++) {
        if (raw.charAt(c) === q.charAt(i)) i += 1;
      }
      return i >= q.length;
    }

    /**
     * 可搜索多选/单选下拉（部门、责任人共用）。
     * cfg: { multiple, searchable, clearTitle, onChange, getPeerValues, selectAll }
     * 存值：_msGetValue() 返回顿号拼接的 value；_msGetIds() 同 _msGetValues()
     */
    function renderMultiSelect(el, options, selectedText, cfg) {
      if (!el) return;
      cfg = cfg || {};
      var multiple = cfg.multiple !== false;
      var searchable = cfg.searchable !== false;
      var opts = normalizeMsOptions(options);
      var selected = [];
      var initial = Array.isArray(selectedText)
        ? selectedText.map(String)
        : splitDeptValues(selectedText);
      initial.forEach(function (v) {
        if (opts.some(function (o) { return o.value === v; })) {
          if (selected.indexOf(v) < 0) selected.push(v);
        } else if (v) {
          opts.push({ value: v, label: v, keywords: v });
          selected.push(v);
        }
      });
      if (!multiple && selected.length > 1) selected = selected.slice(0, 1);
      var placeholder = el.getAttribute("data-placeholder") || "请选择";
      var wantSelectAll = cfg.selectAll === true || el.getAttribute("data-select-all") === "1";

      var row = el.parentElement;
      if (!row || !row.classList.contains("ms-select-row")) {
        row = document.createElement("div");
        row.className = "ms-select-row";
        el.parentNode.insertBefore(row, el);
        row.appendChild(el);
      }
      Array.prototype.slice.call(row.querySelectorAll(".ms-select-clear, .ms-select-all")).forEach(function (btn) {
        btn.remove();
      });
      var clearBtn = document.createElement("button");
      clearBtn.type = "button";
      clearBtn.className = "ms-select-clear";
      clearBtn.textContent = "清空";
      clearBtn.title = cfg.clearTitle || "清空已选";
      row.appendChild(clearBtn);
      var allBtn = null;
      if (wantSelectAll && multiple) {
        allBtn = document.createElement("button");
        allBtn.type = "button";
        allBtn.className = "ms-select-all";
        allBtn.textContent = "全选";
        allBtn.title = "全选（不含牵头已选）";
        row.appendChild(allBtn);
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
      var searchWrap = null;
      var searchInput = null;
      if (searchable) {
        searchWrap = document.createElement("div");
        searchWrap.className = "ms-select-search";
        searchInput = document.createElement("input");
        searchInput.type = "search";
        searchInput.className = "ms-select-search-input";
        searchInput.placeholder = "输入关键字筛选…";
        searchInput.autocomplete = "off";
        searchWrap.appendChild(searchInput);
        panel.appendChild(searchWrap);
      }
      var listEl = document.createElement("div");
      listEl.className = "ms-select-list";
      panel.appendChild(listEl);
      var optionButtons = [];
      var emptyEl = document.createElement("div");
      emptyEl.className = "ms-select-empty";
      emptyEl.textContent = "无匹配项";
      emptyEl.hidden = true;
      panel.appendChild(emptyEl);

      function labelOf(value) {
        var hit = opts.find(function (o) { return o.value === value; });
        return hit ? hit.label : value;
      }
      /** 标签展示用短名：去掉「 · 条线」后缀，避免单行挤满 */
      function shortLabelOf(value) {
        return String(labelOf(value) || "").split(" · ")[0] || String(value);
      }
      function syncOptions() {
        optionButtons.forEach(function (btn) {
          var on = selected.indexOf(btn.getAttribute("data-value")) >= 0;
          btn.classList.toggle("on", on);
          btn.setAttribute("aria-pressed", on ? "true" : "false");
        });
      }
      function applyFilter(query) {
        var shown = 0;
        optionButtons.forEach(function (btn) {
          var kw = btn.getAttribute("data-keywords") || btn.getAttribute("data-value") || "";
          var ok = fuzzyMatch(kw, query);
          btn.hidden = !ok;
          if (ok) shown += 1;
        });
        var q = String(query || "").trim();
        if (shown > 0) {
          emptyEl.hidden = true;
        } else if (cfg.allowCustom && q) {
          emptyEl.hidden = false;
          emptyEl.textContent = "无匹配，回车使用「" + q + "」";
        } else {
          emptyEl.hidden = false;
          emptyEl.textContent = "无匹配项";
        }
      }
      function syncLabel() {
        clearBtn.disabled = !selected.length;
        if (allBtn) allBtn.disabled = !opts.length;
        valueEl.innerHTML = "";
        if (!selected.length) {
          valueEl.textContent = placeholder;
          valueEl.classList.add("is-placeholder");
          valueEl.classList.remove("is-tags");
          trigger.removeAttribute("title");
          valueEl.removeAttribute("title");
        } else {
          var full = selected.map(labelOf).join("、");
          valueEl.classList.remove("is-placeholder");
          trigger.setAttribute("title", full + (multiple ? "（共" + selected.length + "项）" : ""));
          valueEl.setAttribute("title", full);
          // 单选直接显示名称；多选用标签 + 计数
          if (!multiple) {
            valueEl.classList.remove("is-tags");
            valueEl.textContent = shortLabelOf(selected[0]);
          } else {
            valueEl.classList.add("is-tags");
            selected.forEach(function (v) {
              var tag = document.createElement("span");
              tag.className = "ms-select-tag";
              tag.textContent = shortLabelOf(v);
              tag.title = labelOf(v);
              valueEl.appendChild(tag);
            });
            var count = document.createElement("span");
            count.className = "ms-select-count";
            // 部门等非人员也可用「项」；根据是否含 · 粗判
            var looksPeople = opts.some(function (o) { return String(o.label || "").indexOf(" · ") >= 0; });
            count.textContent = selected.length + (looksPeople ? "人" : "项");
            valueEl.appendChild(count);
          }
        }
        syncOptions();
      }
      function setSelected(next, silent) {
        var uniq = [];
        (next || []).forEach(function (v) {
          v = String(v);
          if (!v) return;
          if (uniq.indexOf(v) >= 0) return;
          if (!opts.some(function (o) { return o.value === v; })) {
            opts.push({ value: v, label: v, keywords: v });
          }
          uniq.push(v);
        });
        if (!multiple) uniq = uniq.slice(0, 1);
        selected = uniq;
        syncLabel();
        if (!silent && typeof cfg.onChange === "function") cfg.onChange(selected.slice());
      }

      opts.forEach(function (opt) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "ms-select-option";
        btn.setAttribute("data-value", opt.value);
        btn.setAttribute("data-keywords", opt.keywords || opt.label);
        btn.innerHTML = "<span class=\"ms-select-mark\">✓</span><span class=\"ms-select-option-text\"></span>";
        btn.querySelector(".ms-select-option-text").textContent = opt.label;
        btn.addEventListener("click", function (e) {
          e.preventDefault();
          e.stopPropagation();
          var next;
          if (!multiple) {
            next = selected.indexOf(opt.value) >= 0 ? [] : [opt.value];
          } else {
            next = selected.slice();
            var idx = next.indexOf(opt.value);
            if (idx >= 0) next.splice(idx, 1);
            else next.push(opt.value);
          }
          setSelected(next);
          if (!multiple) el.classList.remove("open");
        });
        optionButtons.push(btn);
        listEl.appendChild(btn);
      });

      trigger.addEventListener("click", function (e) {
        e.preventDefault();
        e.stopPropagation();
        var willOpen = !el.classList.contains("open");
        document.querySelectorAll(".ms-select.open").forEach(function (node) {
          if (node !== el) node.classList.remove("open");
        });
        if (willOpen) {
          el.classList.add("open");
          if (searchInput) {
            searchInput.value = "";
            applyFilter("");
            setTimeout(function () { try { searchInput.focus(); } catch (err) { /* ignore */ } }, 0);
          }
        } else el.classList.remove("open");
      });
      panel.addEventListener("click", function (e) { e.stopPropagation(); });
      if (searchInput) {
        searchInput.addEventListener("input", function () { applyFilter(searchInput.value); });
        searchInput.addEventListener("keydown", function (e) {
          if (e.key === "Escape") {
            el.classList.remove("open");
            trigger.focus();
          }
          if (e.key === "Enter") {
            e.preventDefault();
            if (!cfg.allowCustom) return;
            var q = String(searchInput.value || "").trim();
            if (!q) return;
            setSelected([q]);
            el.classList.remove("open");
          }
        });
      }
      clearBtn.onclick = function (e) {
        e.preventDefault();
        e.stopPropagation();
        setSelected([]);
        el.classList.remove("open");
      };
      if (allBtn) {
        allBtn.onclick = function (e) {
          e.preventDefault();
          e.stopPropagation();
          var blocked = typeof cfg.getPeerValues === "function" ? (cfg.getPeerValues() || []) : [];
          var blockSet = {};
          blocked.forEach(function (id) { blockSet[id] = true; });
          var next = opts.map(function (o) { return o.value; }).filter(function (v) { return !blockSet[v]; });
          setSelected(next);
        };
      }

      el.appendChild(trigger);
      el.appendChild(panel);
      el._msGetValue = function () { return selected.join("、"); };
      el._msGetValues = function () { return selected.slice(); };
      el._msGetIds = function () { return selected.slice(); };
      el._msSetValue = function (text) {
        setSelected(Array.isArray(text) ? text.map(String) : splitDeptValues(text), true);
      };
      el._msSetValues = function (vals) { setSelected(vals || [], true); };
      el._msRemoveValues = function (vals) {
        var drop = {};
        (vals || []).forEach(function (v) { drop[String(v)] = true; });
        setSelected(selected.filter(function (v) { return !drop[v]; }), true);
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
    function readMsIds(el) {
      if (!el) return [];
      if (typeof el._msGetIds === "function") return el._msGetIds();
      return [];
    }
    function peopleSelectOptions(includeIds) {
      var keep = {};
      (includeIds || []).forEach(function (id) { if (id) keep[id] = true; });
      return rosterUsers()
        .filter(function (u) {
          if (!u || !u.id || String(u.id).indexOf("missing_") === 0) return false;
          if (!isHiddenLine(u.line)) return true;
          return !!keep[u.id];
        })
        .map(function (u) {
          return {
            value: u.id,
            label: u.name + (u.line ? " · " + u.line : ""),
            keywords: [u.name, u.line, u.loginName, u.username].filter(Boolean).join(" ")
          };
        });
    }
    /** 牵头单选 / 协同多选；牵头/协同互斥 */
    function renderPeopleSelect(el, selectedIds) {
      if (!el) return;
      var role = el.getAttribute("data-picker") || "";
      var scope = el.closest("form") || el.closest(".page") || document;
      var peer = role === "leads"
        ? scope.querySelector('.ms-select[data-picker="collabs"]')
        : role === "collabs"
          ? scope.querySelector('.ms-select[data-picker="leads"]')
          : null;
      var ids = (selectedIds || []).slice();
      if (role === "leads" && ids.length > 1) ids = [ids[0]];
      renderMultiSelect(el, peopleSelectOptions(ids), ids, {
        multiple: role !== "leads",
        searchable: true,
        selectAll: role === "collabs",
        clearTitle: role === "leads" ? "清空牵头" : "清空协同",
        getPeerValues: function () { return readMsIds(peer); },
        onChange: function (vals) {
          if (peer && typeof peer._msRemoveValues === "function") peer._msRemoveValues(vals);
        }
      });
    }
    function readChipPicker(el) {
      // 兼容旧芯片选择器；新控件走 readMsIds
      if (!el) return [];
      if (typeof el._msGetIds === "function") return el._msGetIds();
      return Array.prototype.slice.call(el.querySelectorAll(".person-chip.active")).map(function (b) {
        return b.getAttribute("data-uid");
      });
    }

    document.getElementById("top-name").textContent = me.name;
    document.getElementById("top-line").textContent = me.line || "—";
    document.getElementById("top-role").textContent = isSuperAdmin ? "特殊管理员" : (isAdmin ? "管理员" : (isLeader ? "领导" : "员工"));
    document.getElementById("btn-users").classList.toggle("hidden", !isAdmin);
    var btnLogs = document.getElementById("btn-logs");
    if (btnLogs) btnLogs.classList.toggle("hidden", !isSuperAdmin);
    function tick() { document.getElementById("top-datetime").textContent = nowStr(); }
    tick();
    setInterval(tick, 1000);
    document.getElementById("btn-logout").onclick = async function () {
      try {
        if (PMLOG.Audit && typeof PMLOG.Audit.logout === "function") PMLOG.Audit.logout();
        await new Promise(function (r) { setTimeout(r, 400); });
      } catch (e0) { /* ignore */ }
      // 强制清本地会话；signOut 挂起时也不要卡住退出
      try {
        await Promise.race([
          PMLOG.Auth.clearSession(),
          new Promise(function (r) { setTimeout(r, 2000); })
        ]);
      } catch (e) { /* ignore */ }
      try {
        localStorage.removeItem("pmlog_local_session_v3");
        localStorage.removeItem("pmlog_user");
        localStorage.removeItem("pmlog_supabase_auth");
      } catch (e2) { /* ignore */ }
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
        hint.textContent = "可单选或多选；空选表示全员。勾选后同步更新数据视图与项目任务明细。";
        actions.classList.remove("hidden");
      } else {
        hint.textContent = "员工可查看名单但不可操作；默认仅本人。";
        actions.classList.add("hidden");
      }
      var panel = document.getElementById("mod-filter");
      if (panel && panel.classList.contains("is-collapsed")) {
        hint.classList.add("hidden");
      } else {
        hint.classList.remove("hidden");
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
      selectedIds = rosterUsers().filter(function (u) { return !isHiddenLine(u.line); }).map(function (u) { return u.id; });
      renderRoster();
      refreshHome();
    };
    function setFilterCollapsed(collapsed) {
      var panel = document.getElementById("mod-filter");
      var btn = document.getElementById("btn-filter-toggle");
      if (panel) panel.classList.toggle("is-collapsed", !!collapsed);
      if (btn) {
        btn.textContent = collapsed ? "展开筛选" : "收起筛选";
        btn.setAttribute("aria-expanded", collapsed ? "false" : "true");
      }
      var hint = document.getElementById("filter-hint");
      if (hint) hint.classList.toggle("hidden", !!collapsed);
    }
    (function bindFilterToggle() {
      var btn = document.getElementById("btn-filter-toggle");
      var panel = document.getElementById("mod-filter");
      setFilterCollapsed(!panel || panel.classList.contains("is-collapsed"));
      if (!btn) return;
      btn.onclick = function () {
        var collapsed = !(panel && panel.classList.contains("is-collapsed"));
        setFilterCollapsed(collapsed);
      };
    })();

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

    function personIdsOn(entity) {
      var ids = ((entity && entity.leadIds) || []).concat((entity && entity.collabIds) || []);
      if (entity && entity.createdBy) ids.push(entity.createdBy);
      return ids;
    }
    function idsHitSelected(ids) {
      return (ids || []).some(function (id) { return selectedIds.indexOf(id) >= 0; });
    }
    function visibleTasksOnProject(p) {
      var tasks = (p && p.tasks) || [];
      if (isLeader) {
        if (!selectedIds.length) return tasks.slice();
        if (idsHitSelected(personIdsOn(p))) return tasks.slice();
        return tasks.filter(function (t) { return idsHitSelected(personIdsOn(t)); });
      }
      if (PMLOG.Store.isProjectMember(p, me.id)) return tasks.slice();
      return tasks.filter(function (t) { return PMLOG.Store.taskRelatedToUser(t, me.id); });
    }
    function filteredProjects() {
      var all = sortProjectsNewestFirst(PMLOG.Store.projects || []);
      if (isLeader) {
        if (!selectedIds.length) return all;
        return all.filter(function (p) {
          if (idsHitSelected(personIdsOn(p))) return true;
          return (p.tasks || []).some(function (t) { return idsHitSelected(personIdsOn(t)); });
        });
      }
      return all.filter(function (p) { return PMLOG.Store.relatedToUser(p, me.id); });
    }
    function pairParts(p, t) {
      var plan = null;
      var done = null;
      if (!t) return { plan: null, done: null };
      if (t.pairId) {
        ((p && p.tasks) || []).forEach(function (x) {
          if (!x || x.pairId !== t.pairId) return;
          if (x.kind === "done") done = x;
          else plan = x;
        });
      }
      if (!plan && t.kind !== "done") plan = t;
      if (!done && t.kind === "done") done = t;
      return { plan: plan, done: done };
    }
    /** 首页模糊搜索：项目名称、系统简称、任务事项/功能、任务完成/计划描述（含配对完成侧） */
    function homeRowMatchesQuery(p, t, q) {
      if (!q) return true;
      var pair = pairParts(p, t);
      var blob = [
        p && p.name,
        p && p.systemShort,
        t && t.matter,
        pair.plan && pair.plan.matter,
        t && t.progressDesc,
        pair.plan && pair.plan.progressDesc,
        pair.done && pair.done.progressDesc
      ].join(" ").toLowerCase();
      // 多关键词按空格拆分，全部命中才算匹配（单关键词行为与原来一致）
      var tokens = String(q).toLowerCase().split(/\s+/).filter(Boolean);
      if (!tokens.length) return true;
      return tokens.every(function (tok) { return blob.indexOf(tok) >= 0; });
    }
    function listedProjects() {
      var list = filteredProjects();
      var q = String(nameQuery || "").trim().toLowerCase();
      if (!q) return list;
      return list.filter(function (p) {
        if (homeRowMatchesQuery(p, null, q)) return true;
        return (p.tasks || []).some(function (t) { return homeRowMatchesQuery(p, t, q); });
      });
    }
    function visiblePlanTasksOnProject(p) {
      return visibleTasksOnProject(p).filter(function (t) { return !t || t.kind !== "done"; });
    }
    function listedHomeRows() {
      var q = String(nameQuery || "").trim().toLowerCase();
      var rows = [];
      filteredProjects().forEach(function (p) {
        var tasks = visiblePlanTasksOnProject(p);
        if (!tasks.length) {
          if (homeRowMatchesQuery(p, null, q)) rows.push({ p: p, t: null });
          return;
        }
        tasksNewestFirst(tasks).forEach(function (t) {
          if (homeRowMatchesQuery(p, t, q)) rows.push({ p: p, t: t });
        });
      });
      return rows;
    }
    function assigneeView(p, t) {
      if (t && ((t.leadIds && t.leadIds.length) || (t.collabIds && t.collabIds.length))) {
        return assigneeHtml(t);
      }
      return assigneeHtml(p);
    }

    function rosterLineCounts() {
      var grouped = usersByLine();
      var counts = {};
      var total = 0;
      LINE_ORDER.forEach(function (line) {
        if (isHiddenLine(line)) return;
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
        byCat[p.category].t += visiblePlanTasksOnProject(p).length;
      });
      var systems = (PMLOG.Store.listSystems && PMLOG.Store.listSystems()) || PMLOG.SYSTEMS_SEED || [];
      document.getElementById("kpi-projects").textContent = String(list.length);
      document.getElementById("kpi-tasks").textContent = String(list.reduce(function (s, p) { return s + visiblePlanTasksOnProject(p).length; }, 0));
      var kpiSystems = document.getElementById("kpi-systems");
      if (kpiSystems) kpiSystems.textContent = String(systems.length);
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
      var kpiSystemsByCat = document.getElementById("kpi-systems-by-cat");
      if (kpiSystemsByCat) {
        // 与项目/任务块同款：按项目类别统计「当前筛选项目所关联的不重复系统」
        var sysByCat = {};
        PMLOG.CATEGORIES.forEach(function (c) { sysByCat[c] = {}; });
        list.forEach(function (p) {
          var cat = p.category || "";
          var sn = String(p.systemName || "").trim();
          if (!sn) return;
          if (!sysByCat[cat]) sysByCat[cat] = {};
          sysByCat[cat][sn] = true;
        });
        kpiSystemsByCat.innerHTML = PMLOG.CATEGORIES.map(function (c) {
          var n = Object.keys(sysByCat[c] || {}).length;
          return "<div class=\"row\"><span>" + escapeHtml(c) + "</span><span>" + n + "</span></div>";
        }).join("");
      }
    }

    /** 首页展示：取子任务中最早的计划完成时间（无则 —） */
    function projectPlanEndText(p) {
      var dates = (p.tasks || [])
        .map(function (t) { return String((t && t.planEnd) || "").trim(); })
        .filter(Boolean)
        .sort();
      if (!dates.length) return "—";
      return dates[0];
    }
    function renderTable(rows) {
      var tb = document.getElementById("project-tbody");
      if (!rows.length) {
        var emptyMsg = String(nameQuery || "").trim() ? "未找到匹配的项目或任务" : "暂无任务明细";
        tb.innerHTML = "<tr><td colspan=\"9\" class=\"empty-cell\">" + emptyMsg + "</td></tr>";
        return;
      }
      tb.innerHTML = rows.map(function (row, idx) {
        var p = row.p;
        var t = row.t;
        var hlSrc = (t && t.createdAt) ? { createdAt: t.createdAt } : p;
        var hl = PMLOG.Store.highlightClass(hlSrc);
        var newTag = hl ? "<span class=\"new-tag\">[New]</span>" : "";
        var pair = pairParts(p, t);
        var planTask = pair.plan || t;
        var planText = planTask ? (String(planTask.planEnd || "").trim() || "—") : "—";
        var matterHtml;
        if (t) {
          var matter = String(t.matter || "").trim() || "—";
          matterHtml = "<div class=\"task-summary\"><div class=\"task-summary-item\">" +
            newTag +
            "<span class=\"task-matter\">" + escapeHtml(matter) + "</span>" +
            "</div></div>";
        } else {
          matterHtml = "—";
        }
        var planDesc = planTask && String(planTask.progressDesc || "").trim();
        var doneDesc = pair.done && String(pair.done.progressDesc || "").trim();
        var descHtml = t
          ? ("<div class=\"home-desc-pair\">" +
            "<div class=\"home-desc-line\"><span class=\"home-desc-k\">计划描述</span><span class=\"home-desc-v\">" +
            escapeHtml(planDesc || "—") + "</span></div>" +
            "<div class=\"home-desc-line\"><span class=\"home-desc-k\">完成情况描述</span><span class=\"home-desc-v\">" +
            escapeHtml(doneDesc || "—") + "</span></div></div>")
          : "—";
        var status = t ? taskStatusOf(t, p) : { key: "doing", text: "—" };
        var leadIds = (t && t.leadIds && t.leadIds.length) ? t.leadIds : (p.leadIds || []);
        var leadText = (leadIds || []).map(userName).filter(Boolean).join("、") || "—";
        return "<tr>" +
          "<td class=\"col-home-seq\">" + (idx + 1) + "</td>" +
          "<td class=\"col-home-cat\">" + escapeHtml(p.category || "—") + "</td>" +
          "<td class=\"col-home-name\"><a href=\"#/project/" + p.id + "\" class=\"project-link " + hl + "\">" +
          escapeHtml(p.name) + "</a></td>" +
          "<td class=\"col-home-short\">" + escapeHtml(p.systemShort || "—") + "</td>" +
          "<td class=\"col-home-matter\">" + matterHtml + "</td>" +
          "<td class=\"col-home-desc\">" + descHtml + "</td>" +
          "<td class=\"col-home-date\">" + escapeHtml(planText) + "</td>" +
          "<td class=\"col-home-status\"><span class=\"task-status-pill task-status-" + status.key + "\">" + escapeHtml(status.text) + "</span></td>" +
          "<td class=\"col-home-lead\">" + escapeHtml(leadText) + "</td></tr>";
      }).join("");
    }

    function refreshHome() {
      renderKpis(filteredProjects());
      renderTable(listedHomeRows());
    }

    var searchInput = document.getElementById("project-search");
    if (searchInput) {
      searchInput.value = nameQuery;
      searchInput.oninput = function () {
        nameQuery = searchInput.value || "";
        renderTable(listedHomeRows());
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
      if (viewLogs) viewLogs.classList.add("hidden");
      if (viewNew) viewNew.classList.add("hidden");
      if (viewNewSystem) viewNewSystem.classList.add("hidden");
    }
    function fmtLogTime(v) {
      if (!v) return "—";
      var d = new Date(v);
      if (isNaN(d.getTime())) return String(v);
      return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) +
        " " + pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
    }
    async function renderAuditLogs() {
      if (!viewLogs) return;
      var loginBody = document.getElementById("login-log-body");
      var opBody = document.getElementById("op-log-body");
      if (loginBody) loginBody.innerHTML = "<tr><td colspan=\"6\" class=\"empty-cell\">加载中…</td></tr>";
      if (opBody) opBody.innerHTML = "<tr><td colspan=\"3\" class=\"empty-cell\">加载中…</td></tr>";
      var data = { login: [], ops: [] };
      try {
        data = (PMLOG.Audit && await PMLOG.Audit.list()) || data;
      } catch (err) {
        if (loginBody) loginBody.innerHTML = "<tr><td colspan=\"6\" class=\"empty-cell\">" + escapeHtml((err && err.message) || "读取失败") + "</td></tr>";
        if (opBody) opBody.innerHTML = "<tr><td colspan=\"3\" class=\"empty-cell\">—</td></tr>";
        return;
      }
      var loginRows = data.login || [];
      var opRows = data.ops || [];
      if (loginBody) {
        loginBody.innerHTML = loginRows.length ? loginRows.map(function (r) {
          return "<tr><td>" + escapeHtml(r.name || r.username || "—") + "</td>" +
            "<td>" + escapeHtml(r.loginName || r.username || "—") + "</td>" +
            "<td>" + escapeHtml(fmtLogTime(r.loginAt)) + "</td>" +
            "<td>" + escapeHtml(r.logoutAt ? fmtLogTime(r.logoutAt) : "在线/未记录") + "</td>" +
            "<td>" + escapeHtml(r.ip || "—") + "</td>" +
            "<td>" + escapeHtml(r.country || "—") + "</td></tr>";
        }).join("") : "<tr><td colspan=\"6\" class=\"empty-cell\">暂无登录日志</td></tr>";
      }
      if (opBody) {
        opBody.innerHTML = opRows.length ? opRows.map(function (r) {
          return "<tr><td>" + escapeHtml(fmtLogTime(r.at)) + "</td>" +
            "<td>" + escapeHtml(r.name || r.username || "—") + "</td>" +
            "<td>" + escapeHtml(r.text || "—") + "</td></tr>";
        }).join("") : "<tr><td colspan=\"3\" class=\"empty-cell\">暂无操作日志</td></tr>";
      }
    }
    function showLogs() {
      if (!isSuperAdmin) {
        if (location.hash.indexOf("#/logs") === 0) location.hash = "#/";
        return;
      }
      if (!viewLogs) {
        alert("日志页面未加载，请强制刷新（Ctrl+F5）后重试");
        return;
      }
      currentDetailId = null;
      hideAllViews();
      viewLogs.classList.remove("hidden");
      renderAuditLogs();
      scrollPageTop();
    }
    function auditOp(text) {
      try {
        if (PMLOG.Audit && PMLOG.Audit.logOp) PMLOG.Audit.logOp(text);
      } catch (e) { /* ignore */ }
    }
    function showHome() {
      currentDetailId = null;
      basicEditMode = false;
      taskEditMode = false;
      creatingProject = false;
      hideAllViews();
      viewHome.classList.remove("hidden");
      refreshHome();
      scrollPageTop();
    }
    function showDetail(id) {
      var p = PMLOG.Store.byId(id);
      if (!p) { location.hash = "#/"; return; }
      if (!isLeader && !PMLOG.Store.relatedToUser(p, me.id)) { location.hash = "#/"; return; }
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
    function showNewProject() {
      if (!viewNew) {
        alert("新增项目页面未加载，请强制刷新（Ctrl+F5）后重试");
        return;
      }
      currentDetailId = null;
      basicEditMode = false;
      taskEditMode = false;
      creatingProject = false;
      document.getElementById("new-form").reset();
      fillCategorySelect(document.getElementById("n-category"), PMLOG.CATEGORIES[0]);
      renderPeopleSelect(document.getElementById("n-leads"), isLeader ? [] : [me.id]);
      renderPeopleSelect(document.getElementById("n-collabs"), []);
      document.getElementById("n-plan-start").value = todayYmd();
      document.getElementById("n-plan-end").value = "";
      setVal("n-creator", me.name || me.loginName || me.username || "");
      setVal("n-created", todayYmd());
      hideAllViews();
      viewNew.classList.remove("hidden");
      scrollPageTop();
    }
    function projectOptions() {
      return (PMLOG.Store.projects || []).slice().sort(function (a, b) {
        return String(a.name || "").localeCompare(String(b.name || ""), "zh");
      }).map(function (p) {
        return {
          value: p.id,
          label: p.name || p.id,
          keywords: [p.name, p.systemName, p.systemShort, p.category].filter(Boolean).join(" ")
        };
      });
    }
    function applySystemMetaToNewSystemForm(hit) {
      if (!hit) return;
      if (hit.short) setVal("ns-system-short", hit.short);
      if (hit.sysDept) {
        renderMultiSelect(document.getElementById("ns-sys-dept"), PMLOG.SYS_DEPTS || PMLOG.REQ_DEPTS || [], hit.sysDept || "", {
          multiple: false,
          searchable: true,
          clearTitle: "清空部门"
        });
      }
      if (hit.deptContact) setVal("ns-dept-contact", hit.deptContact);
      if (hit.sysFuncDesc) setVal("ns-sys-func", hit.sysFuncDesc);
      if (hit.sysGoLive) setVal("ns-sys-golive", hit.sysGoLive);
      if (hit.projectManager) setVal("ns-pm", hit.projectManager);
      if (hit.opsOwner) setVal("ns-ops-owner", hit.opsOwner);
      if (hit.sysStatus) fillOptionSelect(document.getElementById("ns-sys-status"), PMLOG.SYS_STATUSES || [], hit.sysStatus, "请选择");
      if (hit.vendor) renderVendorSelect(document.getElementById("ns-vendor"), hit.vendor);
      if (hit.opsOrgName) setVal("ns-ops-org", hit.opsOrgName);
    }
    function readSystemExtraFromNewSystemForm() {
      return {
        sysDept: readMultiSelect(document.getElementById("ns-sys-dept")),
        deptContact: (document.getElementById("ns-dept-contact") || {}).value || "",
        sysFuncDesc: (document.getElementById("ns-sys-func") || {}).value || "",
        sysGoLive: (document.getElementById("ns-sys-golive") || {}).value || "",
        projectManager: (document.getElementById("ns-pm") || {}).value || "",
        opsOwner: (document.getElementById("ns-ops-owner") || {}).value || "",
        sysStatus: (document.getElementById("ns-sys-status") || {}).value || "",
        vendor: readMultiSelect(document.getElementById("ns-vendor")),
        opsOrgName: (document.getElementById("ns-ops-org") || {}).value || ""
      };
    }
    function showNewSystem() {
      if (!viewNewSystem) {
        alert("新增系统页面未加载，请强制刷新（Ctrl+F5）后重试");
        return;
      }
      currentDetailId = null;
      basicEditMode = false;
      taskEditMode = false;
      creatingSystem = false;
      var form = document.getElementById("new-system-form");
      if (form) form.reset();
      renderMultiSelect(document.getElementById("ns-project"), projectOptions(), "", {
        multiple: false,
        searchable: true,
        clearTitle: "清空所属项目"
      });
      renderSystemSelect(document.getElementById("ns-system-name"), "", "ns-system-short", false);
      renderMultiSelect(document.getElementById("ns-sys-dept"), PMLOG.SYS_DEPTS || PMLOG.REQ_DEPTS || [], "", {
        multiple: false,
        searchable: true,
        clearTitle: "清空部门"
      });
      renderVendorSelect(document.getElementById("ns-vendor"), "");
      fillOptionSelect(document.getElementById("ns-sys-status"), PMLOG.SYS_STATUSES || [], "", "请选择");
      hideAllViews();
      viewNewSystem.classList.remove("hidden");
      scrollPageTop();
    }
    function route() {
      var hash = location.hash || "#/";
      if (hash === "#/users" || hash.indexOf("#/users?") === 0) {
        showUsers();
        return;
      }
      if (hash === "#/logs" || hash.indexOf("#/logs?") === 0) {
        showLogs();
        return;
      }
      if (hash === "#/new" || hash.indexOf("#/new?") === 0) {
        showNewProject();
        return;
      }
      if (hash === "#/new-system" || hash.indexOf("#/new-system?") === 0) {
        showNewSystem();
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
    var btnBackNew = document.getElementById("btn-back-home-new");
    if (btnBackNew) btnBackNew.onclick = function () { location.hash = "#/"; };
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
    if (btnLogs) {
      btnLogs.onclick = function (e) {
        e.preventDefault();
        e.stopPropagation();
        if (!isSuperAdmin) {
          alert("仅特殊管理员可查看日志");
          return;
        }
        if (location.hash !== "#/logs") location.hash = "#/logs";
        showLogs();
      };
    }
    var btnBackLogs = document.getElementById("btn-back-home-logs");
    if (btnBackLogs) btnBackLogs.onclick = function () { location.hash = "#/"; };
    var btnLogsRefresh = document.getElementById("btn-logs-refresh");
    if (btnLogsRefresh) btnLogsRefresh.onclick = function () { renderAuditLogs(); };

    function systemOptions() {
      var list = (PMLOG.Store.listSystems && PMLOG.Store.listSystems()) || PMLOG.SYSTEMS_SEED || [];
      return (list || []).map(function (s) {
        return {
          value: s.name,
          label: s.name,
          keywords: [s.name, s.short].filter(Boolean).join(" ")
        };
      });
    }
    function applySystemShort(name, shortId, shortReadonly) {
      var shortEl = document.getElementById(shortId);
      if (!shortEl) return;
      var hit = PMLOG.Store.findSystem(String(name || "").trim());
      if (hit) {
        shortEl.value = hit.short || "";
        shortEl.readOnly = !!shortReadonly;
        shortEl.classList.toggle("readonly-field", !!shortReadonly);
      } else {
        if (shortReadonly) shortEl.value = "";
        shortEl.readOnly = false;
        shortEl.classList.remove("readonly-field");
      }
      if (shortId === "d-system-short") syncSystemMirrors();
    }
    function applySystemMetaToBasicForm(hit) {
      if (!hit) return;
      if (hit.short) setVal("d-system-short", hit.short);
      syncSystemMirrors();
      if (hit.sysDept) {
        renderMultiSelect(document.getElementById("d-sys-dept"), PMLOG.SYS_DEPTS || PMLOG.REQ_DEPTS || [], hit.sysDept || "", {
          multiple: false,
          searchable: true,
          clearTitle: "清空部门"
        });
      }
      if (hit.deptContact) setVal("d-dept-contact", hit.deptContact);
      if (hit.sysFuncDesc) setVal("d-sys-func", hit.sysFuncDesc);
      if (hit.sysGoLive) setVal("d-sys-golive", hit.sysGoLive);
      if (hit.projectManager) setVal("d-pm", hit.projectManager);
      if (hit.opsOwner) setVal("d-ops-owner", hit.opsOwner);
      if (hit.sysStatus) fillOptionSelect(document.getElementById("d-sys-status"), PMLOG.SYS_STATUSES || [], hit.sysStatus, "请选择");
      if (hit.vendor) renderVendorSelect(document.getElementById("d-vendor"), hit.vendor);
      if (hit.opsOrgName) setVal("d-ops-org", hit.opsOrgName);
    }
    function readSystemExtraFromBasicForm() {
      return {
        sysDept: readMultiSelect(document.getElementById("d-sys-dept")),
        deptContact: (document.getElementById("d-dept-contact") || {}).value || "",
        sysFuncDesc: (document.getElementById("d-sys-func") || {}).value || "",
        sysGoLive: (document.getElementById("d-sys-golive") || {}).value || "",
        projectManager: (document.getElementById("d-pm") || {}).value || "",
        opsOwner: (document.getElementById("d-ops-owner") || {}).value || "",
        sysStatus: (document.getElementById("d-sys-status") || {}).value || "",
        vendor: readMultiSelect(document.getElementById("d-vendor")),
        opsOrgName: (document.getElementById("d-ops-org") || {}).value || ""
      };
    }
    function renderSystemSelect(el, selected, shortId, shortReadonly) {
      renderMultiSelect(el, systemOptions(), selected || "", {
        multiple: false,
        searchable: true,
        allowCustom: true,
        clearTitle: "清空系统名称",
        onChange: function (vals) {
          var name = (vals && vals[0]) || "";
          applySystemShort(name, shortId, false);
          var hit = PMLOG.Store.findSystem(String(name || "").trim());
          if (hit && el && el.id === "d-system-name") applySystemMetaToBasicForm(hit);
          else if (el && el.id === "d-system-name") syncSystemMirrors();
          if (hit && el && el.id === "ns-system-name") applySystemMetaToNewSystemForm(hit);
        }
      });
      applySystemShort(selected || "", shortId, false);
    }
    function vendorOptions() {
      var seen = {};
      var list = [];
      function add(name) {
        var v = String(name || "").trim();
        if (!v || seen[v]) return;
        seen[v] = true;
        list.push(v);
      }
      (PMLOG.VENDORS || []).forEach(add);
      (PMLOG.Store.projects || []).forEach(function (p) { add(p && p.vendor); });
      list.sort(function (a, b) { return a.localeCompare(b, "zh"); });
      return list;
    }
    function renderVendorSelect(el, selected) {
      renderMultiSelect(el, vendorOptions(), selected || "", {
        multiple: false,
        searchable: true,
        clearTitle: "清空供应商"
      });
    }
    var creatingProject = false;
    var creatingSystem = false;
    function openNewProject() {
      if (location.hash !== "#/new") location.hash = "#/new";
      else showNewProject();
    }
    function closeNewProject() {
      creatingProject = false;
      if (location.hash === "#/new" || location.hash.indexOf("#/new?") === 0) {
        location.hash = "#/";
      } else {
        showHome();
      }
    }
    function openNewSystem() {
      if (location.hash !== "#/new-system") location.hash = "#/new-system";
      else showNewSystem();
    }
    function closeNewSystem() {
      creatingSystem = false;
      if (location.hash === "#/new-system" || location.hash.indexOf("#/new-system?") === 0) {
        location.hash = "#/";
      } else {
        showHome();
      }
    }
    document.getElementById("btn-new-project").onclick = openNewProject;
    var btnOpenNewSystem = document.getElementById("btn-open-new-system");
    if (btnOpenNewSystem) btnOpenNewSystem.onclick = openNewSystem;
    var btnCancelNew = document.getElementById("btn-cancel-new");
    if (btnCancelNew) btnCancelNew.onclick = closeNewProject;
    var btnBackNewSystem = document.getElementById("btn-back-home-new-system");
    if (btnBackNewSystem) btnBackNewSystem.onclick = function () { location.hash = "#/"; };
    var btnCancelNewSystem = document.getElementById("btn-cancel-new-system");
    if (btnCancelNewSystem) btnCancelNewSystem.onclick = closeNewSystem;
    var btnNsJumpNewProject = document.getElementById("btn-ns-jump-new-project");
    if (btnNsJumpNewProject) btnNsJumpNewProject.onclick = openNewProject;

    /* ---------- 导入/导出全量字段（创建人/创建时间由系统生成） ---------- */
    var IMPORT_HEADERS = [
      "项目类别", "系统名称", "系统简称", "项目名称",
      "牵头责任人", "协同责任人",
      "事项/功能", "完成/计划描述", "交付物", "计划完成时间",
      "系统管理部门", "系统供应商", "运维人员主岗",
      "创建人", "创建时间"
    ];
    var FULL_EXPORT_HEADERS = IMPORT_HEADERS.slice();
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
    function normalizeSysDepts(raw) {
      var allowed = {};
      (PMLOG.SYS_DEPTS || PMLOG.REQ_DEPTS || []).forEach(function (d) { allowed[d] = true; });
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
    function resolveSystemFromImport(systemName, systemShort) {
      var name = cellStr(systemName);
      var short = cellStr(systemShort);
      if (!name && !short) return { name: "", short: "", known: false, empty: true };
      if (!name) return { error: "填写了系统简称时须填写系统名称" };
      var hit = PMLOG.Store.findSystem ? PMLOG.Store.findSystem(name) : null;
      if (!hit && PMLOG.SYSTEMS_SEED) {
        hit = (PMLOG.SYSTEMS_SEED || []).find(function (s) { return s.name === name; }) || null;
      }
      if (hit) {
        if (!short) short = hit.short || "";
      }
      if (!short) return { error: "缺少系统简称（未知系统请填写简称）" };
      return { name: name, short: short, known: !!hit, empty: false };
    }
    function parseTaskNature(raw) {
      var s = cellStr(raw);
      if (!s) return "";
      if (s === "分派" || /assign/i.test(s)) return "assign";
      if (s === "自建" || /self/i.test(s)) return "self";
      return "";
    }
    function parseTaskKind(raw) {
      var s = cellStr(raw);
      if (!s) return "";
      if (s === "完成情况描述" || s === "完成情况" || /^done$/i.test(s)) return "done";
      if (s === "计划描述" || s === "计划" || /^plan$/i.test(s)) return "plan";
      return "";
    }
    function parseYesNo(raw) {
      var s = cellStr(raw);
      if (!s) return "";
      if (s === "是" || /^y(es)?$/i.test(s) || s === "1") return "是";
      if (s === "否" || /^n(o)?$/i.test(s) || s === "0") return "否";
      return "";
    }
    function buildImportPayload(row, actor) {
      var category = matchCategory(rowGet(row, ["项目类别"]));
      var name = cellStr(rowGet(row, ["项目名称"]));
      var leadRaw = rowGet(row, ["项目牵头人", "牵头责任人"]);
      var lead = resolveUserIds(leadRaw);
      var sys = resolveSystemFromImport(
        rowGet(row, ["系统名称"]),
        rowGet(row, ["系统简称"])
      );
      var deptRaw = cellStr(rowGet(row, ["系统管理部门", "需求提出部门"]));
      var dept = normalizeSysDepts(deptRaw);
      var projectPlanStart = parseDateCell(rowGet(row, ["项目计划开始时间"]));
      var projectPlanEnd = parseDateCell(rowGet(row, ["项目计划完成时间"]));

      if (!category) return { error: "缺少项目类别" };
      if (sys.error) return { error: sys.error };
      if (!name) return { error: "缺少项目名称" };
      if (!cellStr(leadRaw)) return { error: "缺少项目牵头人" };
      if (!lead.ids.length) return { error: "项目牵头人未匹配到系统人员" };
      if (!projectPlanStart) return { error: "缺少项目计划开始时间" };
      if (!projectPlanEnd) return { error: "缺少项目计划完成时间" };

      var collab = resolveUserIds(rowGet(row, ["项目协同人", "协同责任人"]));
      var leadIds = lead.ids.slice();
      var overlapIds = (collab.ids || []).filter(function (id) {
        return leadIds.indexOf(id) >= 0;
      });
      if (overlapIds.length) {
        return {
          error: "请删除协同与牵头重叠责任人",
          overlap: true,
          name: name
        };
      }
      var warnings = [];
      if (lead.unknown.length) warnings.push("未识别项目牵头：" + lead.unknown.join("、"));
      if (collab.unknown.length) warnings.push("未识别项目协同：" + collab.unknown.join("、"));
      if (dept.unknown.length) warnings.push("未识别系统管理部门：" + dept.unknown.join("、"));
      if (!sys.empty && !sys.known) {
        try {
          if (PMLOG.Store.upsertSystem) {
            PMLOG.Store.upsertSystem(sys.name, sys.short, {
              sysDept: dept.text || deptRaw,
              deptContact: cellStr(rowGet(row, ["管理部门对接人"])),
              vendor: cellStr(rowGet(row, ["系统供应商", "厂商"]))
            });
          }
        } catch (err) {
          warnings.push("系统库写入失败：" + ((err && err.message) || String(err)));
        }
      }

      var progressDesc = cellStr(rowGet(row, ["任务完成/计划描述", "完成/计划描述", "完成情况描述", "计划描述"]));
      var deliverable = cellStr(rowGet(row, ["任务交付物", "交付物"]));
      // 旧模板「预计目标描述」兼容：无交付物列时并入完成/计划描述
      var legacyTarget = cellStr(rowGet(row, ["预计目标描述", "目标描述"]));
      if (legacyTarget && !deliverable) {
        var targetLine = legacyTarget.indexOf("预计") === 0 || legacyTarget.indexOf("目标") === 0
          ? legacyTarget
          : ("预计目标：" + legacyTarget);
        progressDesc = [progressDesc, targetLine].filter(Boolean).join("\n");
      }
      var matter = cellStr(rowGet(row, ["任务事项/功能", "事项/功能"]));
      var taskPlanStart = parseDateCell(rowGet(row, ["任务计划开始时间"]));
      var planEnd = parseDateCell(rowGet(row, ["任务计划完成时间", "计划完成时间"]));
      var natureRaw = rowGet(row, ["任务性质"]);
      var nature = parseTaskNature(natureRaw);
      var kindRaw = rowGet(row, ["任务类型"]);
      var kind = parseTaskKind(kindRaw);
      var taskLeadRaw = rowGet(row, ["任务牵头人"]);
      var taskLead = resolveUserIds(taskLeadRaw);
      var taskCollab = resolveUserIds(rowGet(row, ["任务协同人"]));
      var initialTask = null;
      if (matter || progressDesc || deliverable || planEnd || taskPlanStart || cellStr(natureRaw) || cellStr(kindRaw) || cellStr(taskLeadRaw)) {
        if (!matter) return { error: "填写了任务相关列时，任务事项/功能为必填" };
        if (!progressDesc) return { error: "填写了任务相关列时，任务完成/计划描述为必填" };
        if (!nature) return { error: "填写了任务相关列时，任务性质须为「分派」或「自建」" };
        if (!kind) return { error: "填写了任务相关列时，任务类型须为「计划描述」或「完成情况描述」" };
        if (!taskPlanStart) return { error: "填写了任务相关列时，任务计划开始时间为必填" };
        if (!planEnd) return { error: "填写了任务相关列时，任务计划完成时间为必填" };
        if (!cellStr(taskLeadRaw)) return { error: "填写了任务相关列时，任务牵头人为必填" };
        if (!taskLead.ids.length) return { error: "任务牵头人未匹配到系统人员" };
        if (taskLead.unknown.length) warnings.push("未识别任务牵头：" + taskLead.unknown.join("、"));
        if (taskCollab.unknown.length) warnings.push("未识别任务协同：" + taskCollab.unknown.join("、"));
        var taskLeadIds = taskLead.ids.slice();
        var taskCollabIds = taskCollab.ids.length ? taskCollab.ids.slice() : [];
        var taskOverlap = taskCollabIds.filter(function (id) { return taskLeadIds.indexOf(id) >= 0; });
        if (taskOverlap.length) return { error: "任务协同人不能与任务牵头人重叠" };
        initialTask = {
          matter: matter,
          progressDesc: progressDesc,
          planEnd: planEnd,
          planStart: taskPlanStart,
          deliverable: deliverable,
          createdBy: actor && actor.id,
          nature: nature,
          kind: kind,
          isAnnual: parseYesNo(rowGet(row, ["任务是否年度", "是否年度", "任务是否年度任务", "是否年度任务", "任务是否年度任", "是否年度任"])),
          leadIds: taskLeadIds,
          collabIds: taskCollabIds
        };
      }

      // 创建人/创建时间由系统生成：忽略表格中的这两列
      return {
        payload: {
          category: category,
          name: name,
          systemName: sys.name || "",
          systemShort: sys.short || "",
          leadIds: leadIds,
          collabIds: collab.ids,
          planStart: projectPlanStart,
          planEnd: projectPlanEnd,
          projectDesc: cellStr(rowGet(row, ["项目描述"])),
          projectRisk: cellStr(rowGet(row, ["项目风险"])),
          isAnnual: parseYesNo(rowGet(row, ["项目是否年度", "是否年度", "项目是否年度任务", "是否年度任务", "项目是否年度任", "是否年度任"])),
          sysDept: dept.text || deptRaw,
          reqDept: dept.text || deptRaw,
          deptContact: cellStr(rowGet(row, ["管理部门对接人"])),
          reqContact: cellStr(rowGet(row, ["管理部门对接人"])),
          vendor: cellStr(rowGet(row, ["系统供应商", "厂商"])),
          opsOwner: cellStr(rowGet(row, ["运维人员主岗"])),
          createdBy: actor && actor.id,
          initialTask: initialTask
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
        throw new Error("没有可导入的有效行（必填：项目类别、项目名称、项目牵头人、项目计划开始/完成时间；填写任务时须含任务类型等任务必填项）");
      }
      var result = PMLOG.Store.importProjects(payloads, me) || {};
      return {
        created: result.created || 0,
        mergedRows: result.mergedRows || 0,
        tasksAdded: result.tasksAdded || 0,
        skipped: skipped,
        warnings: warnAll
      };
    }

    function rosterNamesForTemplate() {
      var names = [];
      var seen = {};
      (PMLOG.FILTER_ROSTER || []).forEach(function (r) {
        if (!r || !r.name || seen[r.name] || isHiddenLine(r.line)) return;
        seen[r.name] = true;
        names.push(r.name);
      });
      if (!names.length) {
        (PMLOG.USERS || []).forEach(function (u) {
          if (!u || !u.name || u.username === "admin001" || u.role === "admin") return;
          if (isHiddenLine(u.line) || seen[u.name]) return;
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
    var EXCEL_FONT_NAME = "微软雅黑";
    var EXCEL_FONT_SIZE = 9;
    function excelCellText(value) {
      if (value == null) return "";
      if (typeof value === "object") {
        if (value.text != null) return String(value.text);
        if (value.result != null) return String(value.result);
        if (value.richText && value.richText.length) {
          return value.richText.map(function (p) { return p && p.text != null ? String(p.text) : ""; }).join("");
        }
        if (value instanceof Date) {
          return value.getFullYear() + "-" + pad(value.getMonth() + 1) + "-" + pad(value.getDate());
        }
      }
      return String(value);
    }
    function excelTextWidth(text) {
      var s = excelCellText(text);
      var w = 0;
      for (var i = 0; i < s.length; i++) w += s.charCodeAt(i) > 255 ? 2 : 1;
      return w;
    }
    function excelFont(opts) {
      opts = opts || {};
      var font = { name: EXCEL_FONT_NAME, size: EXCEL_FONT_SIZE };
      if (opts.bold) font.bold = true;
      if (opts.color) font.color = opts.color;
      return font;
    }
    /** 表头居中加粗 + 全表微软雅黑 9 号 + 列宽/行高按内容自适应 */
    function styleExcelDataSheet(sheet, opts) {
      opts = opts || {};
      var headerRow = opts.headerRow == null ? 1 : opts.headerRow;
      var keepHeaderFill = !!opts.keepHeaderFill;
      var maxCol = Math.max(1, Number(sheet.columnCount) || 1);
      var colMax = [];
      for (var c = 1; c <= maxCol; c++) colMax[c] = 6;
      sheet.eachRow({ includeEmpty: false }, function (row, rowNumber) {
        var isHeader = rowNumber === headerRow;
        row.eachCell({ includeEmpty: true }, function (cell, colNumber) {
          var text = excelCellText(cell.value);
          var tw = excelTextWidth(text);
          if (tw > (colMax[colNumber] || 0)) colMax[colNumber] = tw;
          if (isHeader) {
            var headerFont = excelFont({ bold: true });
            if (keepHeaderFill || (cell.font && cell.font.color)) {
              headerFont.color = (cell.font && cell.font.color) || { argb: "FFFFFFFF" };
            }
            cell.font = headerFont;
            cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
          } else {
            cell.font = excelFont();
            cell.alignment = { horizontal: "left", vertical: "middle", wrapText: true };
          }
        });
      });
      for (var c2 = 1; c2 <= maxCol; c2++) {
        sheet.getColumn(c2).width = Math.min(48, Math.max(8, (colMax[c2] || 8) + 2));
      }
      sheet.eachRow({ includeEmpty: false }, function (row, rowNumber) {
        var isHeader = rowNumber === headerRow;
        var maxLines = 1;
        row.eachCell({ includeEmpty: true }, function (cell, colNumber) {
          var text = excelCellText(cell.value);
          var colW = Number(sheet.getColumn(colNumber).width) || 10;
          var tw = excelTextWidth(text);
          var byWidth = Math.max(1, Math.ceil(tw / Math.max(colW, 1)));
          var byNl = (String(text).match(/\n/g) || []).length + 1;
          var lines = Math.max(byWidth, byNl);
          if (lines > maxLines) maxLines = lines;
        });
        row.height = Math.min(120, Math.max(isHeader ? 18 : 15, maxLines * 14));
      });
      if (opts.freezeHeader !== false) sheet.views = [{ state: "frozen", ySplit: headerRow }];
    }
    function applyExcelBodyFont(sheet, startRow, endRow, colCount) {
      for (var r = startRow; r <= endRow; r++) {
        for (var c = 1; c <= colCount; c++) {
          var cell = sheet.getCell(r, c);
          cell.font = excelFont();
          cell.alignment = { vertical: "middle", wrapText: true };
        }
      }
    }
    function listFormula(sheetName, count) {
      // Excel 中文/特殊表名须加引号，否则下拉名单引用失败
      var n = Math.max(1, Number(count) || 1);
      var safe = String(sheetName || "").replace(/'/g, "''");
      return "='" + safe + "'!$A$1:$A$" + n;
    }
    async function buildImportTemplateWorkbook() {
      await ensureExcelJs();
      var people = rosterNamesForTemplate();
      var categories = (PMLOG.CATEGORIES || []).slice();
      var depts = (PMLOG.SYS_DEPTS || PMLOG.REQ_DEPTS || []).slice();
      var systems = (PMLOG.Store.listSystems && PMLOG.Store.listSystems()) || PMLOG.SYSTEMS_SEED || [];
      var vendors = typeof vendorOptions === "function" ? vendorOptions() : (PMLOG.VENDORS || []).slice();
      var taskKinds = ["计划描述", "完成情况描述"];
      var taskNatures = ["分派", "自建"];
      var yesNo = ["是", "否"];
      var wb = new ExcelJS.Workbook();
      wb.creator = "PMLog";

      var guide = wb.addWorksheet("填写说明");
      guide.getColumn(1).width = 100;
      [
        "PMLog 导入模板使用说明",
        "",
        "数据填写请在「导入数据」工作表：列顺序为项目 → 任务 → 系统，同一行填写一组关联信息。",
        "1. 勿改表头；带 * 为必填。系统信息类列为非必填；填写了任务相关列时，任务性质/类型等任务字段亦必填。",
        "2. 同一事项若同时有计划描述与完成情况描述，请分两行填写，任务类型分别选「计划描述」「完成情况描述」，事项/功能保持一致。",
        "3. 日期请按 年-月-日（YYYY-MM-DD），如 2026-12-31。",
        "4. 牵头人为单选；协同人可多选，多人用顿号「、」分隔。",
        "5. 任务性质仅可选：分派 / 自建；任务类型仅可选：计划描述 / 完成情况描述。",
        "6. 系统名称/简称可从名单选择；新系统请先在网站「新增系统」维护后再导入，或按名单外手填并保证简称一致。",
        "7. 系统管理部门为单选下拉；对接人/供应商可按系统反显字段手填。"
      ].forEach(function (t, i) {
        var cell = guide.getCell(i + 1, 1);
        cell.value = t;
        cell.font = i === 0 ? { bold: true, size: 14 } : { size: 11 };
      });

      function writeListSheet(name, values) {
        var sh = wb.addWorksheet(name);
        (values || []).forEach(function (v, i) { sh.getCell(i + 1, 1).value = v; });
        if (!(values && values.length)) sh.getCell(1, 1).value = "";
        return sh;
      }
      writeListSheet("人员名单", people);
      writeListSheet("部门名单", depts);
      writeListSheet("供应商名单", vendors);
      var sysSheet = wb.addWorksheet("系统名单");
      systems.forEach(function (s, i) {
        sysSheet.getCell(i + 1, 1).value = s.name;
        sysSheet.getCell(i + 1, 2).value = s.short || "";
      });
      if (!systems.length) sysSheet.getCell(1, 1).value = "";
      var catSheet = writeListSheet("选项_项目类别", categories);
      catSheet.state = "hidden";
      var kindSheet = writeListSheet("选项_任务类型", taskKinds);
      kindSheet.state = "hidden";
      var natureSheet = writeListSheet("选项_任务性质", taskNatures);
      natureSheet.state = "hidden";
      var ynSheet = writeListSheet("选项_是否", yesNo);
      ynSheet.state = "hidden";
      var shortSheet = wb.addWorksheet("系统简称名单");
      systems.forEach(function (s, i) { shortSheet.getCell(i + 1, 1).value = s.short || s.name || ""; });
      if (!systems.length) shortSheet.getCell(1, 1).value = "";

      function styleHeader(sheet, headers, requiredMap) {
        headers.forEach(function (h, i) {
          var cell = sheet.getCell(1, i + 1);
          var isReq = !!requiredMap[h];
          cell.value = isReq ? h + "*" : h;
          cell.font = excelFont({ bold: true, color: { argb: "FFFFFFFF" } });
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: isReq ? "FFB45309" : "FF0B6E71" }
          };
          cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
        });
      }
      function applyList(sheet, col, formula, opts) {
        if (!col) return;
        opts = opts || {};
        var rows = opts.rows || 80;
        for (var r = 2; r <= rows + 1; r++) {
          var dv = {
            type: "list",
            allowBlank: true,
            formulae: [formula],
            showErrorMessage: opts.strict !== false,
            showInputMessage: !!opts.prompt
          };
          if (opts.strict !== false) {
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
      function applyDateCol(sheet, col, title) {
        if (!col) return;
        sheet.getColumn(col).numFmt = "yyyy-mm-dd";
        sheet.getColumn(col).width = 14;
        for (var pr = 2; pr <= 81; pr++) {
          var planCell = sheet.getCell(pr, col);
          planCell.numFmt = "yyyy-mm-dd";
          planCell.dataValidation = {
            type: "date",
            operator: "between",
            allowBlank: true,
            showErrorMessage: false,
            showInputMessage: true,
            promptTitle: title || "日期",
            prompt: "请按 YYYY-MM-DD 填写，例如 2026-12-31",
            formulae: [new Date(Date.UTC(2000, 0, 1)), new Date(Date.UTC(2099, 11, 31))]
          };
        }
      }

      // 单表：项目 → 任务 → 系统（系统类非必填）
      var headers = [
        "项目类别", "项目名称", "项目牵头人", "项目协同人",
        "项目计划开始时间", "项目计划完成时间", "项目描述", "项目风险", "项目是否年度",
        "任务事项/功能", "任务性质", "任务类型", "任务牵头人", "任务协同人",
        "任务完成/计划描述", "任务交付物", "任务是否年度", "任务计划开始时间", "任务计划完成时间",
        "系统名称", "系统简称", "系统管理部门", "管理部门对接人", "系统供应商"
      ];
      var requiredMap = {
        "项目类别": true, "项目名称": true, "项目牵头人": true,
        "项目计划开始时间": true, "项目计划完成时间": true,
        "任务事项/功能": true, "任务性质": true, "任务类型": true, "任务牵头人": true,
        "任务完成/计划描述": true, "任务计划开始时间": true, "任务计划完成时间": true
      };
      var dataSheet = wb.addWorksheet("导入数据");
      styleHeader(dataSheet, headers, requiredMap);
      var col = {};
      headers.forEach(function (h, i) { col[h] = i + 1; });
      applyList(dataSheet, col["任务性质"], listFormula("选项_任务性质", taskNatures.length));
      applyList(dataSheet, col["任务类型"], listFormula("选项_任务类型", taskKinds.length));
      applyList(dataSheet, col["任务牵头人"], listFormula("人员名单", Math.max(people.length, 1)));
      applyList(dataSheet, col["任务协同人"], listFormula("人员名单", Math.max(people.length, 1)), {
        strict: false,
        promptTitle: "任务协同人",
        prompt: "可下拉选一人；多人用顿号「、」分隔。"
      });
      applyList(dataSheet, col["任务是否年度"], listFormula("选项_是否", yesNo.length), { strict: false });
      applyDateCol(dataSheet, col["任务计划开始时间"], "任务计划开始时间");
      applyDateCol(dataSheet, col["任务计划完成时间"], "任务计划完成时间");
      applyList(dataSheet, col["项目类别"], listFormula("选项_项目类别", Math.max(categories.length, 1)));
      applyList(dataSheet, col["项目牵头人"], listFormula("人员名单", Math.max(people.length, 1)));
      applyList(dataSheet, col["项目协同人"], listFormula("人员名单", Math.max(people.length, 1)), {
        strict: false,
        promptTitle: "项目协同人",
        prompt: "可下拉选一人；多人用顿号「、」分隔。"
      });
      applyList(dataSheet, col["项目是否年度"], listFormula("选项_是否", yesNo.length), { strict: false });
      applyDateCol(dataSheet, col["项目计划开始时间"], "项目计划开始时间");
      applyDateCol(dataSheet, col["项目计划完成时间"], "项目计划完成时间");
      applyList(dataSheet, col["系统名称"], listFormula("系统名单", Math.max(systems.length, 1)), {
        strict: false,
        promptTitle: "系统名称",
        prompt: "可从名单选择；新系统请先在网站「新增系统」维护。"
      });
      applyList(dataSheet, col["系统简称"], listFormula("系统简称名单", Math.max(systems.length, 1)), {
        strict: false,
        promptTitle: "系统简称",
        prompt: "可从名单选择；新系统可手填。"
      });
      applyList(dataSheet, col["系统管理部门"], listFormula("部门名单", Math.max(depts.length, 1)));
      applyList(dataSheet, col["系统供应商"], listFormula("供应商名单", Math.max(vendors.length, 1)), {
        strict: false,
        promptTitle: "系统供应商",
        prompt: "可按系统反显手填，或从名单选择。"
      });
      applyExcelBodyFont(dataSheet, 2, 81, headers.length);
      styleExcelDataSheet(dataSheet, { headerRow: 1, keepHeaderFill: true });
      return wb;
    }

    var importFileInput = document.getElementById("import-project-file");
    var importingProjects = false;
    var btnImportProject = document.getElementById("btn-import-project");
    var busyOverlay = document.getElementById("busy-overlay");
    var busyOverlayText = document.getElementById("busy-overlay-text");
    function showBusy(message, btn) {
      if (busyOverlayText) busyOverlayText.textContent = message || "处理中…";
      if (busyOverlay) {
        busyOverlay.hidden = false;
        busyOverlay.classList.remove("hidden");
        busyOverlay.setAttribute("aria-busy", "true");
      }
      if (btn) {
        if (!btn.dataset.busyLabel) btn.dataset.busyLabel = btn.textContent || "";
        btn.disabled = true;
        btn.classList.add("is-loading");
        btn.setAttribute("aria-busy", "true");
        btn.textContent = message || "处理中…";
      }
      document.body.classList.add("is-busy");
    }
    function hideBusy(btn) {
      if (busyOverlay) {
        busyOverlay.classList.add("hidden");
        busyOverlay.hidden = true;
        busyOverlay.setAttribute("aria-busy", "false");
      }
      if (btn) {
        btn.disabled = false;
        btn.classList.remove("is-loading");
        btn.setAttribute("aria-busy", "false");
        btn.textContent = btn.dataset.busyLabel || "导入项目";
        delete btn.dataset.busyLabel;
      }
      document.body.classList.remove("is-busy");
    }
    function nextFrame() {
      return new Promise(function (resolve) {
        requestAnimationFrame(function () {
          setTimeout(resolve, 0);
        });
      });
    }
    var btnDownloadTpl = document.getElementById("btn-download-import-template");
    if (btnDownloadTpl) {
      btnDownloadTpl.onclick = function () {
        if (importingProjects) return;
        showBusy("正在生成模板…", btnDownloadTpl);
        nextFrame().then(function () {
          return buildImportTemplateWorkbook();
        }).then(function (wb) {
          return wb.xlsx.writeBuffer();
        }).then(function (buf) {
          var blob = new Blob([buf], {
            type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          });
          var url = URL.createObjectURL(blob);
          var a = document.createElement("a");
          a.href = url;
          a.download = "PMLog导入模板.xlsx";
          document.body.appendChild(a);
          a.click();
          a.remove();
          URL.revokeObjectURL(url);
        }).catch(function (err) {
          // 回退：静态模板
          var a = document.createElement("a");
          a.href = "/PMLog上传模板.xlsx";
          a.download = "PMLog导入模板.xlsx";
          document.body.appendChild(a);
          a.click();
          a.remove();
          if (err) console.warn(err);
        }).finally(function () {
          hideBusy(btnDownloadTpl);
        });
      };
    }
    if (btnImportProject) {
      btnImportProject.onclick = function () {
        if (importingProjects) return;
        if (importFileInput) {
          importFileInput.value = "";
          importFileInput.click();
        }
      };
    }
    if (importFileInput) {
      importFileInput.onchange = function () {
        var file = importFileInput.files && importFileInput.files[0];
        if (!file) return;
        if (!/\.xlsx$/i.test(file.name)) {
          alert("请上传 .xlsx 格式文件");
          return;
        }
        importingProjects = true;
        showBusy("正在导入项目…", btnImportProject);
        nextFrame().then(function () {
          return ensureXlsx();
        }).then(function () {
          showBusy("正在解析表格…", btnImportProject);
          return nextFrame().then(function () { return file.arrayBuffer(); });
        }).then(function (buf) {
          showBusy("正在写入项目…", btnImportProject);
          return nextFrame().then(function () {
            var wb = XLSX.read(buf, { type: "array", cellDates: true });
            var result = importProjectsFromWorkbook(wb);
            refreshHome();
            return result;
          });
        }).then(function (result) {
          hideBusy(btnImportProject);
          var msg = "成功新建 " + (result.created || 0) + " 个项目";
          if (result.mergedRows) msg += "，归集合并 " + result.mergedRows + " 行到已有/同名项目";
          if (result.tasksAdded) msg += "，写入子任务 " + result.tasksAdded + " 条";
          msg += "。";
          if (result.skipped && result.skipped.length) {
            msg += "\n跳过 " + result.skipped.length + " 行：\n" + result.skipped.slice(0, 8).join("\n");
          }
          if (result.warnings && result.warnings.length) {
            msg += "\n注意：\n" + result.warnings.slice(0, 8).join("\n");
          }
          msg += "\n（同名项目按类别+系统名称+系统简称+项目名称归集；子任务进入历史归档）";
          alert(msg);
        }).catch(function (err) {
          hideBusy(btnImportProject);
          alert((err && err.message) || String(err));
        }).finally(function () {
          importingProjects = false;
          importFileInput.value = "";
          hideBusy(btnImportProject);
        });
      };
    }

    document.getElementById("new-form").onsubmit = function (e) {
      e.preventDefault();
      if (creatingProject || !viewNew || viewNew.classList.contains("hidden")) return;
      var name = document.getElementById("n-name").value.trim();
      if (!name) return alert("项目名称为必填");
      var leadIds = readMsIds(document.getElementById("n-leads"));
      if (!leadIds.length) return alert("请选择项目牵头人");
      var collabIds = readMsIds(document.getElementById("n-collabs"));
      var overlap = collabIds.filter(function (id) { return leadIds.indexOf(id) >= 0; });
      if (overlap.length) return alert("项目协同人不能与项目牵头人重叠");
      var category = document.getElementById("n-category").value;
      if (!category) return alert("项目类别为必填");
      var planStart = document.getElementById("n-plan-start").value;
      var planEnd = document.getElementById("n-plan-end").value;
      if (!planStart) return alert("项目计划开始时间为必填");
      if (!planEnd) return alert("项目计划完成时间为必填");
      creatingProject = true;
      try {
        PMLOG.Store.createProject({
          category: category,
          name: name,
          systemName: "",
          systemShort: "",
          leadIds: leadIds,
          collabIds: collabIds,
          planStart: planStart,
          planEnd: planEnd,
          actualStart: document.getElementById("n-actual-start").value,
          actualEnd: document.getElementById("n-actual-end").value,
          projectDesc: document.getElementById("n-project-desc").value.trim(),
          projectRisk: document.getElementById("n-project-risk").value.trim(),
          isAnnual: (document.getElementById("n-is-annual") || {}).value || ""
        }, me);
        auditOp("新增项目「" + name + "」");
        if (typeof PMLOG.Store.flushCloud === "function") PMLOG.Store.flushCloud();
        closeNewProject();
        refreshHome();
      } finally {
        creatingProject = false;
      }
    };
    var newSystemForm = document.getElementById("new-system-form");
    if (newSystemForm) {
      newSystemForm.onsubmit = function (e) {
        e.preventDefault();
        if (creatingSystem || !viewNewSystem || viewNewSystem.classList.contains("hidden")) return;
        var projectId = readMultiSelect(document.getElementById("ns-project")).trim();
        if (!projectId) return alert("所属项目为必填");
        var p = PMLOG.Store.byId(projectId);
        if (!p) return alert("所属项目不存在，请重新选择");
        var systemName = readMultiSelect(document.getElementById("ns-system-name")).trim();
        var systemShort = (document.getElementById("ns-system-short") || {}).value.trim();
        if (!systemName) return alert("系统名称为必填");
        if (!systemShort) return alert("系统简称为必填");
        var sysExtra = readSystemExtraFromNewSystemForm();
        creatingSystem = true;
        try {
          PMLOG.Store.upsertSystem(systemName, systemShort, sysExtra);
          PMLOG.Store.updateProject(projectId, {
            systemName: systemName,
            systemShort: systemShort,
            sysDept: sysExtra.sysDept,
            reqDept: sysExtra.sysDept,
            vendor: sysExtra.vendor,
            opsOwner: String(sysExtra.opsOwner || "").trim(),
            deptContact: String(sysExtra.deptContact || "").trim(),
            reqContact: String(sysExtra.deptContact || "").trim(),
            sysFuncDesc: String(sysExtra.sysFuncDesc || "").trim(),
            funcDesc: String(sysExtra.sysFuncDesc || "").trim(),
            sysGoLive: sysExtra.sysGoLive,
            projectManager: String(sysExtra.projectManager || "").trim(),
            sysStatus: sysExtra.sysStatus,
            opsOrgName: String(sysExtra.opsOrgName || "").trim(),
            authorizedUsers: "",
            annualOpsCost: "",
            sysImportance: "",
            buildMode: "",
            systemNature: "",
            dataSizeGb: "",
            dbBrand: ""
          });
          auditOp("新增系统「" + systemName + "」并关联项目「" + (p.name || "") + "」");
          if (typeof PMLOG.Store.flushCloud === "function") PMLOG.Store.flushCloud();
          alert("系统信息已保存");
          closeNewSystem();
          refreshHome();
        } catch (err) {
          alert((err && err.message) || String(err));
        } finally {
          creatingSystem = false;
        }
      };
    }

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

    var basicActiveTab = "proj";
    function syncSystemMirrors() {
      var nameEl = document.getElementById("d-system-name");
      var name = nameEl ? readMultiSelect(nameEl).trim() : "";
      var shortName = ((document.getElementById("d-system-short") || {}).value || "").trim();
      setVal("d-system-name-mirror", name);
      setVal("d-system-short-mirror", shortName);
    }
    function setBasicTab(tab) {
      basicActiveTab = tab === "sys" ? "sys" : "proj";
      document.querySelectorAll("[data-basic-tab]").forEach(function (btn) {
        var on = btn.getAttribute("data-basic-tab") === basicActiveTab;
        btn.classList.toggle("is-active", on);
        btn.setAttribute("aria-selected", on ? "true" : "false");
      });
      document.querySelectorAll("[data-basic-panel]").forEach(function (panel) {
        var on = panel.getAttribute("data-basic-panel") === basicActiveTab;
        panel.classList.toggle("is-active", on);
        if (on) panel.removeAttribute("hidden");
        else panel.setAttribute("hidden", "");
      });
      if (basicActiveTab === "sys") syncSystemMirrors();
      applyBasicPanelVisibility();
    }
    function applyBasicPanelVisibility() {
      var projView = document.getElementById("basic-view");
      var sysView = document.getElementById("sys-view");
      var projForm = document.getElementById("basic-form-proj");
      var sysForm = document.getElementById("basic-form-sys");
      var showProj = basicActiveTab === "proj";
      var showSys = basicActiveTab === "sys";
      if (projView) projView.classList.toggle("hidden", basicEditMode || !showProj);
      if (sysView) sysView.classList.toggle("hidden", basicEditMode || !showSys);
      if (projForm) projForm.classList.toggle("hidden", !basicEditMode || !showProj);
      if (sysForm) sysForm.classList.toggle("hidden", !basicEditMode || !showSys);
    }
    function setBasicMode(editing) {
      basicEditMode = !!editing;
      document.getElementById("basic-actions-view").classList.toggle("hidden", basicEditMode);
      document.getElementById("basic-actions-edit").classList.toggle("hidden", !basicEditMode);
      applyBasicPanelVisibility();
      if (basicEditMode) syncSystemMirrors();
    }
    function setTaskMode() { /* 子任务改为常态录入，无编辑态切换 */ }
    function monthToCn(v) {
      var m = String(v || "").match(/^(\d{4})-(\d{2})/);
      if (m) return m[1] + "年" + m[2] + "月";
      return v || "—";
    }
    function setText(id, v) {
      var el = document.getElementById(id);
      if (el) el.textContent = v || "—";
    }
    function setVal(id, v) {
      var el = document.getElementById(id);
      if (el) el.value = v || "";
    }

    function fillBasicView(p) {
      setText("v-name", p.name);
      setText("v-category", p.category);
      document.getElementById("v-leads").innerHTML = namesHtml(p.leadIds);
      document.getElementById("v-collabs").innerHTML = truncateMultiHtml(
        (p.collabIds || []).map(userName),
        3
      );
      setText("v-plan-start", p.planStart || p.start);
      setText("v-plan-end", p.planEnd || p.end);
      setText("v-actual-start", p.actualStart);
      setText("v-actual-end", p.actualEnd);
      setText("v-is-annual", p.isAnnual);
      setText("v-creator", p.createdBy ? userName(p.createdBy) : "");
      setText("v-created", p.createdAt);
      setText("v-project-desc", p.projectDesc);
      setText("v-project-risk", p.projectRisk);
      setText("v-system-name", p.systemName);
      setText("v-system-short", p.systemShort);
      setText("v-system-name-proj", p.systemName);
      setText("v-system-short-proj", p.systemShort);
      document.getElementById("v-sys-dept").innerHTML = truncateMultiHtml(
        String(p.sysDept || p.reqDept || "").split(/[、,，;；]+/),
        3
      );
      setText("v-dept-contact", p.deptContact || p.reqContact);
      setText("v-sys-func", p.sysFuncDesc || p.funcDesc);
      setText("v-sys-golive", p.sysGoLive ? monthToCn(p.sysGoLive) : "");
      setText("v-pm", p.projectManager);
      setText("v-ops-owner", p.opsOwner);
      setText("v-sys-status", p.sysStatus);
      setText("v-vendor", p.vendor);
      setText("v-ops-org", p.opsOrgName);
    }
    function fillBasicForm(p) {
      fillCategorySelect(document.getElementById("d-category"), p.category);
      renderSystemSelect(document.getElementById("d-system-name"), p.systemName || "", "d-system-short", false);
      setVal("d-system-short", p.systemShort);
      setVal("d-name", p.name);
      setVal("d-creator", p.createdBy ? userName(p.createdBy) : "");
      setVal("d-created", p.createdAt);
      renderMultiSelect(document.getElementById("d-sys-dept"), PMLOG.SYS_DEPTS || PMLOG.REQ_DEPTS || [], p.sysDept || p.reqDept || "", {
        multiple: false,
        searchable: true,
        clearTitle: "清空部门"
      });
      renderVendorSelect(document.getElementById("d-vendor"), p.vendor || "");
      setVal("d-ops-owner", p.opsOwner);
      setVal("d-plan-start", p.planStart || p.start || p.createdAt || "");
      setVal("d-plan-end", p.planEnd || p.end);
      setVal("d-actual-start", p.actualStart);
      setVal("d-actual-end", p.actualEnd);
      setVal("d-is-annual", p.isAnnual || "");
      setVal("d-project-desc", p.projectDesc);
      setVal("d-project-risk", p.projectRisk);
      setVal("d-dept-contact", p.deptContact || p.reqContact);
      setVal("d-sys-func", p.sysFuncDesc || p.funcDesc);
      setVal("d-sys-golive", p.sysGoLive);
      fillOptionSelect(document.getElementById("d-sys-status"), PMLOG.SYS_STATUSES || [], p.sysStatus || "", "请选择");
      setVal("d-pm", p.projectManager);
      setVal("d-ops-org", p.opsOrgName);
      renderPeopleSelect(document.getElementById("d-leads"), p.leadIds || []);
      renderPeopleSelect(document.getElementById("d-collabs"), p.collabIds || []);
      syncSystemMirrors();
    }

    var editingSubtaskId = null;
    var taskFormRestricted = false;
    function todayYmd() {
      var d = new Date();
      return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
    }
    function currentTaskNature() {
      return isLeader ? "assign" : "self";
    }
    function natureLabel(v) {
      return v === "assign" ? "分派" : "自建";
    }
    function kindLabel(v) {
      return v === "done" ? "完成情况描述" : "计划描述";
    }
    function inferTaskNature(t) {
      if (!t) return currentTaskNature();
      if (t.nature === "assign" || t.nature === "self") return t.nature;
      var u = t.createdBy ? PMLOG.userById(t.createdBy) : null;
      if (u && (u.role === "leader" || u.role === "admin" || u.username === "admin001")) return "assign";
      return "self";
    }
    function pairCompleted(p, t) {
      if (!t) return false;
      if (t.completed) return true;
      if (!t.pairId || !p) return false;
      return ((p.tasks || []).some(function (x) {
        return x && x.pairId === t.pairId && x.completed;
      }));
    }
    function taskStatusOf(t, p) {
      if (pairCompleted(p, t)) return { key: "done", text: "完成" };
      var pe = String((t && t.planEnd) || "").trim();
      var day = todayYmd();
      if (pe && day > pe) return { key: "overdue", text: "逾期" };
      return { key: "doing", text: "执行中" };
    }
    function isAssignTask(t) {
      return inferTaskNature(t) === "assign";
    }
    function canDeleteTask(t) {
      if (!t) return false;
      if (t.kind === "done") return false;
      if (t.createdBy && t.createdBy === me.id) return true;
      if (!t.createdBy && isLeader && isAssignTask(t)) return true;
      return false;
    }
    function tasksPairedOrder(tasks) {
      var groups = {};
      var keys = [];
      (tasks || []).forEach(function (t) {
        var k = (t && t.pairId) || (t && t.id) || Math.random();
        if (!groups[k]) {
          groups[k] = [];
          keys.push(k);
        }
        groups[k].push(t);
      });
      keys.sort(function (a, b) {
        function stamp(arr) {
          return arr.reduce(function (m, t) {
            var c = String((t && t.createdAt) || "");
            return c > m ? c : m;
          }, "");
        }
        var db = stamp(groups[b]);
        var da = stamp(groups[a]);
        if (db !== da) return db.localeCompare(da);
        return String(b).localeCompare(String(a));
      });
      var out = [];
      keys.forEach(function (k) {
        groups[k].sort(function (a, b) {
          var ka = a && a.kind === "done" ? 1 : 0;
          var kb = b && b.kind === "done" ? 1 : 0;
          return ka - kb;
        });
        out = out.concat(groups[k]);
      });
      return out;
    }
    function setTaskFormMode(kind, nature) {
      var done = kind === "done";
      var kindEl = document.getElementById("st-kind");
      if (kindEl) kindEl.value = kindLabel(done ? "done" : "plan");
      var lab = document.getElementById("st-desc-label");
      if (lab) lab.textContent = "任务完成/计划描述";
      var ta = document.getElementById("st-desc");
      if (ta) {
        ta.placeholder = done ? "必填：填写完成情况描述" : "必填：填写计划描述";
      }
    }
    function setTaskPanelCollapsed(collapsed) {
      var panel = document.getElementById("mod-tasks");
      if (panel) panel.classList.toggle("is-collapsed", !!collapsed);
    }
    function setTaskLeaderFieldsLocked(locked) {
      taskFormRestricted = !!locked;
      ["st-matter", "st-plan-start", "st-plan-end"].forEach(function (id) {
        var el = document.getElementById(id);
        if (!el) return;
        el.disabled = !!locked;
        el.classList.toggle("readonly-field", !!locked);
      });
      ["st-leads", "st-collabs"].forEach(function (id) {
        var el = document.getElementById(id);
        if (el) el.classList.toggle("is-locked", !!locked);
      });
    }
    function defaultSubtaskPeople(task) {
      var p = currentDetailId ? PMLOG.Store.byId(currentDetailId) : null;
      var leadIds;
      var collabIds;
      if (task) {
        leadIds = (task.leadIds && task.leadIds.length) ? task.leadIds : ((p && p.leadIds) || []);
        collabIds = (task.collabIds && task.collabIds.length) ? task.collabIds : ((p && p.collabIds) || []);
      } else {
        leadIds = (p && p.leadIds) || (isLeader ? [] : [me.id]);
        collabIds = (p && p.collabIds) || [];
      }
      renderPeopleSelect(document.getElementById("st-leads"), leadIds);
      renderPeopleSelect(document.getElementById("st-collabs"), collabIds);
    }
    function readSubtaskPeopleOrAlert() {
      var leadIds = readMsIds(document.getElementById("st-leads"));
      if (!leadIds.length) {
        alert("请选择任务牵头人");
        return null;
      }
      var collabIds = readMsIds(document.getElementById("st-collabs"));
      if (collabIds.some(function (id) { return leadIds.indexOf(id) >= 0; })) {
        alert("任务协同人不能与任务牵头人重叠");
        return null;
      }
      return { leadIds: leadIds, collabIds: collabIds };
    }
    function syncOpenTaskButton() {
      var btn = document.getElementById("btn-open-task");
      if (btn) btn.textContent = isLeader ? "分派任务" : "自建任务";
    }
    function clearSubtaskForm() {
      editingSubtaskId = null;
      taskFormRestricted = false;
      document.getElementById("st-matter").value = "";
      document.getElementById("st-desc").value = "";
      document.getElementById("st-nature").value = natureLabel(currentTaskNature());
      var kindEl = document.getElementById("st-kind");
      if (kindEl) kindEl.value = kindLabel("plan");
      document.getElementById("st-plan-start").value = todayYmd();
      document.getElementById("st-plan-end").value = "";
      document.getElementById("st-deliverable").value = "";
      var stAnnual = document.getElementById("st-is-annual");
      if (stAnnual) stAnnual.value = "";
      document.getElementById("st-actual-start").value = "";
      document.getElementById("st-actual-end").value = "";
      defaultSubtaskPeople(null);
      setTaskLeaderFieldsLocked(false);
      setTaskFormMode("plan", currentTaskNature());
      var addBtn = document.getElementById("btn-add-subtask");
      if (addBtn) addBtn.textContent = "保存";
    }
    function collapseTaskForm() {
      clearSubtaskForm();
      setTaskPanelCollapsed(true);
    }
    function openNewTaskForm() {
      clearSubtaskForm();
      setTaskPanelCollapsed(false);
      var panel = document.getElementById("mod-tasks");
      if (panel && panel.scrollIntoView) panel.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    function beginEditSubtask(task) {
      if (!task) return;
      editingSubtaskId = task.id;
      var nature = inferTaskNature(task);
      var restricted = !isLeader && nature === "assign";
      document.getElementById("st-matter").value = task.matter || "";
      document.getElementById("st-desc").value = task.progressDesc || "";
      document.getElementById("st-nature").value = natureLabel(nature);
      var kindEl = document.getElementById("st-kind");
      if (kindEl) kindEl.value = kindLabel(task.kind === "done" ? "done" : "plan");
      document.getElementById("st-plan-start").value = task.planStart || task.startDate || task.createdAt || todayYmd();
      document.getElementById("st-plan-end").value = task.planEnd || "";
      document.getElementById("st-deliverable").value = task.deliverable || "";
      var stAnnualEdit = document.getElementById("st-is-annual");
      if (stAnnualEdit) stAnnualEdit.value = task.isAnnual || "";
      document.getElementById("st-actual-start").value = task.actualStart || "";
      document.getElementById("st-actual-end").value = task.actualEnd || "";
      defaultSubtaskPeople(task);
      setTaskLeaderFieldsLocked(restricted);
      setTaskFormMode(task.kind === "done" ? "done" : "plan", nature);
      setTaskPanelCollapsed(false);
      var addBtn = document.getElementById("btn-add-subtask");
      if (addBtn) addBtn.textContent = "保存修改";
      var panel = document.getElementById("mod-tasks");
      if (panel && panel.scrollIntoView) panel.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    function renderSubtaskArchive(p) {
      var tb = document.getElementById("subtask-archive-tbody");
      if (!tb) return;
      var rows = tasksPairedOrder(visibleTasksOnProject(p));
      if (!rows.length) {
        tb.innerHTML = "<tr><td colspan=\"11\" class=\"empty-cell\">暂无任务明细</td></tr>";
        return;
      }
      tb.innerHTML = rows.map(function (t) {
        var nature = inferTaskNature(t);
        var kind = t.kind === "done" ? "done" : "plan";
        var status = taskStatusOf(t, p);
        var assign = nature === "assign";
        var mark = assign ? " task-assign-mark" : "";
        var leadIds = (t.leadIds && t.leadIds.length) ? t.leadIds : (p.leadIds || []);
        var leadText = leadIds.map(userName).filter(Boolean).join("、") || "—";
        var actions = "<button type=\"button\" class=\"btn btn-ghost btn-sm\" data-task-edit=\"" +
          escapeHtml(t.id) + "\">编辑</button>";
        if (kind === "plan") {
          if (canDeleteTask(t)) {
            actions += "<button type=\"button\" class=\"btn btn-ghost btn-sm\" data-task-del=\"" +
              escapeHtml(t.id) + "\">删除</button>";
          }
        } else if (pairCompleted(p, t)) {
          actions += "<button type=\"button\" class=\"btn btn-ghost btn-sm\" data-task-reopen=\"" +
            escapeHtml(t.id) + "\">改回执行中</button>";
        } else {
          actions += "<button type=\"button\" class=\"btn btn-primary btn-sm\" data-task-complete=\"" +
            escapeHtml(t.id) + "\">完成</button>";
        }
        return "<tr data-tid=\"" + escapeHtml(t.id) + "\" class=\"task-kind-" + kind + "\">" +
          "<td class=\"col-task-kind\">" + escapeHtml(kindLabel(kind)) + "</td>" +
          "<td>" + escapeHtml(natureLabel(nature)) + "</td>" +
          "<td class=\"" + mark.trim() + "\">" + dash(t.matter) + "</td>" +
          "<td class=\"" + mark.trim() + "\">" + dash(t.createdBy ? userName(t.createdBy) : "") + "</td>" +
          "<td class=\"task-desc-cell\">" + (t.progressDesc ? "<div class=\"task-desc-view\">" + escapeHtml(t.progressDesc) + "</div>" : "—") + "</td>" +
          "<td>" + dash(t.deliverable) + "</td>" +
          "<td>" + dash(t.planEnd) + "</td>" +
          "<td>" + dash(t.actualEnd) + "</td>" +
          "<td><span class=\"task-status-pill task-status-" + status.key + "\">" + escapeHtml(status.text) + "</span></td>" +
          "<td>" + escapeHtml(leadText) + "</td>" +
          "<td class=\"archive-actions\">" + actions + "</td></tr>";
      }).join("");
    }

    function fillDetail(p) {
      p = PMLOG.Store.byId(p.id) || p;
      document.getElementById("d-id").value = p.id;
      document.getElementById("d-created-label").textContent = p.createdAt || "—";
      fillBasicView(p);
      fillBasicForm(p);
      setBasicMode(basicEditMode);
      setBasicTab(basicActiveTab || "proj");
      syncOpenTaskButton();
      collapseTaskForm();
      renderSubtaskArchive(p);
    }
    (function bindBasicTabs() {
      document.querySelectorAll("[data-basic-tab]").forEach(function (btn) {
        btn.onclick = function () {
          setBasicTab(btn.getAttribute("data-basic-tab"));
        };
      });
      var shortEl = document.getElementById("d-system-short");
      if (shortEl) {
        shortEl.addEventListener("input", syncSystemMirrors);
        shortEl.addEventListener("change", syncSystemMirrors);
      }
    })();

    document.getElementById("btn-delete-project").onclick = async function () {
      if (!currentDetailId) return;
      var deleteId = currentDetailId;
      var p = PMLOG.Store.byId(deleteId);
      var label = p ? ("「" + (p.name || "未命名") + "」") : "该项目";
      var taskCount = p && p.tasks ? p.tasks.length : 0;
      if (!(await confirmDialog(
        "确认删除项目" + label + "？\n将同时删除其下全部任务（当前 " + taskCount + " 条），删除后不可恢复。"
      ))) return;
      var delBtn = document.getElementById("btn-delete-project");
      try {
        showBusy("正在删除项目…", delBtn);
        PMLOG.Store.removeProject(deleteId);
        if (typeof PMLOG.Store.flushCloud === "function") {
          await PMLOG.Store.flushCloud();
        }
        if (PMLOG.Store.byId(deleteId)) {
          throw new Error("删除未生效，请刷新后重试");
        }
        currentDetailId = null;
        if (location.hash !== "#/") location.hash = "#/";
        else refreshHome();
        auditOp("删除项目" + label);
        alert("项目已删除（含全部下属任务）");
      } catch (err) {
        alert((err && err.message) || String(err));
      } finally {
        hideBusy(delBtn);
        if (delBtn) delBtn.textContent = delBtn.dataset.busyLabel || "删除";
      }
    };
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
      var leadIds = readMsIds(document.getElementById("d-leads"));
      if (!leadIds.length) return alert("请选择项目牵头人");
      var name = document.getElementById("d-name").value.trim();
      if (!name) return alert("项目名称为必填");
      var systemName = readMultiSelect(document.getElementById("d-system-name")).trim();
      var systemShort = document.getElementById("d-system-short").value.trim();
      var collabIds = readMsIds(document.getElementById("d-collabs"));
      if (collabIds.some(function (id) { return leadIds.indexOf(id) >= 0; })) {
        return alert("项目协同人不能与项目牵头人重叠");
      }
      var category = document.getElementById("d-category").value;
      if (!category) return alert("项目类别为必填");
      if (!systemName) return alert("系统名称为必填");
      if (!systemShort) return alert("系统简称为必填");
      var planStart = document.getElementById("d-plan-start").value;
      var planEnd = document.getElementById("d-plan-end").value;
      if (!planStart) return alert("项目计划开始时间为必填");
      if (!planEnd) return alert("项目计划完成时间为必填");
      var sysExtra = readSystemExtraFromBasicForm();
      try {
        PMLOG.Store.upsertSystem(systemName, systemShort, sysExtra);
      } catch (err) {
        return alert((err && err.message) || String(err));
      }
      var sysDept = sysExtra.sysDept;
      PMLOG.Store.updateProject(currentDetailId, {
        category: category,
        name: name,
        systemName: systemName,
        systemShort: systemShort,
        sysDept: sysDept,
        reqDept: sysDept,
        vendor: sysExtra.vendor,
        opsOwner: sysExtra.opsOwner.trim(),
        leadIds: leadIds,
        collabIds: collabIds,
        planStart: planStart,
        planEnd: planEnd,
        start: planStart,
        end: planEnd,
        actualStart: document.getElementById("d-actual-start").value,
        actualEnd: document.getElementById("d-actual-end").value,
        projectDesc: document.getElementById("d-project-desc").value.trim(),
        projectRisk: document.getElementById("d-project-risk").value.trim(),
        isAnnual: (document.getElementById("d-is-annual") || {}).value || "",
        deptContact: sysExtra.deptContact.trim(),
        reqContact: sysExtra.deptContact.trim(),
        sysFuncDesc: sysExtra.sysFuncDesc.trim(),
        funcDesc: sysExtra.sysFuncDesc.trim(),
        sysGoLive: sysExtra.sysGoLive,
        projectManager: sysExtra.projectManager.trim(),
        sysStatus: sysExtra.sysStatus,
        opsOrgName: sysExtra.opsOrgName.trim(),
        authorizedUsers: "",
        annualOpsCost: "",
        sysImportance: "",
        buildMode: "",
        systemNature: "",
        dataSizeGb: "",
        dbBrand: ""
      });
      basicEditMode = false;
      auditOp("编辑项目基础信息「" + name + "」");
      alert("基础信息已保存");
      fillDetail(PMLOG.Store.byId(currentDetailId));
      if (typeof PMLOG.Store.flushCloud === "function") PMLOG.Store.flushCloud();
    };

    syncOpenTaskButton();
    var btnOpenTask = document.getElementById("btn-open-task");
    if (btnOpenTask) {
      btnOpenTask.onclick = function () {
        if (!currentDetailId) return;
        openNewTaskForm();
      };
    }
    document.getElementById("btn-add-subtask").onclick = function () {
      if (!currentDetailId) return;
      var progressDesc = String(document.getElementById("st-desc").value || "").trim();
      var deliverable = document.getElementById("st-deliverable").value;
      var actualStart = (document.getElementById("st-actual-start") || {}).value || "";
      var actualEnd = (document.getElementById("st-actual-end") || {}).value || "";
      var editing = editingSubtaskId
        ? (((PMLOG.Store.byId(currentDetailId) || {}).tasks || []).find(function (x) {
          return x.id === editingSubtaskId;
        }) || null)
        : null;
      var editingDone = !!(editing && editing.kind === "done");
      try {
        if (editingSubtaskId && taskFormRestricted) {
          if (!progressDesc) return alert("请填写任务完成/计划描述");
          PMLOG.Store.updateTask(currentDetailId, editingSubtaskId, {
            progressDesc: progressDesc,
            actualStart: actualStart,
            actualEnd: actualEnd || "",
            deliverable: deliverable || ""
          });
        } else if (editingSubtaskId && editingDone) {
          if (!progressDesc) return alert("请填写任务完成/计划描述");
          PMLOG.Store.updateTask(currentDetailId, editingSubtaskId, {
            progressDesc: progressDesc,
            actualStart: actualStart,
            actualEnd: actualEnd || "",
            deliverable: deliverable || ""
          });
          // 完成情况行保存后若仍标记完成但清空了实际完成时间，允许改回执行中
          var curP = PMLOG.Store.byId(currentDetailId);
          if (pairCompleted(curP, editing) && !String(actualEnd || "").trim()) {
            PMLOG.Store.reopenTask(currentDetailId, editingSubtaskId);
          }
        } else {
          var matterTrim = String(document.getElementById("st-matter").value || "").trim();
          var planStart = String(document.getElementById("st-plan-start").value || "").trim();
          var planEnd = String(document.getElementById("st-plan-end").value || "").trim();
          var isAnnual = (document.getElementById("st-is-annual") || {}).value || "";
          if (!matterTrim) return alert("请填写任务事项/功能");
          if (!progressDesc) return alert("请填写任务完成/计划描述");
          if (!planStart) return alert("请填写任务计划开始时间");
          if (!planEnd) return alert("请填写任务计划完成时间");
          var people = readSubtaskPeopleOrAlert();
          if (!people) return;
          if (editingSubtaskId) {
            var exist = editing;
            PMLOG.Store.updateTask(currentDetailId, editingSubtaskId, {
              matter: matterTrim,
              progressDesc: progressDesc,
              planStart: planStart,
              startDate: planStart,
              planEnd: planEnd,
              actualStart: actualStart,
              actualEnd: actualEnd || "",
              deliverable: deliverable || "",
              isAnnual: isAnnual,
              kind: "plan",
              nature: exist ? inferTaskNature(exist) : currentTaskNature(),
              leadIds: people.leadIds,
              collabIds: people.collabIds
            });
          } else {
            PMLOG.Store.addSubtaskAndArchive(currentDetailId, {
              matter: matterTrim,
              progressDesc: progressDesc,
              planStart: planStart,
              planEnd: planEnd,
              deliverable: deliverable,
              isAnnual: isAnnual,
              nature: currentTaskNature(),
              createdBy: me.id,
              leadIds: people.leadIds,
              collabIds: people.collabIds
            });
          }
        }
        var taskLog = (editingSubtaskId ? "维护任务「" : "新增任务「") +
          (document.getElementById("st-matter").value || "").trim() + "」";
        fillDetail(PMLOG.Store.byId(currentDetailId));
        auditOp(taskLog);
        if (typeof PMLOG.Store.flushCloud === "function") PMLOG.Store.flushCloud();
      } catch (err) {
        alert((err && err.message) || String(err));
      }
    };
    var btnCancelSubtaskEdit = document.getElementById("btn-cancel-subtask-edit");
    if (btnCancelSubtaskEdit) {
      btnCancelSubtaskEdit.onclick = function () {
        collapseTaskForm();
      };
    }
    var archiveBody = document.getElementById("subtask-archive-tbody");
    if (archiveBody) {
      archiveBody.onclick = async function (e) {
        if (!currentDetailId) return;
        var editBtn = e.target.closest("[data-task-edit]");
        var delBtn = e.target.closest("[data-task-del]");
        var doneBtn = e.target.closest("[data-task-complete]");
        var reopenBtn = e.target.closest("[data-task-reopen]");
        if (!editBtn && !delBtn && !doneBtn && !reopenBtn) return;
        var tid = (editBtn && editBtn.getAttribute("data-task-edit")) ||
          (delBtn && delBtn.getAttribute("data-task-del")) ||
          (doneBtn && doneBtn.getAttribute("data-task-complete")) ||
          (reopenBtn && reopenBtn.getAttribute("data-task-reopen"));
        var p = PMLOG.Store.byId(currentDetailId);
        var task = ((p && p.tasks) || []).find(function (t) { return t.id === tid; });
        if (!task) return;
        if (editBtn) {
          beginEditSubtask(task);
          return;
        }
        if (reopenBtn) {
          if (!pairCompleted(p, task)) return;
          if (!(await confirmDialog("确认将任务「" + (task.matter || "未命名") + "」改回执行中？"))) return;
          PMLOG.Store.reopenTask(currentDetailId, tid);
          fillDetail(PMLOG.Store.byId(currentDetailId));
          auditOp("将任务「" + (task.matter || "") + "」改回执行中");
          if (typeof PMLOG.Store.flushCloud === "function") PMLOG.Store.flushCloud();
          return;
        }
        if (doneBtn) {
          if (pairCompleted(p, task)) return;
          if (!(await confirmDialog("确认将任务「" + (task.matter || "未命名") + "」标记为完成？"))) return;
          PMLOG.Store.completeTask(currentDetailId, tid);
          fillDetail(PMLOG.Store.byId(currentDetailId));
          if (typeof PMLOG.Store.flushCloud === "function") PMLOG.Store.flushCloud();
          return;
        }
        if (delBtn) {
          if (!canDeleteTask(task)) return;
          if (!(await confirmDialog("确认删除任务「" + (task.matter || "未命名") + "」？对应的完成情况描述将一并删除。"))) return;
          PMLOG.Store.removeTask(currentDetailId, tid);
          if (editingSubtaskId === tid) collapseTaskForm();
          fillDetail(PMLOG.Store.byId(currentDetailId));
          if (typeof PMLOG.Store.flushCloud === "function") PMLOG.Store.flushCloud();
        }
      };
    }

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

    // 旧任务编辑态按钮已移除；子任务改为 #btn-add-subtask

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

    var weekCompareEl = document.getElementById("prog-week-compare");
    if (weekCompareEl) weekCompareEl.onclick = async function (e) {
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
      if (!(await confirmDialog("确认归档？\n将自动保存当前文本框改动，然后：\n本周已完成 → 写入历史进度；\n下周计划 → 调整为本周已完成；\n新的下周计划清空。"))) return;
      var livePatches = collectWeekLivePatches();
      PMLOG.Store.archiveWeek(currentDetailId, livePatches);
      alert("已自动保存并归档");
      fillDetail(PMLOG.Store.byId(currentDetailId));
    };

    function exportList() {
      return listedProjects();
    }
    function downloadSheet(rows, sheetName, fileName) {
      ensureExcelJs().then(function () {
        var wb = new ExcelJS.Workbook();
        wb.creator = "PMLog";
        var sheet = wb.addWorksheet(sheetName || "Sheet1");
        (rows || []).forEach(function (row, rIdx) {
          (row || []).forEach(function (val, cIdx) {
            sheet.getCell(rIdx + 1, cIdx + 1).value = val == null ? "" : val;
          });
        });
        styleExcelDataSheet(sheet, { headerRow: 1 });
        return wb.xlsx.writeBuffer();
      }).then(function (buf) {
        var blob = new Blob([buf], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        });
        var url = URL.createObjectURL(blob);
        var a = document.createElement("a");
        a.href = url;
        a.download = fileName || "export.xlsx";
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      }).catch(function (err) {
        alert((err && err.message) || "Excel 组件未加载，请检查网络后刷新");
      });
    }

    function ymdAddDays(base, days) {
      var d = base ? new Date(base) : new Date();
      if (isNaN(d.getTime())) d = new Date();
      d.setDate(d.getDate() + days);
      return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
    }
    function ensurePlanExportRange() {
      var startEl = document.getElementById("export-plan-start");
      var endEl = document.getElementById("export-plan-end");
      if (!startEl || !endEl) return { start: "", end: "" };
      if (!startEl.value && !endEl.value) {
        var todayStr = ymdAddDays(null, 0);
        var now = new Date();
        var day = now.getDay();
        var mondayOffset = day === 0 ? -6 : 1 - day;
        var monday = ymdAddDays(todayStr, mondayOffset);
        var sunday = ymdAddDays(monday, 6);
        startEl.value = monday;
        endEl.value = sunday;
      }
      return { start: startEl.value || "", end: endEl.value || "" };
    }
    ensurePlanExportRange();

    function inPlanEndRange(planEnd, start, end) {
      var pe = String(planEnd || "").trim();
      if (!pe) return false;
      if (start && pe < start) return false;
      if (end && pe > end) return false;
      return true;
    }
    function readPlanExportRangeOrAlert() {
      var range = ensurePlanExportRange();
      if (range.start && range.end && range.start > range.end) {
        alert("计划完成起始日期不能晚于结束日期");
        return null;
      }
      return range;
    }
    function filterTasksByPlanRange(list, start, end) {
      var out = [];
      (list || []).forEach(function (p) {
        var tasks = visibleTasksOnProject(p).filter(function (t) {
          return inPlanEndRange(t.planEnd, start, end);
        });
        if (!tasks.length) return;
        out.push({ project: p, tasks: tasks });
      });
      return out;
    }

    function idsToNames(ids) {
      return (ids || []).map(userName).filter(Boolean).join("、");
    }
    function buildSystemExportRows(list) {
      var rows = [[
        "所属项目", "系统名称", "系统简称", "系统管理部门", "管理部门对接人",
        "系统功能描述", "系统上线日期", "项目经理", "运维人员", "系统状态",
        "系统供应商", "运维单位"
      ]];
      var seen = {};
      (list || []).forEach(function (p) {
        var name = String(p.systemName || "").trim();
        if (!name) return;
        var key = name + "||" + (p.name || "") + "||" + (p.id || "");
        if (seen[key]) return;
        seen[key] = true;
        var hit = (PMLOG.Store.findSystem && PMLOG.Store.findSystem(name)) || {};
        rows.push([
          p.name || "",
          name,
          p.systemShort || hit.short || "",
          p.sysDept || p.reqDept || hit.sysDept || "",
          p.deptContact || p.reqContact || hit.deptContact || "",
          p.sysFuncDesc || p.funcDesc || hit.sysFuncDesc || "",
          p.sysGoLive || hit.sysGoLive || "",
          p.projectManager || hit.projectManager || "",
          p.opsOwner || hit.opsOwner || "",
          p.sysStatus || hit.sysStatus || "",
          p.vendor || hit.vendor || "",
          p.opsOrgName || hit.opsOrgName || ""
        ]);
      });
      var systems = (PMLOG.Store.listSystems && PMLOG.Store.listSystems()) || [];
      systems.forEach(function (s) {
        if (!s || !s.name) return;
        var linked = (list || []).some(function (p) {
          return String(p.systemName || "").trim() === String(s.name).trim();
        });
        if (linked) return;
        rows.push([
          "",
          s.name || "",
          s.short || "",
          s.sysDept || "",
          s.deptContact || "",
          s.sysFuncDesc || "",
          s.sysGoLive || "",
          s.projectManager || "",
          s.opsOwner || "",
          s.sysStatus || "",
          s.vendor || "",
          s.opsOrgName || ""
        ]);
      });
      return rows;
    }
    function buildProjectExportRows(list) {
      var rows = [[
        "项目类别", "项目名称", "项目牵头人", "项目协同人",
        "项目计划开始时间", "项目计划完成时间", "项目实际开始时间", "项目实际完成时间",
        "是否年度", "项目描述", "项目风险"
      ]];
      (list || []).forEach(function (p) {
        rows.push([
          p.category || "",
          p.name || "",
          idsToNames(p.leadIds),
          idsToNames(p.collabIds),
          p.planStart || p.start || "",
          p.planEnd || p.end || "",
          p.actualStart || "",
          p.actualEnd || "",
          p.isAnnual || "",
          p.projectDesc || "",
          p.projectRisk || ""
        ]);
      });
      return rows;
    }
    function buildTaskExportRows(list, start, end) {
      var rows = [[
        "项目类别", "项目名称", "系统简称", "任务性质", "任务类型",
        "任务事项/功能", "任务完成/计划描述", "任务交付物", "是否年度",
        "任务牵头人", "任务协同人",
        "任务计划开始时间", "任务计划完成时间", "任务实际开始时间", "任务实际完成时间",
        "系统管理部门", "管理部门对接人"
      ]];
      function pushTask(p, t) {
        var leads = (t.leadIds && t.leadIds.length) ? t.leadIds : (p.leadIds || []);
        var collabs = (t.collabIds && t.collabIds.length) ? t.collabIds : (p.collabIds || []);
        rows.push([
          p.category || "",
          p.name || "",
          p.systemShort || "",
          natureLabel(inferTaskNature(t)),
          kindLabel(t.kind === "done" ? "done" : "plan"),
          t.matter || "",
          t.progressDesc || "",
          t.deliverable || "",
          t.isAnnual || "",
          idsToNames(leads),
          idsToNames(collabs),
          t.planStart || t.startDate || "",
          t.planEnd || "",
          t.actualStart || "",
          t.actualEnd || "",
          p.sysDept || p.reqDept || "",
          p.deptContact || p.reqContact || ""
        ]);
      }
      var useFilter = !!(start || end);
      if (!useFilter) {
        (list || []).forEach(function (p) {
          visibleTasksOnProject(p).forEach(function (t) { pushTask(p, t); });
        });
        return rows;
      }
      filterTasksByPlanRange(list, start, end).forEach(function (item) {
        item.tasks.forEach(function (t) { pushTask(item.project, t); });
      });
      return rows;
    }
    var btnExportSystems = document.getElementById("btn-export-systems");
    if (btnExportSystems) btnExportSystems.onclick = function () {
      var rows = buildSystemExportRows(exportList());
      if (rows.length === 1) rows.push(["暂无系统数据", "", "", "", "", "", "", "", "", "", "", ""]);
      downloadSheet(rows, "全量系统明细", "PM全量系统明细.xlsx");
    };
    var btnExportProjects = document.getElementById("btn-export-projects");
    if (btnExportProjects) btnExportProjects.onclick = function () {
      // 计划完成日期筛选仅作用于导出任务；项目始终导出全量
      var rows = buildProjectExportRows(exportList());
      if (rows.length === 1) rows.push(["暂无项目数据", "", "", "", "", "", "", "", "", "", ""]);
      downloadSheet(rows, "全量项目明细", "PM全量项目明细.xlsx");
    };
    var btnExportTasks = document.getElementById("btn-export-tasks");
    if (btnExportTasks) btnExportTasks.onclick = function () {
      var range = readPlanExportRangeOrAlert();
      if (!range) return;
      var rows = buildTaskExportRows(exportList(), range.start, range.end);
      if (rows.length === 1) {
        rows.push(["所选计划完成时间范围内暂无任务", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", ""]);
      }
      var fileName = String(range.start || "") + "-" + String(range.end || "") + "PM任务明细.xlsx";
      downloadSheet(rows, "任务明细", fileName);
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
        var msg = err && err.message ? String(err.message) : String(err);
        body.innerHTML = "<tr><td colspan=\"8\" class=\"empty-cell\">加载失败：" + escapeHtml(msg) + "</td></tr>";
        if (/登录已失效|未登录|会话已失效|重新登录/i.test(msg)) {
          // 会话已废：立刻退回登录页，避免顶栏仍显示已登录
          try { await PMLOG.Auth.clearSession(); } catch (e) { /* ignore */ }
          location.hash = "";
          location.reload();
          return;
        }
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
            if (!(await confirmDialog(next ? "确认启用？" : "确认停用？"))) return;
            await PMLOG.AdminApi.setActive(id, next);
            await renderUserAdmin();
            return;
          }
          if (btn.getAttribute("data-user-del")) {
            if (!(await confirmDialog("确认删除用户？"))) return;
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
          if (!ip || !(await confirmDialog("确认解除 IP " + ip + " 的登录封锁？"))) return;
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
