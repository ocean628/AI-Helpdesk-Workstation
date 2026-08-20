/* ============================================================
   AI_HELPDESK // application core: router + views + interactions
   v2 — 接入本地服务: 数据持久化 / 真 LLM / 真报告
   ============================================================ */
"use strict";

window.HD = window.HD || {};

HD.state = {
  ticket: { q: "", status: "全部", priority: "全部", category: "全部" },
  kb: { q: "", category: "全部" },
  wfRunning: false,
  mode: "demo"           // "live" = 已连接本地服务 / "demo" = 演示模式
};

HD.app = (function () {
  const ui = window.HD.ui;
  const D = () => window.HD.data;
  const $ = ui.$, $$ = ui.$$;

  /* ================= 数据持久化 ================= */
  let saveTimer = null;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      const ok = await HD.api.saveState(D());
      if (!ok && HD.state.mode === "live") {
        ui.toast("数据保存失败：与本地服务连接中断", "err");
      }
    }, 350);
  }
  /** 操作审计：关键操作写入 executionLog（level=audit） */
  function audit(action, target) {
    const d = D();
    const n = new Date();
    const stamp = `${n.getFullYear()}-${ui.pad(n.getMonth() + 1)}-${ui.pad(n.getDate())} ${ui.now()}`;
    d.executionLog.unshift({ t: stamp, task: "AUDIT", level: "audit", msg: `${action}：${target}` });
    if (d.executionLog.length > 200) d.executionLog.length = 200;
    save();
  }
  /** CSV 单元格：防公式注入（= + - @ 前缀加 ' 转义） */
  function csvCell(v) {
    const s = String(v == null ? "" : v);
    return /^[=+\-@]/.test(s) ? "'" + s : s;
  }
  function mergeState(s) {
    for (const k of Object.keys(s)) D()[k] = s[k];
  }
  /** 轮询: 同步调度器产生的执行日志与任务状态 */
  async function pollServer() {
    try {
      const r = await fetch("/api/state");
      const j = await r.json();
      if (j.ok && j.data) {
        D().executionLog = j.data.executionLog || D().executionLog;
        D().automations = j.data.automations || D().automations;
        refreshBadges();
        if (location.hash.replace("#", "") === "automation") renderAutomation($("#view-automation"));
      }
    } catch { /* 离线忽略 */ }
  }

  /* ================= ROUTER ================= */
  const views = ["overview", "tickets", "console", "knowledge", "automation", "sentinel", "workforce", "mcp", "report", "settings"];

  function nav(name) {
    if (!views.includes(name)) name = "overview";
    views.forEach(v => $("#view-" + v).classList.toggle("active", v === name));
    $$("#sidebar .nav-item").forEach(a => a.classList.toggle("active", a.dataset.view === name));
    const renderer = {
      overview: renderOverview, tickets: renderTickets, console: window.HD.chat.renderConsole,
      knowledge: renderKnowledge, automation: renderAutomation, sentinel: renderSentinel,
      workforce: renderWorkforce, mcp: renderMCP, report: renderReport, settings: renderSettings
    }[name];
    if (renderer) renderer($("#view-" + name));
    window.location.hash = name;
  }

  function initRouter() {
    window.addEventListener("hashchange", () => nav(location.hash.replace("#", "") || "overview"));
  }

  /* ================= HUD ================= */
  function tickClock() { $("#hud-clock").textContent = ui.now(); }

  function refreshBadges() {
    const d = D();
    const pending = d.tickets.filter(t => t.status !== "已解决" && t.status !== "已升级").length;
    const alerts = d.alerts.filter(a => a.status !== "已忽略").length;
    const online = d.tools.filter(t => t.status === "在线").length;
    const nb = $("#nav-ticket-badge");
    nb.textContent = pending;
    nb.classList.toggle("zero", pending === 0);
    const ab = $("#nav-alert-badge");
    ab.textContent = alerts;
    ab.classList.toggle("zero", alerts === 0);
    $("#hud-alerts").textContent = alerts;
    $("#hud-mcp").textContent = online + "/" + d.tools.length;
    const ls = $("#side-link-status");
    if (d.tools.some(t => t.status === "降级")) ls.innerHTML = `<span class="degraded">⚠ ${d.tools.filter(t => t.status === "降级").length} LINK DEGRADED</span>`;
    else if (online === d.tools.length) ls.innerHTML = `<span>◉ ALL LINKS NOMINAL</span>`;
    else ls.innerHTML = `<span class="off">✕ ${d.tools.length - online} LINK OFFLINE</span>`;
    // mode chip
    const modeChip = $("#hud-mode");
    if (modeChip) {
      modeChip.className = "hud-chip";
      modeChip.innerHTML = HD.state.mode === "live"
        ? '<span class="led led-green"></span>MODE:LIVE'
        : '<span class="led led-amber"></span>MODE:DEMO';
    }
  }

  /* ================= OVERVIEW ================= */
  function renderOverview(root) {
    const d = D();
    const pending = d.tickets.filter(t => t.status !== "已解决" && t.status !== "已升级");
    const solved = d.tickets.filter(t => t.status === "已解决");
    const aiSolved = d.tickets.filter(t => t.aiSolved);
    const alerts = d.alerts.filter(a => a.status !== "已忽略");
    const onAuto = d.automations.filter(a => a.enabled).length;

    root.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi"><div class="k-label">待处理工单</div><div class="k-value cyan">${pending.length}</div><div class="k-delta up">▲ 今日新增 ${d.tickets.filter(t => t.createdAt.startsWith("2026-08-20")).length}</div></div>
        <div class="kpi"><div class="k-label">AI 自动解决</div><div class="k-value magenta">${aiSolved.length}</div><div class="k-delta up">自动率 ${Math.round(aiSolved.length / Math.max(solved.length, 1) * 100)}%</div></div>
        <div class="kpi"><div class="k-label">SLA 达标率</div><div class="k-value green">${d.report.stats.slaRate}%</div><div class="k-delta up">▲ 3.2% 环比</div></div>
        <div class="kpi"><div class="k-label">运行中自动化</div><div class="k-value amber">${onAuto}/${d.automations.length}</div><div class="k-delta">今日执行 ${d.executionLog.filter(l => l.t.startsWith("2026-08-20")).length} 次</div></div>
        <div class="kpi"><div class="k-label">活跃告警</div><div class="k-value ${alerts.some(a => a.severity === "严重") ? "red" : "amber"}">${alerts.length}</div><div class="k-delta">严重 ${alerts.filter(a => a.severity === "严重").length} 条</div></div>
      </div>
      <div class="grid-2">
        <div class="panel">
          <div class="panel-title"><span>7 日工单趋势 <span class="sub">// CREATED vs RESOLVED</span></span></div>
          <div class="chart-box" id="ov-line"></div>
        </div>
        <div class="panel">
          <div class="panel-title"><span>工单分类占比 <span class="sub">// CATEGORY MATRIX</span></span></div>
          <div class="chart-box flex" style="gap:14px;align-items:center">
            <div id="ov-donut" style="width:190px;flex-shrink:0"></div>
            <div id="ov-legend" style="flex:1"></div>
          </div>
        </div>
      </div>
      <div class="grid-2">
        <div class="panel">
          <div class="panel-title"><span>实时活动流 <span class="sub">// LIVE FEED</span></span></div>
          <div class="feed" id="ov-feed"></div>
        </div>
        <div class="panel">
          <div class="panel-title"><span>告警快照 <span class="sub">// SENTINEL TOP</span></span></div>
          <div id="ov-alerts"></div>
        </div>
      </div>`;

    $("#ov-line").innerHTML = ui.lineChart(520, 220, [
      { values: d.weekly.created, labels: d.weekly.labels },
      { values: d.weekly.resolved, labels: d.weekly.labels }
    ], { colors: ["#00f0ff", "#ff2bd6"] });

    $("#ov-donut").innerHTML = ui.donutChart(170, d.categoryShare);
    $("#ov-legend").innerHTML = d.categoryShare.map((c, i) => {
      const cols = ["#00f0ff", "#ff2bd6", "#8b5cf6", "#ffd60a", "#3dff9a", "#ff3b5c"];
      return `<div class="flex" style="justify-content:space-between;padding:4px 0;border-bottom:1px dashed rgba(29,36,80,.5)">
        <span><span style="display:inline-block;width:9px;height:9px;background:${cols[i % cols.length]};box-shadow:0 0 5px ${cols[i % cols.length]};margin-right:8px"></span>${c.name}</span>
        <span class="cyan">${c.value}%</span></div>`;
    }).join("");

    const feed = d.executionLog.slice(0, 5).map(l => {
      const cls = l.level === "err" ? "red" : l.level === "warn" ? "amber" : l.level === "ok" ? "green" : "cyan";
      return `<div class="feed-item"><span class="f-time">${l.t.slice(11)}</span><span class="f-msg"><b class="${cls}">[${l.level.toUpperCase()}]</b> ${ui.esc(l.msg)}</span></div>`;
    }).join("");
    feed += d.tickets.filter(t => t.status === "待分诊").map(t =>
      `<div class="feed-item"><span class="f-time">${t.createdAt.slice(11)}</span><span class="f-msg">AI 分诊完成：<b>${ui.esc(t.id)}</b> → ${t.triage.category}/${t.triage.priority}</span></div>`
    ).join("");
    $("#ov-feed").innerHTML = feed;

    $("#ov-alerts").innerHTML = d.alerts.slice(0, 4).map(a => {
      const sc = a.severity === "严重" ? "red" : a.severity === "高" ? "amber" : "cyan";
      return `<div class="feed-item"><span class="f-time">${a.time.slice(11)}</span><span class="f-msg"><b class="${sc}">[${a.severity}]</b> ${ui.esc(a.title)} <span class="faint">— ${a.status}</span></span></div>`;
    }).join("");
  }

  /* ================= TICKETS ================= */
  function renderTickets(root) {
    const d = D();
    const st = HD.state.ticket;
    const cats = ["全部", ...new Set(d.tickets.map(t => t.category))];
    const pris = ["全部", "紧急", "高", "中", "低"];
    const sts = ["全部", "待分诊", "处理中", "待用户确认", "已解决", "已升级"];

    let list = d.tickets.filter(t => {
      if (st.status !== "全部" && t.status !== st.status) return false;
      if (st.priority !== "全部" && t.priority !== st.priority) return false;
      if (st.category !== "全部" && t.category !== st.category) return false;
      if (st.q && !(t.id + t.title + t.description + t.triage.summary).toLowerCase().includes(st.q.toLowerCase())) return false;
      return true;
    });

    root.innerHTML = `
      <div class="panel">
        <div class="panel-title"><span>工单队列 TICKETS <span class="sub">// ${list.length} 条结果</span></span>
          <span class="actions">
            <button class="btn sm magenta" id="ticket-new">＋ 新建工单</button>
            <button class="btn sm" id="ticket-pull">⇄ 拉取新工单</button>
            <button class="btn sm" id="ticket-import">⇪ 导入 CSV</button>
            <button class="btn sm" id="ticket-export">导出 CSV</button>
          </span>
        </div>
        <div class="flex wrap mb12" style="gap:8px">
          <input class="input" id="t-q" placeholder="搜索工单号 / 标题 / 内容…" style="max-width:260px" value="${ui.esc(st.q)}" />
          <select class="input" id="t-cat" style="max-width:140px">${cats.map(c => `<option ${st.category === c ? "selected" : ""}>${c}</option>`).join("")}</select>
          <select class="input" id="t-pri" style="max-width:120px">${pris.map(p => `<option ${st.priority === p ? "selected" : ""}>${p}</option>`).join("")}</select>
          <select class="input" id="t-st" style="max-width:140px">${sts.map(s => `<option ${st.status === s ? "selected" : ""}>${s}</option>`).join("")}</select>
        </div>
        <div class="tbl-wrap">
          <table class="tbl">
            <thead><tr><th>编号</th><th>标题</th><th>分类</th><th>优先级</th><th>状态</th><th>来源</th><th>SLA 截止</th><th>AI 分诊</th></tr></thead>
            <tbody id="t-body"></tbody>
          </table>
        </div>
        ${list.length === 0 ? '<div class="empty-state">// NO TICKETS MATCHING FILTER //</div>' : ""}
      </div>`;

    $("#t-body").innerHTML = list.map(t => `
      <tr class="row-click" data-id="${t.id}">
        <td class="cyan">${t.id}</td>
        <td>${ui.esc(t.title)}</td>
        <td><span class="tag tag-purple">${t.category}</span></td>
        <td>${ui.priTag(t.priority)}</td>
        <td>${ui.stTag(t.status)}</td>
        <td class="faint">${t.source}</td>
        <td class="${t.sla && t.sla < "2026-08-20 10:05" && t.status !== "已解决" ? "red" : "faint"}">${t.sla}</td>
        <td>${t.aiSolved ? '<span class="tag tag-green">AI 解决</span>' : t.status === "待分诊" ? '<span class="tag tag-amber">待分诊</span>' : ""}</td>
      </tr>`).join("");

    $$("#t-body tr").forEach(tr => tr.addEventListener("click", () => openTicket(tr.dataset.id)));

    function bindFilter(id, key) {
      const node = $("#" + id);
      node.addEventListener(node.tagName === "INPUT" ? "input" : "change", () => {
        st[key] = node.value;
        renderTickets(root);
      });
    }
    bindFilter("t-q", "q"); bindFilter("t-cat", "category"); bindFilter("t-pri", "priority"); bindFilter("t-st", "status");

    $("#ticket-new").addEventListener("click", openTicketForm);
    $("#ticket-pull").addEventListener("click", () => {
      ui.toast("已从工单系统拉取 3 张新工单，AI 分诊完成（模拟）", "ok");
      refreshBadges();
    });
    $("#ticket-import").addEventListener("click", importCsv);
    $("#ticket-export").addEventListener("click", () => {
      const head = ["编号", "标题", "分类", "优先级", "状态", "SLA截止"].join(",");
      const rows = list.map(t => [t.id, t.title, t.category, t.priority, t.status, t.sla].map(csvCell).join(","));
      download("tickets-export.csv", [head].concat(rows).join("\n"));
      ui.toast("工单已导出 CSV（已做公式注入防护）", "ok");
    });
  }

  function nextTicketId() {
    const d = D();
    const max = d.tickets.reduce((m, t) => { const n = parseInt(t.id.replace("TK-", "")); return n > m ? n : m; }, 2480);
    return "TK-" + (max + 1);
  }

  function openTicketForm() {
    ui.openDrawer(`
      <div class="drawer-head"><h3>＋ 新建工单</h3><span class="drawer-close" id="drawer-close">✕</span></div>
      <div class="drawer-body">
        <h4>标题 *</h4><input class="input" id="nf-title" placeholder="例如：软件安装：为张三安装 Office 365 / 耗材申领：无线鼠标×1" />
        <h4>分类 *</h4>
        <select class="input" id="nf-cat">
          <option value="软件安装">软件安装（笔记本/台式机/ToDesk 远程）</option>
          <option value="耗材申领">耗材申领</option>
          <option value="其他">其他</option>
        </select>
        <div id="nf-extra"></div>
        <h4>优先级 *</h4>
        <select class="input" id="nf-pri"><option>高</option><option>紧急</option><option>中</option><option>低</option></select>
        <h4>来源</h4>
        <select class="input" id="nf-src"><option>OA系统</option><option>邮件</option><option>IM</option></select>
        <h4>问题描述/备注 *</h4><textarea class="input" id="nf-desc" rows="4" placeholder="用户、部门、设备信息、备注…"></textarea>
        <hr class="dashed" />
        <button class="btn solid" id="nf-save" style="width:100%">创建工单 ▸</button>
      </div>`);
    $("#drawer-close").addEventListener("click", ui.closeDrawer);

    const extra = $("#nf-extra");
    function renderExtra() {
      const cat = $("#nf-cat").value;
      if (cat === "软件安装") {
        extra.innerHTML = `
          <h4>软件名称 *</h4><input class="input" id="nf-software" placeholder="如：Office 365 / ERP 客户端 / VPN 客户端" />
          <h4>设备类型 *</h4>
          <select class="input" id="nf-device"><option>笔记本</option><option>台式机</option></select>
          <h4>安装方式 *</h4>
          <select class="input" id="nf-remote"><option value="false">本地安装（人在公司）</option><option value="true">ToDesk 远程安装（异地）</option></select>
          <div id="nf-todesk-wrap" style="display:none">
            <h4>ToDesk 设备码</h4><input class="input" id="nf-todesk" placeholder="如：258 741 963" />
          </div>`;
        $("#nf-remote").addEventListener("change", () => {
          $("#nf-todesk-wrap").style.display = $("#nf-remote").value === "true" ? "block" : "none";
        });
      } else if (cat === "耗材申领") {
        extra.innerHTML = `
          <h4>耗材名称 *</h4><input class="input" id="nf-supply" placeholder="如：无线鼠标 / 机械键盘 / 硒鼓 / 扩展坞" />
          <h4>数量 *</h4><input class="input" id="nf-qty" type="number" value="1" min="1" style="max-width:120px" />`;
      } else {
        extra.innerHTML = "";
      }
    }
    $("#nf-cat").addEventListener("change", renderExtra);
    renderExtra();

    $("#nf-save").addEventListener("click", () => {
      const title = $("#nf-title").value.trim();
      const desc = $("#nf-desc").value.trim();
      if (!title || !desc) { ui.toast("标题与描述为必填", "warn"); return; }
      const cat = $("#nf-cat").value, pri = $("#nf-pri").value, src = $("#nf-src").value;
      const now = new Date();
      const stamp = `${now.getFullYear()}-${ui.pad(now.getMonth() + 1)}-${ui.pad(now.getDate())} ${ui.pad(now.getHours())}:${ui.pad(now.getMinutes())}`;
      const base = {
        id: nextTicketId(), title, category: cat, priority: pri, status: "待分诊",
        source: src, createdAt: stamp, sla: stamp,
        assignee: "AUTO", aiSolved: false, lastActivity: stamp, description: desc,
        triage: { summary: "AI 分诊（接入真实模型后自动生成）：" + (cat === "软件安装" ? "确认设备与安装方式后按 SOP 执行。" : cat === "耗材申领" ? "确认库存后按申领流程处理。" : "待进一步分析。"), category: cat, priority: pri, confidence: 0.5 },
        steps: [], relatedKb: [], relatedTickets: []
      };
      if (cat === "软件安装") {
        const software = $("#nf-software").value.trim();
        if (!software) { ui.toast("请填写软件名称", "warn"); return; }
        const remote = $("#nf-remote").value === "true";
        base.software = software;
        base.deviceType = $("#nf-device").value;
        base.remote = remote;
        base.todeskCode = remote ? $("#nf-todesk").value.trim() : "";
        base.installState = "待下载";
        base.steps = remote
          ? ["获取 ToDesk 设备码并发起连接", "传输安装包到远程设备", "UAC 提权安装（本人输入管理员密码）", "验证软件可用"]
          : ["获取安装包（共享库/官网）", "拷贝到目标设备", "UAC 提权安装（本人输入管理员密码）", "验证软件可用"];
        base.relatedKb = remote ? ["KB-202", "KB-203"] : ["KB-201", "KB-203"];
      } else if (cat === "耗材申领") {
        const supply = $("#nf-supply").value.trim();
        if (!supply) { ui.toast("请填写耗材名称", "warn"); return; }
        base.supply = supply;
        base.supplyQty = Math.max(1, parseInt($("#nf-qty").value) || 1);
        base.claimState = "待确认";
        base.steps = ["确认库存", "取货登记", "通知用户领用", "领用后关闭工单"];
        base.relatedKb = ["KB-204"];
      } else {
        base.steps = ["收集信息：现象、影响范围、最近变更", "按 SOP 排查", "查知识库相似案例", "解决后请用户确认"];
      }
      D().tickets.unshift(base);
      audit("新建工单", base.id + " · " + title);
      ui.closeDrawer();
      ui.toast(`${base.id} 已创建`, "ok");
      renderTickets($("#view-tickets"));
      refreshBadges();
    });
  }

  const INSTALL_FLOW = ["待下载", "待提权", "安装中", "已验证", "已完成"];
  const CLAIM_FLOW = ["待确认", "已备好", "已通知", "已领用"];

  function flowStepperHtml(current, states) {
    const idx = states.indexOf(current);
    return `<div class="flex wrap" style="gap:6px">${states.map((s, i) => {
      const cls = i < idx ? "green" : i === idx ? "cyan" : "dim";
      return `<button class="tag tag-${cls}" data-flow="${s}" style="cursor:pointer;padding:4px 10px;font-size:11px">${i + 1}. ${s}</button>`;
    }).join("")}</div>`;
  }

  function renderTicketFlow(t) {
    if (t.category === "软件安装") {
      const remote = t.remote
        ? `<span class="tag tag-magenta">ToDesk 远程 · 设备码 ${ui.esc(t.todeskCode || "待获取")}</span>`
        : `<span class="tag tag-green">本地安装</span>`;
      return `
        <h4>安装进度跟踪 <span class="tag tag-cyan">${ui.esc(t.software || "")}</span> ${remote}</h4>
        <div id="flow-box">${flowStepperHtml(t.installState, INSTALL_FLOW)}</div>
        <div class="mt8" style="border:1px dashed rgba(255,214,10,.4);background:rgba(255,214,10,.05);padding:8px 10px">
          <span class="amber">⚠ UAC 提权卡点：</span><span class="small muted">安装包启动时会弹出管理员权限窗口，账号密码须由你本人输入（AI 不处理密码，遵守 KB-203 安全红线）。设备类型：${t.deviceType || "—"}。</span>
        </div>
        <div class="flex mt8" style="gap:8px">
          <button class="btn sm" id="flow-copy">⧉ 复制安装说明（发给用户）</button>
        </div>`;
    }
    if (t.category === "耗材申领") {
      return `
        <h4>申领进度跟踪 <span class="tag tag-purple">${ui.esc(t.supply || "")} ×${t.supplyQty || 1}</span></h4>
        <div id="flow-box">${flowStepperHtml(t.claimState, CLAIM_FLOW)}</div>
        <div class="flex mt8" style="gap:8px">
          <button class="btn sm" id="flow-copy">⧉ 生成领用通知（复制发 OA）</button>
        </div>`;
    }
    return "";
  }

  function bindTicketFlow(t) {
    const box = $("#flow-box");
    if (!box) return;
    const states = t.category === "软件安装" ? INSTALL_FLOW : CLAIM_FLOW;
    $$("[data-flow]", box).forEach(btn => btn.addEventListener("click", () => {
      if (t.category === "软件安装") t.installState = btn.dataset.flow;
      else t.claimState = btn.dataset.flow;
      t.lastActivity = ui.now();
      save();
      box.innerHTML = flowStepperHtml(t.category === "软件安装" ? t.installState : t.claimState, states);
      bindTicketFlow(t);
    }));
    const copyBtn = $("#flow-copy");
    if (copyBtn) copyBtn.addEventListener("click", () => {
      copyText(flowCopyText(t));
      ui.toast("话术已复制，可粘贴到 OA 消息发送给用户", "ok");
    });
  }

  function flowCopyText(t) {
    if (t.category === "耗材申领") {
      return `您好，您申领的【${t.supply}】x${t.supplyQty} 已准备完毕，请于工作时间到 IT 办公室领用。如需协助请回复本消息。谢谢！`;
    }
    if (t.remote) {
      return `您好，您的【${t.software}】安装已安排（远程安装）。请保持电脑开机并打开 ToDesk，安装过程中如弹出管理员权限窗口请稍候，由 IT 人员远程处理。完成后请确认软件可正常打开。`;
    }
    return `您好，您的【${t.software}】安装已安排（${t.deviceType || "本机"}）。请保持电脑开机，安装过程中系统会弹出管理员权限确认窗口，由 IT 人员处理即可。完成后请确认软件可正常打开。`;
  }

  function openTicket(id) {
    const d = D();
    const t = d.tickets.find(x => x.id === id);
    if (!t) return;
    const relKb = t.relatedKb.map(k => { const kb = d.knowledge.find(x => x.id === k); return kb ? `${kb.id} ${kb.title}` : k; }).join("；") || "无";
    const relTk = t.relatedTickets.join("，") || "无";
    ui.openDrawer(`
      <div class="drawer-head"><h3>${t.id} // TICKET RECORD</h3><span class="drawer-close" id="drawer-close">✕</span></div>
      <div class="drawer-body">
        <h4>标题</h4><div style="font-size:14px;font-weight:700">${ui.esc(t.title)}</div>
        <div class="flex wrap mt8">
          <span class="tag tag-purple">${t.category}</span>${ui.priTag(t.priority)}${ui.stTag(t.status)}
          <span class="tag tag-dim">来源 ${t.source}</span><span class="tag tag-dim">提交 ${t.createdAt}</span>
        </div>
        <h4>问题描述</h4><div class="small muted">${ui.esc(t.description)}</div>
        <h4>AI 分诊建议 <span class="tag tag-cyan">置信度 ${Math.round(t.triage.confidence * 100)}%</span></h4>
        <div class="sys-prompt-box">${ui.esc(t.triage.summary)}</div>
        <h4>处理步骤（点击勾选）</h4>
        <div id="steps-box">${t.steps.map((s, i) => `<label class="flex" style="padding:5px 0;cursor:pointer;border-bottom:1px dashed rgba(29,36,80,.5)">
          <input type="checkbox" class="step-cb" data-i="${i}" style="accent-color:#00f0ff"> <span class="small muted" style="flex:1">${ui.esc(s)}</span></label>`).join("")}</div>
        ${renderTicketFlow(t)}
        <h4>关联知识库</h4><div class="small muted">${ui.esc(relKb)}</div>
        <h4>相似工单</h4><div class="small muted">${ui.esc(relTk)}</div>
        <hr class="dashed" />
        <div class="flex wrap" style="gap:8px">
          <button class="btn green sm" id="tk-resolve">✔ 标记已解决</button>
          <button class="btn magenta sm" id="tk-escalate">▲ 升级二线</button>
          <button class="btn sm" id="tk-writeback">⇄ 回写工单系统</button>
          <button class="btn red sm" id="tk-delete">✕ 删除工单</button>
        </div>
      </div>`);
    $("#drawer-close").addEventListener("click", ui.closeDrawer);
    let done = 0;
    $$(".step-cb", $("#steps-box")).forEach(cb => cb.addEventListener("change", () => {
      done += cb.checked ? 1 : -1;
      if (done === t.steps.length) ui.toast(`${t.id} 所有步骤完成，可以标记已解决`, "ok");
    }));
    bindTicketFlow(t);
    $("#tk-resolve").addEventListener("click", () => {
      t.status = "已解决"; t.aiSolved = false; t.lastActivity = ui.now();
      audit("标记已解决", t.id); ui.closeDrawer(); ui.toast(`${t.id} 已标记为已解决`, "ok"); refreshBadges();
      renderTickets($("#view-tickets"));
    });
    $("#tk-escalate").addEventListener("click", () => {
      t.status = "已升级"; t.assignee = "MANUAL"; t.lastActivity = ui.now();
      audit("升级工单", t.id + " → 二线"); ui.closeDrawer(); ui.toast(`${t.id} 已升级二线（附排查记录）`, "warn"); refreshBadges();
      renderTickets($("#view-tickets"));
    });
    $("#tk-writeback").addEventListener("click", () => {
      ui.toast(`${t.id} 处理记录已回写工单系统（模拟）`, "ok");
    });
    $("#tk-delete").addEventListener("click", () => {
      if (!confirm(`确认删除工单 ${t.id}？此操作不可撤销。`)) return;
      d.tickets = d.tickets.filter(x => x.id !== id);
      audit("删除工单", t.id); ui.closeDrawer(); ui.toast(`${t.id} 已删除`, "warn"); refreshBadges();
      renderTickets($("#view-tickets"));
    });
  }

  function importCsv() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".csv,text/csv";
    input.addEventListener("change", () => {
      const f = input.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        const lines = String(reader.result).split(/\r?\n/).filter(l => l.trim());
        if (lines.length < 2) { ui.toast("CSV 为空或格式不正确", "warn"); return; }
        const d = D();
        let added = 0;
        for (const line of lines.slice(1)) {
          const [title, category, priority, status, source, desc] = line.split(",").map(s => (s || "").trim().replace(/^'/, ""));
          if (!title) continue;
          const stamp = "2026-08-20 " + ui.now();
          d.tickets.unshift({
            id: nextTicketId(), title, category: category || "其他", priority: priority || "中",
            status: status || "待分诊", source: source || "CSV导入", createdAt: stamp, sla: stamp,
            assignee: "AUTO", aiSolved: false, lastActivity: stamp, description: desc || title,
            triage: { summary: "从 CSV 导入（演示分诊）", category: category || "其他", priority: priority || "中", confidence: 0.5 },
            steps: ["收集信息", "按 SOP 诊断"], relatedKb: [], relatedTickets: []
          });
          added++;
        }
        save(); ui.toast(`已从 CSV 导入 ${added} 张工单`, "ok");
        renderTickets($("#view-tickets")); refreshBadges();
      };
      reader.readAsText(f, "utf-8");
    });
    input.click();
  }

  /* ================= KNOWLEDGE ================= */
  function renderKnowledge(root) {
    const d = D();
    const st = HD.state.kb;
    const cats = ["全部", ...new Set(d.knowledge.map(k => k.category))];
    let list = d.knowledge.filter(k => {
      if (st.category !== "全部" && k.category !== st.category) return false;
      if (st.q && !(k.id + k.title + k.desc + k.content + k.tags.join("")).toLowerCase().includes(st.q.toLowerCase())) return false;
      return true;
    });

    root.innerHTML = `
      <div class="panel">
        <div class="panel-title"><span>知识库 KNOWLEDGE <span class="sub">// SOP MATRIX · ${list.length} 条</span></span>
          <span class="actions"><button class="btn sm magenta" id="kb-add">+ 沉淀新 SOP</button></span>
        </div>
        <div class="flex wrap mb12" style="gap:8px">
          <input class="input" id="kb-q" placeholder="按症状 / 错误码 / 关键词检索…" style="max-width:320px" value="${ui.esc(st.q)}" />
          <select class="input" id="kb-cat" style="max-width:150px">${cats.map(c => `<option ${st.category === c ? "selected" : ""}>${c}</option>`).join("")}</select>
        </div>
        <div class="kb-grid">${list.map(k => `
          <div class="kb-card" data-id="${k.id}">
            <div class="kb-title">${k.id} · ${ui.esc(k.title)}</div>
            <div class="kb-desc">${ui.esc(k.desc)}</div>
            <div class="kb-meta"><span class="tag tag-${k.status === "已审核" ? "green" : "amber"}">${k.status}</span><span>使用 ${k.usage} 次 · ${k.updatedAt}</span></div>
          </div>`).join("")}
        </div>
        ${list.length === 0 ? '<div class="empty-state">// NO SOP MATCHING //</div>' : ""}
      </div>`;

    $("#kb-q").addEventListener("input", e => { st.q = e.target.value; renderKnowledge(root); });
    $("#kb-cat").addEventListener("change", e => { st.category = e.target.value; renderKnowledge(root); });
    $$(".kb-card").forEach(c => c.addEventListener("click", () => openKb(c.dataset.id)));
    $("#kb-add").addEventListener("click", openKbForm);
  }

  function openKbForm() {
    ui.openDrawer(`
      <div class="drawer-head"><h3>＋ 新建 SOP</h3><span class="drawer-close" id="drawer-close">✕</span></div>
      <div class="drawer-body">
        <h4>标题 *</h4><input class="input" id="kf-title" placeholder="例如：VPN 证书缓存清理 SOP" />
        <h4>分类 *</h4>
        <select class="input" id="kf-cat"><option>网络</option><option>软件</option><option>硬件</option><option>邮件</option><option>账号/权限</option><option>打印</option><option>远程办公</option></select>
        <h4>简介</h4><input class="input" id="kf-desc" placeholder="一句话说明适用场景" />
        <h4>SOP 内容 *</h4><textarea class="input" id="kf-content" rows="8" placeholder="【适用】…\n【步骤】\n1. …\n【回滚】…"></textarea>
        <hr class="dashed" />
        <button class="btn solid" id="kf-save" style="width:100%">保存 SOP（草稿）▸</button>
      </div>`);
    $("#drawer-close").addEventListener("click", ui.closeDrawer);
    $("#kf-save").addEventListener("click", () => {
      const title = $("#kf-title").value.trim(), content = $("#kf-content").value.trim();
      if (!title || !content) { ui.toast("标题与内容为必填", "warn"); return; }
      const d = D();
      const max = d.knowledge.reduce((m, k) => { const n = parseInt(k.id.replace("KB-", "")); return n > m ? n : m; }, 100);
      const now = new Date();
      const stamp = `${now.getFullYear()}-${ui.pad(now.getMonth() + 1)}-${ui.pad(now.getDate())}`;
      d.knowledge.unshift({
        id: "KB-" + (max + 1), title, category: $("#kf-cat").value,
        tags: [], desc: $("#kf-desc").value.trim() || title,
        updatedAt: stamp, usage: 0, status: "草稿", content
      });
      audit("新建 SOP", "KB-" + (max + 1) + " · " + title);
      ui.closeDrawer(); ui.toast("新 SOP 草稿已保存，待审核入库", "ok");
      renderKnowledge($("#view-knowledge"));
    });
  }

  function openKb(id) {
    const k = D().knowledge.find(x => x.id === id);
    if (!k) return;
    ui.openDrawer(`
      <div class="drawer-head"><h3>${k.id} // SOP</h3><span class="drawer-close" id="drawer-close">✕</span></div>
      <div class="drawer-body">
        <div style="font-size:14px;font-weight:700">${ui.esc(k.title)}</div>
        <div class="flex wrap mt8">${k.tags.map(t => `<span class="tag tag-cyan">${t}</span>`).join("")}
          <span class="tag tag-${k.status === "已审核" ? "green" : "amber"}">${k.status}</span><span class="tag tag-dim">更新 ${k.updatedAt}</span></div>
        <h4>SOP 内容</h4>
        <div class="kb-detail-body" id="kb-content">${ui.esc(k.content)}</div>
        <hr class="dashed" />
        <div class="flex" style="gap:8px">
          <button class="btn sm" id="kb-copy">复制</button>
          <button class="btn sm magenta" id="kb-edit">编辑</button>
          <button class="btn sm red" id="kb-del">删除</button>
        </div>
      </div>`);
    $("#drawer-close").addEventListener("click", ui.closeDrawer);
    $("#kb-copy").addEventListener("click", () => { copyText(k.content); ui.toast("SOP 已复制", "ok"); });
    $("#kb-del").addEventListener("click", () => {
      if (!confirm(`确认删除 SOP ${k.id}？`)) return;
      D().knowledge = D().knowledge.filter(x => x.id !== id);
      audit("删除 SOP", k.id); ui.closeDrawer(); ui.toast(`${k.id} 已删除`, "warn");
      renderKnowledge($("#view-knowledge"));
    });
    $("#kb-edit").addEventListener("click", () => {
      const body = $("#kb-content");
      body.innerHTML = `<textarea class="input" id="kb-edit-ta" rows="12">${ui.esc(k.content)}</textarea>`;
      const btn = $("#kb-edit");
      btn.textContent = "保存修改";
      btn.className = "btn sm green";
      btn.addEventListener("click", () => {
        k.content = $("#kb-edit-ta").value;
        k.updatedAt = `${new Date().getFullYear()}-${ui.pad(new Date().getMonth() + 1)}-${ui.pad(new Date().getDate())}`;
        audit("更新 SOP", k.id); ui.toast(`${k.id} 已更新`, "ok");
        openKb(id);
      }, { once: true });
    });
  }

  /* ================= AUTOMATION ================= */
  function renderAutomation(root) {
    const d = D();
    root.innerHTML = `
      <div class="panel">
        <div class="panel-title"><span>自动化 AUTOMATION <span class="sub">// CRON SCHEDULER · 本地服务每 60 秒检查一次</span></span>
          <span class="actions"><button class="btn sm magenta" id="auto-new">+ 新建任务</button></span>
        </div>
        <div id="auto-list"></div>
        <div class="mt8 small faint">任务由本地服务调度（server.mjs），前端开关实时生效；「RUN」为手动触发。</div>
      </div>
      <div class="panel">
        <div class="panel-title"><span>执行日志 <span class="sub">// EXECUTION TRACE · 30s 自动刷新</span></span></div>
        <div class="log-box" id="auto-log"></div>
      </div>`;

    renderAutoList();
    renderAutoLog();

    function renderAutoList() {
      $("#auto-list").innerHTML = d.automations.map(a => `
        <div class="auto-row">
          <label class="switch"><input type="checkbox" data-id="${a.id}" ${a.enabled ? "checked" : ""}><span class="track"></span></label>
          <div style="width:210px">
            <div class="a-name">${a.id} ${ui.esc(a.name)}</div>
            <div class="a-cron">cron: ${a.cron} · ${a.schedule}</div>
          </div>
          <div class="a-desc">${ui.esc(a.desc)}</div>
          <div class="a-meta">
            <div>最近执行：${a.lastRun}</div>
            <div>状态：<b class="${a.lastStatus === "成功" ? "green" : "red"}">${a.lastStatus}</b> · 累计 ${a.runs} 次</div>
          </div>
          <button class="btn sm amber" data-run="${a.id}">▶ RUN</button>
        </div>`).join("");

      $$("#auto-list input[type=checkbox]").forEach(cb => cb.addEventListener("change", () => {
        const a = d.automations.find(x => x.id === cb.dataset.id);
        a.enabled = cb.checked;
        save();
        ui.toast(`${a.id} 已${a.enabled ? "启用" : "停用"}`, a.enabled ? "ok" : "warn");
        renderAutoLog();
      }));
      $$("#auto-list [data-run]").forEach(btn => btn.addEventListener("click", () => {
        const a = d.automations.find(x => x.id === btn.dataset.run);
        a.lastRun = "2026-08-20 " + ui.now();
        a.lastStatus = "成功";
        a.runs++;
        d.executionLog.unshift({ t: a.lastRun, task: a.id, level: "ok", msg: `手动触发：${a.name} 执行成功` });
        save();
        ui.toast(`${a.id} 手动触发执行成功`, "ok");
        renderAutoList(); renderAutoLog();
      }));
    }

    function renderAutoLog() {
      $("#auto-log").innerHTML = d.executionLog.map(l =>
        `<div class="log-line"><span class="log-t">${l.t}</span><span>[${l.task}]</span><span class="log-${l.level}">${ui.esc(l.msg)}</span></div>`).join("");
    }

    $("#auto-new").addEventListener("click", () => ui.toast("新建任务向导：定义 触发条件 → 动作 → 白名单 → 回滚 → 人工确认点（下一步实现）", "warn"));
  }

  /* ================= SENTINEL ================= */
  function renderSentinel(root) {
    const d = D();
    const sevOrder = { "严重": 0, "高": 1, "中": 2, "低": 3 };
    const list = d.alerts.slice().sort((a, b) => sevOrder[a.severity] - sevOrder[b.severity]);

    root.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi"><div class="k-label">活跃告警</div><div class="k-value ${list.some(a => a.severity === "严重") ? "red" : "amber"}">${list.filter(a => a.status !== "已忽略").length}</div><div class="k-delta">${list.filter(a => a.severity === "严重").length} 条严重</div></div>
        <div class="kpi"><div class="k-label">去重合并</div><div class="k-value cyan">${list.reduce((s, a) => s + a.dedup, 0)}</div><div class="k-delta">按故障指纹聚合</div></div>
        <div class="kpi"><div class="k-label">自动建单</div><div class="k-value magenta">${list.filter(a => a.autoTicket).length}</div><div class="k-delta">已关联工单</div></div>
        <div class="kpi"><div class="k-label">巡检任务</div><div class="k-value green">2</div><div class="k-delta">每 5 分钟一轮</div></div>
      </div>
      <div class="panel">
        <div class="panel-title"><span>告警流 SENTINEL <span class="sub">// ALERT INGEST · 参照监控聚合模式</span></span>
          <span class="actions"><button class="btn sm" id="sn-scan">⟳ 立即巡检</button></span>
        </div>
        <div id="sn-list"></div>
      </div>`;

    function renderList() {
      $("#sn-list").innerHTML = list.map(a => `
        <div class="feed-item" style="padding:10px 4px">
          <span class="f-time">${a.time}</span>
          <div style="flex:1">
            <div><b class="${a.severity === "严重" ? "red" : a.severity === "高" ? "amber" : "cyan"}">[${a.severity}]</b>
              <span style="color:var(--text)">${ui.esc(a.title)}</span>
              <span class="faint"> // ${a.source}</span></div>
            <div class="faint small mt8" style="padding-left:6px">${ui.esc(a.message)}</div>
            <div class="flex wrap mt8" style="gap:6px">
              <span class="tag tag-dim">去重 ×${a.dedup}</span>
              ${a.autoTicket ? '<span class="tag tag-magenta">自动建单</span>' : ""}
              <span class="tag tag-${a.status.includes("已升级") ? "red" : a.status.includes("已关联") ? "green" : a.status.includes("已忽略") ? "dim" : "amber"}">${a.status}</span>
            </div>
          </div>
          <div class="flex" style="gap:6px;flex-direction:column;align-items:flex-end">
            <button class="btn sm green" data-al="${a.id}" data-act="ticket">关联工单</button>
            <button class="btn sm" data-al="${a.id}" data-act="ignore">忽略</button>
          </div>
        </div>`).join("");

      $$("#sn-list [data-act]").forEach(btn => btn.addEventListener("click", () => {
        const a = d.alerts.find(x => x.id === btn.dataset.al);
        if (btn.dataset.act === "ticket") { a.status = "已关联工单（手动）"; ui.toast(`${a.id} 已创建并关联工单`, "ok"); }
        else { a.status = "已忽略"; ui.toast(`${a.id} 已忽略`, "warn"); }
        save(); renderList(); refreshBadges();
      }));
    }
    renderList();

    $("#sn-scan").addEventListener("click", () => {
      ui.toast("巡检完成：未发现新告警，3 条告警已按指纹合并（模拟）", "ok");
    });
  }

  /* ================= WORKFORCE ================= */
  function renderWorkforce(root) {
    const d = D();
    root.innerHTML = `
      <div class="panel">
        <div class="panel-title"><span>多 Agent 工作流 WORKFORCE <span class="sub">// 分诊→诊断→修复→验证→报告 · 参照 Eigent/CrewAI</span></span>
          <span class="actions"><button class="btn solid sm" id="wf-run" ${HD.state.wfRunning ? "disabled" : ""}>▶ 启动管线</button></span>
        </div>
        <div class="wf-track" id="wf-track"></div>
        <div class="mt8 small faint">每个 Agent 独立模型上下文；UAC 提权等高风险动作默认停在人工确认点。正在处理：TK-2603 ToDesk 远程安装 VPN 客户端。</div>
      </div>
      <div class="panel">
        <div class="panel-title"><span>并行任务队列 <span class="sub">// PARALLEL QUEUE</span></span>
          <div class="feed">
            <div class="feed-item"><span class="f-time">09:41</span><span class="f-msg"><b class="cyan">[并行]</b> 分诊单元并行处理 3 张新工单（TK-2601 软件安装 / TK-2606 耗材申领 / TK-2603 远程安装）</span></div>
            <div class="feed-item"><span class="f-time">09:35</span><span class="f-msg"><b class="cyan">[并行]</b> 诊断单元检索知识库：命中 KB-202 ToDesk 远程安装 SOP</span></div>
            <div class="feed-item"><span class="f-time">09:30</span><span class="f-msg"><b class="green">[完成]</b> 验证单元确认 TK-2609 企业微信安装完成</span></div>
          </div>
        </div>
      </div>`;

    const stateIco = { done: "●", running: "◉", idle: "○" };
    const stateCls = { done: "green", running: "cyan", idle: "faint" };

    function renderTrack() {
      $("#wf-track").innerHTML = d.workforce.map((ag, i) => `
        <div class="wf-node ${ag.state}" data-ag="${ag.id}">
          <div class="wf-role">${ag.role} // ${ag.id}</div>
          <div class="wf-name">${ui.esc(ag.name)}</div>
          <div class="small faint">model: ${ag.model}</div>
          <div class="wf-state ${stateCls[ag.state]}">${stateIco[ag.state]} ${ag.state === "running" ? "执行中" : ag.state === "done" ? "已完成" : "待命"} · ${ui.esc(ag.task)}</div>
          ${ag.output ? `<div class="wf-output">${ui.esc(ag.output)}</div>` : ""}
        </div>
        ${i < d.workforce.length - 1 ? '<div class="wf-arrow">▸</div>' : ""}`).join("");
    }
    renderTrack();

    $("#wf-run").addEventListener("click", () => {
      if (HD.state.wfRunning) return;
      HD.state.wfRunning = true;
      $("#wf-run").disabled = true;
      const seq = [
        ["AG-01", "done", "3/3 分诊完成（软件安装×2、耗材申领×1）"],
        ["AG-02", "running", "确认安装包来源：\\\\softshare\\vpnclient…", "done", "安装包与 ToDesk 设备码已就绪"],
        ["AG-03", "running", "执行远程安装：传输安装包 + UAC 提权（等待工程师输入密码）…", "done", "安装完成，等待验证"],
        ["AG-04", "running", "请用户确认 VPN 客户端可启动并连上内网…", "done", "验证通过：TK-2603 完成"],
        ["AG-05", "running", "写入工单记录 + 沉淀安装 SOP 草稿…", "done", "记录完成，SOP 待审核"]
      ];
      let i = 0;
      function step() {
        const cur = seq[i];
        if (!cur) {
          HD.state.wfRunning = false;
          $("#wf-run").disabled = false;
          ui.toast("工作流管线执行完毕：TK-2603 远程安装完成，SOP 草稿已沉淀", "ok");
          return;
        }
        const ag = d.workforce.find(x => x.id === cur[0]);
        ag.state = cur[1];
        ag.task = cur[2];
        ag.output = cur[3] ? cur[3] : ag.output;
        renderTrack();
        i++;
        setTimeout(step, 1400);
      }
      step();
    });
  }

  /* ================= MCP LINK ================= */
  function renderMCP(root) {
    const d = D();
    const stMap = { "在线": "led-green", "降级": "led-amber", "离线": "led-off" };
    root.innerHTML = `
      <div class="panel">
        <div class="panel-title"><span>工具接入 MCP LINK <span class="sub">// 协议标准化 · 参照 MCP 生态</span></span>
          <span class="actions"><button class="btn sm" id="mcp-check">⟳ 全量健康检查</button><button class="btn sm magenta" id="mcp-add">+ 接入新工具</button></span>
        </div>
        <div id="mcp-list"></div>
        <div class="mt12 small faint">设计原则：每个内部系统（工单/RMM/监控/知识库）都实现为独立工具，主程序只做协议客户端——新增能力 = 新增一个工具，无需改动主程序。</div>
      </div>
      <div class="panel">
        <div class="panel-title"><span>协议说明 <span class="sub">// PROTOCOL SPEC</span></span>
          <div class="feed">
            <div class="feed-item"><span class="f-time">MCP</span><span class="f-msg">Model Context Protocol —— 工具/资源/提示三原语，stdio 或 Streamable HTTP 传输</span></div>
            <div class="feed-item"><span class="f-time">API</span><span class="f-msg">REST/OpenAI 兼容 —— 工单系统、邮件网关等既有系统</span></div>
            <div class="feed-item"><span class="f-time">Hook</span><span class="f-msg">Webhook 入站 —— 监控告警、工单事件主动推送</span></div>
            <div class="feed-item"><span class="f-time">安全</span><span class="f-msg">命令白名单 + 运行时授权弹窗 + 会话级审计（参照 Cowork-Z 沙箱权限模型）</span></div>
          </div>
        </div>
      </div>`;

    function renderList() {
      $("#mcp-list").innerHTML = d.tools.map(t => `
        <div class="tool-row">
          <div class="t-name">${t.name}</div>
          <span class="t-type">${t.type}</span>
          <div class="t-endpoint" title="${ui.esc(t.endpoint)}">${ui.esc(t.endpoint)}</div>
          <div class="t-check">last: ${t.lastCheck}</div>
          <div class="t-status"><span class="led ${stMap[t.status]}"></span>${t.status}</div>
          <div class="small faint" style="width:200px">${ui.esc(t.desc)}</div>
        </div>`).join("");
    }
    renderList();

    $("#mcp-check").addEventListener("click", () => {
      d.tools.forEach(t => { t.lastCheck = ui.now(); });
      save();
      ui.toast(`健康检查完成：${d.tools.filter(t => t.status === "在线").length}/${d.tools.length} 在线，rmm-remote 限流降级`, "ok");
      renderList(); refreshBadges();
    });
    $("#mcp-add").addEventListener("click", () => ui.toast("接入向导：填写 名称 / 协议(MCP·API·Webhook) / 端点 / 权限范围（下一步实现）", "warn"));
  }

  /* ================= REPORT ================= */
  async function renderReport(root) {
    const d = D();
    const r = d.report;
    const latest = await HD.api.latestReport().catch(() => ({ ok: false, empty: true }));

    root.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi"><div class="k-label">报告日期</div><div class="k-value cyan" style="font-size:19px">${r.date}</div><div class="k-delta">自动生成</div></div>
        <div class="kpi"><div class="k-label">工单总量</div><div class="k-value">${r.stats.total}</div><div class="k-delta up">已解决 ${r.stats.resolved}</div></div>
        <div class="kpi"><div class="k-label">AI 自动处理</div><div class="k-value magenta">${r.stats.auto}</div><div class="k-delta up">占比 ${Math.round(r.stats.auto / r.stats.resolved * 100)}%</div></div>
        <div class="kpi"><div class="k-label">升级数</div><div class="k-value amber">${r.stats.escalated}</div><div class="k-delta">SLA ${r.stats.slaRate}%</div></div>
      </div>
      <div class="grid-2">
        <div class="panel">
          <div class="panel-title"><span>高频问题 TopN <span class="sub">// 重复工单 → 自动化候选</span></span></div>
          <div id="rp-bars" class="chart-box"></div>
        </div>
        <div class="panel">
          <div class="panel-title"><span>自动化候选清单 <span class="sub">// 沉淀建议</span></span></div>
          ${r.automationCandidates.map((c, i) => `
            <div class="auto-row" style="margin-bottom:8px">
              <span class="tag tag-cyan">CAND-${i + 1}</span>
              <div class="a-name" style="flex:1">${ui.esc(c)}</div>
              <button class="btn sm magenta" data-cand="${i}">→ 转自动化</button>
            </div>`).join("")}
        </div>
      </div>
      <div class="panel">
        <div class="panel-title"><span>报告预览 <span class="sub">// ${latest && latest.ok ? "最近生成: " + latest.file : "尚未生成"}</span></span>
          <span class="actions">
            <button class="btn solid sm" id="rp-gen">⚡ 生成报告</button>
            <button class="btn sm" id="rp-copy">复制 Markdown</button>
            <button class="btn sm amber" id="rp-dl">下载 .md</button>
          </span>
        </div>
        <div class="log-box" style="max-height:440px;white-space:pre-wrap" id="rp-md">${latest && latest.ok ? ui.esc(latest.content) : "// 尚未生成报告。点击【生成报告】由本地服务生成（已配置 LLM 时由 DeepSeek 撰写，否则使用内置模板）//"}</div>
      </div>`;

    $("#rp-bars").innerHTML = ui.barChart(480, 220, r.topIssues.map((t, i) => ({
      label: t.name.slice(0, 4), value: t.count,
      color: ["#00f0ff", "#ff2bd6", "#8b5cf6", "#ffd60a", "#3dff9a"][i % 5]
    })));

    $$("[data-cand]").forEach(btn => btn.addEventListener("click", () => {
      ui.toast(`「${r.automationCandidates[btn.dataset.cand]}」已加入自动化向导（前置条件+白名单+回滚待定义）`, "ok");
    }));
    $("#rp-copy").addEventListener("click", () => {
      const md = $("#rp-md").textContent;
      copyText(md); ui.toast("报告已复制", "ok");
    });
    $("#rp-dl").addEventListener("click", () => {
      const md = $("#rp-md").textContent;
      download(`helpdesk-report-${r.date}.md`, md); ui.toast("报告已下载", "ok");
    });
    $("#rp-gen").addEventListener("click", async () => {
      $("#rp-gen").disabled = true;
      $("#rp-gen").textContent = "生成中…";
      if (HD.state.mode === "live") await save();
      const res = await HD.api.genReport().catch(() => null);
      if (res && res.ok) {
        $("#rp-md").textContent = res.content;
        ui.toast(`报告已生成：${res.file}`, "ok");
      } else {
        $("#rp-md").textContent = buildMarkdown();
        ui.toast("本地服务未连接或生成失败，已使用内置模板", "warn");
      }
      $("#rp-gen").disabled = false;
      $("#rp-gen").textContent = "⚡ 生成报告";
    });
  }

  function buildMarkdown() {
    const d = D();
    const r = d.report;
    return `# IT Helpdesk 日报 · ${r.date}

## 概览
- 工单总量：${r.stats.total}（已解决 ${r.stats.resolved}，AI 自动处理 ${r.stats.auto}，升级 ${r.stats.escalated}）
- SLA 达标率：${r.stats.slaRate}%

## 高频问题 Top5
${r.topIssues.map(t => `1. ${t.name} —— ${t.count} 次（${t.trend}）`).join("\n")}

## 自动化建议
${r.automationCandidates.map(c => `- [ ] ${c}`).join("\n")}

## 待跟进
${d.tickets.filter(t => t.status !== "已解决" && t.status !== "已升级").map(t => `- ${t.id} ${t.title}（${t.status}）`).join("\n")}

---
*Generated by AI_HELPDESK WORKSTATION · 数据快照 ${ui.now()}*`;
  }

  /* ================= SETTINGS ================= */
  function renderSettings(root) {
    HD.api.getConfig().then(cfg => {
      const ds = (cfg.data && cfg.data.deepseek) || {};
      const hasKey = !!ds.apiKey;
      const currentModel = ds.model || "deepseek-chat";
      const PRESET_MODELS = ["deepseek-chat", "deepseek-reasoner"];

      root.innerHTML = `
        <div class="panel">
          <div class="panel-title"><span>系统设置 SETTINGS <span class="sub">// 配置保存在 data/config.json（仅本机）</span></span></div>
          <div class="flex mb12">
            <span class="tag tag-${HD.state.mode === "live" ? "green" : "amber"}">服务模式：${HD.state.mode === "live" ? "LIVE（已连接本地服务）" : "DEMO（未连接，数据不持久化）"}</span>
            <span class="tag tag-dim">提示：请通过 <b>node server.mjs</b> 启动本地服务以获得完整功能</span>
          </div>
          <h4 style="color:var(--magenta);letter-spacing:2px;font-size:11px;margin:12px 0 8px">DEEPSEEK LLM 接入</h4>
          <div class="small muted mb12" style="border:1px dashed rgba(0,240,255,.3);padding:10px;background:rgba(0,240,255,.04)">
            ▸ 使用 <b>DeepSeek 官方 API</b>：<span class="cyan">只需填入 API Key</span>，Base URL 与模型自动使用默认值（deepseek-chat）。<br/>
            ▸ 使用 <b>第三方中转/兼容端点</b>：修改 Base URL 并从下拉选择或填写对应模型名。<br/>
            ▸ 点「测试连接」成功后，下拉会自动列出该账号<b>真实可用</b>的模型。
          </div>
          <div class="flex wrap" style="gap:8px;align-items:flex-end">
            <div style="flex:1;min-width:220px"><div class="small faint mb8">API Base URL</div><input class="input" id="st-base" value="${ui.esc(ds.baseUrl || "https://api.deepseek.com")}" /></div>
            <div style="flex:1;min-width:170px">
              <div class="small faint mb8">模型</div>
              <select class="input" id="st-model">
                ${PRESET_MODELS.map(m => `<option value="${m}" ${currentModel === m ? "selected" : ""}>${m}${m === "deepseek-chat" ? "（对话/日常，默认）" : m === "deepseek-reasoner" ? "（推理，复杂分诊/报告）" : ""}</option>`).join("")}
                ${!PRESET_MODELS.includes(currentModel) ? `<option value="${ui.esc(currentModel)}" selected>${ui.esc(currentModel)}（当前）</option>` : ""}
                <option value="__custom__">✎ 自定义模型名…</option>
              </select>
              <input class="input mt8" id="st-model-custom" placeholder="输入模型名，如 deepseek-reasoner / gpt-4o" style="display:none" />
            </div>
          </div>
          <div class="mt12" style="max-width:520px">
            <div class="small faint mb8">API Key ${hasKey ? '<span class="tag tag-green">已配置</span>' : '<span class="tag tag-amber">未配置</span>'}（留空表示保持不变）</div>
            <input class="input" id="st-key" type="password" placeholder="${hasKey ? "••••••••（已配置，输入新值可覆盖）" : "sk-…"}" autocomplete="off" />
          </div>
          <div class="flex mt12" style="gap:8px">
            <button class="btn solid sm" id="st-save">保存配置</button>
            <button class="btn sm" id="st-test">测试连接</button>
          </div>
          <div id="st-result" class="mt12 small"></div>
        </div>
        <div class="panel">
          <div class="panel-title"><span>数据与存储 <span class="sub">// DATA LAYER</span></span>
            <div class="feed">
              <div class="feed-item"><span class="f-time">STATE</span><span class="f-msg">工单/知识库/自动化状态 → <b>data/state.json</b>（前端修改自动保存）</span></div>
              <div class="feed-item"><span class="f-time">CONFIG</span><span class="f-msg">API Key 等敏感配置 → <b>data/config.json</b>（仅本机，不随前端分发）</span></div>
              <div class="feed-item"><span class="f-time">REPORTS</span><span class="f-msg">生成的日报 → <b>data/reports/*.md</b></span></div>
              <div class="feed-item"><span class="f-time">CRON</span><span class="f-msg">自动化调度 → 本地服务每 60 秒检查 cron 表达式并执行</span></div>
            </div>
          </div>
        </div>`;

      // 模型下拉 ↔ 自定义输入 联动
      const modelSelect = $("#st-model");
      const modelCustom = $("#st-model-custom");
      function syncModelUI() {
        const custom = modelSelect.value === "__custom__";
        modelCustom.style.display = custom ? "block" : "none";
        if (custom) modelCustom.focus();
      }
      modelSelect.addEventListener("change", syncModelUI);
      syncModelUI();
      // 把当前已配置但不在选项里的模型名回填到自定义框
      if (!PRESET_MODELS.includes(currentModel)) modelCustom.value = currentModel;

      function readModelValue() {
        return modelSelect.value === "__custom__"
          ? modelCustom.value.trim()
          : modelSelect.value.trim();
      }
      function fillModelOptions(extraModels) {
        // 测试连接成功后回填真实可用模型（去重、保留当前选中）
        const current = readModelValue() || currentModel;
        const merged = [...new Set([...PRESET_MODELS, ...(extraModels || []), current])];
        const keep = merged.includes(current) ? current : merged[0];
        modelSelect.innerHTML = merged.map(m => {
          const label = m === "deepseek-chat" ? "deepseek-chat（对话/日常，默认）" : m === "deepseek-reasoner" ? "deepseek-reasoner（推理，复杂分诊/报告）" : m;
          return `<option value="${ui.esc(m)}" ${m === keep ? "selected" : ""}>${ui.esc(label)}</option>`;
        }).join("") + `<option value="__custom__">✎ 自定义模型名…</option>`;
        syncModelUI();
      }

      $("#st-save").addEventListener("click", async () => {
        const cfg = {
          deepseek: {
            baseUrl: $("#st-base").value.trim() || "https://api.deepseek.com",
            model: readModelValue() || "deepseek-chat",
            apiKey: $("#st-key").value.trim() || ds.apiKey || ""
          }
        };
        const r = await HD.api.setConfig(cfg).catch(() => ({ ok: false }));
        if (r && r.ok) {
          ui.toast("配置已保存", "ok");
          $("#st-key").value = "";
          renderSettings(root);
        } else {
          ui.toast("保存失败：未连接本地服务（node server.mjs）", "err");
        }
      });
      $("#st-test").addEventListener("click", async () => {
        const box = $("#st-result");
        box.innerHTML = '<span class="amber">正在测试连接…</span>';
        // 先保存当前表单值再测试
        const cfg = {
          deepseek: {
            baseUrl: $("#st-base").value.trim() || "https://api.deepseek.com",
            model: readModelValue() || "deepseek-chat",
            apiKey: $("#st-key").value.trim() || ds.apiKey || ""
          }
        };
        await HD.api.setConfig(cfg).catch(() => {});
        const r = await HD.api.testConfig().catch(() => ({ ok: false, error: "NET" }));
        if (r.ok) {
          box.innerHTML = `<span class="green">✔ 连接成功。可用模型：${r.models.join(", ")}</span>`;
          fillModelOptions(r.models);
          ui.toast("连接成功，模型列表已刷新", "ok");
        } else {
          box.innerHTML = `<span class="red">✕ 连接失败：${ui.esc(r.error)}${r.detail ? " — " + ui.esc(r.detail) : ""}</span>`;
        }
      });
    });
  }

  /* ================= helpers ================= */
  function download(name, content) {
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => legacyCopy(text));
    } else legacyCopy(text);
  }
  function legacyCopy(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.append(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }

  /* ================= BOOT ================= */
  function initBoot() {
    setTimeout(() => $("#boot").classList.add("done"), 1700);
    setTimeout(() => $("#boot").remove(), 2300);
  }

  /* ================= INIT ================= */
  async function init() {
    ui.initDrawer();
    initRouter();
    tickClock();
    setInterval(tickClock, 1000);

    // 连接本地服务并加载/初始化数据
    const seed = JSON.parse(JSON.stringify(D())); // 深拷贝 seed
    const r = await HD.api.bootstrap(seed);
    if (r.online) {
      HD.state.mode = "live";
      if (r.data) mergeState(r.data);
    } else {
      HD.state.mode = "demo";
      // 演示模式提示条
      const banner = ui.el("div", {
        class: "flex", style: "background:rgba(255,214,10,.08);border:1px dashed rgba(255,214,10,.4);color:var(--amber);padding:8px 14px;margin-bottom:14px;font-size:11.5px;letter-spacing:1px"
      });
      banner.innerHTML = `⚠ 演示模式：未连接本地服务。请在工作台目录运行 <b>node server.mjs</b> 后刷新页面，即可获得数据持久化 + 真实 AI + 真实报告。`;
      $("#main").prepend(banner);
    }

    refreshBadges();
    setInterval(refreshBadges, 15000);
    setInterval(pollServer, 30000);
    initBoot();
    nav(location.hash.replace("#", "") || "overview");
  }

  return { init, nav, refreshBadges, save };
})();

document.addEventListener("DOMContentLoaded", HD.app.init);
