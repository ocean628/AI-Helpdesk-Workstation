/* ============================================================
   AI_HELPDESK WORKSTATION — local API server (零依赖 Node)
   · 静态文件服务
   · 数据持久化:  data/state.json
   · 配置:        data/config.json (DeepSeek API Key 等)
   · LLM 代理:    POST /api/chat  → DeepSeek (OpenAI 兼容)
   · 报告生成:    POST /api/report/generate → data/reports/*.md
   · 自动化调度:  每分钟 cron 匹配, 执行任务并写执行日志
   用法: node server.mjs [端口]   (默认 4173)
   ============================================================ */
import { createServer } from "node:http";
import { readFile, writeFile, mkdir, readdir, stat, copyFile, unlink, rename } from "node:fs/promises";
import { join, normalize, extname, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
const dataDir = join(root, "data");
const stateFile = join(dataDir, "state.json");
const configFile = join(dataDir, "config.json");
const reportsDir = join(dataDir, "reports");
const port = Number(process.argv[2] || process.env.PORT || 4173);

const MIME = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".md": "text/markdown; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg",
  ".webp": "image/webp", ".ico": "image/x-icon", ".woff2": "font/woff2"
};

/* ---------------- helpers ---------------- */
async function readJson(file, fallback = null) {
  try { return JSON.parse(await readFile(file, "utf8")); } catch { return fallback; }
}
/** 原子写入：先写临时文件再 rename，避免写一半崩溃损坏数据 */
async function writeJson(file, obj) {
  await mkdir(dirname(file), { recursive: true });
  const tmp = file + ".tmp";
  await writeFile(tmp, JSON.stringify(obj, null, 2), "utf8");
  await rename(tmp, file);
}
const BACKUP_KEEP = 30;
/** 写 state 前自动备份旧文件到 data/backups/，保留最近 BACKUP_KEEP 份 */
async function saveState(data) {
  try {
    const backupsDir = join(dataDir, "backups");
    await mkdir(backupsDir, { recursive: true });
    const old = await readFile(stateFile).catch(() => null);
    if (old) {
      const n = new Date();
      const name = `state-${n.getFullYear()}${pad(n.getMonth() + 1)}${pad(n.getDate())}-${pad(n.getHours())}${pad(n.getMinutes())}${pad(n.getSeconds())}.json`;
      await writeFile(join(backupsDir, name), old);
      const files = (await readdir(backupsDir)).filter(f => f.startsWith("state-")).sort();
      while (files.length > BACKUP_KEEP) {
        const f = files.shift();
        await unlink(join(backupsDir, f)).catch(() => {});
      }
    }
  } catch { /* 备份失败不阻塞主流程 */ }
  await writeJson(stateFile, data);
}
function readBody(req, limit = 12 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let b = "";
    req.on("data", c => { b += c; if (b.length > limit) { reject(new Error("body too large")); req.destroy(); } });
    req.on("end", () => resolve(b));
    req.on("error", reject);
  });
}
function json(res, code, obj) {
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" });
  res.end(JSON.stringify(obj));
}
const pad = n => String(n).padStart(2, "0");
function fmtDate(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/* ---------------- DeepSeek proxy ---------------- */
async function deepseekConfig() {
  const cfg = await readJson(configFile, {});
  const ds = cfg.deepseek || {};
  return { baseUrl: (ds.baseUrl || "https://api.deepseek.com").replace(/\/+$/, ""), apiKey: ds.apiKey || "", model: ds.model || "deepseek-chat" };
}
async function chatDeepseek(messages) {
  const { baseUrl, apiKey, model } = await deepseekConfig();
  if (!apiKey) return { error: "NO_KEY" };
  try {
    const res = await fetch(baseUrl + "/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + apiKey },
      body: JSON.stringify({ model, messages, temperature: 0.6, stream: false, max_tokens: 2048 })
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      if (res.status === 401) return { error: "AUTH", detail: txt.slice(0, 200) };
      return { error: "LLM_HTTP_" + res.status, detail: txt.slice(0, 300) };
    }
    const j = await res.json();
    const reply = j.choices?.[0]?.message?.content;
    return reply ? { reply } : { error: "EMPTY" };
  } catch (e) {
    return { error: "NET", detail: String(e.message || e).slice(0, 200) };
  }
}
async function testDeepseek() {
  const { baseUrl, apiKey } = await deepseekConfig();
  if (!apiKey) return { ok: false, error: "NO_KEY" };
  try {
    const res = await fetch(baseUrl + "/models", { headers: { "Authorization": "Bearer " + apiKey } });
    if (!res.ok) return { ok: false, error: "HTTP_" + res.status };
    const j = await res.json();
    return { ok: true, models: (j.data || []).map(m => m.id).slice(0, 10) };
  } catch (e) {
    return { ok: false, error: "NET", detail: String(e.message || e).slice(0, 200) };
  }
}

/* ---------------- report generation ---------------- */
function buildReportMd(state) {
  const tickets = state.tickets || [];
  const resolved = tickets.filter(t => t.status === "已解决");
  const aiSolved = tickets.filter(t => t.aiSolved);
  const escalated = tickets.filter(t => t.status === "已升级");
  const catCount = {};
  tickets.forEach(t => { catCount[t.category] = (catCount[t.category] || 0) + 1; });
  const cats = Object.entries(catCount).sort((a, b) => b[1] - a[1]);
  const top = cats.slice(0, 5).map(([n, c], i) => `${i + 1}. ${n} —— ${c} 次`).join("\n");
  const open = tickets.filter(t => t.status !== "已解决" && t.status !== "已升级");
  const date = state.report?.date || fmtDate(new Date()).slice(0, 10);
  const sla = state.report?.stats?.slaRate ?? 92;
  return `# IT Helpdesk 日报 · ${date}

## 概览
- 工单总量：${tickets.length}（已解决 ${resolved.length}，AI 自动处理 ${aiSolved.length}，升级 ${escalated.length}）
- SLA 达标率：${sla}%

## 分类分布
${top || "（暂无数据）"}

## 待跟进
${open.length ? open.map(t => `- ${t.id} ${t.title}（${t.status}）`).join("\n") : "- （无未关闭工单）"}

## 自动化建议
${(state.report?.automationCandidates || []).map(c => `- [ ] ${c}`).join("\n")}

---
*Generated by AI_HELPDESK WORKSTATION · ${fmtDate(new Date())}*`;
}
async function generateReportCore(state) {
  // LLM 优先, 失败或未配置则用模板
  const { baseUrl, apiKey, model } = await deepseekConfig();
  let md = null;
  if (apiKey) {
    const summary = {
      date: state.report?.date, total: (state.tickets || []).length,
      resolved: state.tickets.filter(t => t.status === "已解决").length,
      aiSolved: state.tickets.filter(t => t.aiSolved).length,
      escalated: state.tickets.filter(t => t.status === "已升级").length,
      slaRate: state.report?.stats?.slaRate ?? 92,
      openTickets: state.tickets.filter(t => t.status !== "已解决" && t.status !== "已升级").map(t => `${t.id} ${t.title}[${t.priority}/${t.status}]`),
      categoryShare: state.categoryShare || []
    };
    const res = await chatDeepseek([
      { role: "system", content: "你是 IT Helpdesk 日报生成器。根据数据生成简洁专业的中文 Markdown 日报，包含：概览、分类分布、待跟进事项、自动化建议。只输出 Markdown 正文，不要额外说明。" },
      { role: "user", content: "数据：" + JSON.stringify(summary, null, 1) }
    ]);
    if (res.reply) {
      md = res.reply.replace(/^```(markdown|md)?\s*/i, "").replace(/```\s*$/, "").trim();
    }
  }
  if (!md) md = buildReportMd(state);
  const now = new Date();
  const file = `helpdesk-report-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}.md`;
  await mkdir(reportsDir, { recursive: true });
  await writeFile(join(reportsDir, file), md, "utf8");
  return { content: md, file };
}
async function latestReport() {
  try {
    const files = (await readdir(reportsDir)).filter(f => f.endsWith(".md")).sort().reverse();
    if (!files.length) return null;
    return { content: await readFile(join(reportsDir, files[0]), "utf8"), file: files[0] };
  } catch { return null; }
}

/* ---------------- cron scheduler ---------------- */
function matchField(field, value) {
  if (field === "*") return true;
  for (const part of field.split(",")) {
    if (part === "*") return true;
    if (part.startsWith("*/")) { const n = parseInt(part.slice(2)); if (n && value % n === 0) return true; continue; }
    if (part.includes("-")) { const [a, b] = part.split("-").map(Number); if (value >= a && value <= b) return true; continue; }
    if (parseInt(part) === value) return true;
  }
  return false;
}
function cronMatches(expr, date) {
  const parts = String(expr || "").trim().split(/\s+/);
  if (parts.length !== 5) return false;
  return matchField(parts[0], date.getMinutes()) && matchField(parts[1], date.getHours()) &&
    matchField(parts[2], date.getDate()) && matchField(parts[3], date.getMonth() + 1) && matchField(parts[4], date.getDay());
}
async function schedulerTick() {
  try {
    const state = await readJson(stateFile, null);
    if (!state) return;
    const now = new Date();
    const minuteKey = now.toISOString().slice(0, 16);
    let changed = false;
    for (const a of (state.automations || [])) {
      if (!a.enabled || a._tick === minuteKey) continue;
      if (!cronMatches(a.cron, now)) continue;
      a._tick = minuteKey;
      a.lastRun = fmtDate(now);
      a.lastStatus = "成功";
      a.runs = (a.runs || 0) + 1;
      let msg = `${a.name} 执行成功`;
      if (a.id === "AT-01") {
        try {
          const r = await generateReportCore(state);
          msg = `日报已生成：${r.file}`;
        } catch (e) { a.lastStatus = "失败"; msg = "日报生成失败：" + (e.message || e); }
      }
      state.executionLog = state.executionLog || [];
      state.executionLog.unshift({ t: a.lastRun, task: a.id, level: a.lastStatus === "成功" ? "ok" : "err", msg });
      state.executionLog = state.executionLog.slice(0, 200);
      changed = true;
    }
    if (changed) await saveState(state);
  } catch (e) { /* scheduler errors are non-fatal */ }
}
setInterval(schedulerTick, 60 * 1000);

/* ---------------- http server ---------------- */
createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://x");
    const path = decodeURIComponent(url.pathname);

    /* ---- API routes ---- */
    if (path === "/api/state" && req.method === "GET") {
      const state = await readJson(stateFile, null);
      return json(res, 200, state ? { ok: true, data: state } : { ok: false, empty: true });
    }
    if (path === "/api/state" && req.method === "POST") {
      const data = JSON.parse(await readBody(req) || "{}");
      await saveState(data);
      return json(res, 200, { ok: true });
    }
    if (path === "/api/pulse" && req.method === "GET") {
      return json(res, 200, { ok: true, time: fmtDate(new Date()), version: "v2" });
    }
    if (path === "/api/config" && req.method === "GET") {
      return json(res, 200, { ok: true, data: await readJson(configFile, {}) });
    }
    if (path === "/api/config" && req.method === "POST") {
      const data = JSON.parse(await readBody(req) || "{}");
      await writeJson(configFile, data);
      return json(res, 200, { ok: true });
    }
    if (path === "/api/config/test" && req.method === "POST") {
      const r = await testDeepseek();
      return json(res, 200, r);
    }
    if (path === "/api/chat" && req.method === "POST") {
      const body = JSON.parse(await readBody(req) || "{}");
      const messages = Array.isArray(body.messages) ? body.messages : [];
      if (!messages.length) return json(res, 200, { ok: false, error: "NO_MSG" });
      const r = await chatDeepseek(messages);
      return json(res, 200, r.reply ? { ok: true, reply: r.reply } : { ok: false, error: r.error, detail: r.detail || "" });
    }
    if (path === "/api/report/generate" && req.method === "POST") {
      const state = await readJson(stateFile, null);
      if (!state) return json(res, 200, { ok: false, error: "NO_STATE" });
      const r = await generateReportCore(state);
      return json(res, 200, { ok: true, content: r.content, file: r.file });
    }
    if (path === "/api/reports/latest" && req.method === "GET") {
      const r = await latestReport();
      return json(res, 200, r ? { ok: true, ...r } : { ok: false, empty: true });
    }

    /* ---- static files ---- */
    let urlPath = path === "/" ? "/index.html" : path;
    let file = normalize(join(root, urlPath));
    if (!file.startsWith(root)) { res.writeHead(403); return res.end("forbidden"); }
    let info = await stat(file).catch(() => null);
    if (!info || info.isDirectory()) { res.writeHead(404); return res.end("404 not found"); }
    const body = await readFile(file);
    res.writeHead(200, { "Content-Type": MIME[extname(file).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-store" });
    res.end(body);
  } catch (e) {
    json(res, 500, { ok: false, error: String(e.message || e) });
  }
}).listen(port, () => {
  console.log(`AI_HELPDESK WORKSTATION v2 running at http://127.0.0.1:${port}`);
  console.log(`  data dir: ${dataDir}`);
});
