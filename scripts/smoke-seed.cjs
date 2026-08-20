// AI_HELPDESK 维护脚本 — 种子数据完整性冒烟测试
// 用法：node scripts/smoke-seed.cjs
"use strict";
const path = require("node:path");
global.window = global;
global.HD = {};
require(path.join(__dirname, "..", "js", "data.js"));

const d = window.HD.data;
let pass = true;
function check(name, cond, extra) {
  console.log((cond ? "PASS" : "FAIL"), name, extra || "");
  if (!cond) pass = false;
}

check("tickets 非空", d.tickets.length >= 1, `(${d.tickets.length})`);
check("ticket id 唯一", new Set(d.tickets.map(t => t.id)).size === d.tickets.length);
check("工单均有 triage", d.tickets.every(t => t.triage && t.triage.summary));

const inst = d.tickets.filter(t => t.category === "软件安装");
check("软件安装工单字段完整", inst.every(t => t.software && t.installState && "deviceType" in t && "remote" in t), `(${inst.length}张)`);
check("安装状态机合法", inst.every(t => ["待下载", "待提权", "安装中", "已验证", "已完成"].includes(t.installState)));

const claim = d.tickets.filter(t => t.category === "耗材申领");
check("耗材申领工单字段完整", claim.every(t => t.supply && t.supplyQty && t.claimState), `(${claim.length}张)`);
check("申领状态机合法", claim.every(t => ["待确认", "已备好", "已通知", "已领用"].includes(t.claimState)));

check("knowledge 非空", d.knowledge.length >= 1, `(${d.knowledge.length})`);
check("automations 非空", d.automations.length >= 1, `(${d.automations.length})`);
check("supplies 台账非空", (d.supplies || []).length >= 1, `(${(d.supplies || []).length})`);
check("executionLog 有界", d.executionLog.length <= 200);

console.log(pass ? "SEED SMOKE OK" : "SEED SMOKE FAILED");
process.exit(pass ? 0 : 1);
