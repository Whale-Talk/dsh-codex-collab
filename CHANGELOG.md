# Changelog

## 0.1.20 — 2026-12-30

- 按上游最新发布版本核对 DSH **0.4.0-rc.2**（npm `dist-tags.latest`；本机仍为 0.4.0-rc.1）：
  - 0.4.0-rc.2 升级指南仅新增「POSIX 新建文本文件默认 `0644`」一项，涉及 `write`/`apply_patch` 与 `ctx.fs.writeText` 新建文本文件；本插件不调用这些接口，凭据文件仍显式 `0600`，无代码改动。
  - `engines.dsh` 保持 `>=0.4.0-rc.1 <0.5.0`（已接受 rc.2）；本机 rc.1 上全量 **255** 项测试通过。本机尚未升级至 rc.2，未做 rc.2 真机验证。
- Codex CLI **0.180.0** 无新发布。
- `index.json` 收录 0.1.20（发布后填真实 `publishTimestamp`）；README/docs 的已验证基线更新为 rc.2。

## 0.1.19 — 2026-12-29

- 适配 DSH **0.4.0-rc.1**（上一验证基线 0.3.0-rc.5）：`engines.dsh` 收紧为 `>=0.4.0-rc.1 <0.5.0`。
  - `agent/request-finish` 取代 `agent/request-error`（v0.3.0-rc.4/agent-request-finish-event）：监听器改为 prepend `agent/request-finish`；只在 `reason.kind` 为 `error` / `aborted` 时按 `reason.failure` 分类并接管，成功（`stop`/`tool-calls`/`max-tokens` 等）必须 `next()`；provider 改读 `config.provider`。`capabilities.modelRouting.runtimeSwitch.via` 同步。
  - `timer` 服务键迁到 `std:timer`（v0.4.0-alpha.2/cordis-std-timer）：`ctx.get('timer')` → `ctx.get('std:timer')`，debug services 与测试桩同步。
  - 会话内容搜索改用 `ctx.sessionSearch.search({ query }, { signal })`（v0.4.0-alpha.2/session-search-*；一元 `controller.search` 已移除）：摘要取 `match.snippet`；`SESSION_SEARCH_DISABLED` / `CLOSED` / `INDEX_FAILED` / `SOURCE_UNAVAILABLE` / `INVALID_CONFIG` 等稳定错误码视为不可用并退回 list（`looksLikeDisabledSearch`）。
  - 其它指南逐项核对但不涉及本插件：Agent 创建仍走 `ctx.agents.create`（v0.4.0-alpha.2/agent-loop-create）、listener 选项已是 EventOptions 对象、未使用 `agentCarrier` / `parentAgentOptionsForDelegation` 等。
  - 测试 **255** 项通过，0 失败 / 0 跳过：新增 request-finish 成功必须 next() 的回归与 `/sessions` 经 `ctx.sessionSearch` 取 `match.snippet` 的回归；approval-native 依赖闭包补 `@deepseek-ai/dsh-agent`（0.4.0 `dsh-user-approval` 导入它）；compat 契约更新为 request-finish 并新增 sessionSearch 入口守卫。
  - 本机 DSH **0.4.0-rc.1** 真机（重启后）：`include:dsh-bridge` active；`dsh-task --models`、`dsh-task --sessions` 等路径验证见提交说明。
- Codex CLI **0.180.0** 未变化：`codex plugin` / `codex mcp` 命令面与插件缓存兼容，无需改代码。
- `index.json` 收录 0.1.19（发布后填真实 `publishTimestamp`）；locale 描述中的 DSH 版本要求同步为 `>=0.4.0-rc.1`。

## 0.1.18 — 2026-12-24

- 适配 DSH **0.3.0-rc.5**（上一验证基线 0.3.0-rc.4）：`engines.dsh` 收紧为 `>=0.3.0-rc.5 <0.4.0`。
  - 升级指南索引没有 `v0.3.0-rc.4` 条目（rc.4→rc.5 无登记的破坏性变更）；逐条对照 rc.2 及更早的已处理条目，均不涉及本插件；未新增代码改动。
  - 全量测试 **253** 项通过；DSH 0.3.0-rc.5 重启后 `include:dsh-bridge` 为 `active`，`dsh-task --models` 返回 `ok: true`。
