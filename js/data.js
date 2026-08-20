/* ============================================================
   AI_HELPDESK // mock data layer (seed)
   已按真实工作流定制：
   · 软件安装工单（笔记本/台式机 + ToDesk 远程 + UAC 提权卡点）
   · IT 耗材申领工单（确认→备好→通知→领用）
   对接真实系统时：替换为 OA 系统 API 拉取。
   ============================================================ */
"use strict";

window.HD = window.HD || {};

HD.data = {

  /* ---------- 工单（真实场景定制） ---------- */
  tickets: [
    {
      id: "TK-2601", title: "软件安装：为销售部新同事安装 Office 365", category: "软件安装", priority: "高", status: "处理中",
      source: "OA系统", createdAt: "2026-08-20 09:12", sla: "2026-08-20 15:12",
      assignee: "AUTO", aiSolved: false, lastActivity: "2026-08-20 09:41",
      description: "销售部新入职员工张明，笔记本（联想 ThinkPad）需要安装 Office 365 全家桶。人在公司，本地安装。",
      software: "Office 365", deviceType: "笔记本", remote: false, todeskCode: "",
      installState: "待提权",
      triage: {
        summary: "本地安装 Office 365（笔记本）。下载安装包 → 触发 UAC 弹窗输入管理员账号密码 → 安装 → 验证激活。",
        category: "软件安装", priority: "高", confidence: 0.93
      },
      steps: [
        "下载 Office 365 离线安装包（OfficeDeploymentTool）",
        "双击 setup.exe 触发 UAC 弹窗",
        "输入管理员账号密码完成提权（本人输入，AI 不处理密码）",
        "等待安装完成并验证激活状态"
      ],
      relatedKb: ["KB-201", "KB-203"],
      relatedTickets: []
    },
    {
      id: "TK-2602", title: "软件安装：ERP 客户端（台式机）", category: "软件安装", priority: "高", status: "待分诊",
      source: "OA系统", createdAt: "2026-08-20 08:55", sla: "2026-08-20 14:55",
      assignee: "AUTO", aiSolved: false, lastActivity: "2026-08-20 08:56",
      description: "财务部新来的李婷，台式机（戴尔 OptiPlex）需要安装 ERP 客户端，含财务模块补丁。人在公司。",
      software: "ERP 客户端", deviceType: "台式机", remote: false, todeskCode: "",
      installState: "待下载",
      triage: {
        summary: "台式机本地安装 ERP 客户端 + 财务补丁，需从内网共享盘获取安装包。",
        category: "软件安装", priority: "高", confidence: 0.9
      },
      steps: [
        "从 \\\\softshare\\erp 获取 ERP 客户端安装包与财务补丁",
        "按顺序安装主程序 → 补丁",
        "UAC 提权（本人输入管理员账号密码）",
        "登录测试并验证财务模块可用"
      ],
      relatedKb: ["KB-201", "KB-203"],
      relatedTickets: []
    },
    {
      id: "TK-2603", title: "软件安装：异地办公点 VPN 客户端（ToDesk 远程）", category: "软件安装", priority: "紧急", status: "处理中",
      source: "OA系统", createdAt: "2026-08-20 08:30", sla: "2026-08-20 11:30",
      assignee: "AUTO", aiSolved: false, lastActivity: "2026-08-20 09:05",
      description: "广州分部办公点台式机需要安装公司 VPN 客户端（无法连接内网，用户已提供 ToDesk 设备码）。用户不在本地，需远程安装。",
      software: "VPN 客户端", deviceType: "台式机", remote: true, todeskCode: "258 741 963",
      installState: "待下载",
      triage: {
        summary: "异地远程安装：通过 ToDesk（设备码 258 741 963）连接，传输安装包，UAC 提权后安装，完成后验证隧道连接。",
        category: "软件安装", priority: "紧急", confidence: 0.88
      },
      steps: [
        "通过 ToDesk 连接远程设备（设备码 258 741 963）",
        "传输 VPN 安装包到远程桌面",
        "双击安装包，UAC 弹窗输入管理员账号密码（本人输入）",
        "配置 VPN 连接并验证可访问内网"
      ],
      relatedKb: ["KB-202", "KB-203"],
      relatedTickets: []
    },
    {
      id: "TK-2604", title: "软件安装：打印机驱动（台式机）", category: "软件安装", priority: "中", status: "已解决",
      source: "OA系统", createdAt: "2026-08-19 16:20", sla: "2026-08-20 10:20",
      assignee: "AUTO", aiSolved: true, lastActivity: "2026-08-19 16:52",
      description: "3 楼前台台式机无法连接共享打印机，需安装 HP M405 驱动。本地安装。",
      software: "HP M405 打印驱动", deviceType: "台式机", remote: false, todeskCode: "",
      installState: "已完成",
      triage: {
        summary: "安装打印机驱动后添加共享打印机即可，常规操作。",
        category: "软件安装", priority: "中", confidence: 0.92
      },
      steps: [
        "下载 HP M405 驱动",
        "安装驱动（UAC 提权）",
        "添加 \\\\printserver\\HP-M405 共享打印机",
        "测试打印"
      ],
      relatedKb: ["KB-201", "KB-106"],
      relatedTickets: []
    },
    {
      id: "TK-2605", title: "软件安装：Photoshop（笔记本，ToDesk 远程）", category: "软件安装", priority: "高", status: "待分诊",
      source: "OA系统", createdAt: "2026-08-19 15:10", sla: "2026-08-20 11:10",
      assignee: "AUTO", aiSolved: false, lastActivity: "2026-08-19 15:11",
      description: "设计部王磊的笔记本需要安装 Adobe Photoshop，人在外地出差，提供 ToDesk 设备码 147 258 369。安装包约 2.5GB，注意传输时间。",
      software: "Adobe Photoshop", deviceType: "笔记本", remote: true, todeskCode: "147 258 369",
      installState: "待下载",
      triage: {
        summary: "远程安装 Photoshop（2.5GB）：ToDesk 连接后建议先传输安装包（耗时较长），再执行安装；UAC 提权需本人输入管理员密码。",
        category: "软件安装", priority: "高", confidence: 0.85
      },
      steps: [
        "ToDesk 连接（设备码 147 258 369）",
        "传输 Photoshop 安装包（2.5GB，预计 20-40 分钟）",
        "解压并运行安装程序，UAC 提权",
        "安装完成验证启动"
      ],
      relatedKb: ["KB-202", "KB-203"],
      relatedTickets: []
    },
    {
      id: "TK-2606", title: "耗材申领：无线鼠标 ×1", category: "耗材申领", priority: "低", status: "处理中",
      source: "OA系统", createdAt: "2026-08-20 09:20", sla: "2026-08-20 17:20",
      assignee: "AUTO", aiSolved: false, lastActivity: "2026-08-20 09:25",
      description: "市场部陈晨申领无线鼠标 1 个，办公用。",
      supply: "无线鼠标", supplyQty: 1, claimState: "待确认",
      triage: {
        summary: "耗材申领：无线鼠标 ×1。确认库存 → 备好 → 通知领用。",
        category: "耗材申领", priority: "低", confidence: 0.95
      },
      steps: [
        "确认库存：无线鼠标有货（库存 8）",
        "从耗材库取货并登记",
        "通知用户来 IT 办公室领用",
        "用户领用后关闭工单"
      ],
      relatedKb: ["KB-204"],
      relatedTickets: []
    },
    {
      id: "TK-2607", title: "耗材申领：机械键盘 ×1", category: "耗材申领", priority: "低", status: "处理中",
      source: "OA系统", createdAt: "2026-08-20 08:45", sla: "2026-08-20 16:45",
      assignee: "AUTO", aiSolved: false, lastActivity: "2026-08-20 08:50",
      description: "研发部赵工申领机械键盘 1 个（青轴）。",
      supply: "机械键盘", supplyQty: 1, claimState: "已备好",
      triage: {
        summary: "耗材申领：机械键盘 ×1。已备好，下一步通知用户领用。",
        category: "耗材申领", priority: "低", confidence: 0.95
      },
      steps: [
        "确认库存：机械键盘有货（库存 3）",
        "已从耗材库取货登记",
        "通知用户来 IT 办公室领用（待发送）",
        "用户领用后关闭工单"
      ],
      relatedKb: ["KB-204"],
      relatedTickets: []
    },
    {
      id: "TK-2608", title: "耗材申领：打印机硒鼓 ×2", category: "耗材申领", priority: "中", status: "待用户确认",
      source: "OA系统", createdAt: "2026-08-19 14:02", sla: "2026-08-20 14:02",
      assignee: "AUTO", aiSolved: false, lastActivity: "2026-08-19 15:30",
      description: "财务部申领 HP M405 硒鼓 2 个。",
      supply: "HP M405 硒鼓", supplyQty: 2, claimState: "已通知",
      triage: {
        summary: "耗材申领：HP M405 硒鼓 ×2。已通知用户领用，等待领用确认。",
        category: "耗材申领", priority: "中", confidence: 0.95
      },
      steps: [
        "确认库存：硒鼓有货（库存 5）",
        "已取货登记",
        "已通知用户领用（通知时间 08-19 15:30）",
        "用户领用后关闭工单"
      ],
      relatedKb: ["KB-204"],
      relatedTickets: []
    },
    {
      id: "TK-2609", title: "软件安装：企业微信（笔记本）", category: "软件安装", priority: "中", status: "已解决",
      source: "OA系统", createdAt: "2026-08-19 10:30", sla: "2026-08-19 16:30",
      assignee: "AUTO", aiSolved: true, lastActivity: "2026-08-19 10:55",
      description: "新员工装企业微信客户端，笔记本，本地安装。",
      software: "企业微信", deviceType: "笔记本", remote: false, todeskCode: "",
      installState: "已完成",
      triage: {
        summary: "常规客户端安装，UAC 提权后完成。",
        category: "软件安装", priority: "中", confidence: 0.94
      },
      steps: ["下载安装包", "UAC 提权安装", "登录验证"],
      relatedKb: ["KB-201"],
      relatedTickets: []
    },
    {
      id: "TK-2610", title: "耗材申领：扩展坞 ×2", category: "耗材申领", priority: "中", status: "待分诊",
      source: "OA系统", createdAt: "2026-08-19 09:40", sla: "2026-08-20 09:40",
      assignee: "AUTO", aiSolved: false, lastActivity: "2026-08-19 09:41",
      description: "新入职 2 名员工各需 1 个 USB-C 扩展坞（笔记本接显示器用）。",
      supply: "USB-C 扩展坞", supplyQty: 2, claimState: "待确认",
      triage: {
        summary: "耗材申领：USB-C 扩展坞 ×2。需确认库存是否充足（当前库存 1，可能需采购）。",
        category: "耗材申领", priority: "中", confidence: 0.9
      },
      steps: [
        "确认库存：扩展坞库存 1，不足 2 个",
        "联系供应商补货或分批发放",
        "备好后通知用户领用",
        "用户领用后关闭工单"
      ],
      relatedKb: ["KB-204"],
      relatedTickets: []
    }
  ],

  /* ---------- 知识库 / SOP（真实场景定制） ---------- */
  knowledge: [
    {
      id: "KB-201", title: "软件安装标准流程（本地安装）", category: "软件安装",
      tags: ["安装", "UAC", "提权"],
      desc: "笔记本/台式机本地安装软件的完整步骤。",
      updatedAt: "2026-08-18", usage: 156, status: "已审核",
      content: `【适用】OA 工单中的软件安装需求（本地、用户在公司）
【步骤】
1. 确认设备类型（笔记本/台式机）与系统版本。
2. 获取安装包：内网共享盘（\\\\softshare）或软件库。
3. 传输/拷贝安装包到目标设备。
4. 双击安装包 → 触发 UAC 弹窗。
5. 输入管理员账号密码完成提权（由工程师本人输入，AI 不处理密码）。
6. 按安装向导完成安装，必要时重启。
7. 验证：启动软件、检查版本、确认授权/激活。
【记录】工单中记录软件名、版本、安装日期。
【红线】UAC 管理员密码绝不交给 AI 自动输入或明文记录。`
    },
    {
      id: "KB-202", title: "ToDesk 远程安装流程（异地设备）", category: "软件安装",
      tags: ["ToDesk", "远程", "异地"],
      desc: "用户在异地办公点时，通过 ToDesk 远程安装软件。",
      updatedAt: "2026-08-16", usage: 89, status: "已审核",
      content: `【适用】异地办公点设备，用户不在本地，需远程安装
【步骤】
1. 请用户打开 ToDesk，获取设备代码 + 临时密码。
2. 在工单中记录设备码（如 258 741 963）。
3. 本机 ToDesk 输入设备码发起连接（建议选择"受控"模式）。
4. 连接后：通过文件传输/共享文件夹把安装包传到远程设备。
5. 远程桌面双击安装包 → UAC 弹窗。
6. 由工程师输入管理员账号密码提权（注意：远程提权同样遵守安全红线）。
7. 安装完成后断开连接，请用户确认软件可正常打开。
【注意】
- 大体积安装包（如 Photoshop 2.5GB）优先传压缩包再解压，减少中断。
- 远程会话全程可录屏留痕（如有需要）。
- 网络不稳定时改用 ToDesk 文件传输断点续传。`
    },
    {
      id: "KB-203", title: "管理员提权（UAC）处理规范", category: "软件安装",
      tags: ["UAC", "管理员", "安全红线"],
      desc: "UAC 弹窗输入管理员账号密码的安全规范。",
      updatedAt: "2026-08-14", usage: 210, status: "已审核",
      content: `【背景】安装软件时系统弹出 UAC 窗口，需要管理员账号密码提权。
【规范】
1. 管理员账号密码只由 IT 工程师本人输入，不写入工单/对话/脚本。
2. AI 助手只负责提示"需要提权"并等待，绝不代为输入密码。
3. 同一账号密码不用于多台设备长期共享，遵循最小权限原则。
4. 提权操作留痕：记录软件名、设备、时间（不记录密码）。
5. 若弹窗来自未知来源安装包 → 先验证安装包签名，再提权。
【红线】任何情况下不得向最终用户索取并记录其管理员密码。`
    },
    {
      id: "KB-204", title: "IT 耗材申领处理流程", category: "耗材申领",
      tags: ["耗材", "申领", "领用"],
      desc: "耗材申领工单的标准处理：确认→备好→通知→领用。",
      updatedAt: "2026-08-12", usage: 132, status: "已审核",
      content: `【适用】OA 耗材申领工单（鼠标/键盘/硒鼓/扩展坞等）
【步骤】
1. 确认申领单：耗材名称、数量、申领人、部门。
2. 核对库存：
   - 库存充足 → 从耗材库取货并登记出库。
   - 库存不足 → 联系供应商补货或与用户协商替代品/分批。
3. 备好后通知用户："XX 您好，您申领的【耗材】已备好，请到 IT 办公室（XX 房间）找 XX 领用，工作时间随时可来。"
4. 用户领用后签字/OA 确认，关闭工单。
5. 月末盘点耗材库存并更新台账。
【话术模板】
"您好，您申领的{耗材}x{数量}已准备完毕，请于工作时间到 IT 办公室领用。如需协助请回复本消息。谢谢！"`
    },
    {
      id: "KB-105", title: "无线网络故障排查 SOP", category: "网络",
      tags: ["WIFI", "AP", "信道"],
      desc: "WIFI 掉线、信号弱、单频段异常的排查流程。",
      updatedAt: "2026-08-08", usage: 64, status: "已审核",
      content: `【适用】WIFI 掉线 / 信号弱 / 特定频段异常
【步骤】
1. 区分单用户/多用户影响范围。
2. 定位关联 AP 与覆盖区域。
3. 检查信道利用率与邻区干扰。
4. 切换信道、更新固件、重启 AP。
5. 信号勘测确认覆盖盲区。
【记录】多用户问题需同步上报网络组。`
    },
    {
      id: "KB-103", title: "邮件收发异常排查 SOP", category: "邮件",
      tags: ["邮件", "网关", "SPF"],
      desc: "收不到外部邮件、退信、垃圾箱误判的处理流程。",
      updatedAt: "2026-08-12", usage: 88, status: "已审核",
      content: `【适用】收不到邮件 / 退信 / 外部邮件进垃圾箱
【步骤】
1. 确认发件方是否收到退信，收集退信代码。
2. 邮件网关日志检索该发件域投递记录。
3. 核查 SPF/DKIM/DMARC 记录。
4. 检查反垃圾策略与信誉评分。
5. 测试邮件加入白名单验证。
【升级】涉及域名 DNS 变更时升级网络组。`
    }
  ],

  /* ---------- 自动化任务 ---------- */
  automations: [
    {
      id: "AT-01", name: "每日工单日报生成", cron: "0 18 * * *", schedule: "每天 18:00",
      desc: "汇总当日软件安装/耗材申领工单量、完成率与待跟进项，生成 Markdown 日报。",
      enabled: true, lastRun: "2026-08-19 18:00", lastStatus: "成功", runs: 86,
      owner: "报告模块"
    },
    {
      id: "AT-02", name: "耗材申领跟进提醒", cron: "0 9 * * *", schedule: "每天 09:00",
      desc: "检查状态为「已备好/已通知」超过 1 天的耗材申领单，生成跟进提醒清单。",
      enabled: true, lastRun: "2026-08-20 09:00", lastStatus: "成功", runs: 34,
      owner: "耗材模块"
    },
    {
      id: "AT-03", name: "SLA 超时预警", cron: "*/15 * * * *", schedule: "每 15 分钟",
      desc: "巡检未关闭工单，距 SLA 截止不足 1 小时的自动升级提醒。",
      enabled: true, lastRun: "2026-08-20 09:45", lastStatus: "成功", runs: 890,
      owner: "工单模块"
    },
    {
      id: "AT-04", name: "软件库安装包更新检查", cron: "0 7 * * 1", schedule: "每周一 07:00",
      desc: "检查内网软件共享库安装包版本，生成待更新清单（对比官网最新版）。",
      enabled: false, lastRun: "2026-08-17 07:00", lastStatus: "失败", runs: 23,
      owner: "软件模块"
    },
    {
      id: "AT-05", name: "耗材库存低量预警", cron: "*/30 * * * *", schedule: "每 30 分钟",
      desc: "巡检耗材库存，低于安全库存的耗材（如扩展坞、硒鼓）生成补货提醒。",
      enabled: true, lastRun: "2026-08-20 09:30", lastStatus: "成功", runs: 412,
      owner: "耗材模块"
    }
  ],

  executionLog: [
    { t: "2026-08-20 09:30", task: "AT-05", level: "warn", msg: "库存预警：USB-C 扩展坞仅剩 1 个（安全库存 3），已生成补货提醒" },
    { t: "2026-08-20 09:00", task: "AT-02", level: "ok", msg: "跟进提醒：TK-2608 硒鼓已通知 2 天未领用，生成提醒" },
    { t: "2026-08-20 09:00", task: "AT-01", level: "info", msg: "日报生成中：收集 6 张工单数据" },
    { t: "2026-08-19 18:00", task: "AT-01", level: "ok", msg: "日报已生成并推送" },
    { t: "2026-08-17 07:00", task: "AT-04", level: "err", msg: "软件库共享盘不可达，重试 3 次失败" }
  ],

  /* ---------- 监控告警 ---------- */
  alerts: [
    {
      id: "AL-9101", source: "OA系统", severity: "中", title: "耗材申领单积压",
      message: "3 张耗材申领单待处理（含扩展坞库存不足 1 条）", time: "2026-08-20 08:30",
      dedup: 1, autoTicket: false, status: "观察中"
    },
    {
      id: "AL-9102", source: "软件库", severity: "高", title: "软件共享库磁盘空间 88%",
      message: "\\\\softshare 剩余 45GB，大安装包（Photoshop 等）占用增长", time: "2026-08-20 07:55",
      dedup: 2, autoTicket: false, status: "待处理"
    },
    {
      id: "AL-9103", source: "耗材台账", severity: "低", title: "机械键盘库存偏低",
      message: "库存 3 个，低于安全库存 5，建议补货", time: "2026-08-19 16:10",
      dedup: 1, autoTicket: true, status: "已关联工单 TK-2607（补充）"
    },
    {
      id: "AL-9104", source: "ToDesk", severity: "高", title: "远程会话异常断开",
      message: "TK-2603 远程安装会话中断 3 次，网络不稳定", time: "2026-08-19 15:40",
      dedup: 3, autoTicket: true, status: "已关联工单 TK-2603"
    },
    {
      id: "AL-9105", source: "安全网关", severity: "严重", title: "疑似暴力破解尝试",
      message: "10 分钟内 240 次 RDP 登录失败，来源 IP 45.xx.xx.xx", time: "2026-08-19 23:47",
      dedup: 1, autoTicket: true, status: "已升级安全组"
    }
  ],

  /* ---------- 工作流 Agent ---------- */
  workforce: [
    { id: "AG-01", role: "TRIAGE", name: "分诊单元", model: "deepseek-chat", state: "done", task: "分类 3 张新工单", output: "3/3 分类完成（软件安装×2、耗材申领×1）" },
    { id: "AG-02", role: "DIAGNOSE", name: "诊断单元", model: "deepseek-chat", state: "running", task: "TK-2601 软件安装准备", output: "已确认安装包来源：\\\\softshare\\office365" },
    { id: "AG-03", role: "RESOLVE", name: "修复单元", model: "deepseek-chat", state: "idle", task: "等待 UAC 提权（人工）", output: "提权密码需工程师本人输入" },
    { id: "AG-04", role: "VERIFY", name: "验证单元", model: "deepseek-chat", state: "idle", task: "等待安装完成", output: "" },
    { id: "AG-05", role: "REPORT", name: "报告单元", model: "deepseek-chat", state: "idle", task: "日终汇总", output: "" }
  ],

  /* ---------- MCP 工具连接 ---------- */
  tools: [
    { id: "T-01", name: "oa-ticket", type: "API", endpoint: "https://oa.internal/api/v2", status: "在线", protocol: "REST + Webhook", lastCheck: "09:52:01", desc: "OA 工单（接收/回写/状态变更）" },
    { id: "T-02", name: "todesk-remote", type: "API", endpoint: "https://todesk.internal/api", status: "在线", protocol: "REST", lastCheck: "09:51:44", desc: "ToDesk 远程会话（设备码连接/会话管理）" },
    { id: "T-03", name: "softshare", type: "MCP", endpoint: "mcp://softshare:9000", status: "在线", protocol: "MCP stdio", lastCheck: "09:52:03", desc: "内网软件安装包共享库（只读）" },
    { id: "T-04", name: "supply-store", type: "API", endpoint: "https://store.internal/api", status: "降级", protocol: "REST", lastCheck: "09:48:12", desc: "耗材库存与出库台账（当前限流）" },
    { id: "T-05", name: "oa-notify", type: "Webhook", endpoint: "hook://oa/message", status: "在线", protocol: "Webhook", lastCheck: "09:52:20", desc: "OA 消息通知（领用通知/进度告知）" },
    { id: "T-06", name: "knowledge-base", type: "MCP", endpoint: "mcp://kb-local:9001", status: "在线", protocol: "MCP stdio", lastCheck: "09:52:05", desc: "SOP 检索与沉淀（本地全文+向量）" },
    { id: "T-07", name: "ad-account", type: "MCP", endpoint: "mcp://ad-gateway:9443", status: "在线", protocol: "MCP stdio", lastCheck: "09:50:31", desc: "AD 账号（安装时可能需临时授权）" },
    { id: "T-08", name: "llm-router", type: "API", endpoint: "https://llm.internal/v1", status: "在线", protocol: "OpenAI 兼容", lastCheck: "09:52:18", desc: "多模型统一路由（本地/云端 failover）" }
  ],

  /* ---------- 7 日统计（用于图表） ---------- */
  weekly: {
    labels: ["08-14", "08-15", "08-16", "08-17", "08-18", "08-19", "08-20"],
    created: [9, 7, 8, 11, 10, 12, 6],
    resolved: [8, 7, 7, 10, 11, 10, 5]
  },
  categoryShare: [
    { name: "软件安装", value: 58 }, { name: "耗材申领", value: 27 }, { name: "网络", value: 8 },
    { name: "邮件", value: 4 }, { name: "其他", value: 3 }
  ],

  /* ---------- 耗材库存（真实场景新增） ---------- */
  supplies: [
    { name: "无线鼠标", stock: 8, safe: 4, unit: "个" },
    { name: "机械键盘", stock: 3, safe: 5, unit: "个" },
    { name: "HP M405 硒鼓", stock: 5, safe: 3, unit: "个" },
    { name: "USB-C 扩展坞", stock: 1, safe: 3, unit: "个" },
    { name: "有线键盘", stock: 12, safe: 6, unit: "个" },
    { name: "HDMI 线", stock: 15, safe: 8, unit: "条" },
    { name: "鼠标垫", stock: 20, safe: 10, unit: "个" },
    { name: "笔记本电源适配器", stock: 4, safe: 4, unit: "个" }
  ],

  /* ---------- 报告数据 ---------- */
  report: {
    date: "2026-08-20",
    stats: { total: 10, resolved: 6, auto: 4, escalated: 0, slaRate: 95 },
    topIssues: [
      { name: "软件安装（含 ToDesk 远程）", count: 21, trend: "+8%" },
      { name: "耗材申领", count: 15, trend: "+12%" },
      { name: "UAC 提权卡点咨询", count: 8, trend: "-5%" },
      { name: "网络/邮件", count: 5, trend: "-20%" },
      { name: "其他", count: 3, trend: "持平" }
    ],
    automationCandidates: ["常用软件一键安装包（预置 UAC 提权说明）", "耗材申领自动通知话术", "ToDesk 远程安装预检清单", "软件库版本巡检", "耗材库存月报"]
  }
};
