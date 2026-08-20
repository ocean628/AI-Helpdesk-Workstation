# AI Helpdesk 工作台：架构梳理与长期维护体系规划

> 版本：v1.0 · 2026-08-20
> 范围：`AI-Helpdesk-Workstation/` 项目现状架构 + 可长期维护的体系规划
> 定位：本地优先的个人 AI Helpdesk 工作台，贴合真实工作流（OA 工单 → 软件安装[本地/ToDesk 远程 + UAC 提权] → 耗材申领）

---

## 第一部分：当前架构

### 1. 架构分层

```
┌────────────────────────────────────────────────────────────┐
│ ① 前端 SPA（原生 JS · 零依赖 · 无构建步骤）                    │
│    index.html（壳） + css/style.css（赛博朋克主题）            │
│    js/ data.js(种子数据) · api.js(服务端客户端+降级)           │
│        ui.js(DOM/图表) · chat.js(主脑对话) · app.js(路由+视图) │
└──────────────────────┬─────────────────────────────────────┘
                       │ HTTP fetch（同源，JSON）
┌──────────────────────▼─────────────────────────────────────┐
│ ② 本地 API 服务 server.mjs（Node · 零依赖 · 单进程）           │
│    静态文件服务 / state 读写 / config 读写 / LLM 代理(DeepSeek)│
│    报告生成 / cron 调度器（每 60 秒 tick）                     │
└──────────────────────┬─────────────────────────────────────┘
                       │ 文件系统（JSON/MD）
┌──────────────────────▼─────────────────────────────────────┐
│ ③ 数据层 data/（文件即数据库，可手工备份/迁移）                │
│    state.json   工作台全部状态（工单/知识库/自动化/库存…）      │
│    config.json  DeepSeek API Key 等敏感配置（仅本机）          │
│    reports/*.md 生成的日报                                    │
└────────────────────────────────────────────────────────────┘
        ④ 外部依赖：DeepSeek API（HTTPS，Node 自带 OpenSSL）
```

**分层原则**：前端只依赖 `js/api.js` 一个出口访问数据，后端只依赖 `data/` 目录做持久化。任何一层替换都不影响其他层。

### 2. 技术选型与理由

| 选择 | 理由 | 代价/风险 |
|---|---|---|
| 原生 JS 前端（无框架无构建） | 零安装、双击可跑、个人工具维护成本最低 | 代码量大时需自律分层 |
| Node 零依赖服务 | 无需 npm install，一个文件即服务 | 无生态库（如无 cron 库，自实现） |
| JSON 文件即数据库 | 可读、可手工编辑、可备份、易迁移 | 无并发事务，多实例需注意 |
| OpenAI 兼容 LLM 接口 | 换模型不换代码（DeepSeek/中转/本地 Ollama 通吃） | 依赖网络与 Key |
| 参照报告设计 | Open WebUI/LibreChat 界面底座 · n8n/Khoj 调度 · AnythingLLM 知识库 · MCP 工具抽象 · Eigent/CrewAI 多 Agent | — |

### 3. 目录结构（当前）

```
AI-Helpdesk-Workstation/
├── index.html            # 应用壳：HUD / 侧栏 / 视图容器 / 开机动画
├── css/style.css         # 赛博朋克主题（霓虹/扫描线/glitch/面板）
├── js/
│   ├── data.js           # 种子数据（首次启动写入 state.json）
│   ├── api.js            # 服务端客户端：bootstrap/saveState/chat/报告/配置 + 离线降级
│   ├── ui.js             # DOM 工具、toast、抽屉、SVG 图表（line/donut/bar）
│   ├── chat.js           # 主脑：系统提示词、意图路由、真 LLM 调用、流式输出、降级引擎
│   └── app.js            # 应用核心：路由、9 视图渲染、状态管理、持久化 save()
├── server.mjs            # 本地 API 服务 + cron 调度器 + LLM 代理 + 报告生成
├── data/                 # 运行时数据（不随代码分发）
│   ├── state.json        # 全部状态
│   ├── config.json       # API Key 等配置
│   └── reports/*.md      # 日报
└── README.md             # 使用说明
```

### 4. 数据模型（state.json）