- Codex CLI **0.180.0**：`codex plugin` / `codex mcp` 命令面不变，插件清单与 MCP 配置仍兼容，无需改代码（仅版本号同步）。
- `index.json` 收录 0.1.18；locale 描述中的 DSH 版本要求同步为 `>=0.3.0-rc.5`。

## 0.1.17 — 2026-12-22

- 修复 **DSH 0.3.0-rc.4 默认 Desktop Peer 鉴权**下的本机网关调用（此前桥接请求会被宿主鉴权层 401）：
  - 新增 `harness/bridge-auth.mjs`：为每条 `/api/dsh-bridge/*` 路由（含审批前缀与 WebSocket upgrade）注册 `auth` 选择器。无桥接凭据的请求仍走 DSH Desktop 原 Peer 登录；只有来自回环地址且带正确凭据的请求才被该路由放行为匿名。
  - 新增 `codex-plugin/plugins/dsh/skills/dsh-collab/scripts/credentials.mjs` 与 `gateway.mjs`：网关启动时按监听协议、地址（`127.0.0.1` / `::1`）、端口生成独立的随机 64-hex 本机凭据，写入 `~/.dsh-codex-bridge/<协议>-<v4|v6>-<端口>.key`（如 `http-v4-3080.key`），随启动生成新 key、卸载时清理旧文件。`dsh-task` / `dsh-review` / `dsh-mcp` 自动读取并附带 `x-dsh-bridge` 头；只发送给回环、协议/端口匹配的 `/api/dsh-bridge/*`，拒绝非回环或带用户名的 URL。
  - 保留原 Desktop Peer 鉴权；审批仍用独立的 `X-Dsh-Control`（`~/.dsh-codex-approval/control.key`），**网桥凭据不能批准任务**。
  - **裸 `curl` 返回 401 是预期的**；README 健康检查改用会带凭据的 `dsh-task --models`。升级需两端同版本、重启 DSH 并刷新 Codex 的 MCP 进程（重开 Codex 会话）。
- 模型选择时序（DSH 0.3 在请求前快照模型）：
  - 新建 worker/reviewer 时，把选好的完整 `provider+model` 通过 activation 的 `agentOptions` 在**准备步骤前**传入（含 Flash 编码任务默认触发 Pro 独立评审）。复用已有子代理时，仅在 `agent/inbox/claimed` 归属校验通过后同步 `agent.model.select()`；归属不成立则 fail-closed。
  - **未覆盖、未实测**：同一 turn/step 内模型故障切换；给已有会话强制换模型。发布说明与 README 均不宣称这两项。
- `mcp/dsh-mcp.mjs`：修复 stdin 管道过早 EOF 会切断已在途的响应——EOF 后最多等 5 秒（`.unref()`）让短请求收尾，同时不会让已断开的客户端无限保留审批租约。
- Codex 插件缓存自包含：`codex-plugin/.../scripts/{gateway,credentials}.mjs` 不再导入仓库 `harness/`，单独复制 `codex-plugin` 即可运行；手工部署仍须保留 `harness/`、`mcp/`、`codex-plugin/` 的相对结构（`harness`/`mcp` 反向导入 `codex-plugin` 的脚本）。`harness/codex-approvals.mjs` 保留对旧导出（`sha256Hex`、控制凭据函数）的 re-export 兼容。
- 测试：新增 `test/bridge-auth.test.mjs`（4 项）与选模回归；`node --test test/*.test.mjs` **253 项全部通过，0 跳过 / 0 失败**；19 个模块语法检查通过；打包 50 个文件。
- 真机验证（DSH Desktop 0.3.0-rc.4 + Codex CLI 0.179.0）：无凭据 401、认证 200、`dsh-task --models`、精确会话解析、独立缓存 CLI、Flash 编码并运行测试、默认 Pro 独立评审通过、重启后按来源查回历史结果；`DSH_SUM_42`、`EDGE_ZERO_OK` 独立复跑通过。子任务内 Node 偶有 Crashpad 管道 stderr 警告，退出码仍为 0。

## 0.1.16 — 2026-12-21

