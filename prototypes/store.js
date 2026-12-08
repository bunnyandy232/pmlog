/* PMLog data access — work_items v2 */
window.PMLOG = window.PMLOG || {};

(function (PMLOG) {
  var CATEGORIES = [
    "财富管理",
    "自营/资管",
    "投行/研究所",
    "合规/风控",
    "中后台",
    "IT基础设施"
  ];
  PMLOG.CATEGORIES = CATEGORIES;

  function mapItem(row, assignees) {
    var leads = [];
    var collabs = [];
    (assignees || []).forEach(function (a) {
      if (a.assignee_role === "lead") leads.push(a.user_id);
      else if (a.assignee_role === "collab") collabs.push(a.user_id);
    });
    var seqLabel = row.item_type === "task"
      ? String(row.seq_major) + "." + String(row.seq_minor)
      : String(row.seq_major);
    return {
      id: row.id,
      itemType: row.item_type,
      parentId: row.parent_id || null,
      seqMajor: row.seq_major,
      seqMinor: row.seq_minor || 0,
      seqLabel: seqLabel,
      category: row.category || "",
      name: row.name || "",
      matter: row.matter || "",
      progressDesc: row.progress_desc || "",
      deliverable: row.deliverable || "",
      targetDesc: row.target_desc || "",
      assignedAt: row.assigned_at || "",
      start: row.start_date || "",
      end: row.end_date || "",
      status: row.status || "active",
      leadIds: leads,
      collabIds: collabs,
      createdBy: row.created_by || null
    };
  }

  function assigneeRows(itemId, leadIds, collabIds) {
    var rows = [];
    (leadIds || []).forEach(function (uid) {
      rows.push({ item_id: itemId, user_id: uid, assignee_role: "lead" });
    });
    (collabIds || []).forEach(function (uid) {
      if ((leadIds || []).indexOf(uid) >= 0) return;
      rows.push({ item_id: itemId, user_id: uid, assignee_role: "collab" });
    });
    return rows;
  }

  PMLOG.Store = {
    items: [],

    reload: async function () {
      var sb = PMLOG.getSupabase();
      var [iRes, aRes] = await Promise.all([
        sb.from("work_items").select("*").order("seq_major", { ascending: true }).order("seq_minor", { ascending: true }),
        sb.from("work_item_assignees").select("*")
      ]);
      if (iRes.error) throw iRes.error;
      if (aRes.error) throw aRes.error;
      var byItem = {};
      (aRes.data || []).forEach(function (a) {
        if (!byItem[a.item_id]) byItem[a.item_id] = [];
        byItem[a.item_id].push(a);
      });
      this.items = (iRes.data || []).map(function (row) {
        return mapItem(row, byItem[row.id] || []);
      });
      return this;
    },

    projects: function () {
      return this.items.filter(function (i) { return i.itemType === "project"; });
    },

    tasks: function () {
      return this.items.filter(function (i) { return i.itemType === "task"; });
    },

    itemById: function (id) {
      return this.items.find(function (i) { return i.id === id; }) || null;
    },

    treeRows: function (list) {
      var items = (list || this.items).slice();
      var projects = items.filter(function (i) { return i.itemType === "project"; })
        .sort(function (a, b) { return a.seqMajor - b.seqMajor; });
      var tasks = items.filter(function (i) { return i.itemType === "task"; });
      var rows = [];
      projects.forEach(function (p) {
        rows.push(p);
        tasks.filter(function (t) { return t.parentId === p.id; })
          .sort(function (a, b) { return a.seqMinor - b.seqMinor; })
          .forEach(function (t) { rows.push(t); });
      });
      var orphan = tasks.filter(function (t) {
        return !projects.some(function (p) { return p.id === t.parentId; });
      });
      orphan.forEach(function (t) { rows.push(t); });
      return rows;
    },

    upsertProject: async function (payload, existingId) {
      var sb = PMLOG.getSupabase();
      var session = PMLOG.Auth.getSession();
      var row = {
        item_type: "project",
        parent_id: null,
        seq_minor: 0,
        category: payload.category,
        name: payload.name,
        matter: payload.matter || "",
        progress_desc: payload.progressDesc || "",
        deliverable: payload.deliverable || "",
        target_desc: payload.targetDesc || "",
        assigned_at: payload.assignedAt || null,
        start_date: payload.start || null,
        end_date: payload.end || null,
        status: payload.status || "active"
      };
      var id = existingId;
      if (existingId) {
        var upd = await sb.from("work_items").update(row).eq("id", existingId).select("*").single();
        if (upd.error) throw upd.error;
        id = upd.data.id;
        await sb.from("work_item_assignees").delete().eq("item_id", id);
      } else {
        var seqRes = await sb.rpc("pmlog_next_project_seq");
        if (seqRes.error) throw seqRes.error;
        row.seq_major = seqRes.data;
        row.created_by = session && session.userId;
        var ins = await sb.from("work_items").insert(row).select("*").single();
        if (ins.error) throw ins.error;
        id = ins.data.id;
      }
      var members = assigneeRows(id, payload.leadIds, payload.collabIds);
      if (members.length) {
        var mIns = await sb.from("work_item_assignees").insert(members);
        if (mIns.error) throw mIns.error;
      }
      return id;
    },

    upsertTask: async function (payload, existingId) {
      var sb = PMLOG.getSupabase();
      var session = PMLOG.Auth.getSession();
      if (!payload.parentId) throw new Error("项目任务必须绑定上级系统项目");
      var parent = this.itemById(payload.parentId);
      var seqMajor = parent ? parent.seqMajor : null;
      if (!seqMajor) {
        var pRes = await sb.from("work_items").select("seq_major").eq("id", payload.parentId).single();
        if (pRes.error) throw pRes.error;
        seqMajor = pRes.data.seq_major;
      }
      var row = {
        item_type: "task",
        parent_id: payload.parentId,
        seq_major: seqMajor,
        category: payload.category,
        name: payload.name,
        matter: payload.matter || "",
        progress_desc: payload.progressDesc || "",
        deliverable: payload.deliverable || "",
        target_desc: payload.targetDesc || "",
        assigned_at: payload.assignedAt || null,
        start_date: payload.start || null,
        end_date: payload.end || null,
        status: payload.status || "active"
      };
      var id = existingId;
      if (existingId) {
        var upd = await sb.from("work_items").update(row).eq("id", existingId).select("*").single();
        if (upd.error) throw upd.error;
        id = upd.data.id;
        await sb.from("work_item_assignees").delete().eq("item_id", id);
      } else {
        var seqRes = await sb.rpc("pmlog_next_task_seq", { p_parent: payload.parentId });
        if (seqRes.error) throw seqRes.error;
        row.seq_minor = seqRes.data;
        row.created_by = session && session.userId;
        var ins = await sb.from("work_items").insert(row).select("*").single();
        if (ins.error) throw ins.error;
        id = ins.data.id;
      }
      var members = assigneeRows(id, payload.leadIds, payload.collabIds);
      if (members.length) {
        var mIns = await sb.from("work_item_assignees").insert(members);
        if (mIns.error) throw mIns.error;
      }
      return id;
    },

    updateAssigneeFields: async function (id, payload) {
      var sb = PMLOG.getSupabase();
      var res = await sb.from("work_items").update({
        matter: payload.matter || "",
        progress_desc: payload.progressDesc || "",
        deliverable: payload.deliverable || "",
        target_desc: payload.targetDesc || "",
        end_date: payload.end || null
      }).eq("id", id).select("*").single();
      if (res.error) throw res.error;
      return mapItem(res.data, []);
    },

    deleteItem: async function (id) {
      var sb = PMLOG.getSupabase();
      var res = await sb.from("work_items").delete().eq("id", id);
      if (res.error) throw res.error;
    }
  };
})(window.PMLOG);