```jsonc
{
  "tickets": [/* 工单：通用字段 + 双流程专用字段 */],
  "knowledge": [/* SOP：KB-201 本地安装 / KB-202 ToDesk / KB-203 UAC / KB-204 耗材 */],
  "automations": [/* cron 任务，含 _tick 防重复字段 */],
  "executionLog": [/* 执行日志（上限 200 条）*/],
  "alerts": [], "workforce": [], "tools": [],
  "weekly": {}, "categoryShare": [],
  "supplies": [/* 耗材库存台账：name/stock/safe */],
  "report": {}           // 报告统计基线
}
```

**工单双流程模型**（核心定制）：

| 分类 | 专用字段 | 进度状态机 |
|---|---|---|
| 软件安装 | `software` `deviceType`(笔记本/台式机) `remote` `todeskCode` `installState` | 待下载 → 待提权 → 安装中 → 已验证 → 已完成 |
| 耗材申领 | `supply` `supplyQty` `claimState` | 待确认 → 已备好 → 已通知 → 已领用 |
| 其他 | — | 通用处理 |

### 5. 核心数据流

1. **启动**：`app.init()` → `api.bootstrap(seed)` → `GET /api/state`；为空则 `POST` 种子初始化 → `mergeState` → 渲染。file:// 直开则降级演示模式（顶部黄色提示条）。
2. **修改**：任何界面操作改 `HD.data` → `save()`（350ms 防抖）→ `POST /api/state` → 落盘 `state.json`。
3. **对话**：`chat.js` → `POST /api/chat` → server 组装消息（系统提示词含实时工单/SOP 摘要）→ 转发 DeepSeek → 前端流式打字；`NO_KEY/AUTH/NET` 自动降级内置意图引擎。
4. **调度**：server 每 60s `schedulerTick` → 读 state.json → cron 匹配（自实现 5 段匹配）→ 执行动作（AT-01 生成日报落盘）→ 写日志 → 前端每 30s 轮询同步执行日志。
5. **报告**：`POST /api/report/generate` → 有 Key 走 LLM 撰写，否则模板兜底 → 存 `data/reports/`。

### 6. 模块成熟度总表

| 模块 | 功能 | 状态 | 参照 |
|---|---|---|---|
| 总览 CORE | KPI/趋势/占比/活动流 | ✅ 真实数据 | Dify 运营看板 |
| 工单 TICKETS | 双流程跟踪/增删改/CSV | ✅ 持久化 | Zammad/Chatwoot 生命周期 |
| 主脑 CONSOLE | 真 LLM + 降级引擎 | ✅ 真 AI（配 Key 后） | Open WebUI/LibreChat |
| 知识库 KNOWLEDGE | SOP 检索/增删改 | ✅ 持久化 | AnythingLLM |
| 自动化 AUTOMATION | cron 真调度 | ✅ 服务端执行 | n8n/Khoj/Cowork-Z |
| 监控 SENTINEL | 告警聚合 | ⚠️ 状态真实/源模拟 | — |
| 工作流 WORKFORCE | 多 Agent 动画 | ⚠️ 演示级 | Eigent/CrewAI |
| 工具 MCP LINK | 连接管理 | ⚠️ 状态管理 | MCP 生态 |
| 报告 REPORT | LLM/模板生成 | ✅ 落盘 | Dify LLMOps |
| 设置 SETTINGS | 模型下拉/测试/Key | ✅ | — |

### 7. 安全设计现状

- ✅ API Key 仅存本机 `config.json`，经服务端代理调用，不进前端代码
- ✅ UAC 管理员密码红线：AI 不处理/不记录密码，界面强制人工输入提示（KB-203）
- ⚠️ 前端无鉴权（单用户本地假设）——多用户化时必须补
- ⚠️ 无自动备份——见维护体系 3.2（本轮已补）

---

## 第二部分：长期维护体系规划

### 0. 维护总原则

1. **单点运维**：一个人、一个目录、零依赖、文件即数据库——把维护成本压到最低。
2. **一切可回滚**：数据文件备份 + git 版本管理，任何改动可还原。
3. **对接层抽象先行**：接真实系统（OA/ToDesk/监控）时不推翻现有结构，只加适配器。
4. **文档随代码走**：架构/变更/数据格式都有文档，三个月后还记得为什么这么写。

### 1. 代码组织与规范（演进目标）

