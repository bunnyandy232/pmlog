# 待一并执行的 SQL

可选：项目 JSON 表 `spa_bundles`（当前生产已用 Storage 桶 `pmlog-spa` 兜底，可不跑）：

`supabase/migrations/RUN_005_spa_bundles.sql`

---

请在 [Supabase SQL Editor](https://supabase.com/dashboard/project/kiuhfbaqvgpojgxakvpl/sql/new) **一次粘贴运行**：

`supabase/migrations/RUN_002_AND_003.sql`

（内容 = `002_admin_role.sql` + `003_login_name.sql`；剪贴板若已复制可直接 Ctrl+V）

作用：
1. `role` 增加 `admin`，`admin001` 升为管理员  
2. 新增 `login_name`（登录用拼音首字母），回填现有人员  
3. `pmlog_resolve_login`：登录名 → 库内 `username`

成功提示一般为：`Success. No rows returned`

示例登录名：王蕊 `wr`、李志远 `lzy`、朱英柏 `zyb`；特殊管理员仍为 `admin001`。  
库内账号（如 `leader_wangrui`）不变，也可继续登录。
