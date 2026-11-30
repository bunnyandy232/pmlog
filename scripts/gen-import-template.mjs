/**
 * Generate PMLog project import template with Excel dropdowns.
 * Usage: node scripts/gen-import-template.mjs
 */
import ExcelJS from "exceljs";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const CATEGORIES = [
  "财富管理",
  "自营/资管",
  "投行/研究所",
  "合规/风控",
  "中后台",
  "IT基础设施"
];

const SYSTEM_NATURES = ["监管刚性", "业务赋能", "业务连续性"];
const YES_NO = ["是", "否"];

/** 与系统花名册一致（不含管理员） */
const PEOPLE = [
  "王蕊",
  "李忆程", "李志远", "朱英柏", "张佳红", "王博", "隋林桐", "栾秋爽",
  "德格吉日夫", "林梦成", "张相军", "毕亚青", "韩梅", "李博", "李红涛",
  "刘赛男", "李晓莹", "马珍", "许博文", "许丹", "徐桂生", "许华", "张爱娟", "张晴雯"
];

/** 需求提出部门（公司通讯录口径） */
const REQ_DEPTS = [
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

const REQUIRED = new Set(["项目类别", "项目名称", "牵头责任人", "功能描述", "需求提出部门"]);

const HEADERS = [
  "项目类别",
  "项目名称",
  "创建人",
  "项目创建时间",
  "牵头责任人",
  "协同责任人",
  "功能描述",
  "需求提出部门",
  "需求部门对接人",
  "计划开始时间",
  "计划完成时间",
  "实际开发时间",
  "厂商",
  "预计成本（万元）",
  "分摊成本（万元）",
  "建设总投入（万元）",
  "年运维费用（万元）",
  "是否有年度合同",
  "系统性质"
];

const DATA_ROWS = 80;

function listFormula(sheetName, count) {
  return `=${sheetName}!$A$1:$A$${count}`;
}

async function buildWorkbook() {
  const wb = new ExcelJS.Workbook();
  wb.creator = "PMLog";
  wb.created = new Date();

  const guide = wb.addWorksheet("填写说明", { properties: { tabColor: { argb: "FF0B6E71" } } });
  guide.getColumn(1).width = 96;
  const guideLines = [
    "PMLog 项目导入模板使用说明",
    "",
    "1. 请在「导入数据」工作表中按表头填写；不要改表头文字。",
    "2. 不需要「序号」列（每人导入自己的项目，序号无意义；系统导出时会自动生成全量序号）。",
    "3. 必填项（表头带*）：项目类别、项目名称、牵头责任人、功能描述、需求提出部门。",
    "4. 下拉字段：",
    "   - 项目类别、是否有年度合同、系统性质：请从下拉选择。",
    "   - 创建人、牵头责任人：从「人员名单」下拉选择（单选）。",
    "   - 协同责任人：可下拉选一人；多人请用中文顿号「、」分隔，姓名须与人员名单一致，如：李志远、毕亚青；不得与牵头责任人重复，否则整批无法导入。",
    "   - 需求提出部门：可下拉选一个部门；多部门请用中文顿号「、」分隔，名称须与「部门名单」一致。",
    "5. 日期建议格式：YYYY-MM-DD，如 2026-11-30。",
    "6. 填写完成后：首页 → 导入项目 → 选择本文件（.xlsx）。"
  ];
  guideLines.forEach((t, i) => {
    const cell = guide.getCell(i + 1, 1);
    cell.value = t;
    cell.font = i === 0
      ? { bold: true, size: 14, color: { argb: "FF0B6E71" } }
      : { size: 11 };
    cell.alignment = { wrapText: true, vertical: "top" };
  });

  const peopleSheet = wb.addWorksheet("人员名单", { state: "visible" });
  peopleSheet.getColumn(1).width = 16;
  PEOPLE.forEach((name, i) => {
    peopleSheet.getCell(i + 1, 1).value = name;
  });

  const deptSheet = wb.addWorksheet("部门名单", { state: "visible" });
  deptSheet.getColumn(1).width = 28;
  REQ_DEPTS.forEach((name, i) => {
    deptSheet.getCell(i + 1, 1).value = name;
  });

  const catSheet = wb.addWorksheet("选项_项目类别", { state: "hidden" });
  CATEGORIES.forEach((v, i) => { catSheet.getCell(i + 1, 1).value = v; });
  const ynSheet = wb.addWorksheet("选项_是否合同", { state: "hidden" });
  YES_NO.forEach((v, i) => { ynSheet.getCell(i + 1, 1).value = v; });
  const natureSheet = wb.addWorksheet("选项_系统性质", { state: "hidden" });
  SYSTEM_NATURES.forEach((v, i) => { natureSheet.getCell(i + 1, 1).value = v; });

  const sheet = wb.addWorksheet("导入数据", { properties: { tabColor: { argb: "FF1E3A5F" } } });
  HEADERS.forEach((h, i) => {
    const cell = sheet.getCell(1, i + 1);
    const required = REQUIRED.has(h);
    cell.value = required ? h + "*" : h;
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: required ? "FFB45309" : "FF0B6E71" }
    };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    sheet.getColumn(i + 1).width = Math.min(20, Math.max(12, h.length + 4));
  });
  sheet.getColumn(2).width = 22;
  sheet.getColumn(7).width = 28;
  sheet.getColumn(8).width = 26;
  sheet.getRow(1).height = 28;

  const peopleFormula = listFormula("人员名单", PEOPLE.length);
  const deptFormula = listFormula("部门名单", REQ_DEPTS.length);
  const catFormula = listFormula("选项_项目类别", CATEGORIES.length);
  const ynFormula = listFormula("选项_是否合同", YES_NO.length);
  const natureFormula = listFormula("选项_系统性质", SYSTEM_NATURES.length);

  const colIndex = {};
  HEADERS.forEach((h, i) => { colIndex[h] = i + 1; });

  function applyList(col, formula, rows, opts = {}) {
    const strict = opts.strict !== false;
    for (let r = 2; r <= rows + 1; r++) {
      const dv = {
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

  applyList(colIndex["项目类别"], catFormula, DATA_ROWS);
  applyList(colIndex["创建人"], peopleFormula, DATA_ROWS);
  applyList(colIndex["牵头责任人"], peopleFormula, DATA_ROWS);
  applyList(colIndex["协同责任人"], peopleFormula, DATA_ROWS, {
    strict: false,
    promptTitle: "协同责任人",
    prompt: "可下拉选一人；多人请用中文顿号「、」分隔，姓名须与人员名单一致。"
  });
  applyList(colIndex["需求提出部门"], deptFormula, DATA_ROWS, {
    strict: false,
    promptTitle: "需求提出部门",
    prompt: "可下拉选一个部门；多部门请用中文顿号「、」分隔，名称须与部门名单一致。"
  });
  applyList(colIndex["是否有年度合同"], ynFormula, DATA_ROWS);
  applyList(colIndex["系统性质"], natureFormula, DATA_ROWS);

  sheet.getCell(1, colIndex["协同责任人"]).note = {
    texts: [{ text: "可下拉选一人；多人请用中文顿号「、」分隔，姓名须与系统人员名单一致，如：李志远、毕亚青。" }]
  };
  sheet.getCell(1, colIndex["需求提出部门"]).note = {
    texts: [{ text: "可下拉选一个；多部门用中文顿号「、」分隔，须与部门名单一致。" }]
  };
  sheet.getColumn(colIndex["协同责任人"]).width = 24;

  sheet.views = [{ state: "frozen", ySplit: 1 }];
  return wb;
}

async function main() {
  const wb = await buildWorkbook();
  const outs = [
    path.join(root, "docs", "PMLog项目导入模板.xlsx"),
    path.join(root, "local", "PMLog项目导入模板.xlsx"),
    path.join(root, "PMLog项目导入模板.xlsx")
  ];
  for (const out of outs) {
    fs.mkdirSync(path.dirname(out), { recursive: true });
    await wb.xlsx.writeFile(out);
    console.log("Wrote", out);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