```
AI-Helpdesk-Workstation/
├── index.html
├── css/  js/                  # 前端（保持）
├── server.mjs                 # 服务入口（保持单文件，<2000 行）
├── src/                       # （可选演进）服务端逻辑拆包：routes/ scheduler/ llm/ adapters/
├── adapters/                  # ★ 对接层：oa-ticket / todesk / supply-store / monitor
│   └── _mock.js               #   默认 Mock 实现（当前数据来源）
├── scripts/                   # 维护脚本：check.ps1 一键自检 / backup.ps1 备份
├── data/
│   ├── state.json  config.json  reports/  backups/  logs/
├── .gitignore  CHANGELOG.md  README.md  ARCHITECTURE.md(本文档)
```

**规范要点**：
- 命名：文件 kebab-case；JS 统一 `window.HD` 命名空间 + IIFE 模块；服务端函数小驼峰。
- 数据变更：**改数据形状必须同步写迁移**（见 3.2），禁止直接改 `state.json` 结构后不迁移。
- 错误处理：前端所有 `await HD.api.*` 必须 `.catch` 兜底；服务端 API 统一 `{ok, error}` 结构（已如此）。
- 注释语言：代码注释中文，接口说明在 README/ARCHITECTURE。

### 2. 数据管理（最关键）

**2.1 版本化与迁移**
- `state.json` 增加 `meta: { version: 1, updatedAt }`。
- 维护 `migrate(state)` 函数（放 `server.mjs` 或 `src/migrate.js`）：启动时若 `state.meta.version < 当前版本`，按版本链逐级升级，**升级前自动备份**。

**2.2 自动备份（本轮已落地）**
- server 每次写 `state.json` 前，把旧文件复制到 `data/backups/state-YYYYMMDD-HHmmss.json`。
- 保留最近 30 份，超限自动清理最旧。
- 建议每周手动归档一份到网盘/移动硬盘（3-2-1 简化版：2 份本地 + 1 份异地）。

**2.3 导出/导入**（建议加到设置页）
- 一键导出：打包 `state.json + config.json(可选脱敏) + reports/` 为单个 `.json`/`.zip`。
- 一键导入：从备份恢复，恢复前再备份当前。

**2.4 数据增长控制**
- `executionLog` 上限 200 条（已有）。
- 工单归档：建议"已解决/已领用"超过 90 天自动移到 `state.json.tickets` → `data/archive/tickets-YYYYQx.json`，主表保持精简（界面加"查看归档"）。
- 大文件：ToDesk/安装包等二进制不入库，只记路径。

### 3. 对接层抽象（接真实系统不伤筋动骨）

为每个外部系统定义**最小接口 + Mock 默认实现**，真实对接时写 adapter 替换：

| 接口 | 职责 | 方法示例 | 当前来源 |
|---|---|---|---|
| `ITicketSource` | OA 工单 | `list() / update(id, patch) / create()` | 种子数据 |
| `ISupplyStore` | 耗材台账 | `query() / out(stock, qty) / lowWarning()` | 种子数据 |
| `ITodeskRemote` | 远程会话 | `getDeviceCode() / connect() / transfer()` | 记录设备码 |
| `IMonitorSource` | 告警 | `ingest(alert) / dedup(fingerprint)` | 种子数据 |
| `ILLM` | 模型 | `chat(messages)` | DeepSeek 已接 |
| `INotify` | OA 通知 | `send(user, text)` | 复制话术（手工） |

**落地顺序建议**：`ITicketSource`（OA 工单同步）→ `ISupplyStore`（库存真实化）→ `INotify`（通知自动发送）→ `ITodeskRemote`（会话信息自动填入）。

### 4. 配置与环境

- `config.json` 分层：`deepseek` / `oa` / `todesk` / `supply`，每项含 `enabled` + 连接信息。
- 密钥只进 `config.json`（已 gitignore），不硬编码、不进前端。
- 可选演进：支持环境变量覆盖（`HD_OA_URL` 等），便于以后容器化。

### 5. 版本管理与发布流程

- **git**：`git init` + `.gitignore`（见下）。建议私有仓库（含历史敏感数据风险低）。
- `.gitignore`：`data/config.json`（必须忽略）、`data/state.json`（建议忽略，属运行时数据）、`data/backups/`、`data/logs/`、`node_modules/`（当前无）。
- 版本号：SemVer `v0.1.0`。规则：功能新增 → minor；修 bug → patch；破坏性变更 → major。
- **CHANGELOG.md** 约定：`## [v0.2.0] - 2026-08-25` + 增/改/修/移 四类条目。
- 发布流程：改代码 → 跑 `scripts/check.ps1` 全绿 → 更新 CHANGELOG → `git tag vX.Y.Z` → 备份 data。

