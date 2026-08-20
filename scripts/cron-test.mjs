// AI_HELPDESK 维护脚本 — cron 匹配逻辑单测
// 用法：node scripts/cron-test.mjs
"use strict";

function matchField(f, v) {
  if (f === "*") return true;
  for (const p of f.split(",")) {
    if (p === "*") return true;
    if (p.startsWith("*/")) { const n = parseInt(p.slice(2)); if (n && v % n === 0) return true; continue; }
    if (p.includes("-")) { const [a, b] = p.split("-").map(Number); if (v >= a && v <= b) return true; continue; }
    if (parseInt(p) === v) return true;
  }
  return false;
}
function cronMatches(e, d) {
  const p = String(e || "").trim().split(/\s+/);
  if (p.length !== 5) return false;
  return matchField(p[0], d.getMinutes()) && matchField(p[1], d.getHours()) &&
    matchField(p[2], d.getDate()) && matchField(p[3], d.getMonth() + 1) && matchField(p[4], d.getDay());
}

const d9 = new Date(2026, 7, 20, 9, 30, 0);
const d935 = new Date(2026, 7, 20, 9, 35, 0);
const tests = [
  ["0 18 * * *", d9, false],
  ["*/30 * * * *", d9, true],
  ["*/5 * * * *", d9, true],
  ["30 9 * * *", d9, true],
  ["* * * * *", d9, true],
  ["15 9 * * *", d9, false],
  ["*/15 * * * *", d935, false],
  ["0 18 * * *", d935, false]
];
let ok = true;
for (const [e, dt, exp] of tests) {
  const got = cronMatches(e, dt);
  const pass = got === exp;
  ok = ok && pass;
  console.log((pass ? "PASS" : "FAIL"), e, "->", got, "expected", exp);
}
console.log(ok ? "CRON TESTS OK" : "CRON TESTS FAILED");
process.exit(ok ? 0 : 1);