- 适配 DSH **0.3.0-rc.4**（上一验证基线 0.3.0-rc.3）：`engines.dsh` 收紧为 `>=0.3.0-rc.4 <0.4.0`。
  - 升级指南索引里没有 `v0.3.0-rc.3` 条目（rc.3→rc.4 无登记的破坏性变更）；逐条对照 rc.2 及更早已处理条目，均不涉及本插件；未新增代码改动。
  - 全量测试 **248** 项通过（compat / approval-native / delivery-native 在 rc.4 的真实 SDK 上均通过）。
  - 真机（desktop 0.3.0-rc.4 重启后）：`include:dsh-bridge` enabled + fiberPhase `active`，`dsh_collab_send` dryRun 返回 ok/resolved。
- Codex CLI **0.179.0**：`codex plugin` / `codex mcp` 命令面不变，插件清单与 MCP 配置仍兼容，无需改代码（仅版本号同步）。
- `index.json` 收录 0.1.16；locale 描述中的 DSH 版本要求同步为 `>=0.3.0-rc.4`。

## 0.1.15 — 2026-12-17

- 插件商店可发现性元数据：
  - 仓库根新增 **`index.json`**（DSH plugin-market 索引格式 v1）：中英文标题/描述、分类 `coding`、7 个标签、关键词，以及 0.1.12–0.1.15 各版本的发布时间与 `engines.dsh`。DSH 插件页「发现 → 添加索引源」填 `https://raw.githubusercontent.com/Whale-Talk/dsh-codex-collab/main/index.json` 或 `git+https://github.com/Whale-Talk/dsh-codex-collab.git` 即可浏览安装。
  - DSH 插件管理器展示元数据：`locale/en.json`、`locale/zh.json`、`icon.svg`（原创双向循环箭头），以及 bridge 行自己的 `bridge/locale/*.json` 与图标导出；`package.json` 增加 `icon`、`exports`（`./locale/*.json`、`./icon`、`./bridge/locale/*.json`、`./bridge/icon`），`files` 收录 `locale/`、`bridge/`、`icon.svg`。
  - npm `keywords` 10 → 22 个（`deepseek-harness-plugin`、`dsh-bundle`、`openai-codex`、`codex-cli`、`mcp-server`、`subagent`、`multi-agent`、`code-review` 等）；Codex 插件 manifest `keywords` 5 → 13 个；GitHub 仓库 topics 已设置。
  - 新增 `test/market-metadata.test.mjs`（2 项）守住索引、locale、icon、exports/files、keywords；测试总数 **248** 项。
- 代码/行为与 0.1.14 相同（DSH 0.3.0-rc.3 / Codex 0.177.4）。

## 0.1.14 — 2026-12-17

- 适配 DSH **0.3.0-rc.3**（上一验证基线 0.2.2-rc.5）；`engines.dsh` 收紧为 `>=0.3.0-rc.3 <0.4.0`（0.3.0 的 prerelease 需要显式 prerelease comparator，旧的 `<0.3.0` 被宿主拒绝）。
  - `SubagentProvider.prepareContinuable()` 移除：本地 provider 改为 `continuable: true` 声明（v0.2.3-alpha.4/subagent-continuable-provider）；`supportsContinuable` 同时接受新声明与旧函数。
  - `ctx.tools.register(def, { when })` 移除（工具执行器改为根注册表，v0.2.3-alpha.2/tool-registry-roots）：原生工具恢复全局注册，改为在 `execute(args, exec)` 内拒绝 `exec.agent.session.header.origin === 'subagent'` 的调用方（返回 `reason: 'subagent-forbidden'`）；子代理创建后 best-effort 在子 agent 作用域 `ctx.tools.restrict({ deny: ['dsh_collab_send','dsh_collab_review'] })` 隐藏这两个工具。
  - `SessionProjectionRegistry` 注入 `ctx.sessionData`（没有 provider 不激活，v0.2.3-alpha.4/session-state-map）：native 测试 harness 先挂真实 `SessionDataService`（`@deepseek-ai/dsh-session-data`）；Session 类移入 `dsh-session-store`，`snapshotEvents` 契约路径更新。
  - inbox 源码契约：0.3.0 的 `claim()` 增加 `claimDiscarded` 复位与逐条 `agent/inbox/claimed` 发出、`clear()` 先 `claimDiscarded = true`；`delivery-native.test.mjs` 断言同步。
  - 测试 **246** 项通过；真机验证（0.3.0-rc.3 临时 web profile，0.1.14）：加载成功、providers=`spawn,fork` / provider=`spawn`（`continuable:true` 识别）、任务 `accepted → done`（结果 `OK`）。