### 6. 测试体系（本轮已落地一键自检）

```
scripts/check.ps1   # 一键全检，全部通过才算可发布
├─ 1. 语法检查   node --check 全部 js/mjs
├─ 2. 冒烟测试   data.js 种子完整性（数量/唯一 ID/双流程字段）
├─ 3. API 测试   state 读写 / chat(NO_KEY) / 报告生成 / 配置读写
├─ 4. cron 单测  5 段 cron 匹配逻辑用例
└─ 5. 静态资源   index/css/js 均 200
```

**回归清单**（每次改动后）：改数据 → 跑冒烟；改 API → 跑 API 测试；改调度 → 跑 cron 单测；发布前 → 全检。

### 7. 运行与运维

- **启动**：`node server.mjs`（端口 4173，可用参数覆盖）。建议常驻方式：Windows 计划任务（登录自启）或 `pm2`（若以后引入依赖）。
- **健康检查**：建议新增 `GET /api/pulse`（server 已跑，返回 `{ok, time, version}`），配合前端轮询或外部监控。
- **日志**：server stdout 建议重定向到 `data/logs/server.log`；调度器错误已静默兜底。
- **端口冲突**：启动失败时提示换端口（已有参数支持）。
- **Node 版本**：要求 ≥18（用到了 `fetch`、`import.meta.dirname` 需 ≥20.11）。

### 8. 安全维护

- 密钥轮换：每季度或疑似泄露时换 DeepSeek Key（设置页直接改）。
- UAC 密码红线：**永久**由本人输入，AI 不处理（已固化为提示词与界面约束）。
- 前端安全：输出统一走 `ui.esc`（已做）；CSV 导出注意公式注入（`=cmd` 前缀转义，待补）。
- 备份安全：备份文件含工单数据，注意存放位置权限。

### 9. 文档体系

| 文档 | 内容 | 更新时机 |
|---|---|---|
| `README.md` | 使用说明/快速开始/配置 | 功能变化时 |
| `ARCHITECTURE.md`（本文） | 架构/数据流/维护体系 | 架构变化时 |
| `CHANGELOG.md` | 版本变更记录 | 每次发布 |
| `data/` 注释 | 数据格式说明 | 数据模型变化时 |
| 知识库 SOP | 业务操作规范 | 流程变化时 |

### 10. 演进路线图

| 里程碑 | 内容 | 验收标准 | 状态 |
|---|---|---|---|
| **M1 本地真可用** | 持久化/真 LLM/报告/调度/双流程定制 | 全功能本地跑通 | ✅ 已完成 |
| **M2 对接真实系统** | OA 工单同步(ITicketSource) + 耗材台账编辑 + 自动备份 + INotify 通知 | 工单自动进台、通知一键发 OA、数据可恢复 | ⬜ 下一阶段 |
| **M3 生产化** | 多用户鉴权 / 审计日志 / 归档 / 局域网访问 / 插件化(adapter 目录热加载) / 可选容器化 | 团队可用、可审计、可扩展 | ⬜ 远期 |
| **M4 平台化** | 工作台本身 MCP server 化，被其他 Agent 调用；接入报告里的多 Agent 编排 | 外部可调、工作流真实执行 | ⬜ 远期 |

### 11. 待你确认的决策点

1. **是否 git 管理**（建议：是，私有仓库）？
2. **OA 系统是否有 API/Webhook**？决定 M2 对接方式（API 拉取 vs 手工导入 CSV）。
3. **电脑是否常开**？决定调度器可靠性与常驻方案（计划任务 vs 手动启动）。
4. **是否需要多设备访问**（局域网手机/平板）？决定是否加鉴权。
5. **耗材台账维护人**：是否由你在界面直接出入库（M2 项）？

---

### 附录：本轮已落地的维护机制

| 机制 | 位置 | 说明 |
|---|---|---|
| 自动备份 | `server.mjs`（写 state 前） | 每次写前备份旧文件到 `data/backups/`，保留 30 份 |
| 一键自检 | `scripts/check.ps1` | 语法+冒烟+API+cron+资源 5 项全检 |
| git 模板 | `.gitignore` | 已备好，`git init` 即可用 |
| 健康检查 | `GET /api/pulse`（server 新增） | `{ok, time}` 便于监控 |
