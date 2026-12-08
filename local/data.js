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

  PMLOG.LINE_ORDER = ["中心主管", "财富条线", "自营资管条线", "中后台", "风控合规", "数据管理中心", "软件开发中心", "运维保障中心"];

  /** 系统性质选项（兼容旧数据） */
  PMLOG.SYSTEM_NATURES = ["监管刚性", "业务赋能", "业务连续性", "已下线"];
  PMLOG.SYS_IMPORTANCE = ["核心", "重要", "一般"];
  PMLOG.BUILD_MODES = ["自研", "采购"];
  PMLOG.SYS_STATUSES = ["试运行", "运行中", "已线下", "正式运行", "正在运行"];
  PMLOG.ENTERPRISE_NATURES = ["民营企业", "国有企业"];

  /** 是否有年度合同 */
  PMLOG.YES_NO = ["是", "否"];

  /** 系统管理部门（原需求提出部门通讯录口径；支持顿号多选） */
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
  PMLOG.SYS_DEPTS = PMLOG.REQ_DEPTS;

  /** 系统供应商（可搜索下拉；与历史项目中的厂商合并展示） */
  PMLOG.VENDORS = [
    "自研",
    "恒生电子",
    "同花顺",
    "衡泰",
    "用友",
    "通达信",
    "新意",
    "顶点",
    "金纳",
    "皓兴",
    "非凸",
    "卡方",
    "迅投",
    "聚源",
    "九桥",
    "中登",
    "上证云",
    "极光",
    "AnyChat",
    "内部"
  ];

  /** 系统名称预设（已清空；新建系统后写入本地档案） */
  PMLOG.SYSTEMS_SEED = [];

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
    { name: "张晴雯", line: "财富条线" },
    { name: "王浩宇", line: "数据管理中心" },
    { name: "李兵", line: "数据管理中心" },
    { name: "刘芬", line: "数据管理中心" },
    { name: "曹道喜", line: "数据管理中心" },
    { name: "乐磊磊", line: "软件开发中心" },
    { name: "张建武", line: "运维保障中心" },
    { name: "韦伟", line: "运维保障中心" },
    { name: "王虎", line: "运维保障中心" },
    { name: "方仲秋", line: "运维保障中心" }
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
    { id: "u_zqw", username: "employee_zhangqingwen", loginName: "zqw", name: "张晴雯", line: "财富条线", role: "employee", password: "Pmlog@123" },
    { id: "u_why", username: "employee_wanghaoyu", loginName: "why", name: "王浩宇", line: "数据管理中心", role: "employee", password: "Pmlog@123" },
    { id: "u_lb2", username: "employee_libing", loginName: "lb2", name: "李兵", line: "数据管理中心", role: "employee", password: "Pmlog@123" },
    { id: "u_lf", username: "employee_liufen", loginName: "lf", name: "刘芬", line: "数据管理中心", role: "employee", password: "Pmlog@123" },
    { id: "u_cdx", username: "employee_caodaoxi", loginName: "cdx", name: "曹道喜", line: "数据管理中心", role: "employee", password: "Pmlog@123" },
    { id: "u_lll", username: "employee_leileilei", loginName: "lll", name: "乐磊磊", line: "软件开发中心", role: "employee", password: "Pmlog@123" },
    { id: "u_zjw", username: "employee_zhangjianwu", loginName: "zjw", name: "张建武", line: "运维保障中心", role: "employee", password: "Pmlog@123" },
    { id: "u_ww", username: "employee_weiwei", loginName: "ww", name: "韦伟", line: "运维保障中心", role: "employee", password: "Pmlog@123" },
    { id: "u_wh", username: "employee_wanghu", loginName: "wh", name: "王虎", line: "运维保障中心", role: "employee", password: "Pmlog@123" },
    { id: "u_fzq", username: "employee_fangzhongqiu", loginName: "fzq", name: "方仲秋", line: "运维保障中心", role: "employee", password: "Pmlog@123" },
  ];

  PMLOG.USERS = PMLOG.PEOPLE.slice();

  PMLOG.userById = function (id) {
    return (PMLOG.USERS || []).find(function (u) { return u.id === id; }) || null;
  };

  PMLOG.userByName = function (name) {
    return (PMLOG.USERS || []).find(function (u) { return u.name === name; }) || null;
  };
})(window.PMLOG);
