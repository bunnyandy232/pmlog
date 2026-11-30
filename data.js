/* PMLog local roster & constants */
window.PMLOG = window.PMLOG || {};

(function (PMLOG) {
  PMLOG.CATEGORIES = [
    "财富管理",
    "自营/资管",
    "投行/研究所",
    "合规/风控",
    "中后台",
    "IT基础设施"
  ];

  PMLOG.LINE_ORDER = ["中心主管", "财富条线", "自营资管条线", "中后台", "风控合规"];

  /** 系统性质选项 */
  PMLOG.SYSTEM_NATURES = ["监管刚性", "业务赋能", "业务连续性"];

  /** 是否有年度合同 */
  PMLOG.YES_NO = ["是", "否"];

  /** 需求提出部门（公司通讯录口径，导入下拉；支持顿号多选） */
  PMLOG.REQ_DEPTS = [
    "财务部",
    "合规法务部",
    "风险管理部",
    "信息技术部",
    "运营管理部",
    "清算部",
    "质量控制部",
    "审计部",
    "党建工作部",
    "纪委办公室（党委巡察办）",
    "工会",
    "财富业务条线",
    "投行业务条线",
    "投资交易业务条线",
    "研究业务条线",
    "北京资产管理分公司"
  ];

  /** 员工筛选模块名单（需求固定顺序） */
  PMLOG.FILTER_ROSTER = [
    { name: "李忆程", line: "自营资管条线" },
    { name: "李志远", line: "财富条线" },
    { name: "朱英柏", line: "中后台" },
    { name: "张佳红", line: "风控合规" },
    { name: "王博", line: "自营资管条线" },
    { name: "隋林桐", line: "自营资管条线" },
    { name: "栾秋爽", line: "中后台" },
    { name: "德格吉日夫", line: "自营资管条线" },
    { name: "林梦成", line: "财富条线" },
    { name: "张相军", line: "自营资管条线" },
    { name: "毕亚青", line: "财富条线" },
    { name: "韩梅", line: "财富条线" },
    { name: "李博", line: "中后台" },
    { name: "李红涛", line: "自营资管条线" },
    { name: "刘赛男", line: "财富条线" },
    { name: "李晓莹", line: "财富条线" },
    { name: "马珍", line: "财富条线" },
    { name: "王蕊", line: "中心主管" },
    { name: "许博文", line: "财富条线" },
    { name: "许丹", line: "中后台" },
    { name: "徐桂生", line: "中后台" },
    { name: "许华", line: "财富条线" },
    { name: "张爱娟", line: "风控合规" },
    { name: "张晴雯", line: "财富条线" }
  ];

  PMLOG.PEOPLE = [
    { id: "u_admin001", username: "admin001", loginName: "admin001", name: "系统管理员", line: "中心主管", role: "admin", password: "xxjs@zyzq", active: true, mustChangePassword: false },
    { id: "u_wr", username: "leader_wangrui", loginName: "wr", name: "王蕊", line: "中心主管", role: "leader", password: "Pmlog@123" },
    { id: "u_lyc", username: "employee_liyicheng", loginName: "lyc", name: "李忆程", line: "自营资管条线", role: "employee", password: "Pmlog@123" },
    { id: "u_lzy", username: "employee_lizhiyuan", loginName: "lzy", name: "李志远", line: "财富条线", role: "employee", password: "Pmlog@123" },
    { id: "u_zyb", username: "employee_zhuyingbai", loginName: "zyb", name: "朱英柏", line: "中后台", role: "employee", password: "Pmlog@123" },
    { id: "u_zjh", username: "employee_zhangjiahong", loginName: "zjh", name: "张佳红", line: "风控合规", role: "employee", password: "Pmlog@123" },
    { id: "u_wb", username: "employee_wangbo", loginName: "wb", name: "王博", line: "自营资管条线", role: "employee", password: "Pmlog@123" },
    { id: "u_slt", username: "employee_suilintong", loginName: "slt", name: "隋林桐", line: "自营资管条线", role: "employee", password: "Pmlog@123" },
    { id: "u_lqs", username: "employee_luanqiushuang", loginName: "lqs", name: "栾秋爽", line: "中后台", role: "employee", password: "Pmlog@123" },
    { id: "u_dgjrf", username: "employee_degejirifu", loginName: "dgjrf", name: "德格吉日夫", line: "自营资管条线", role: "employee", password: "Pmlog@123" },
    { id: "u_lmc", username: "employee_linmengcheng", loginName: "lmc", name: "林梦成", line: "财富条线", role: "employee", password: "Pmlog@123" },
    { id: "u_zxj", username: "employee_zhangxiangjun", loginName: "zxj", name: "张相军", line: "自营资管条线", role: "employee", password: "Pmlog@123" },
    { id: "u_byq", username: "employee_biyaqing", loginName: "byq", name: "毕亚青", line: "财富条线", role: "employee", password: "Pmlog@123" },
    { id: "u_hm", username: "employee_hanmei", loginName: "hm", name: "韩梅", line: "财富条线", role: "employee", password: "Pmlog@123" },
    { id: "u_lb", username: "employee_libo", loginName: "lb", name: "李博", line: "中后台", role: "employee", password: "Pmlog@123" },
    { id: "u_lht", username: "employee_lihongtao", loginName: "lht", name: "李红涛", line: "自营资管条线", role: "employee", password: "Pmlog@123" },
    { id: "u_lsn", username: "employee_liusainan", loginName: "lsn", name: "刘赛男", line: "财富条线", role: "employee", password: "Pmlog@123" },
    { id: "u_lxy", username: "employee_lixiaoying", loginName: "lxy", name: "李晓莹", line: "财富条线", role: "employee", password: "Pmlog@123" },
    { id: "u_mz", username: "employee_mazhen", loginName: "mz", name: "马珍", line: "财富条线", role: "employee", password: "Pmlog@123" },
    { id: "u_xbw", username: "employee_xubowen", loginName: "xbw", name: "许博文", line: "财富条线", role: "employee", password: "Pmlog@123" },
    { id: "u_xd", username: "employee_xudan", loginName: "xd", name: "许丹", line: "中后台", role: "employee", password: "Pmlog@123" },
    { id: "u_xgs", username: "employee_xuguisheng", loginName: "xgs", name: "徐桂生", line: "中后台", role: "employee", password: "Pmlog@123" },
    { id: "u_xh", username: "employee_xuhua", loginName: "xh", name: "许华", line: "财富条线", role: "employee", password: "Pmlog@123" },
    { id: "u_zaj", username: "employee_zhangaijuan", loginName: "zaj", name: "张爱娟", line: "风控合规", role: "employee", password: "Pmlog@123" },
    { id: "u_zqw", username: "employee_zhangqingwen", loginName: "zqw", name: "张晴雯", line: "财富条线", role: "employee", password: "Pmlog@123" }
  ];

  PMLOG.USERS = PMLOG.PEOPLE.slice();

  PMLOG.userById = function (id) {
    return (PMLOG.USERS || []).find(function (u) { return u.id === id; }) || null;
  };

  PMLOG.userByName = function (name) {
    return (PMLOG.USERS || []).find(function (u) { return u.name === name; }) || null;
  };
})(window.PMLOG);