- Codex CLI 0.177.4：`codex plugin` / `codex mcp` 命令面不变，插件清单与 MCP 配置仍兼容，无需改代码；只刷新 Codex 插件缓存版本到 0.1.14。
- 注：DSH 0.3.0-rc.3 启动时仍会因其它第三方/官方插件（computer-use 0.2.2-rc.1、tencent-meeting 0.3.0-rc.2 等）的要求不匹配而拒绝它们，与本插件无关。

## 0.1.13 — 2026-11-23

- 适配 DSH **0.2.2-rc.5**（本包上一验证基线为 0.2.2-rc.1），逐条对照安装版升级指南：
  - `SubagentActivationSpec` 改为顶层 `prompt`/`parent`/`agentOptions`（移除嵌套 `request`；`toolFilter` 也被移除），旧宿主回退 `startContinuable` 的嵌套形态。
  - 运行时归属改用 `subagents.rootOf(agent)` 与 expectedOwner 比较（`AgentRegistry.isOwnedBy`/`roots()` 已移除；旧宿主回退 `isOwnedBy`）；claim 仍 fail-closed。
  - `subagents.list()`/`listChildren()`/`drainChildren()` 已移除：provider 探测改用 `getProvider()`（白名单 `subagent/spawn/fork`，排除外部 `codex`），`/debug` 的 `providers` 同步为按已知名探测。
  - 取消改用 `subagents.interrupt(targetSessionId, { kind: 'ancestor', agent })`（旧宿主回退旧签名）。
  - 原 `toolFilter` 的禁止项改由原生工具 `ctx.tools.register(def, { when })` 对 subagent 会话隐藏 `dsh_collab_send`/`dsh_collab_review`，杜绝 worker 嵌套派活。
  - 更新 native 证据测试（提取闭包补 `@deepseek-ai/dsh-error`）、session-controller prompt 源码契约（rc.5 的 source/幂等/admission 形态）与激活 spec 回归；测试总数 **245**。
  - 修正 owner 根 agent 的创建：rc.5 的 `subagents.rootOf()` 会把 `session.header.origin === 'subagent'` 的 agent 视为必须挂在托管 Activation 下的委派实例；owner 是普通根 agent，不能标 subagent（否则 `startActivation` 报 `agent has no active runtime owner`），改为只写 `cwd`/`agentPreset`。
  - 真机验证（DSH **0.2.2-rc.5** 桌面宿主，端口 3080）：`/debug` 显示 `bridgeVersion=0.1.13`、`providers=spawn,fork,codex`、`provider=spawn`；真实 worker 冒烟任务 `accepted → done`（结果 `OK`），证明激活 spec/归属/结束事件全链路在 rc.5 上可用。
- 对照的升级指南：v0.2.1-rc.2/subagent-activation-options、v0.2.1-rc.2/subagent-service-methods、v0.2.1-rc.3/subagent-runtime-ownership、v0.2.1-rc.2/subagent-user-controls、v0.2.1-alpha.1/subagent-preset-composition；v0.2.2-rc.1/rc.3/rc.4 的其余条目（账号通知、CUA、Forge、Terminal、web-search、window-drag 等）与本插件面无关，未改动。
- Codex CLI 0.167 侧维持 0.1.12 的安装流程（`codex plugin` / `codex mcp`），无需改动；生产派活/审批/来源绑定/模型路由契约不变。

## 0.1.12 — 2026-11-11

