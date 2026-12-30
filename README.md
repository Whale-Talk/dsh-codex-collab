<p align="center">
  <img src="./dsh-banner.png.png" alt="DSH Collab · Codex × DeepSeek Harness — 鲸鱼娘与龙娘用发光的折纸金鱼传递任务" width="100%">
</p>

# DSH Collab — Codex × DeepSeek Harness 双向编码协作

本项目 fork 自 [FuJackGao/dsh-collab](https://github.com/FuJackGao/dsh-collab)，在上游基础上由 [Whale-Talk](https://github.com/Whale-Talk) 继续维护与扩展。感谢原作者及上游贡献者。

[安装与下载](#安装) · [升级方法](#升级到新版本) · [官方 Codex 子代理（可选）](docs/OFFICIAL_CODEX_SUBAGENT.md) · [使用示例](#使用) · [npm 包](https://www.npmjs.com/package/@whaletalk/dsh-codex-collab) · [GitHub 源码](https://github.com/Whale-Talk/dsh-codex-collab)

> **版本说明**：0.1.20 适配上游最新 DSH **0.4.0-rc.2**：rc.2 升级指南仅有「POSIX 新建文本文件默认 0644」（write/apply_patch、ctx.fs.writeText）一项，不涉及本插件（凭据文件仍显式 0600），无代码改动；`engines.dsh` 保持 `>=0.4.0-rc.1 <0.5.0`，255 项测试在本机 rc.1 通过（本机尚未升级，未做 rc.2 真机验证）。0.1.19 适配 DSH **0.4.0-rc.1**（`engines.dsh: >=0.4.0-rc.1 <0.5.0`）：`agent/request-error` → `agent/request-finish`（只在 error/aborted 接管）、`timer` → `std:timer`、会话搜索 `controller.search` → `ctx.sessionSearch.search`（含 0.4.0 稳定错误码的列表回退）；255 项测试通过。0.1.18 适配 DSH **0.3.0-rc.5** 与 Codex CLI 0.180.0（`engines.dsh: >=0.3.0-rc.5 <0.4.0`；升级指南无 v0.3.0-rc.4 条目，253 项测试 + 真机加载/`dsh-task --models` 验证通过；无代码改动）。0.1.17 修复 DSH 0.3.0-rc.4 默认 Desktop Peer 鉴权下的本机网关认证（按监听地址/协议/端口生成、随启动轮换、仅回环可用的本机凭据；CLI/MCP 自动读取；保留原 Desktop Peer 与独立 X-Dsh-Control 审批），并修复 worker/reviewer 在准备步骤前传递完整 provider/model、复用子代理的归属校验后选模、MCP 管道早关；测试 253 项。**未实测**同一步模型故障切换与已有会话强制换模型。0.1.16 适配 DSH **0.3.0-rc.4**（`engines.dsh: >=0.3.0-rc.4 <0.4.0`；rc.3→rc.4 升级指南无新增条目，248 项测试 + 真机加载/dryRun 验证通过）与 Codex CLI 0.179.0（`codex plugin` / `codex mcp` 命令面不变）。0.1.15 增加插件商店可发现性元数据（`index.json` 插件索引、locale/icon、扩充 keywords）。0.1.14 适配 DSH **0.3.0-rc.3**（`engines.dsh: >=0.3.0-rc.3 <0.4.0`；本地 subagent provider 改为 `continuable: true` 声明、`ctx.tools.register(def, { when })` 移除后改用 `execute(args, exec)` 的 subagent 调用方拒绝 + 子作用域 `ctx.tools.restrict`、`SessionProjectionRegistry` 注入 `ctx.sessionData`、Session 类移到 `dsh-session-store`）。Codex CLI 0.177.4 的 `codex plugin` / `codex mcp` 命令面不变，插件清单仍兼容。升级时同时更新 DSH 网关和 Codex 侧插件/MCP/CLI，并重启 DSH 使新模块生效。

**Codex 主导，DeepSeek 执行，Codex 验收。** 一个插件体系，让 ChatGPT（Codex）像项目经理一样把编码任务派给本机 DeepSeek Harness 的编码子代理，实时回传结果，读文件验收，并由独立评审员实际跑通构建/测试后出具评审报告。

派活有**两种目标**，必须显式选一种——"接进用户正在用的那条对话"和"新建一个干活的子代理"是两件事：

| 目标 | 什么时候用 | 效果 |
|---|---|---|
| `worker`（默认） | 全新任务、独立项目目录 | 在 `--cwd` 里新建持久编码子代理（多工作区 · 多 lane · fast/pro 模型） |
| `session` | 用户已经在某条对话里推进这件事，你只是替他继续 | 指令**投递进那条会话**，沿用它的上下文，**不新建会话/工作区** |

```
Codex 工作区 (ChatGPT)
   │  dsh_task / dsh_sessions / dsh_review / dsh_read_file
   ▼
DeepSeek Harness 网关 /api/dsh-bridge
   ├─ worker 目标 ──→ 新建编码子代理（多工作区 · 多 lane · fast/pro）─┐
   ├─ session 目标 ─→ 已有那条会话（prompt 投递，queue / steer）  ──┤
   └─ 独立评审子代理（必须跑通构建/测试）───────────────────────────┴→ 共享目录 / 原会话
```

```mermaid
flowchart LR
    subgraph Codex["Codex (ChatGPT) — 项目经理 + 验收员"]
        A1[dsh_sessions 找会话]
        A2[dsh_task 派活]
        A3[dsh_review 评审]
        A4[dsh_read_file 验收]
    end
    subgraph DSH["DeepSeek Harness"]
        B1[HTTP 网关 /api/dsh-bridge]
        B2[worker 目标<br/>新建编码子代理]
        B3[session 目标<br/>投递进已有会话]
        B4[独立评审子代理<br/>必须跑通构建/测试]
    end
    subgraph FS["工作现场"]
        C1[共享工作目录]
        C2[已有会话与其上下文]
    end
    A1 -->|只读查找| B1
    A2 --> B1
    A3 --> B1
    A4 --> C1
    B1 --> B2 --> C1
    B1 --> B3 --> C2
    B1 --> B4 --> C1
    B2 -.实时回传汇报.-> B1
    B3 -.实时回传汇报.-> B1
    B1 -.任务结果.-> A2
```

---

## 大对话性能与排障

同一会话的任务共享增量观察；健康的同进程事件或 follow 连接不会再每 2.5 秒全量读取历史。启动和断流补缺使用 SDK 的 `observeSession({ projectionMode: "none" })`，及时释放观察租约；旧 SDK 才降级到串行的 `readSession`。后台失败会退避，慢检查不会重叠，空闲 worker 不读取历史。

兼容 DSH **0.4.0-rc.2** 的子代理入口（0.2.2 起审批状态与回合/步进边界改由会话投影提供，契约测试已同步到新接口）。0.1.12 起 provider 选择改为显式白名单 `subagent → spawn → fork`，官方 `dsh-subagent-codex` 注册的外部 `codex` provider 不会被误选（仍可用 `DSH_COLLAB_SUBAGENT_PROVIDER` 覆盖，但外部 provider 会被拒绝）。0.1.13 适配 0.2.2-rc.5 的顶层 activation spec、`rootOf` 归属（回退 `isOwnedBy`）、`getProvider` 探测与 `interrupt(target, authority)`。0.1.14 适配 **DSH 0.3.0-rc.3 移除的 API**：本地 provider 改为 `continuable: true` 声明（`prepareContinuable` 已移除，旧宿主仍回退旧判断）；`ctx.tools.register(def, { when })` 已移除（工具执行器改为根注册表）→ 原生工具恢复全局注册并在 `execute(args, exec)` 中拒绝 subagent 调用方（`subagent-forbidden`），子代理创建后在子 agent 作用域 `ctx.tools.restrict({ deny })` 隐藏 `dsh_collab_*`；`SessionProjectionRegistry` 注入 `ctx.sessionData`（native 测试挂真实 `SessionDataService`）；Session 类与 `snapshotEvents` 移至 `dsh-session-store`/`dsh-session-data`。worker 长时间安静时只报告未确认，继续保留该任务的执行占用，收到官方结束后再回填结果；不会把旧结果交给后来派发的任务。0.1.16 验证 DSH 0.3.0-rc.4：升级指南索引中没有 v0.3.0-rc.3 条目（无登记的破坏性变更），248 项测试全过，插件在 rc.4 重启后为 active、`dsh_collab_send` dryRun 成功；`engines.dsh` 下界收紧为 `>=0.3.0-rc.4 <0.4.0`。Codex CLI 0.179.0 命令面不变。0.1.18 验证 DSH 0.3.0-rc.5 / Codex CLI 0.180.0：无 v0.3.0-rc.4 升级指南条目，253 项测试全过，rc.5 重启后插件 active、`dsh-task --models` 返回 ok；`engines.dsh` 下界收紧为 `>=0.3.0-rc.5 <0.4.0`。0.1.19 适配 DSH 0.4.0-rc.1：升级指南 v0.4.0-alpha.1/.2/.3 与 v0.3.0-rc.4 中涉及本插件的变更已处理——`agent/request-error` → `agent/request-finish`（必须在 `reason.kind` 为 error/aborted 时接管，成功 finish 调 `next()`）、`timer` 服务键 → `std:timer`、会话内容搜索 `controller.search` → `ctx.sessionSearch.search`（摘要取 `match.snippet`，`SESSION_SEARCH_*` 不可用错误码退回 list）；`engines.dsh` 下界收紧为 `>=0.4.0-rc.1 <0.5.0`，255 项测试通过。0.1.20 核对 DSH 0.4.0-rc.2 升级指南：仅新增「POSIX 新建文本文件默认 0644」（write/apply_patch、ctx.fs.writeText）一项，不涉及本插件（凭据写入显式 0600），无代码改动；`engines.dsh` 保持 `>=0.4.0-rc.1 <0.5.0`（该范围已接受 rc.2），本机 rc.1 上 255 项测试通过；本机尚未升级至 rc.2，未做 rc.2 真机验证。

审批和人工模型选择仍要求新鲜证据。事件缺口、读取失败或缓冲溢出会补缺或返回未确认，不会把缓存当作批准依据。增量回放与慢读缓冲各有 4 MiB 上限，不保留工具结果正文；任务自身的最终回答仍按原有方式返回。

只读访问 `GET /api/dsh-bridge/debug` 可查看 `observation` 的完整读取/观察/缺口/失败计数，以及 `routeAuditTail` 的读取字节与截断标志。模型审计的状态回显只解码最近 1 MiB，原始 JSONL 仍完整保留，可用于历史回溯。冷会话第一次载入仍可能较慢；这次修复针对重复读取，不代表 DSH 的其他界面或插件性能问题均已解决。

## 组件

| 目录 | 内容 | 说明 |
|---|---|---|
| `codex-plugin/` | Codex 本地市场插件包 | 标准 marketplace 结构（`.agents/plugins/marketplace.json` + 插件目录），含协作技能 `dsh-collab`；用 `codex plugin marketplace add` + `codex plugin add` 安装（Codex CLI 0.167 实测） |
| `mcp/dsh-mcp.mjs` | MCP 服务器（零依赖 Node） | stdio 传输（Codex `[mcp_servers]` 直连）+ Streamable HTTP 传输（`--http`，供 Secure MCP Tunnel / cloudflared 桥接 ChatGPT）；9 个工具：`dsh_task` / `dsh_sessions` / `dsh_task_status` / `dsh_task_cancel` / `dsh_review` / `dsh_read_file` / `dsh_approvals` / `dsh_approval_decide` / `dsh_models` |
| `harness/dsh-bridge.mjs` | DeepSeek Harness 宿主组合网关插件 | 提供 HTTP 网关（`/api/dsh-bridge/*`）、WS 推送、原生工具；管理编码/评审子代理，并把任务投递进已有会话。**必须装进 harness 宿主组合**（见下文） |
| `harness/session-target.mjs` | 会话目标的纯决策层 | 目标判定、候选挑选（0/1/N 不猜）、RemoteError→稳定 reason、基线切分、汇报选文。无 DSH import，可单测；`dsh-bridge.mjs` 依赖它，**源码手工部署时保留整个 `harness/` 目录** |
| `test/` | Node 行为回归测试 | `session-target` 纯函数单测 + `dsh-bridge` 路由级回归测试（假 DSH 运行时加载真实 bridge）。CI 每次都跑 |
| `templates/codex-mcp/` | 反向通道配置模板（**仅旧版 Codex**） | 把 Codex CLI 当 MCP 服务端挂进 DSH（得到 `mcp__codex__*` 工具）。Codex CLI 0.167 已移除 `codex mcp-server`，新版请改用官方 `subagent_codex`。见下文「反向通道」 |
| `cordis.patch.yml` | bundle patch | 把网关插件挂进 DSH 宿主组合；`dsh.bundle.patch` 指向它，所以 `dsh plugin add` 能自动 reconcile |

## 功能

- **派活**：`dsh_task` / `task.mjs`，任意工作目录（`--cwd`，不存在自动创建并注册为工作区）
- **接进已有会话**：`dsh_sessions` 只读搜索既有会话 → `dsh_task --session <id>` 把指令投递进去（`queue` 排队 / `steer` 插入当前回合）。**不新建会话、不新建工作区**；"找不到/接不上"一律返回稳定 reason 而不是静默新建
- **并行分工**：同目录多 lane（`--lane`）+ 跨目录天然并行
- **模型切换**：`fast`（deepseek-v4-flash）或 `pro`（deepseek-v4-pro），动态解析不写死
- **双向评审**：独立评审子代理与编码员分离，读磁盘真实文件、静态审查、**实际运行构建/测试验证可跑通**，输出结构化报告
- **Git 自动提交**：`--commit`，任务完成后在 cwd 自动 `git add -A` 并提交
- **跨任务记忆**：持久子代理会话 + 历史摘要注入（冷恢复失败自动降级为一次性执行，功能不中断）
- **任务管理**：`--list` / `--status <id>` / `--cancel <id> [--force]`
- **结果回传**：任务汇报直接回 Codex 对话（`--wait` 默认）；每个任务响应都回显 `target`，一眼看出是"新建"还是"接进哪条会话"

## 安装

### npm 安装（推荐）

前提：Node.js **20.11 或更新版本**、npm，以及已安装的 DeepSeek Harness（desktop 或 web profile）。本包提供插件和协作工具，DSH 本体需另行安装。

安装包名为 **`@whaletalk/dsh-codex-collab`**。可先查询 npm 已发布版本：

```sh
npm view @whaletalk/dsh-codex-collab version
```

下面两步分别安装 DSH 网关和 Codex 侧工具，两端都需要：

```sh
# 1) 网关插件装进 harness profile（自动 reconcile bundles，无需手工复制文件）
dsh plugin --profile desktop add @whaletalk/dsh-codex-collab
#    ↑ DSH 客户端用的就是 desktop profile；纯 Web 部署换成 --profile web

# 2) 全局 CLI + Codex 侧插件/MCP（Codex CLI 0.167 实测）
npm install -g @whaletalk/dsh-codex-collab
codex plugin marketplace add "<包内 codex-plugin 的绝对路径>"
codex plugin add dsh@dsh-local
codex mcp add dsh --env DSH_BRIDGE_URL=http://127.0.0.1:3080 -- dsh-mcp
```

**端口：把 DSH 桌面端固定为 3080（推荐）。** 网关挂在 profile 的 `webServer` 上；DSH 桌面客户端默认用**随机端口**（每次重启都会变），不固定的话 Codex 的 MCP 地址每次都要手工同步。在 `~/.dsh/profiles/desktop/cordis.patch.yml` 追加：

```yaml
- id: webserver
  name: '@deepseek-ai/dsh-host-webserver'
  config:
    host: 127.0.0.1
    port: 3080
```

然后重启 DSH。独立 `dsh web` 部署直接用 `dsh --profile web --port 3080`（不传时默认也是 3080）。验证（CLI 会自动读取本机凭据）：

```sh
dsh-task --models        # 能列出模型目录，说明网关、凭据与模型路由都可用
```

> **不要用裸 `curl` 做健康检查**：DSH 0.3.0-rc.4 起 `/api/dsh-bridge/*` 默认要求 Desktop Peer 鉴权，裸 `curl http://127.0.0.1:3080/api/dsh-bridge/status` 返回 **401 是预期的**，不代表插件没装（详见下文「本机网关鉴权」）。
>
> 换端口时同步改 Codex 侧：`codex mcp remove dsh && codex mcp add dsh --env DSH_BRIDGE_URL=http://127.0.0.1:<port> -- dsh-mcp`（或直接改 `~/.codex/config.toml` 的 `[mcp_servers.dsh.env]`）。

装完**必须重启 profile 进程**——`dsh plugin add` 改的是 bundles 列表与 node_modules，HMR 不监控这两处；**替换包内容也不会热重载**（ESM 缓存），只有重启进程才加载新版本。**升级要 DSH 侧与 Codex 侧两端同版本**：重启 DSH 后，还要**刷新 Codex 的 MCP 进程**（重开 Codex 会话）——Codex 的 MCP 子进程建立会话时启动，不会自动随 npm 包更新。

### 升级到新版本

```sh
# 将 X.Y.Z 替换成 npm 已发布的新版本号；两端使用同一版本
dsh plugin --profile desktop add @whaletalk/dsh-codex-collab@X.Y.Z
npm install -g @whaletalk/dsh-codex-collab@X.Y.Z
codex plugin add dsh@dsh-local     # 刷新 Codex 插件缓存到新版本（本地 marketplace）
# 保存当前工作后，重启 DSH profile（加载新插件）；再重开 Codex 会话，刷新它的 MCP 进程。
# MCP 地址因固定端口 3080 不变，不需要重新配置。
```

- **不要用"卸载 → 重装"**：卸载会把这个包从 `dsh.profile.bundles` 移除；重装后若没被重新选中，插件根本不会挂载（表现：`dsh-task --models` 报 `gateway-auth-failed` / HTTP 401）。真遇到了就在客户端插件页把它的开关打开。注意：正常挂载时**裸 curl 也会 401**（见下），所以要按 `dsh-task --models` 或插件页状态判断，别只看 401。
- **刚发布的版本约 24 小时内装不上**：profile 的 pnpm 带 `minimumReleaseAge` 供应链冷却（`ERR_PNPM_MINIMUM_RELEASE_AGE_VIOLATION`）。管理器会把它写进 `pnpm-workspace.yaml` 的 `minimumReleaseAgeExclude` 才放行；手工安装可临时加 `--config.minimumReleaseAge=0`。

> 本包只提供 bundle patch，不含 profile 之外的强依赖：`@deepseek-ai/dsh-tools` 是 optional peer，由 DSH 安装树在运行时提供。因此 `npm install` 不会去 registry 拉它，也不会因它缺失而报错。

### 本机网关鉴权（DSH 0.3.0-rc.4 起 / 0.1.17 起）

DSH 0.3.0-rc.4 起 `/api/dsh-bridge/*` 路由**默认要求 Desktop Peer 鉴权**。本插件不关闭、不绕过它：

- 网关为每条路由注册 `auth` 选择器：**没有桥接凭据头的请求仍交给 DSH Desktop 的原 Peer 登录**（浏览器/桌面客户端照常）；只有带正确凭据、且来自回环地址的请求才会被该路由放行。
- **本机凭据**由网关启动时按监听协议、地址、端口生成（随机 64-hex），写入 `~/.dsh-codex-bridge/<http|https>-<v4|v6>-<端口>.key`（Windows：`%USERPROFILE%\.dsh-codex-bridge\`，如 `http-v4-3080.key`）。它**只认回环地址**、且协议与端口必须完全匹配；每次启动自动生成新 key，旧 key 立即失效；插件卸载时删除。
- `dsh-task` / `dsh-review` 等 CLI 与 `mcp/dsh-mcp.mjs` **自动读取**该凭据并附加 `x-dsh-bridge` 头；只对 `http(s)://127.0.0.1:<port>` 或 `http://[::1]:<port>` 的 `/api/dsh-bridge/*` 发送。`DSH_BRIDGE_URL` 不接受非回环地址或带用户名的地址，也不会把凭据发往其它路径。
- **审批仍是独立凭据**：审批委托用 `X-Dsh-Control`（`~/.dsh-codex-approval/control.key`，可用 `DSH_APPROVAL_CONTROL_KEY_PATH` 覆盖）。网桥凭据不能批准任务，审批接口仍要求控制 key。
- **裸 curl 返回 401 是预期的**。健康检查请用会带凭据的 CLI：`dsh-task --models`（或 MCP 的 `dsh_models`）。
- 升级时两端同版本：DSH profile 装新版 → 重启 DSH（自动轮换本机凭据）→ 全局 npm/Codex 插件更新 → **重开 Codex 会话刷新 MCP 进程**（旧 MCP 进程不会自动加载新版本/新凭据）。

### 在 DSH 插件「发现」中找到本插件

本仓库根目录的 **`index.json`** 是一个符合 DSH 插件索引格式 v1 的索引源：中英文标题与描述、分类（编程与开发）、7 个标签（Codex、DeepSeek Harness、MCP、子代理、代码评审、多代理、结对编程）、关键词，以及已发布版本的 `engines.dsh` 与发布时间。

1. DSH 插件页 → **实验性插件** → 打开「自定义插件索引」（`@deepseek-ai/dsh-experimental-plugin-market-bundle`）→ **发现** → **添加索引源**
2. 填入以下任一地址：
   - `https://raw.githubusercontent.com/Whale-Talk/dsh-codex-collab/main/index.json`
   - 或 Git 源 `git+https://github.com/Whale-Talk/dsh-codex-collab.git`（读取默认分支根目录的 `index.json`）
3. 在卡片上点**安装** → 确认 → 重启 DSH。

本包同时提供 DSH 插件管理器的展示元数据（`locale/en.json`、`locale/zh.json`、`icon.svg`，以及 `bridge` 行自己的 locale 与图标导出）、npm `keywords`（`codex`、`deepseek-harness`、`dsh-plugin`、`mcp`、`subagent`、`code-review` 等）和 GitHub topics，方便在插件商店/索引中搜索到。

<details>
<summary>不想用 npm？仍可手工安装（源码方式）</summary>

### 1. DeepSeek Harness 网关（必需，后端）

把 **`harness/` 与 `codex-plugin/` 两个目录按原相对结构**一起复制到你的 dsh profile 目录（例如 `$DSH_HOME/profiles/web/` 下同时有 `harness/` 和 `codex-plugin/`），并在该目录的 `cordis.patch.yml` 中追加：

```yaml
- insert:
    - id: dsh-bridge
      name: './harness/dsh-bridge.mjs'
```

> 网关依赖同目录下的会话关联、审批和锁模块，并通过相对路径导入 `../codex-plugin/plugins/dsh/skills/dsh-collab/scripts/credentials.mjs`。**复制整个 `harness/` 与 `codex-plugin/` 并保留相对结构**，不要只挑 `dsh-bridge.mjs` 和 `session-target.mjs`。

重启 harness。默认共享工作目录为 `D:\Harness`，可用环境变量 `DSH_BRIDGE_WORKSPACE` 覆盖。验证（装好 MCP/CLI 之后）：

```sh
dsh-task --models
```

> 裸 `curl` / 未登录浏览器访问 `/api/dsh-bridge/status` 返回 **401 是预期的**（DSH 0.3.0-rc.4 默认要求 Desktop Peer，本机凭据由 CLI/MCP 自动附带）。

> 手工方式必须用相对路径（文件就在 profile 目录里）；npm 方式则用包子路径 `@whaletalk/dsh-codex-collab/bridge`，两者不要混用。

### 2. Codex 侧（二选一或都用）

**A. MCP 工具**：保留完整源码目录（至少 `mcp/`、`harness/`、`codex-plugin/` 保持原相对结构），用 Codex CLI 直接注册（等价于写 `~/.codex/config.toml`）。`dsh-mcp.mjs` 现在导入 `../codex-plugin/plugins/dsh/skills/dsh-collab/scripts/{gateway,credentials}.mjs`，不要只拷 `dsh-mcp.mjs`：

```sh
codex mcp add dsh --env DSH_BRIDGE_URL=http://127.0.0.1:3080 -- node "<项目绝对路径>/mcp/dsh-mcp.mjs"
```

等价的 `config.toml` 写法（手工改可读性更好）：

```toml
[mcp_servers.dsh]
command = 'node'
args = ['<项目绝对路径>/mcp/dsh-mcp.mjs']
startup_timeout_sec = 120
env = { DSH_BRIDGE_URL = "http://127.0.0.1:3080" }
```

重启 Codex 会话后出现 `mcp__dsh__*` 工具。

**B. 本地市场插件（技能形式）**：Codex CLI 0.167 起用官方 marketplaces 命令安装（本机实测通过）：

```sh
codex plugin marketplace add "<项目绝对路径>/codex-plugin"
codex plugin add dsh@dsh-local
```

`codex plugin list` 应显示 `dsh@dsh-local  installed, enabled  <版本>`。旧版 Codex（<0.167）仍可按 `~/.agents/plugins/marketplace.json` 的本地市场清单方式手工登记。

> ⚠️ 旧版 Codex Desktop 在 Windows 上存在插件技能不注入会话的 bug（[openai/codex#26037](https://github.com/openai/codex/issues/26037)、[#22078](https://github.com/openai/codex/issues/22078)）。0.167 实测本地 marketplace 已可安装并识别 `skills/`；技能仍不生效时**以 MCP 方式为准**。

> 0.1.17 起 `codex-plugin/plugins/dsh/skills/dsh-collab/scripts/` 里的 `gateway.mjs` 与 `credentials.mjs` 自包含（不再导入仓库 `harness/`），Codex 插件缓存可以独立复制运行；手工部署仍要**保留同一个 `codex-plugin` 插件目录内部的相对路径**，不要只挑单个脚本。

### 3. ChatGPT 普通聊天区（可选，受账户限制）

ChatGPT 不能直连 localhost MCP。官方通道是 [Secure MCP Tunnel](https://github.com/openai/tunnel-client)：

1. 在 `https://platform.openai.com/settings/organization/tunnels` 创建隧道（需组织上下文），创建 Runtime API key；
2. 启动本地 HTTP MCP：`node dsh-mcp.mjs --http 127.0.0.1:4800`；
3. 启动隧道客户端（含 `HTTPS_PROXY` 环境变量若需代理）：

```bash
tunnel-client init --sample sample_mcp_remote_no_auth --profile dsh --tunnel-id tunnel_xxx --mcp-server-url http://127.0.0.1:4800/mcp
tunnel-client run --profile dsh
```

4. ChatGPT → 设置 → Connectors 中连接。

> 注意：写入型 MCP 工具对 ChatGPT 个人订阅（Plus）的开放度存在产品级限制，此路径仅供有能力/有组织的账户使用。

</details>

## 使用

**Codex 工作区会话**（MCP 工具就绪后）：

> **新建子代理**：用 dsh_task 让 DeepSeek 生成一个随机密码 CLI + 测试 + README，放在当前项目目录，完成后你用 dsh_read_file 验收，再 dsh_review 评审
>
> **接进原对话**：先用 dsh_sessions 按标题找到用户正在用的那条会话，再用 dsh_task 带 sessionId 把下一步指令投递进去（不要新建会话）

**MCP 工具**（Codex 侧首选，工具名带 `mcp__dsh__` 前缀）：

```jsonc
// 1) 找到会话（只读）
dsh_sessions({ "query": "按文档启动OKX策略实验计划" })
// → { "items": [{ "sessionId": "session-example-…", "snippet": "按文档启动OKX策略实验计划",
//                 "agentAvailable": true }], "matchedBy": "list" }

// 2) 排队派活，记录返回的 taskId（来源必须显式传当前 Codex 对话 id）
dsh_task({ "instruction": "继续推进第 3 步…", "sessionId": "session-example-…", "originThreadId": "<当前 Codex 对话 id>", "deliver": "queue", "wait": false })

// 3) 当前源码支持：向正在运行的父任务补充（需控制凭据与投递能力）
dsh_task({ "instruction": "给原任务补充验收要求…", "sessionId": "session-example-…", "originThreadId": "<当前 Codex 对话 id>", "deliver": "steer", "parentTaskId": "<上一步 taskId>", "wait": false })
// 返回的是补充回执；最终结果仍按原 originThreadId + 父 taskId 查询。父任务尚在排队或已结束时不能 steer。
```

**命令行**（npm 安装后直接用；源码方式用 `node <脚本路径>`）：

```bash
# 新建子代理（默认行为）
dsh-task --in "<指令>" --cwd "<目录>" [--lane backend] [--model fast|pro] [--commit]

# 接进已有会话：先找（或先空跑验证），再派
dsh-task --sessions "<标题关键词>"                    # 只读列候选，拿 sessionId
dsh-task --dry-run --find "<标题关键词>"               # 只解析目标、回显命中，不投递任何消息
dsh-task --in "<指令>" --session "<sessionId>" --origin "<当前 Codex 对话 id>"
# 当前源码：补充一条正在运行的父任务；--parent 同时选择 steer
dsh-task --in "<补充>" --session "<sessionId>" --origin "<当前 Codex 对话 id>" --parent "<父 taskId>"
dsh-task --in "<指令>" --find "<标题关键词>" --origin "<当前 Codex 对话 id>" # 唯一命中才派；否则退出码 4

dsh-review --cwd "<目录>" [--diff git|@文件|"diff文本"] [--focus "<重点>"]
dsh-task --list | --status <taskId> | --cancel <taskId> [--force]
```

**已有会话派活**（对应"接进我正在用的那条对话"）：

```bash
# 1) 找到（只读，不创建任何东西）
dsh-task --sessions "按文档启动OKX策略实验计划"
# → {"items":[{"sessionId":"session-example-…","snippet":"按文档启动OKX策略实验计划",
#              "agentAvailable":true}],"total":1,"matchedBy":"list"}

# 1b) 没命中时会给近似候选（按标题相似度 + 最近更新排序），换词重查或改用 sessionId——
#     绝不要发一条消息去"试探命中"（它会落进对方会话并跑成回合，污染对话）
dsh-task --dry-run --find "量化框架"
# → {"resolved":false,"reason":"session-query-empty",
#    "candidates":[{"sessionId":"1c0f99f8-…","snippet":"你是一个量化研究项目的技术","score":0.333}, …]}

# 2) 接通（投递进那条会话；这一轮的助手回复作为汇报返回，只回报本轮新增文本）
dsh-task --in "<继续推进的指令>" --session "session-example-…" --origin "<当前 Codex 对话 id>"
```

`matchedBy` 说明"找到"走了哪条路：`search` = 会话搜索索引；`list` = 索引被部署禁用时退回遍历列表 + 标题投影（都不激活 Agent）。

**`delivered` 与排队语义**（重要）：`prompt` 一旦被目标会话接受，就表示消息**已经进了它的队列**，响应里会带 `delivered: true`；此后即便我们的观察超时（会话可能正跑一个很长的回合），也**不要重发**——重发会让同一份内容在用户会话里出现两次。已接收的 `queue` 任务未在 120s 内开跑只记 note；带来源任务必须观察到自身回合结束，观察窗口到期而证据不足时返回 `unknown` + `resend:false`（不把观察超时当执行失败）。有效审批委托按其授权窗口观察。

失败返回稳定 `reason` 且**不创建任何会话/工作区**：`session-query-empty`（没命中，附 `candidates`）、`session-ambiguous`（多条命中，附 `candidates`）、`session-not-found`、`session-busy`、`session-writer-held`（会话被别的写入方占用）、`session-archived`、`session-not-accepted`（仅当 prompt **未被接受**）、`session-timeout`、`session-cancel-refused`（取消会话目标默认被拒，需 `--force`）。

## 反向通道：让 DSH 调用 Codex

上面的链路都是 **Codex → DSH**。反过来的 **DSH → Codex** 也能做，但要分清两种含义：

| 含义 | 可行性 |
|---|---|
| 让 DSH 调用 Codex（把 Codex 当执行器/评审员） | ✅ 新版用官方 Codex 子代理（方案 A）；旧版 Codex（≤ 0.1xx）还可用内置 MCP 反向通道（方案 C） |
| 让 DSH 往你**正开着的某条 ChatGPT/Codex 对话**里插一条消息、就地开一轮 | 本插件尚未提供桌面附着与空闲唤醒通道 |

来源对话 ID 与任务 ID 解决的是**派活结果归属**，不等于附着或唤醒桌面聊天。下述反向后端会启动它们自己的 Codex 会话；官方子代理的完成通知回到 DSH 父会话。当前本机桌面附着的历史探测见下文 M0 记录，不能据此推断所有平台或未来版本的能力。

### 方案 A：官方 Codex 子代理（新版首选）

`@deepseek-ai/dsh-subagent-codex` 是 DSH 官方包：由 DSH 直接驱动 Codex CLI，提供全局工具 **`subagent_codex`**，每次任务新建临时 Codex 线程，完成后回传答案或失败信息，不支持给这次子任务续聊。本插件与它共存——Codex → DSH 派活、queue/steer、来源绑定与审批委托继续由网关负责。

官方运行时是**独立可选依赖**，本包不会自动安装它。应选择与当前 DSH 宿主配套的版本；例如宿主为 `0.4.0-rc.2`：

```sh
dsh plugin --profile desktop add @deepseek-ai/dsh-subagent-codex@0.4.0-rc.2
```

Codex 侧仍使用我们的 `dsh` 协作插件和 MCP/CLI，无需另装一个同名官方插件。首次使用请按[集成指南](docs/OFFICIAL_CODEX_SUBAGENT.md)检查登录、模型与权限；[配置片段](templates/codex-subagent/cordis.patch.yml)只覆盖官方 provider，不重复注册工具。

### 方案 B：worker 里直接跑 `codex exec`

```powershell
codex exec "把刚才的 diff 审一遍，只回结论" --cd E:\proj
```

一次性、零协议改动；代价是每次都是新会话（无跨轮记忆），且需要执行 shell 的权限。

### 方案 C：旧版 Codex 的 MCP 反向通道（可选，仅 Codex CLI ≤ 0.1xx）

Codex CLI **0.167 已移除 `codex mcp-server`**（`codex help mcp-server` → `unrecognized subcommand`），因此本包自 **0.1.12 起不再内置**这条通道；新版请用方案 A。仍在使用旧版 Codex CLI（约 ≤ 0.1xx）的用户，可按 [`templates/codex-mcp/`](templates/codex-mcp/README.md) 把下面这段 `insert` 合并进 profile 的 `cordis.patch.yml`（装完重启 profile）：

```yaml
- insert:
    - id: codex-mcp
      name: '@deepseek-ai/dsh-mcp-client'
      config:
        serverName: codex
        transport: stdio
        command: codex                 # 跨平台：SDK 用 cross-spawn，Windows 的 .cmd 垫片也能解析
        args: ['mcp-server']
        failOnStartupError: false      # 没装/没登录 Codex 只是没这批工具，不会拖垮 harness
        toolCallTimeoutMs: 600000      # 默认只有 60s，Codex 跑一轮常常不够
```

- 前提：`codex --version` / `codex mcp-server --help` 能跑（旧版 Codex）。
- 想单独用反向通道（不装本插件主体）可以用独立模板 [`templates/codex-mcp/`](templates/codex-mcp/README.md)。
- 装完需**重启 profile 进程**；连接失败只是这批工具不出现（日志里有原因）。

> 注意：插件自带的 `dsh_collab_send` / `dsh_collab_review` 是 **DSH 侧入口**，只回到同一个网关，**不经过 Codex**。要"叫 Codex 干活"用上面 A/B/C；本包的来源绑定与结果查询不代表能自动唤醒当前 Codex 桌面对话。

## DSH → Codex 收件箱（桌面自动唤醒：blocked）

目标形态是"DSH 主动往 Codex Desktop 正在用的那条聊天发一条消息，并让它开始处理"。**M0 实测本机做不到**：桌面 app-server 以默认 `stdio://` 启动、端点归 `ChatGPT.exe` 私有，既没有 `--listen` 出的 ws/TCP 端点，也没有文档所说的 app-server 控制套接字——详见 [`docs/codex-desktop-attachment-evidence.md`](docs/codex-desktop-attachment-evidence.md)。

因此先交付可独立验证的一半（用法见 [`docs/DSH_TO_CODEX_INBOX.md`](docs/DSH_TO_CODEX_INBOX.md)）：

```bash
node mcp/codex-desktop-probe.mjs --schema        # 只读能力探针：还要不要继续谈唤醒，看它
node mcp/codex-inbox.mjs capabilities            # 能力如实上报：deliveryMode=inbox, canWakeIdle=false
node mcp/codex-inbox.mjs bind --binding <id> --thread <codexThreadId> [--source <DSH会话id>]
node mcp/codex-inbox.mjs send --binding <id> --text "<正文>" [--key <幂等键>]
node mcp/codex-inbox.mjs pending                 # Codex 侧/用户主动来读
```

- 收件箱：追加型事件日志 + **单把独占写锁**（幂等检查 / seq 分配 / 绑定更新 / 追加都在锁内）。
  锁是 `<root>/.write.lock` 这个共享路径上的**一次原子独占创建**（硬链接发布 / `wx`），谁创建成功谁进临界区；
  **在线竞争期间绝不自动回收**（"检查共享路径再删除"无法原子化，会删掉别人刚建的新锁）。
  持有者活着 → 有限等待后 `lock-timeout`；持有者已死 → **二次确认**后 `lock-stale-holder`；元数据不可确认 → `lock-unverified-holder`；
  后两者都是**可恢复错误 + 人工清理**（文档给了步骤），宁可阻塞也不冒双写者风险。
  追加前修复**记录边界**，残尾不会吞掉后续写入；状态机 `queued → delivered → acked`（另有 `failed` / `delivery-unknown`）；
  存储损坏明确报错，不伪装成空收件箱。
- **未绑定一律拒绝**，不猜目标、不从最近使用里挑默认；授权线程 ID 只存在于本地绑定，不作为发布默认值。
- CLI 参数严格：带值旗标缺值或未知旗标一律 exit 2，且在打开存储之前拒绝。
- 明确不宣称：**自动唤醒、观察回合事件均未实现**；死持有者需人工清理（非自动恢复）、断电级持久性、
  跨机（网络文件系统）锁语义均未验证/不自动（见用法文档 §4）。
- 现有六个 MCP 工具与 `dsh_collab_send` 语义未改动。

验证：`node test/codex-outbox.test.mjs`（24 项，含真多进程并发、6 进程压测、活持有者期间零写入）、
`node test/codex-inbox-cli.test.mjs`（6 项）、`node test/codex-desktop-probe.test.mjs`（11 项，含采集层失败判定）、
`node mcp/codex-desktop-probe.mjs --schema`（现场能力报告）。

## 来源关联：Codex 对话 → 任务 → 结果（跨回合精确收取）

"本来就是 Codex 驱使 DSH 派活"这件事现在有**显式身份**了：派活时带上发起对话 id（`originThreadId`），
网关在**执行前**把「来源对话 → taskId → 执行目标」持久落盘；之后任何回合（哪怕是新的 MCP 进程、网关重载后的新实例）
都能按 `originThreadId + taskId` 精确取回这次任务的结果。详见 [`docs/CODEX_DSH_TASK_REPLY_PLAN.md`](docs/CODEX_DSH_TASK_REPLY_PLAN.md)。

```bash
# 派活（MCP 工具 dsh_task / dsh_review 的 originThreadId 参数同理，必须显式传当前对话 id）
dsh-task --in "<指令>" --cwd "<目录>" --origin "<当前 Codex 对话 id>"

# 下一个回合：只凭来源找回 taskId，再精确取结果
dsh-task --my-tasks --origin "<当前 Codex 对话 id>"
dsh-task --status "<taskId>" --origin "<当前 Codex 对话 id>"
```

- **持久关联记录**：`{originThreadId, taskId, target, status, createdAt, updatedAt, delivered, result/error}`，
  追加型 JSONL + 与收件箱**同一套独占写锁**；位置在用户数据目录 `~/.dsh-codex-task-assoc/<namespace>/bindings.jsonl`
  （`DSH_CODEX_TASK_ASSOC_DIR` / `DSH_BRIDGE_ASSOC_NAMESPACE` 可覆盖；**测试全部用临时 root，绝不默认写仓库**）。
  namespace 是**校验过的短标识**且 origin/taskId 从不参与路径拼接；日志追加 + taskId 全局唯一 ⇒ 多个网关不会互相覆盖记录。
- **绑定不可改投**：同一 taskId 换来源直接拒绝；`originThreadId` 必须是合法非空字符串——**字段未传**才是旧的无关联模式，
  显式给空串 / null / 纯空白 / 非字符串一律在执行前拒绝（`invalid-origin`），绝不静默回落或改用环境变量。
- **执行前落盘**：首次持久绑定失败就**不启动 DSH 执行**（绝不出现"执行了却没绑定"）；终态/失败/取消/交付确认都写回。
- **派活前只读核验网关能力**：`/status`、`/tasks`、`/debug` 上报 `capabilities.originBinding.supported`；
  MCP/CLI 带来源时必须先确认它为 true（**不靠包版本猜**）——旧网关会忽略 `originThreadId` 却照常返回 accepted，
  从而产生未绑定任务，所以不支持时**零执行拒绝**。旧的无来源调用完全兼容。
- **会话任务的结果归属**（带来源时）：不能再用"派发前基线 + 全会话 idle"（那会把别的请求的输出算给当前 taskId）。
  改用 `prompt.requestId`（=taskId）→ DSH 的 `user/message.source.rpcId` → 按 `seq` 有序跟踪未闭合回合 → 只收**自己那个 turn** 的助手文本，
  并且**只有该 turn 的 `turn/end.reason.kind === 'completed'` 才算成功**（其余 aborted/blocked/error/max-tokens/interrupted/forked 是明确失败，
  部分文字放 `partialResult`）。follow 开场的 `snapshot.records` 也会被检查（快任务可能已经跑完）；`api-session/status` 只当作"读一次日志的机会"，
  **不是**完成证明。落盘并回显（内存分支与恢复分支都给）：`requestId`（=taskId）与匹配到的 `dshTurn`；
  `turnEndKind`/`partialResult` 以及未确认时的 `resend`/`note` **只在活任务的内存响应里**出现（不在持久记录里；
  重启后非终态记录由恢复分支合成 `unknown` + `resend:false`）。
- **带来源的 `steer` 是父任务补充回执**：必须显式给同来源、同会话且正在运行的父 `taskId`，并有控制凭据。回执只报告自身是否被观察、是否偏离目标回合；不承载父结果、不成为审批 owner。旧网关没有 `capabilities.delivery` 时，客户端在派活前拒绝。
- **没有证据就是未确认**：无匹配 `rpcId` 的终态、quiet/预算到期 → `status:"unknown"` + `resend:false`，绝不猜 done、绝不重发。
- **网关必须回显并匹配 `originThreadId` 才算确认绑定/取值**：能力检查通过≠这次绑定成功（网关可能中途重载/旧 handler）。
  未确认时 MCP/CLI 都按"未确认 + 禁止重发"上报（CLI 退出码 8），**不返回**那种响应里的结果。
- **读结果必须匹配来源**：缺来源 → `origin-required`、错来源 → `origin-mismatch`（内存与重启后一致，`/cancel` 同样检查），
  **绝不返回别的对话的结果**；只有真正未关联的旧任务保持"只给 taskId"兼容查询。
- **同一通道（cwd+lane，评审=目录）同时只允许一个在途任务**：第二个明确 `worker-bucket-busy` / `reviewer-bucket-busy` 拒绝——
  完成事件只能归属到通道里最老的那个任务，并发派活会让结果归属变成猜测。不同 lane/目录仍并行；上一任务结束后可继续复用同一子代理。
- **恢复边界**：已完成结果在网关重载/新实例后仍能按 `origin+taskId` 取回；**没跑完**的任务（精确查询或只给来源列表）一律返回
  `status: "unknown"` + `resend: false`（执行/交付状态未能确认，保留已知 `delivered` 与原目标），**不谎报完成、不自动重发、不去猜 DSH 最近助手文本**。
  内存 200 条上限只淘汰**终态**任务（活任务永不被挤掉），持久记录不受影响。
- 不按"最近/标题/时间"猜发起对话；`taskId` 是关联标识，**不是授权凭据**，也不等于线程 id。
- **自动唤醒仍然 `false`**：来源关联解决的是"派活回报精确归属"，不是"唤醒空闲桌面聊天"。

验证：`node test/codex-r1-contracts.test.mjs`（8 项：非法来源零执行、已关联任务缺/错来源拒绝、通道 busy、旧网关零执行拒绝、能力上报、
能力通过但未确认来源 → 未确认+禁止重发、列表 unknown 语义、CLI 严格参数）、
`node test/codex-session-correlation.test.mjs`（8 项：真实 SDK 字段的请求↔回合关联：排队请求忽略先前回合、只有自己 turn/end 才完成、
error/blocked 不得 done、snapshot.records、重复投递不串文本、快照缺前半段回填、无匹配 rpcId → 未确认、无有效父任务的 steer 拒绝）、
`node test/codex-association-e2e.test.mjs`（3 项：**真实 HTTP + 独立 MCP 进程 + 独立 CLI 进程** 的跨回合收取与重启恢复）、
`node test/codex-associations.test.mjs`（13 项：存储/不可改投/来源校验/失败不泄漏 record/跨重启/命名空间隔离/真多进程并发/任务表淘汰）、
`node test/dsh-bridge.test.mjs`（13 项：非法来源 400、执行前落盘、新实例恢复、200+ 记录、存储故障拒绝派活）。

## 审批委托：Codex 接手 DSH 单次审批（needs-approval 闭环）

当 DSH 执行需要一次审批（沙箱升级等）而你不在电脑前时，受委托且正在等待/处理任务的 Codex 对话可以**逐次**决定。前提是网关与客户端都已加载支持该功能的版本，控制凭据、委托范围与租约有效；它不会自动唤醒空闲的 Codex 聊天。超出范围、证据不足、断线/过期时交还人工链。

```bash
# 0) 只做一次：离线初始化控制凭据（仓库/工作区之外的私有目录；raw key 不回显、不上线）
dsh-task --approval-key-init          # 轮换：--approval-key-rotate（= 撤销全部旧 grant）

# 1) 派活时显式开启委托（grant 与 task+origin 绑定**先于** prompt；任何失败=零派活）
dsh-task --in "<指令>" --session <会话id> --origin <当前对话id> --delegate [--authorization "本次授权范围"]

# 2) 任务在等审批时以退出码 9 及时返回（非终态）→ 取真实动作 → 单次决定
dsh-task --approvals --origin <id> --task <taskId> --grant <grantId>
dsh-task --approve <approvalKey> --origin <id> --task <taskId> --grant <grantId> --fingerprint <fp>
# 3) 继续收结果（等待期间认证续租；长任务可 --renew-grant 在原窗口内显式续期）
dsh-task --status <taskId> --origin <id> --grant <grantId> --status-wait
```

- **MCP**：`dsh_task { delegate: true, authorization }`、`dsh_approvals { originThreadId, taskId }`、`dsh_approval_decide { originThreadId, taskId, approvalKey, grantId, fingerprint, decision }`、`dsh_task_status { wait: true, grantId }`、`dsh_models { force? }`（工具集 6 → 9：旧 6 个原样保留 + 审批 2 个 + 模型目录 1 个）。委托派活/状态响应带**非秘密** `grantId`/`grantExpiresAt`/`grantLeaseUntil`，等待循环据此**自适应认证续租**（短租约也不会过期，不扩大永久授权）。
- **动态模型路由（第五轮新功能，`model:auto` 默认；0.1.17 调整选模时序）**：插件管理的任务（编码/评审子代理、有明确来源的普通会话 queue 任务）在**派活前**从本机**已注册** provider 目录里选模型，并在模型失效时有界切换：
  - 输入：`model` 支持 `auto`（默认）/`fast`/`pro`（兼容偏好）/`default`（继承当前选择）/精确模型 id；精确指定可配 `provider`（跨 provider 同名模型**不合并**，缺 provider 时明确拒绝并给候选）；`modelFallback:false` 关闭本任务切换（精确指定默认固定）。
  - **四个入口同一契约**：HTTP `/api/dsh-bridge/task`、`/api/dsh-bridge/review`、MCP `dsh_task`/`dsh_review`、CLI `task.mjs`/`review.mjs`（`--session`/`--find`/`--cwd` 三种目标一致；评审与编码同 kind=review/worker 语义，评审也支持 `--origin`、模型预检与逐次 status 来源核对）。原生工具 `dsh_collab_send`/`dsh_collab_review` 走同一任务级机制。`provider+model` 是**一对身份**，任何入口都不会只发一半。
  - 只读目录：`GET /api/dsh-bridge/models`、MCP `dsh_models`、CLI `dsh-task --models`；`capabilities.modelRouting` 供客户端**预检**（旧网关遇到新语义零派活）。
  - 归属与恢复：首请求用官方 `agent/inbox/claimed` 按派活前登记的 requestId 认领（不靠事后日志）；失败只用**稳定 failure.code** 分类；默认最多 3 个不同候选、每候选与整任务都有时限；用户取消/安全拦截/审批拒绝/工具错误/未知异常**不**靠切模型绕过。设计上支持同 turn/step 内的有界切换（不重派 prompt、不新建 child、不重跑已执行工具），但 **0.1.17 未实测这条切换路径**。
  - 边界：目录可见 ≠ 凭据/额度/远端健康已验证（没有质量/价格评分，`toolUpdate` 不是"支持工具"布尔）；不复用 `selectModel`/`saveSelection` 改全局默认；复用已有子代理时，只在 `agent/inbox/claimed` 验证归属（rootOf / expectedOwner）通过后才同步调用 `agent.model.select`，不写用户会话或全局 preset；任务收口时**条件恢复**用户原选择（人类后选的模型优先）。
  - 0.1.17 选模时序：新建 worker/reviewer 在 `startActivation` / `startContinuable` 的 `agentOptions` 里带完整 `provider+model`（含 Flash 编码任务触发默认 Pro 独立评审），不再等到 `agent/request` 才第一次覆盖（DSH 0.3 在请求前就快照模型）。**未覆盖、不宣称已实测**：同一 turn/step 内模型故障后的自动切换；给已有会话强制换模型。
  - 证据：[docs/DSH_MODEL_ROUTING_M0_EVIDENCE.md](docs/DSH_MODEL_ROUTING_M0_EVIDENCE.md)；审计（稳定 code，无正文/密钥）落 `<assoc>/model-routing.jsonl`，任务状态可查 `route` 与 `routeAudit`。
- **认证**：`X-Dsh-Control` 传**私有 raw key**（MCP/CLI 内部读取；服务端只存域分离单向摘要，**摘要不能用于登录**）；缺 key = 能力关闭；不存在未认证的 enable/bootstrap/领 token 路由。
- **授权**：`origin/task/session/callId` 只是定位符，**不构成授权**；真正的授权 = 绑定 task/origin/session/版本/期限的不可变 grant + 服务端按**不可变宿主快照**核对的指纹 + 单次状态机 + 审计写成功才放行。审批查询/决定必须显式带 `originThreadId`+`taskId`（服务端硬核对，绝不跨来源泄露）。
- **投递控制 queue / steer（第四轮新功能）**：DSH 忙时不再只有一个"busy 拒绝"——Codex 可按任务关系**自己选择**：
  - `queue`（默认）：排进**官方原生 FIFO**，当前任务完成后执行；忙时也可靠接收（202），每个任务有独立 taskId/requestId/回合/结果，互不覆盖。官方 `claim()` 一次只取一条 next-turn（`dsh-agent-loop:103-109`），所以排队任务各自独占自己的回合。
  - `steer`：作为**补充回执**插进**显式父任务**的当前回合（官方 `next-step`，同 turn 被消费）。必须给 `parentTaskId`（可选 `expectedTurn`），父必须同 origin/同会话**正在执行**；回执有独立 taskId/observedTurn，**不签发也不扩大父 grant、不成为审批 owner、不伪装独立结果**（`resultScope: parent-task`），父任务的最终结果仍归父任务。
  - 由 Codex 在工具参数里显式选 `deliver`（服务器**不按关键词猜**急迫程度）；`--steer` 兼容保留但语义改为"父回执"。HTTP/MCP/CLI/DSH 原生工具都支持；steer 复用既有离线控制 key 做内部鉴权（MCP/CLI 自动带头，**缺凭据零插入**），旧网关缺 `capabilities.delivery` 时**零派活**拒绝。旧无来源 queue 路径行为不变（忙锁保持）。
  - 官方契约证据：[docs/DSH_DELIVERY_M0_EVIDENCE.md](docs/DSH_DELIVERY_M0_EVIDENCE.md)（真实 SDK 队列顺序/消费时机/竞态）。
- **语义边界**：只 `approve-once`（官方唯一许可，且由那一次调用消费）；官方 ask 身份必须唯一认领（同 callId 两次 ask = 两条独立 pending、两次独立决定）；`next()` 交还人工、绝不吞链；**完整执行身份**（toolName/root/parent/cwd/真实参数 + 日志实时 turn/step）任一变化即拒绝旧审批，身份拿不到时明确 unsupported 而不放行；有效认证委托按 **grant 有效期**观察（不被 quiet/总预算误收口），失联/撤销/到期后有界退出并交还人工；`needs-approval` 保持父任务在途及审批所有权；带来源的新 queue 可排队，旧无来源路径仍保留忙锁；活跃审批绝不重复列进 `unanswerable`（重启恢复语义不变：submitted→decision-unknown、未决定→unanswerable）；到期/失联/取消/卸载/内部错误 → 有界收口或 `next()` 且**先关闭可答状态**（迟到批准被拒），**绝不凭超时放行**；自己不写 `approval/asked|decided`；官方 `decided` 的 outcome 决定状态（cancelled/rejected 绝不算批准，reject 的终态是 `rejected` 而非 `confirmed`）；不动 `approval/policy`/preset/never。
- **如实报 false 的能力**：worker 子代理目标（child 身份未证明，委托派活前拒绝）、PTC（callId/root 未证明，嵌套调用一律 `next()`）、空闲自动唤醒（仍 blocked）。
- **加载前提**：答复者是宿主 bundle 插件——**安装更新包 + 重启 profile** 后才在真实桌面生效。
- 详见 [docs/DSH_APPROVAL_DELEGATION.md](docs/DSH_APPROVAL_DELEGATION.md)；官方接口取证见 [docs/CODEX_DSH_APPROVAL_M0_EVIDENCE.md](docs/CODEX_DSH_APPROVAL_M0_EVIDENCE.md)。

## 环境变量

| 变量 | 默认 | 说明 |
|---|---|---|
| `DSH_BRIDGE_URL` | `http://127.0.0.1:3080` | 网关地址。**必须是回环地址**（`127.0.0.1` / `[::1]`；带用户名或非回环会拒绝发凭据）。**建议按上文把 DSH 桌面端固定到 3080**；不固定时它是 GUI 的随机端口，每次重启都会变 |
| 本机网关凭据文件 | `~/.dsh-codex-bridge/<协议>-<地址族>-<端口>.key`（如 `http-v4-3080.key`） | 0.1.17 起由网关按监听协议/地址/端口自动生成并随启动轮换（64-hex）；CLI/MCP 自动读取并附带 `x-dsh-bridge`，**不要手工传给其它主机**；与审批的 `X-Dsh-Control` 相互独立 |
| `DSH_COLLAB_SUBAGENT_PROVIDER` | 自动（`subagent → spawn → fork`） | 强制指定 worker/reviewer 使用的 subagent provider；外部 provider（如官方 `codex`）不允许，仍会回退到白名单 |
| `DSH_BRIDGE_WORKSPACE` | `D:\Harness` | 网关默认共享工作目录 |
| `DSH_BRIDGE_ROOT` | `D:\Harness` | `dsh_read_file` 相对路径基准 |
| `DSH_BRIDGE_HISTORY` | 多级降级 | 协作历史文件位置（默认 D 盘 → 用户目录 → 临时目录逐级降级） |
| `DSH_BRIDGE_SESSION_DISPATCH_TIMEOUT_MS` | `120000` | 未开跑的观察阈值；prompt 已被接受时仅提示排队，不据此判执行失败 |
| `DSH_BRIDGE_SESSION_QUIET_TIMEOUT_MS` | `600000` | 安静观察阈值；带来源任务缺少自身 turn/end 时只能报 unknown，不能据此判完成；有效委托不因 quiet 提前收口 |
| `DSH_BRIDGE_SESSION_TOTAL_TIMEOUT_MS` | `3600000` | 单个会话任务的总预算 |
| `DSH_CODEX_TASK_ASSOC_DIR` | `~/.dsh-codex-task-assoc` | 任务关联记录的存储根（**默认只在用户目录，绝不写仓库**） |
| `DSH_APPROVAL_CONTROL_KEY_PATH` | `~/.dsh-codex-approval/control.key` | 审批控制凭据文件（**仓库/工作区之外**，64-hex；宿主与 MCP/CLI 内部读取，HTTP 以 `X-Dsh-Control` 传私有 raw key）。缺文件或格式不合规=审批能力关闭 |
| `DSH_APPROVAL_DIR` | `~/.dsh-codex-approval` | 审批 grant/审计存储根（JSONL；测试用独立临时根） |
| `DSH_BRIDGE_ASSOC_NAMESPACE` | `default` | 关联记录的命名空间（`[A-Za-z0-9._-]{1,64}`）；多 profile 可各自一个来分隔存储 |

## 已知限制

- 网关插件需要 `webServer` 服务（由 `dsh-web-app` 提供），因此**只能挂 web / desktop profile**；headless profile 会一直 pending。session 目标还需要 `sessionController`——它由组合**异步注册**（`webserver → web-runtime → connection → file-upload → session-controller`），所以插件是惰性取用，注册前调用会返回 `session-controller-unavailable`（稍后重试即可）
- **`sessionController.search` 可能被部署禁用**（`session-query` 索引 `openAt: "never"`）。此时按标题查找自动退回 `list`（读持久化 header + 标题投影，同样不激活 Agent），响应里的 `matchedBy` 标明走了哪条路
- **不能投递进子代理会话**：`resolveAgent` 对 subagent 路由拥有的会话返回 `session-busy: owned by subagent routing`；只能接普通会话
- `POST /api/dsh-bridge/sessions {"create": true, "cwd": "..."}` 可新建一条空白会话（探针/一次性任务用），它不会碰任何已有会话
- **带来源的会话任务支持多个 queue**，各自绑定请求和回合；旧无来源任务仍有忙锁，并拒绝与带来源任务在同一会话混用。补充必须指定正在运行的父任务；无法逐项安全撤回队列/回执时拒绝取消，避免清掉别人的队列。
- **冷会话可能接不上**：DSH 激活 Agent 需要会话投影（`Agent activation requires a projected Session observation`），未激活的会话会返回 `session-not-activatable`；归档会话的回合会以 `blocked` 收口（`session-archived`）
- **评审不支持会话目标**：评审员必须与编码会话隔离，"独立评审"才成立
- session 目标不使用 `cwd`/`lane`/`model`/`--commit`（会话自带这些语义），传了会被判 `invalid-target`
- 网关重启会丢失内存中的任务表（含 session 观察器），这是既有设计；**但来源关联任务的终态结果在持久记录里**，重启后仍可按 `origin+taskId` 取回；没跑完的会明确返回 `unknown` + `resend:false`（不谎报、不重发）
- 关联记录只对**显式带 `originThreadId`** 的派活生效；不带来源的旧任务是"无关联"的（只能按 taskId 查活在内存里的状态，查询到就返回 0，查不到退出码 6）
- 恢复路径**不重新观察**已失去运行时上下文的活任务（未实现），因此这类任务只能得到 `unknown`；要去现实里确认就自己去看目标会话/工作目录——**不要重发**
- **同一通道同时只允许一个在途任务**（含评审：同一目录一个）：第二个被 `worker-bucket-busy` / `reviewer-bucket-busy` 拒绝，避免完成结果被猜给错误的任务。这是为了保护结果归属，代价是"同 lane 快速连发"需要等前一条结束（或换 lane）
- **MCP 侧用 `fetch` 调网关**：若网关端口落在 fetch 规范的禁用端口（`1/7/9/…/6000/6665-6669/6697/10080` 等），undici 会直接以 `bad port` 拒绝连接（表现为"网关在跑但 MCP 全部失败、且没有任何网关日志"）。默认端口（3080 / GUI 端口）不受影响；CLI 用 `node:http`，不受该限制。
- **替换包内容不会热重载**：升级后必须重启 profile 进程，否则跑的还是旧 JS 模块（HMR 只重挂组合，不复用新代码）
- **组合包被取消选中 / 插件完全不挂载**：所有 `/api/dsh-bridge/*` 请求到不了桥接路由，`dsh-task --models` 会报认证失败。**注意**：0.3.0-rc.4 起即使插件正常挂载，未带本机凭据的裸 `curl` 也返回 401（预期），所以不能只凭 401 判断「没装」；以 `dsh-task --models` 能返回模型目录、或插件页里该行 active 为准。
- **未实测、不要宣称**（0.1.17）：同一 turn/step 内模型故障后的自动切换；对已有会话强制换模型。本版实测覆盖的是新建 worker/reviewer 在准备步骤前拿到完整 provider+model，以及复用子代理在归属验证后同步选模。
- **DSH profile 的 pnpm 供应链冷却**：新发布的版本约 24 小时内会被 `minimumReleaseAge` 拒绝安装（`ERR_PNPM_MINIMUM_RELEASE_AGE_VIOLATION`）；管理器会把它写进 `pnpm-workspace.yaml` 的 `minimumReleaseAgeExclude` 才放行。刚发版就装不上属正常，不是包的问题
- 升级已装组合包：客户端插件页没有升级入口，官方姿势是**卸载 → 重装**；但卸载会把该包从 `dsh.profile.bundles` 移除，重装后**要确认它被重新选中**，否则插件不会挂载（`dsh-task --models` 会报认证失败；别只看裸 curl 的 401）。更省事的做法是直接 `dsh plugin add <包>@<版本>`，见上文「升级到新版本」。
- Codex Desktop Windows 本地市场技能注入 bug（见上，MCP 通道不受影响）
- 动态插件环境无 `AbortSignal`，冷恢复失败时自动降级为一次性执行；宿主组合持久化版无此问题
- ChatGPT Plus 写入型 MCP 的开放度取决于 OpenAI 产品策略

## 开发与测试

```sh
node test/session-target.test.mjs      # 纯函数：目标判定 / 候选挑选 / 错误映射 / 基线切分 / 汇报选文
node test/dsh-bridge.test.mjs          # 路由级：假 DSH 运行时 + 桩 peer，加载真实 bridge 跑真实路由
node --test test/*.test.mjs            # 全部行为回归（CI 用的是这条）
```

- 路由级测试会断言 **worker 分支确实调用了 `startContinuable`**、**session 分支只调用 `prompt` 且不建 owner/子代理**——这类"参数遮蔽/串线"缺陷只有在这一层才抓得到（v0.1.2~0.1.4 的 `deliver` 遮蔽 bug 就是它抓回来的）。
- `test/dsh-compat.test.mjs` 是宿主/边界守卫：DSH 升级时核对 `engines.dsh` 与 SDK 入口是否漂移；同时断言 bundle patch 不再内置 Codex 0.167 已移除的 `codex mcp-server`，而旧版模板仍保留该可选通道。
- CI（`.github/workflows/publish.yml`）每次 tag 都跑：语法检查 → 单测（当前 **255 项**）→ 包契约 → 版本号三处一致 → tarball 清单 → 干净目录安装 + CLI/MCP 冒烟 → **9 工具**握手断言 → bridge 导出契约。**任何一步失败都不会发布**。
- 发布：`package.json` / `.codex-plugin/plugin.json` / `mcp/dsh-mcp.mjs` 的 `SERVER_VERSION` 三处同步改版本 → commit → 打 tag `vX.Y.Z` → 推 tag，CI 自动带 provenance 发布。

## 项目来源与鸣谢

- **上游原项目**：[FuJackGao/dsh-collab](https://github.com/FuJackGao/dsh-collab)。
- **原作者**：[FuJackGao](https://github.com/FuJackGao)，以及参与上游项目的所有贡献者。感谢他们提供原始协作实现与开源基础。
- **本 fork**：[Whale-Talk/dsh-codex-collab](https://github.com/Whale-Talk/dsh-codex-collab)。后续工作在上游基础上开展，包括 npm 包分发、任务与来源对话关联、审批委托及 queue/steer 投递控制等扩展；各功能是否已发布，以本文的发布状态和 npm 实际版本为准。

本项目保留原有版权与许可声明，许可证见 [LICENSE](LICENSE)。

## License

MIT
