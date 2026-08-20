/* ============================================================
   AI_HELPDESK // API client — 连接本地 server
   · 连接本地服务时: 数据持久化 / 真 LLM / 真报告
   · file:// 直接打开时: 自动降级为内存演示模式
   ============================================================ */
"use strict";

window.HD = window.HD || {};

HD.api = (function () {
  let online = false;

  async function j(method, path, body) {
    const opt = { method, headers: {} };
    if (body !== undefined) { opt.headers["Content-Type"] = "application/json"; opt.body = JSON.stringify(body); }
    const res = await fetch(path, opt);
    if (!res.ok) throw new Error("HTTP " + res.status);
    return res.json();
  }

  /** 启动时检测本地服务并加载数据; 返回 { data | null, online } */
  async function bootstrap(seed) {
    try {
      const r = await j("GET", "/api/state");
      online = true;
      if (r.ok && r.data) return { data: r.data, online: true };
      // 首次运行: 用内置 seed 初始化并持久化
      await j("POST", "/api/state", seed);
      return { data: seed, online: true };
    } catch {
      online = false;
      return { data: null, online: false };
    }
  }

  function isOnline() { return online; }

  async function saveState(data) {
    if (!online) return false;
    try { await j("POST", "/api/state", data); return true; }
    catch { return false; }
  }

  async function getConfig() {
    if (!online) return { data: {} };
    try { const r = await j("GET", "/api/config"); return r; } catch { return { data: {} }; }
  }

  async function setConfig(cfg) {
    if (!online) return { ok: false, error: "OFFLINE" };
    return j("POST", "/api/config", cfg);
  }

  async function testConfig() {
    if (!online) return { ok: false, error: "OFFLINE" };
    return j("POST", "/api/config/test", {});
  }

  /** 调真 LLM; 失败时返回 { error } 由调用方决定降级 */
  async function chat(messages) {
    if (!online) return { error: "OFFLINE" };
    try { return await j("POST", "/api/chat", { messages }); }
    catch (e) { return { error: "NET", detail: String(e.message || e) }; }
  }

  async function genReport() {
    if (!online) return { ok: false, error: "OFFLINE" };
    return j("POST", "/api/report/generate", {});
  }

  async function latestReport() {
    if (!online) return { ok: false, empty: true };
    try { return await j("GET", "/api/reports/latest"); }
    catch { return { ok: false, empty: true }; }
  }

  return { bootstrap, isOnline, saveState, getConfig, setConfig, testConfig, chat, genReport, latestReport };
})();