- 适配 **Codex CLI 0.167**：`codex mcp-server` 已被移除（`codex help mcp-server` → `unrecognized subcommand`）。bundle 的 `cordis.patch.yml` 自本版起**不再内置 `codex-mcp` 反向通道**（旧配置在新版只剩静默失败）；仅旧版 Codex（≤ 0.1xx）需要时，按 `templates/codex-mcp/` 手动合并该 `insert` 行。
- Codex 侧安装改用 0.167 的官方命令：`codex plugin marketplace add` + `codex plugin add` + `codex mcp add`（README / `templates/codex-mcp` / `docs/OFFICIAL_CODEX_SUBAGENT.md` 同步更新）。DSH→Codex 新版路径推荐官方 `@deepseek-ai/dsh-subagent-codex`（工具 `subagent_codex`）。
- 适配 **DSH 0.2.2-rc.1 的 provider 名变化**（`subagent` → `spawn`/`fork`，并存外部 `codex` provider）：provider 选择改为显式白名单 `subagent → spawn → fork`，**外部 `codex` provider 永不被自动选中**（避免 DSH 编码工人被误派给 Codex CLI）；可用 `DSH_COLLAB_SUBAGENT_PROVIDER` 显式覆盖（外部 provider 会被拒绝）。`/api/dsh-bridge/debug` 新增 `provider` 字段显示实际选择。
- 新增回归：spawn/fork 优先、`codex` 排除、环境变量覆盖（3 项）；宿主守卫新增 bundle patch 反向通道退役断言。测试总数 **242**。
- README 增加「把 DSH 桌面端固定到 3080」的 profile patch（`webserver` 行覆盖），使 Codex 的 `DSH_BRIDGE_URL` 长期有效；桌面端默认随机端口、每次重启都会变。
- 生产派活/审批/来源绑定/模型路由契约不变。

## 0.1.11 — 2026-11-06

- 适配 DSH **0.2.2-rc.1**：真实 SDK 契约测试改用新的会话投影机制（`ApprovalService` 现在通过 `ctx.sessionProjections` 读 policy/turnOpen；回合/步进边界由 `dsh-agent` 的 `turnBoundaryOf(session)` 投影提供，`dsh-agent-loop` 不再导出该定义）。断言的行为不变，236 项全部通过。
- 声明 `engines.dsh`（`>=0.2.0-0 <0.3.0`），让 DSH 的插件兼容检查在宿主跨大版本升级时直接拒绝装载而不是运行期出错。
- 新增宿主契约守卫测试 `test/dsh-compat.test.mjs`：只读当前安装的 `app.asar`，核对 DSH 版本落在声明范围内，并逐项检查本插件依赖的 SDK 入口仍存在（`defineTool`、`sessionProjections/stateOf`、`turnBoundaryOf`、`startActivation`/`isOwnedBy`、`agent/inbox/claimed`/`agent/request-error`、`listProviders`/`listModels` 等）。DSH 再次升级时可第一时间暴露漂移。
- 生产逻辑无行为变更；审批委托、来源绑定 queue/steer、模型目录与自动选择/有界故障切换契约保持不变。

## 0.1.10 — 2026-10-20

- 修复大对话每 2.5 秒全量读取：同会话共享 SDK 增量事件/有界 follow，低成本观察只用于初始化或补缺；慢检查互斥、失败退避，空闲 worker 零历史读取。
- 审批/模型选择复用连续证据索引，关键决定仍做新鲜核验；缺口、卸载、缓冲溢出时安全停止取证，不以过期缓存放行。
- 模型审计状态读取改为缓存最近 1 MiB，保留完整原始审计文件；debug 新增观察计数与审计尾部统计。
- 兼容 DSH 0.2.1 的 `startActivation`（同时保留 0.2.0 入口）；worker 未确认时保留唯一归属，迟到的官方结束仍结算原任务。
- 一并发布已验收的审批委托、来源绑定的 queue/steer、模型目录及 DeepSeek 优先自动选择/有界故障切换；MCP 工具共 9 个。
- 增加共享观察、快照补缺、慢读竞态、失败退避、缓冲上限和审计回归；保留上游署名和 MIT 许可。

## 0.1.9 — 2026-10-13

> **0.1.8 从未发布到 npm。** `v0.1.8` tag 建立后，CI 的 Linux gate 在 `test/codex-associations.test.mjs` 暴露了一个**仅测试代码**的跨平台断言缺陷：
> 读取"目录位置被文件占住"的路径时，Linux 报 `ENOTDIR`（抛 `store-unreadable`）、Windows 报 `ENOENT`（落 `unknown-task`），而原断言只认后者。
> 已把该断言改为跨平台不变量（写失败必须抛错；读失败必须响亮、且不得带出 record）。按"不得覆盖既有 tag/version"的规定，本版改用 **0.1.9** 发布；
> **功能内容与 0.1.8 完全相同**（tag `v0.1.8` 仍指向当时的提交，未被移动）。

