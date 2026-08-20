# AI_HELPDESK // CYBERPUNK WORKSTATION

赛博朋克风格的 AI Helpdesk 工作台，基于开源项目调研报告（`AI-Helpdesk-开源调研报告.md`、`开源AI-Agent编排与工作流平台调研报告.md`、`AI客服开源项目调研报告.md`）与 `IT-Helpdesk工作台设计文档.md` 搭建。

## 快速启动

```bash
node server.mjs          # 打开 http://127.0.0.1:4173
```

> 提示：必须通过 `node server.mjs` 启动才能获得完整功能（数据持久化 / 真实 AI / 真实报告）。直接双击 `index.html` 会进入"演示模式"（数据仅内存、AI 为内置引擎）。

## 日常使用（三种打开方式）

> 数据都在本机 `data/state.json`，每天打开只是"继续"，不会重置；配置一次 DeepSeek Key 后即可长期使用。

| 方式 | 操作 | 适用 |
|---|---|---|
| **A. 双击 `start.bat`**（推荐） | 双击 → 自动启动服务并打开工作台 | 每天日常使用 |
| **B. 开机自启** | 运行一次 `install-autostart.ps1` → 以后登录系统自动打开 | 电脑每天开机、想完全免操作 |
| **C. 浏览器书签** | 服务运行中时，把 http://127.0.0.1:4173 加入书签/设为启动页 | 已用 A/B 启动服务后 |

- A/B 都做了"端口占用检测"：服务已运行时不会重复启动。
- 卸载自启：删除 `启动文件夹` 里的 `AI_Helpdesk_Workstation.lnk`。
- 进阶：浏览器"创建应用快捷方式"可让工作台像桌面 App 一样独立窗口打开。

## 功能模块

| 模块 | 说明 | 真功能状态 |
|---|---|---|
| 总览 CORE | KPI、趋势图、分类占比、活动流、告警快照 | ✅ 读真实持久化数据 |
| 工单 TICKETS | **软件安装 / 耗材申领 双流程定制**：安装进度跟踪（待下载→待提权→安装中→已验证→已完成）+ ToDesk 远程信息 + UAC 提权卡点提示；申领流程跟踪（待确认→已备好→已通知→已领用）+ 一键复制领用通知 | ✅ **增删改查真实生效并持久化**（新建/删除/CSV 导入导出） |
| 主脑 CONSOLE | 对话助手（系统提示词含软件安装/耗材申领职责 + 意图路由） | ✅ **接入真实 DeepSeek**（设置里配置 Key） |
| 知识库 KNOWLEDGE | 软件安装 SOP（本地/ToDesk/UAC）、耗材申领 SOP | ✅ **新增/编辑/删除真实生效并持久化** |
| 自动化 AUTOMATION | cron 任务 + 启停 + 手动触发（含耗材跟进提醒、库存预警） | ✅ **本地服务每 60 秒真实调度**（含日报自动生成） |
| 监控 SENTINEL | 告警聚合去重、自动建单 | ✅ 状态操作持久化 |
| 工作流 WORKFORCE | 多 Agent 管线动画 | ⚠️ 演示级（后续接编排框架） |
| 工具 MCP LINK | 工具连接管理（OA 工单/ToDesk/软件库/耗材台账/通知） | ⚠️ 状态管理（真实接入需各系统 API） |
| 报告 REPORT | 日报生成/导出 | ✅ **本地服务真实生成并保存**（配 Key 后由 DeepSeek 撰写） |
| 设置 SETTINGS | DeepSeek API 配置（模型下拉选择）+ 连接测试 | ✅ |

## 贴合你的工作流（已定制）

**① 软件安装工单**
- 分类、设备类型（笔记本/台式机）、安装方式（本地 / ToDesk 远程 + 设备码）
- 详情页内置「安装进度跟踪」5 步推进器：待下载 → 待提权 → 安装中 → 已验证 → 已完成
- **UAC 提权卡点提示**：弹窗需管理员账号密码时由你本人输入（AI 不处理密码，遵守安全红线）
- 「复制安装说明」一键生成发给用户的话术（本地/远程两种模板）

