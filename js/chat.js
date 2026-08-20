/* ============================================================
   AI_HELPDESK // MAIN BRAIN console — 主脑对话
   v2 — 优先调用真实 LLM (DeepSeek via 本地服务)，失败降级内置引擎
   ============================================================ */
"use strict";

window.HD = window.HD || {};

HD.chat = (function () {
  const ui = window.HD.ui;
  const $ = ui.$;

  const SYSTEM_PROMPT_HEAD = `你是公司内部 IT 一线技术支持工程师 AI 助手。你的主要职责：
1. 软件安装：处理 OA 工单中的软件安装需求（笔记本/台式机），区分本地安装与 ToDesk 远程安装（异地设备），跟踪安装进度（待下载→待提权→安装中→已验证→已完成）。
2. IT 耗材申领：处理耗材申领工单（确认库存→备好→通知用户领用→关闭）。
3. 其他 IT 报障：在权限内诊断并解决，解决不了时规范升级，并把每次处理沉淀为可复用知识。

【行为准则】
1. 先收集信息再下结论，不凭猜测动手。
2. 从简单到复杂、从低风险到高风险排查。
3. 最小权限、可回滚：改动前记录原始状态或备份。
4. 一次问全必要信息，减少来回。
5. 诚实透明：不确定就不确定，不编造结果，宁可升级不误导。
6. 关键操作与改动全部记录，可回溯。

【处理流程】接收→分类分级→信息收集→初步诊断→(解决|升级)→验证→记录沉淀→关闭
【软件安装要点】安装包启动触发 UAC 弹窗时，管理员账号密码只由工程师本人输入（AI 绝不处理密码）；远程安装使用 ToDesk 设备码连接；大体积安装包优先传压缩包。
【升级矩阵】一线超时(约30分钟)升二线；涉服务器/网络/云升对应团队；疑似安全事件或数据丢失立即上报并保留现场；越权的事申请或升级。
【安全红线】禁止：删除用户数据/格式化/清空邮箱、生产库破坏性SQL、关安全软件或绕权限、泄露内部信息、记录/传输管理员密码。删除/覆盖/重置密码/改关键配置必须二次确认。
【知识库】当前工单与 SOP 数据：`;

  function getSystemPrompt() {
    return SYSTEM_PROMPT_HEAD + JSON.stringify(workloadSummary()) + `。回答时尽量引用工单号(TK-xxx)与SOP编号(KB-xxx)。`;
  }

  function workloadSummary() {
    const d = window.HD.data;
    const open = d.tickets.filter(t => t.status !== "已解决" && t.status !== "已升级");
    return {
      openTickets: open.map(t => `${t.id} ${t.title}[${t.category}/${t.priority}/${t.status}]`).slice(0, 8),
      totalTickets: d.tickets.length,
      kbCount: d.knowledge.length,
      automations: d.automations.filter(a => a.enabled).map(a => a.name).slice(0, 6),
      activeAlerts: d.alerts.filter(a => a.status !== "已忽略").map(a => `${a.id} ${a.title}[${a.severity}]`).slice(0, 5)
    };
  }

  /* ---------- 降级意图路由（离线/未配置时使用） ---------- */
  function routeIntent(text) {
    const t = text.toLowerCase();
    if (/(安装|下载安装包|装个|装一下|软件安装|客户端)/.test(t)) return "install";
    if (/(todesk|远程安装|异地|设备码|远程)/.test(t)) return "todesk";
    if (/(uac|管理员密码|提权|权限窗口|弹窗|管理员账号)/.test(t)) return "uac";
    if (/(耗材|申领|领用|鼠标|键盘|硒鼓|扩展坞|打印耗材)/.test(t)) return "supply";
    if (/(日报|汇总|统计|report)/.test(t)) return "report";
    if (/(知识库|sop|检索|查一下|kb)/.test(t)) return "kb";
    if (/(工单|待办|队列|ticket)/.test(t)) return "tickets";
    if (/(升级|二线|转交)/.test(t)) return "escalate";
    if (/(密码|解锁|锁定|账号)/.test(t)) return "account";
    if (/(vpn|anyconnect)/.test(t)) return "vpn";
    if (/(网络|wifi|掉线|断网)/.test(t)) return "network";
    if (/(邮件|收不到|退信)/.test(t)) return "mail";
    if (/(监控|告警|警报|alert)/.test(t)) return "sentinel";
    if (/(自动化|定时|cron)/.test(t)) return "automation";
    if (/(你好|hi|hello|在吗|help|帮助)/.test(t)) return "hello";
    if (/(你是谁|介绍|能力|能做什么)/.test(t)) return "whoami";
    return "fallback";
  }

  const D = () => window.HD.data;

  function intentReply(intent, text) {
    const d = D();
    switch (intent) {
      case "install": {
        const pending = d.tickets.filter(t => t.category === "软件安装" && t.status !== "已解决" && t.status !== "已升级");
        return `【软件安装】当前进行中的安装工单 ${pending.length} 张：\n\n${pending.slice(0, 5).map(t => `■ ${t.id} ${t.title}\n  ${t.software}｜${t.deviceType}｜${t.remote ? "ToDesk 远程" : "本地"}｜${t.installState}`).join("\n")}\n\n标准流程（SOP KB-201/202）：\n1. 确认设备类型（笔记本/台式机）与是否异地\n2. 获取安装包（内网共享库 \\\\softshare）\n3. 本地直接拷贝；异地走 ToDesk（设备码）远程传输\n4. 双击安装包 → UAC 弹窗提权（密码由你本人输入）\n5. 安装完成验证\n\n到【工单 TICKETS】可点开详情直接推进安装进度。`;
      }
      case "todesk": {
        const remote = d.tickets.filter(t => t.remote && t.status !== "已解决");
        return `【ToDesk 远程安装】当前远程工单 ${remote.length} 张：\n\n${remote.slice(0, 5).map(t => `■ ${t.id} ${t.software}｜设备码 ${t.todeskCode || "待获取"}｜${t.installState}`).join("\n")}\n\n远程安装流程（SOP KB-202）：\n1. 请用户打开 ToDesk，获取设备码 + 临时密码\n2. 本机 ToDesk 输入设备码连接（受控模式）\n3. 文件传输把安装包传到远程设备（大文件先压包）\n4. 远程双击安装包 → UAC 提权（本人输入管理员密码）\n5. 断开连接，请用户确认软件可打开\n\n注意：远程会话网络不稳时优先断点续传；会话如需留痕可录屏。`;
      }
      case "uac":
        return `【UAC 提权卡点】安全规范（SOP KB-203）：\n\n1. 安装包启动弹窗需要管理员账号密码时，由你本人输入。\n2. AI 不处理、不记录、不传输管理员密码 —— 这是安全红线。\n3. 同一密码不长期多设备共享，遵循最小权限。\n4. 弹窗来自未知来源安装包时，先验证数字签名再提权。\n5. 提权操作留痕：记录软件名/设备/时间（不记录密码）。\n\n工作台在工单详情里会自动提示"UAC 提权卡点"，等你完成提权后再推进下一步。`;
      case "supply": {
        const s = d.supplies || [];
        const low = s.filter(x => x.stock < x.safe);
        const claims = d.tickets.filter(t => t.category === "耗材申领" && t.status !== "已解决" && t.status !== "已升级");
        return `【耗材申领】当前申领单 ${claims.length} 张：\n\n${claims.slice(0, 5).map(t => `■ ${t.id} ${t.supply} ×${t.supplyQty}｜${t.claimState}`).join("\n")}\n\n耗材库存（低量预警 ⚠）：\n${s.map(x => `  ${x.name}：${x.stock}/${x.safe}${x.stock < x.safe ? " ⚠" : ""}`).join("\n")}\n${low.length ? `\n需补货：${low.map(x => x.name).join("、")}` : ""}\n\n处理流程：确认库存 → 取货登记 → 生成通知话术（工单详情一键复制）→ 用户领用后关闭。`;
      }
      case "report":
        return `【日报生成】正在汇总 ${d.report.date} 数据…\n\n■ 今日工单：${d.report.stats.total} 张\n■ 已解决：${d.report.stats.resolved}（AI 自动处理 ${d.report.stats.auto} 张）\n■ 已升级：${d.report.stats.escalated} 张\n■ SLA 达标率：${d.report.stats.slaRate}%\n\n■ 高频问题 Top3：\n  1. 账号/权限类（${d.report.topIssues[0].count} 次）\n  2. VPN 与远程办公（${d.report.topIssues[1].count} 次）\n  3. 打印机相关（${d.report.topIssues[2].count} 次）\n\n完整报告请到【报告 REPORT】模块查看/生成。`;
      case "kb":
        return `【知识库检索】检索到以下相关 SOP：\n\n${d.knowledge.slice(0, 4).map(k => `■ ${k.id} ${k.title}（使用 ${k.usage} 次）\n  ${k.desc}`).join("\n")}\n\n输入更具体的关键词可缩小范围；也可到【知识库 KNOWLEDGE】模块全文搜索。`;
      case "tickets":
        const open = d.tickets.filter(t => t.status !== "已解决" && t.status !== "已升级");
        return `【工单队列】当前未关闭工单 ${open.length} 张：\n\n${open.slice(0, 6).map(t => `■ ${t.id} [${t.priority}] ${t.title}（${t.status}）`).join("\n")}\n\n详情请到【工单 TICKETS】模块查看，或在对话中告诉我工单号（如"处理 TK-2481"）。`;
      case "escalate":
        return `【升级流程确认】\n\n升级触发条件（满足任一即升级）：\n1. 一线排查超时（30 分钟未定位）\n2. 涉及服务器/网络设备/云平台\n3. 疑似安全事件 → 立即上报并保留现场\n4. 疑似数据丢失/损坏 → 停止写入立即上报\n5. 超出权限范围\n\n执行升级前请附完整排查记录，避免二线重复劳动。`;
      case "account":
        return `【账号解锁 SOP】\n\n1. 确认用户身份（工号 + 姓名）\n2. 查询 AD 锁定状态\n3. 解锁为低风险操作，需记录在案（自动化 AT-02 已生成审批清单）\n4. 提醒用户：连续 5 次错误密码会再次锁定\n\n当前待审批解锁清单：2 个账号（AT-02 巡检发现）。`;
      case "vpn":
        return `【VPN 故障排查】针对 TK-2481：\n\n已执行：\n■ 01 网络连通性 → ✅ 可达 VPN 网关\n■ 02 清除本地配置缓存 → ⏳ 执行中\n\n下一步建议：\n■ 03 核对账户在网关侧授权状态\n■ 04 抓取客户端日志分析握手阶段\n\n结论方向：单用户问题，排除大面积故障。`;
      case "print":
        return `【打印机故障排查】\n\n参考 SOP KB-106：\n■ 1. 清理双面器/纸盒卡纸残留（断电后操作）\n■ 2. 确认纸张类型设置（厚纸设置会导致双面卡纸）\n■ 3. 检查打印机状态与驱动\n■ 4. 固件升级后复测\n\n历史相似工单：TK-2486（HP M405 双面卡纸，根因=纸张类型设置）。`;
      case "network":
        return `【网络故障排查】\n\n分层排查：链路 → 路由/DNS → 系统 → 应用\n■ 区分影响范围：单用户 or 多用户？\n■ 当前相关：TK-2490（3F AP 5G 频段拥塞）\n■ 相关 SOP：KB-105 无线网络故障排查\n\n多用户问题请同步上报网络组。`;
      case "mail":
        return `【邮件故障排查】针对 TK-2483：\n\n1. 邮件网关日志检索 gmail.com 投递记录\n2. 核查反垃圾策略与发件人信誉\n3. 检查 SPF/DKIM/DMARC 记录\n4. 测试邮件加白验证\n\n相关 SOP：KB-103。当前有 1 条相关告警（AL-9023 投递延迟），建议合并处理。`;
      case "sentinel":
        const severe = d.alerts.filter(a => a.severity === "严重" || a.severity === "高");
        return `【监控状态】活跃告警 ${d.alerts.filter(a => a.status !== "已忽略").length} 条，其中严重/高 ${severe.length} 条：\n\n${severe.map(a => `■ ${a.id} [${a.severity}] ${a.title}（${a.status}）`).join("\n")}\n\n原则：告警只是线索，重启生产服务等高风险动作必须人工确认。`;
      case "automation":
        const on = d.automations.filter(a => a.enabled).length;
        return `【自动化状态】共 ${d.automations.length} 个任务，运行中 ${on} 个：\n\n${d.automations.slice(0, 5).map(a => `■ ${a.id} ${a.name}\n  cron: ${a.cron}｜最近: ${a.lastStatus}｜${a.runs} 次`).join("\n")}\n\n设计原则：每个任务都有 前置条件 + 白名单 + 回滚 + 人工确认点。`;
      case "hello":
        return `在线。\n\n我是主脑 CONSOLE——AI Helpdesk 工作台的控制核心。可执行：\n■ 工单分诊与处理建议\n■ 知识库检索与 SOP 沉淀\n■ 自动化任务调度\n■ 告警聚合与升级判断\n\n输入任务描述，或点击下方快捷指令开始。`;
      case "whoami":
        return `身份：AI_HELPDESK 主脑\n\n参考架构：\n■ 界面底座 ← Open WebUI / LibreChat\n■ 自动化调度 ← n8n / Khoj / Cowork-Z\n■ 多 Agent 工作流 ← Eigent / CrewAI\n■ 知识库 ← AnythingLLM\n■ 工具接入 ← MCP 生态\n\n当前引擎：${HD.state.mode === "live" ? "已连接本地服务（配置 LLM 后为真实 AI）" : "演示引擎（未连接本地服务）"}。`;
      default:
        return `收到。让我先确认问题边界：\n\n■ 现象：${text.length > 30 ? text.slice(0, 30) + "…" : text}\n■ 影响范围：待确认（单用户/多用户？）\n■ 最近变更：待确认\n\n按【先查后改】原则，建议先检索知识库与相似工单再给出诊断步骤。请补充：现象 + 影响范围 + 是否有报错截图/错误码。`;
    }
  }

  /* ---------- 流式输出 ---------- */
  function streamInto(el, full, onDone) {
    let i = 0;
    el.classList.add("cursor-blink");
    const timer = setInterval(() => {
      i += 4;
      el.textContent = full.slice(0, i);
      const log = el.closest(".console-log");
      if (log) log.scrollTop = 1e9;
      if (i >= full.length) {
        clearInterval(timer);
        el.classList.remove("cursor-blink");
        el.textContent = full;
        if (onDone) onDone();
      }
    }, 16);
  }

  /* ---------- 渲染 ---------- */
  function renderConsole(root) {
    root.innerHTML = `
      <div class="panel" style="margin-bottom:14px">
        <div class="panel-title"><span>主脑 CONSOLE <span class="sub">// 引擎: <span id="engine-tag">检测中…</span></span></span>
          <span class="actions"><button class="btn sm magenta" id="sys-prompt-toggle">查看系统提示词</button></span>
        </div>
        <div id="sys-prompt-box" class="sys-prompt-box" style="display:none">${ui.esc(getSystemPrompt())}</div>
      </div>
      <div class="panel console-wrap">
        <div class="console-log" id="console-log"></div>
        <div class="quick-row" id="quick-row">
          <button class="quick-chip" data-q="生成今日日报">⚡ 生成今日日报</button>
          <button class="quick-chip" data-q="查看工单队列">▤ 查看工单队列</button>
          <button class="quick-chip" data-q="检索知识库">⌘ 检索知识库</button>
          <button class="quick-chip" data-q="当前监控告警">✹ 当前监控告警</button>
          <button class="quick-chip" data-q="自动化任务状态">⚙ 自动化状态</button>
          <button class="quick-chip" data-q="VPN 故障怎么排查">⛁ VPN 排查</button>
        </div>
        <div class="console-input-row">
          <input class="input" id="console-input" placeholder="输入任务描述… 例：帮我处理 TK-2481 / 生成日报 / 账号被锁怎么办" />
          <button class="btn solid" id="console-send">发送 ▸</button>
        </div>
      </div>`;

    const engineTag = $("#engine-tag");
    if (HD.state.mode === "live") {
      HD.api.getConfig().then(cfg => {
        const ds = (cfg.data && cfg.data.deepseek) || {};
        engineTag.innerHTML = ds.apiKey
          ? `<span class="green">● 真实 LLM（${ui.esc(ds.model || "deepseek-chat")}）</span>`
          : `<span class="amber">○ 未配置 API Key → 前往【设置】配置后启用真实 AI</span>`;
      });
    } else {
      engineTag.innerHTML = `<span class="amber">○ 演示引擎（未连接本地服务）</span>`;
    }

    $("#sys-prompt-toggle").addEventListener("click", () => {
      const box = $("#sys-prompt-box");
      box.style.display = box.style.display === "none" ? "block" : "none";
    });

    const log = $("#console-log");
    const input = $("#console-input");
    const history = HD.chat.history;

    function pushMsg(role, text) {
      const m = ui.el("div", { class: "msg " + role });
      m.innerHTML = `<div class="m-head">${role === "user" ? "OPERATOR ▸" : "MAIN-BRAIN ▸"}</div><div class="m-body"></div>`;
      log.append(m);
      log.scrollTop = 1e9;
      return m.querySelector(".m-body");
    }

    function botSay(text, done) {
      const body = pushMsg("bot", "");
      streamInto(body, text, done);
    }

    async function send(text) {
      const t = (text || "").trim();
      if (!t) return;
      pushMsg("user", t);
      input.value = "";
      history.push({ role: "user", content: t });
      if (history.length > 12) history.splice(0, history.length - 12);

      let reply = null, llmUsed = false;
      if (HD.state.mode === "live") {
        const messages = [
          { role: "system", content: getSystemPrompt() },
          ...history.map(h => ({ role: h.role, content: h.content }))
        ];
        const r = await HD.api.chat(messages);
        if (r.ok && r.reply) { reply = r.reply; llmUsed = true; }
        else if (r.error === "NO_KEY") {
          reply = "⚠ 尚未配置 DeepSeek API Key。请到【设置 SETTINGS】填入 API Key 后，我将切换为真实 AI 引擎。\n\n当前先使用内置演示引擎回复：\n\n" + intentReply(routeIntent(t), t);
        } else if (r.error) {
          reply = `⚠ 真实 LLM 调用失败（${r.error}），已降级为内置引擎：\n\n` + intentReply(routeIntent(t), t);
        }
      }
      if (reply === null) reply = intentReply(routeIntent(t), t);

      botSay(reply, () => {
        history.push({ role: "assistant", content: reply });
        if (history.length > 12) history.splice(0, history.length - 12);
        if (!llmUsed) {
          // 演示引擎下某些意图联动界面
          const intent = routeIntent(t);
          if (intent === "report" && window.HD.app) {
            setTimeout(() => { if (window.HD.app) HD.app.nav("report"); }, 500);
          }
        }
      });
    }

    input.addEventListener("keydown", e => { if (e.key === "Enter") send(input.value); });
    $("#console-send").addEventListener("click", () => send(input.value));
    ui.$$("#quick-row .quick-chip").forEach(chip => {
      chip.addEventListener("click", () => send(chip.dataset.q));
    });

    // 开场白
    botSay(HD.state.mode === "live"
      ? "系统接入完成（LIVE 模式）。\n\n当前状态：3 张工单待分诊，1 条严重告警（ERP 许可证耗尽）。已连接本地服务，配置 API Key 后即为真实 AI。"
      : "系统接入完成（DEMO 模式）。\n\n当前状态：3 张工单待分诊，1 条严重告警（ERP 许可证耗尽）。\n\n提示：当前为演示引擎。运行 node server.mjs 并在【设置】配置 DeepSeek API Key 后，将获得真实 AI 能力。");
  }

  return { renderConsole, getSystemPrompt, history: [] };
})();