### 来源关联（R1）：Codex 派活 → DSH 执行 → 按来源精确收回

- **持久绑定**：`dsh_task` / `dsh_review`（MCP）、`POST /api/dsh-bridge/task|review` 与 CLI 新增可选 `originThreadId`（发起这次派活的 Codex 对话 id）。
  网关在**执行前**把「来源对话 → taskId → 执行目标」落盘到 `~/.dsh-codex-task-assoc/<namespace>/bindings.jsonl`（追加型 JSONL + 独占写锁，`DSH_CODEX_TASK_ASSOC_DIR` / `DSH_BRIDGE_ASSOC_NAMESPACE` 可覆盖）；
  **首次绑定失败就不启动执行**，终态/失败/取消/交付确认都写回。
- **跨回合/跨进程收取**：`dsh_task_status`（MCP）与 `dsh-task --my-tasks` / `--status <taskId> --origin <id>`（CLI）按 `origin + taskId` 精确取值，或只给来源列出该对话登记过的任务（找回丢失的 taskId）。
  缺来源 → `origin-required`、错来源 → `origin-mismatch`，**绝不返回别的对话的结果**；旧的无来源调用保持兼容。
- **会话任务按请求回合关联结果**（不再依赖"派发前基线 + 全会话 idle"）：`prompt.requestId` → `user/message.source.rpcId` → 按 `seq` 有序跟踪未闭合 turn → 只收**自己那个 turn** 的助手文本；
  **只有 `turn/end` 的 `reason.kind === completed` 算成功**，`aborted/blocked/error/max-tokens/interrupted/forked` 是明确失败（部分文字进 `partialResult`）。
  follow 开场的 `snapshot.records` 也会被检查（快任务可能已跑完）；`api-session/status` 只当作"读一次日志的机会"，**不是**完成证明；没有证据 → `status:"unknown"` + `resend:false`（不猜 done、不重发）。
- **带来源时拒绝 `steer`**（`origin-steer-unsupported`，执行前拒绝、零投递）：若干请求会共用同一个 turn，无法为单个请求保证归属。
- **能力握手**：`/status`、`/tasks`、`/debug` 上报 `capabilities.originBinding`；MCP/CLI 带来源时先只读核验（不靠包版本猜），旧网关 → **零执行拒绝**；
  网关接受请求但未回显匹配的 `originThreadId` → 按"未确认、不要重发"上报（CLI 退出码 8）。
- **同通道单在途**：同一 `cwd + lane`（评审=同目录）有在途任务时明确 `worker-bucket-busy` / `reviewer-bucket-busy` 拒绝，避免完成结果归属靠猜；不同 lane/目录仍并行。

### DSH → Codex 收件箱与只读探针

- `mcp/codex-inbox.mjs` + `harness/codex-outbox.mjs`：追加型事件日志 + **单把独占写锁**（`harness/fs-lock.mjs`，与关联存储共用同一实现；在线竞争期间绝不自动回收，死持有者/不可确认元数据都 fail closed 并给人工清理步骤）。
- `mcp/codex-desktop-probe.mjs`：只读能力探针；采集层 `-ErrorAction Stop` + 显式 payload 标记，**非终止错误不会被当成"扫描成功且为空"**；
  桌面身份要求祖先链先遇到安装式桌面 App（穿过另一份 app-server 的派生实例单列）。
- **桌面自动唤醒仍为 blocked**（M0：本机桌面 app-server 以 `stdio://` 由 `ChatGPT.exe` 私有持有，无可附着端点）；`canWakeIdle` 恒为 `false`，本版不宣称自动唤醒。

### 验证

`node --test test/*.test.mjs`：**117 项**通过（含真实 `http.Server` + 独立 MCP/CLI 进程的跨回合收取、重启恢复、旧网关零执行拒绝等端到端用例）；
另通过 Codex 侧独立正向契约检查（入口 12/12、会话关联 4/4）与真实 canary。