**② 耗材申领工单**
- 耗材名称 + 数量，详情页内置「申领进度跟踪」：待确认 → 已备好 → 已通知 → 已领用
- 「生成领用通知」一键复制："您好，您申领的【XX】x N 已准备完毕，请于工作时间到 IT 办公室领用…"
- 新增耗材库存台账（自动低量预警）与自动化任务：耗材跟进提醒、库存巡检

## DeepSeek 配置（主脑变真 AI）

1. 打开工作台 → 左侧「设置 SETTINGS」
2. 填入 API Key（[DeepSeek 开放平台](https://platform.deepseek.com) 获取）
3. 默认 Base URL `https://api.deepseek.com`、模型 `deepseek-chat`，可按需修改
4. 点「测试连接」验证 → 保存
5. 回到「主脑 CONSOLE」，引擎状态变为「● 真实 LLM」

## 数据存储（本地持久化）

```
AI-Helpdesk-Workstation/
├── index.html / css/ / js/     # 前端（零依赖，原生 JS）
├── server.mjs                  # 本地 API 服务器（零依赖 Node）
└── data/                       # 运行时生成
    ├── state.json              # 工单/知识库/自动化等全部状态（前端自动保存）
    ├── config.json             # DeepSeek API Key 等配置（仅本机）
    └── reports/*.md            # 生成的日报
```

## API（供后续对接）

| 端点 | 说明 |
|---|---|
| `GET/POST /api/state` | 读/写全部工作台状态 |
| `GET/POST /api/config` | 读/写配置（API Key） |
| `POST /api/config/test` | 测试 LLM 连接 |
| `POST /api/chat` | 代理 DeepSeek（OpenAI 兼容） |
| `POST /api/report/generate` | 生成日报（LLM 优先，模板兜底） |
| `GET /api/reports/latest` | 读取最近报告 |

## 对接真实系统（下一步）

1. **工单系统**：把 `js/data.js` 的种子数据替换为工单 API 拉取；或增加 `POST /api/tickets/sync` 从 Zammad/Jira 等同步。
2. **监控**：写一个 Webhook 接收端（参照 `AT-05` 调度模式）把 Zabbix/Prometheus 告警写入 state。
3. **RMM/AD**：实现为 MCP server，主脑通过工具调用执行。
4. **自动化动作**：在 `server.mjs` 的调度器中为每个任务 id 挂真实动作函数。

## 设计原则（来自调研结论）

- 人机协同一等公民：AI 提议/执行低风险步骤，人来拍板高风险步骤
- 可追溯：每单处理过程、每条命令、每次改动都留痕
- 可回滚 + 最小权限：改动前记录原始状态
- 工具接入标准化（MCP）：一次接入处处可用

## 维护体系（详见 ARCHITECTURE.md）

```bash
# 一键自检（语法 + 种子冒烟 + cron 单测 + API + 静态资源，发布前必跑）
powershell -ExecutionPolicy Bypass -File scripts\check.ps1

# 启动
node server.mjs                 # 端口 4173，可用参数改端口
```

- **自动备份**：每次写 `data/state.json` 前自动备份到 `data/backups/`（保留 30 份）
- **健康检查**：`GET /api/pulse` → `{ok, time, version}`
- **git 管理**（建议）：`git init` 后 `.gitignore` 已备好（自动忽略 config.json/state.json/backups 等）
- **版本规范**：SemVer + CHANGELOG.md；改数据形状必须写迁移函数
- **对接真实系统**：按 ARCHITECTURE.md 的接口抽象（ITicketSource/ISupplyStore/INotify…）写 adapter，不动核心
- **里程碑**：M1 本地可用 ✅ → M2 对接 OA/ToDesk/耗材台账 → M3 生产化（多用户/审计/归档）
