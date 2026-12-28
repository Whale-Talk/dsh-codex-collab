/**
 * session-target.mjs 的单测：纯函数，不需要 DSH 运行时。
 * 跑法: node --test test/
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  REASONS,
  MAX_CANDIDATES,
  textOfBlocks,
  assistantTextOf,
  baselineOf,
  extractNewAssistantText,
  pickSessionResult,
  classifyTarget,
  selectSession,
  mapControllerError,
  sessionTitleOf,
  looksLikeDisabledSearch,
  titleSimilarity,
  rankTitleCandidates,
  taskResponse,
  createRequestTracker,
  consumeSessionEvent,
  consumeSnapshotFrame,
  turnOutcome,
  SUCCESS_TURN_END,
} from '../harness/session-target.mjs'

// ---------------------------------------------------------------- 请求 ↔ turn 关联（真实 SDK 字段形状）

const turnStart = (seq, turn) => ({ seq, type: 'turn/start', data: { turn } })
const userMessage = (seq, rpcId) => ({ seq, type: 'user/message', data: { id: 'u' + seq, role: 'user', source: { rpcId } } })
const assistantMessage = (seq, turn, text) => ({ seq, type: 'assistant/message', data: { turn, step: 1, message: { content: [{ type: 'text', text }] } } })
const turnEnd = (seq, turn, kind) => ({ seq, type: 'turn/end', data: { turn, reason: { kind } } })

test('关联器：user/message 没有 data.turn 也能靠"未闭合 turn"定位自己那个回合', () => {
  const tracker = createRequestTracker('req-1')
  consumeSessionEvent(tracker, turnStart(1, 7))                 // 别人的回合先开
  consumeSessionEvent(tracker, userMessage(2, 'other-request')) // 别人的请求
  assert.equal(tracker.sawRequest, false, '别人的 rpcId 不能算匹配')
  assert.equal(tracker.turn, undefined)
  consumeSessionEvent(tracker, turnStart(3, 8))                 // 我们的回合开始
  assert.equal(consumeSessionEvent(tracker, userMessage(4, 'req-1')), 'progress')
  assert.equal(tracker.sawRequest, true)
  assert.equal(tracker.turn, 8, 'rpcId 匹配时归到当时未闭合的那个 turn（user/message 没有 data.turn）')
})

test('关联器：只收自己那个 turn 的助手文本；别的 turn 的结束不产生终态', () => {
  const tracker = createRequestTracker('req-1')
  consumeSessionEvent(tracker, turnStart(1, 7))
  consumeSessionEvent(tracker, userMessage(2, 'other'))
  consumeSessionEvent(tracker, assistantMessage(3, 7, 'WRONG'))
  assert.equal(consumeSessionEvent(tracker, turnEnd(4, 7, 'completed')), 'ignored', '别的回合结束不是我们的证据')
  assert.equal(tracker.end, undefined)
  assert.equal(tracker.text, '')

  consumeSessionEvent(tracker, turnStart(5, 8))
  consumeSessionEvent(tracker, userMessage(6, 'req-1'))
  consumeSessionEvent(tracker, assistantMessage(7, 8, 'RIGHT'))
  assert.equal(tracker.text, 'RIGHT')
  assert.equal(consumeSessionEvent(tracker, turnEnd(8, 8, 'completed')), 'settled')
  assert.deepEqual(turnOutcome(tracker.end), { ok: true, unconfirmed: false, kind: SUCCESS_TURN_END })
})

test('关联器：按 seq 去重（snapshot 与日志重复投递不会把文本算两遍）', () => {
  const tracker = createRequestTracker('req-1')
  const events = [turnStart(1, 1), userMessage(2, 'req-1'), assistantMessage(3, 1, 'ONLY-ONCE')]
  for (const event of events) consumeSessionEvent(tracker, event)
  for (const event of events) consumeSessionEvent(tracker, event)   // 再来一遍（同一 seq）
  assert.equal(tracker.text, 'ONLY-ONCE')
  assert.equal(consumeSessionEvent(tracker, turnEnd(4, 1, 'completed')), 'settled')
  assert.equal(consumeSessionEvent(tracker, turnEnd(4, 1, 'completed')), 'ignored', '同一 seq 的结束只生效一次')
})

test('关联器：只有 completed 算成功，其余 kind 都是失败终态', () => {
  for (const kind of ['aborted', 'blocked', 'error', 'max-tokens', 'interrupted', 'forked', 'unknown-kind']) {
    const tracker = createRequestTracker('req-1')
    consumeSessionEvent(tracker, turnStart(1, 1))
    consumeSessionEvent(tracker, userMessage(2, 'req-1'))
    consumeSessionEvent(tracker, assistantMessage(3, 1, 'partial'))
    assert.equal(consumeSessionEvent(tracker, turnEnd(4, 1, kind)), 'settled')
    const outcome = turnOutcome(tracker.end)
    assert.equal(outcome.ok, false, kind + ' 不得当作成功')
    assert.equal(outcome.unconfirmed, false)
    assert.equal(outcome.kind, kind)
    assert.equal(tracker.text, 'partial', '失败的回合仍保留部分文字（由上层明确标注）')
  }
  assert.equal(turnOutcome(undefined).unconfirmed, true, '没有证据 → 未确认')
})

test('关联器：follow 开场 snapshot.records 与轮询读日志共用同一规则', () => {
  const tracker = createRequestTracker('req-1')
  const frame = {
    type: 'snapshot',
    cursor: 4,
    hasMore: false,
    records: [
      turnStart(1, 1),
      userMessage(2, 'req-1'),
      assistantMessage(3, 1, 'SNAPSHOT TEXT'),
      turnEnd(4, 1, 'completed'),
    ].map((event) => ({ type: 'event', event })),
  }
  assert.equal(consumeSnapshotFrame(tracker, frame), 'settled')
  assert.equal(tracker.text, 'SNAPSHOT TEXT')
  assert.deepEqual(turnOutcome(tracker.end), { ok: true, unconfirmed: false, kind: SUCCESS_TURN_END })
})

// ---------------------------------------------------------------- 目标判定
test('classifyTarget: 不带 target 时保持 0.1.1 的 worker 行为', () => {
  const r = classifyTarget({ cwd: 'E:\\proj', lane: 'backend', model: 'fast' })
  assert.equal(r.ok, true)
  assert.deepEqual(r.target, { kind: 'worker', cwd: 'E:\\proj', lane: 'backend' })
  assert.equal(r.deliver, 'queue')
  assert.deepEqual(r.notes, [])
})

test('classifyTarget: 显式 worker target', () => {
  const r = classifyTarget({ target: { kind: 'worker', cwd: '/tmp/x', lane: 'ui' } })
  assert.equal(r.ok, true)
  assert.equal(r.target.kind, 'worker')
  assert.equal(r.target.lane, 'ui')
})

test('classifyTarget: worker target 里混 session 字段会被拒', () => {
  const r = classifyTarget({ target: { kind: 'worker', sessionId: 'abc' } })
  assert.equal(r.ok, false)
  assert.equal(r.reason, REASONS.INVALID_TARGET)
})

test('classifyTarget: session 目标接受 sessionId 或 query', () => {
  const byId = classifyTarget({ target: { kind: 'session', sessionId: ' session-1 ' } })
  assert.equal(byId.ok, true)
  assert.equal(byId.target.sessionId, 'session-1')
  assert.equal(byId.deliver, 'queue')

  const byQuery = classifyTarget({ target: { kind: 'session', query: ' 按文档启动OKX ' } })
  assert.equal(byQuery.ok, true)
  assert.equal(byQuery.target.query, '按文档启动OKX')
})

test('classifyTarget: session 目标必须恰好给一个定位方式', () => {
  assert.equal(classifyTarget({ target: { kind: 'session' } }).reason, REASONS.INVALID_TARGET)
  assert.equal(classifyTarget({ target: { kind: 'session', sessionId: 'a', query: 'b' } }).reason, REASONS.INVALID_TARGET)
  assert.equal(classifyTarget({ target: { kind: 'nope' } }).reason, REASONS.INVALID_TARGET)
})

test('classifyTarget: session 目标不许混 cwd/lane/commit，但**接受 model**（第五轮模型路由契约）', () => {
  for (const extra of [{ cwd: 'E:\\x' }, { lane: 'main' }, { commit: true }]) {
    const r = classifyTarget({ target: { kind: 'session', sessionId: 's' }, ...extra })
    assert.equal(r.ok, false, JSON.stringify(extra))
    assert.equal(r.reason, REASONS.INVALID_TARGET)
  }
  // model 不再被拒：扁平写法与 target.kind='session' 写法必须语义一致（都由任务级路由策略处理）
  const explicit = classifyTarget({ target: { kind: 'session', sessionId: 's' }, model: 'auto' })
  assert.equal(explicit.ok, true, 'session + model 必须被接受: ' + JSON.stringify(explicit))
  assert.equal(explicit.target.kind, 'session')
  const flat = classifyTarget({ sessionId: 's', model: 'auto' })
  assert.equal(flat.ok, true, '扁平 sessionId + model 必须同样被接受')
  assert.equal(flat.target.kind, 'session')
  assert.equal(flat.deliver, explicit.deliver, '两种书写方式的投递模式必须一致')
})

test('classifyTarget: deliver 只认 queue/steer', () => {
  assert.equal(classifyTarget({ target: { kind: 'session', sessionId: 's' }, deliver: 'steer' }).deliver, 'steer')
  assert.equal(classifyTarget({ target: { kind: 'session', sessionId: 's' }, deliver: 'now' }).reason, REASONS.INVALID_TARGET)
})

test('classifyTarget: 扁平 sessionId/sessionQuery（MCP 书写）', () => {
  const r = classifyTarget({ instruction: 'x', sessionId: 's1' })
  assert.equal(r.ok, true)
  assert.equal(r.target.kind, 'session')
  assert.equal(r.target.sessionId, 's1')
  assert.equal(classifyTarget({ sessionId: 'a', sessionQuery: 'b' }).reason, REASONS.INVALID_TARGET)
  assert.equal(classifyTarget({ sessionQuery: 'b', cwd: 'E:\\x' }).reason, REASONS.INVALID_TARGET)
})

test('classifyTarget: session 目标会说明 history 被忽略', () => {
  const r = classifyTarget({ target: { kind: 'session', sessionId: 's' }, history: [{ role: 'user', text: 'x' }] })
  assert.equal(r.ok, true)
  assert.deepEqual(r.notes, ['history ignored for session targets'])
})

// ------------------------------------------------------------ 候选挑选
test('selectSession: 显式 id 直接赢，不查结果', () => {
  const r = selectSession([], { sessionId: 'wanted' })
  assert.equal(r.ok, true)
  assert.equal(r.sessionId, 'wanted')
})

test('selectSession: 0 条 → session-query-empty', () => {
  const r = selectSession([], { query: '无此会话' })
  assert.equal(r.ok, false)
  assert.equal(r.reason, REASONS.QUERY_EMPTY)
  assert.deepEqual(r.candidates, [])
})

test('selectSession: 唯一命中才动手', () => {
  const r = selectSession([{ sessionId: 'a', snippet: '按文档启动OKX策略实验计划' }], { query: 'OKX' })
  assert.equal(r.ok, true)
  assert.equal(r.sessionId, 'a')
  assert.equal(r.snippet, '按文档启动OKX策略实验计划')
})

test('selectSession: 多条命中 → 返回候选而不是猜第一条', () => {
  const hits = Array.from({ length: 15 }, (_, i) => ({ sessionId: 's' + i, snippet: 'hit ' + i }))
  const r = selectSession(hits, { query: 'hit' })
  assert.equal(r.ok, false)
  assert.equal(r.reason, REASONS.AMBIGUOUS)
  assert.equal(r.candidates.length, MAX_CANDIDATES)
  assert.match(r.message, /15 sessions matched/)
})

test('selectSession: 忽略残缺命中项', () => {
  const r = selectSession([{ snippet: 'no id' }, { sessionId: 'good', snippet: 'x' }], { query: 'x' })
  assert.equal(r.ok, true)
  assert.equal(r.sessionId, 'good')
})

// -------------------------------------------------- RemoteError → reason
test('mapControllerError: 四个 RemoteError 码各有稳定 reason', () => {
  assert.equal(mapControllerError({ code: 'session/not-found' }), REASONS.NOT_FOUND)
  assert.equal(mapControllerError({ code: 'session/agent-busy' }), REASONS.BUSY)
  assert.equal(mapControllerError({ code: 'session/writer-held' }), REASONS.WRITER_HELD)
  assert.equal(mapControllerError({ code: 'gateway/internal' }), REASONS.GATEWAY_INTERNAL)
  assert.equal(mapControllerError({ code: 'gateway/bad-request' }), REASONS.BAD_REQUEST)
  assert.equal(mapControllerError({ cause: { code: 'session/writer-held' } }), REASONS.WRITER_HELD)
})

test('mapControllerError: 未知错误仍然落到稳定码，不泄露实现细节', () => {
  assert.equal(mapControllerError(new Error('boom')), REASONS.DISPATCH_FAILED)
  assert.equal(mapControllerError(undefined), REASONS.DISPATCH_FAILED)
  assert.equal(mapControllerError({ code: 'something/else' }), REASONS.DISPATCH_FAILED)
})

// ------------------------------------------------------------ 文本提取
test('textOfBlocks / assistantTextOf: 嵌套 content 与事件形状', () => {
  assert.equal(textOfBlocks([{ type: 'text', text: 'a' }, { type: 'text', content: [{ type: 'text', text: 'b' }] }]), 'ab')
  assert.equal(textOfBlocks(undefined), '')
  assert.equal(assistantTextOf({ type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'hi' }] } } }), 'hi')
  assert.equal(assistantTextOf({ type: 'assistant/message', data: { content: [{ type: 'text', text: 'flat' }] } }), 'flat')
  assert.equal(assistantTextOf({ type: 'user/message', data: { content: [{ type: 'text', text: 'ignored' }] } }), '')
})

test('baselineOf + extractNewAssistantText: 只回报基线之后的新文本', () => {
  const events = [
    { type: 'user/message', data: { content: [{ type: 'text', text: '旧指令' }] } },
    { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: '旧回复' }] } } },
  ]
  const baseline = baselineOf(events)
  assert.deepEqual(baseline, { count: 2, textLen: 3 })

  const grown = events.concat([
    { type: 'user/message', data: { content: [{ type: 'text', text: '新指令' }] } },
    { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: '新回复' }] } } },
  ])
  const extracted = extractNewAssistantText(grown, baseline)
  assert.equal(extracted.text, '新回复')
  assert.equal(extracted.total, '旧回复新回复')
  assert.deepEqual(extracted.baseline, { count: 4, textLen: 6 })
})

test('extractNewAssistantText: 没有新文本时返回空串', () => {
  const events = [{ type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'x' }] } } }]
  const baseline = baselineOf(events)
  const extracted = extractNewAssistantText(events, baseline)
  assert.equal(extracted.text, '')
  assert.deepEqual(extracted.baseline, baseline)
})

// ------------------------------------------------------------ 响应回显
test('taskResponse: worker 与 session 各自回显目标，并带上 notes', () => {
  const worker = taskResponse({ taskId: 't1', status: 'accepted', kind: 'task', cwd: 'E:\\p', lane: 'main' })
  assert.deepEqual(worker.target, { kind: 'worker', cwd: 'E:\\p', lane: 'main' })

  const session = taskResponse({
    taskId: 't2', status: 'accepted', kind: 'task', deliver: 'steer',
    target: { kind: 'session', sessionId: 'session-fixture-okx', snippet: '按文档启动OKX策略实验计划' },
    notes: ['history ignored for session targets'],
  })
  assert.deepEqual(session.target, { kind: 'session', sessionId: 'session-fixture-okx', deliver: 'steer', snippet: '按文档启动OKX策略实验计划' })
  assert.deepEqual(session.notes, ['history ignored for session targets'])
})

// ------------------------------------- search 被禁用时的标题回退（list 路径）
test('sessionTitleOf: 认字符串与 { val } 包装，缺投影时返回空串', () => {
  assert.equal(sessionTitleOf({ projections: { values: { title: '按文档启动OKX策略实验计划' } } }), '按文档启动OKX策略实验计划')
  assert.equal(sessionTitleOf({ projections: { values: { title: { val: '包装形式' } } } }), '包装形式')
  assert.equal(sessionTitleOf({ sessionId: 'x' }), '')
  assert.equal(sessionTitleOf({ projections: { values: { title: { ver: 1, seq: 3 } } } }), '')
  assert.equal(sessionTitleOf({ projections: {} }), '')
  assert.equal(sessionTitleOf(null), '')
})

test('looksLikeDisabledSearch: 旧文案与 0.4.0 sessionSearch 稳定错误码识别，不吞其他错误', () => {
  const disabled = new Error('SessionQueryError: session search is disabled: this deployment configures the session-query index with openAt "never"')
  assert.equal(looksLikeDisabledSearch(disabled), true)
  assert.equal(looksLikeDisabledSearch(new Error('network down')), false)
  assert.equal(looksLikeDisabledSearch(undefined), false)
  assert.equal(looksLikeDisabledSearch({ message: 'search is disabled' }), true)
  assert.equal(looksLikeDisabledSearch({ code: 'SESSION_SEARCH_DISABLED' }), true)
  assert.equal(looksLikeDisabledSearch({ code: 'SESSION_SEARCH_INDEX_FAILED' }), true)
  assert.equal(looksLikeDisabledSearch({ code: 'SESSION_SEARCH_INVALID_QUERY', message: 'empty' }), false)
})

test('pickSessionResult: 以重读的整轮文本为准，绝不与流式累计相加', () => {
  // 相加会让汇报重复两遍——v0.1.4 在真实会话上就是这样。
  assert.equal(pickSessionResult('流式半份', '完整一轮'), '完整一轮')
  assert.equal(pickSessionResult('流式文本', ''), '流式文本')
  assert.equal(pickSessionResult('  流式  ', '   '), '流式')
  assert.equal(pickSessionResult(undefined, '只有重读'), '只有重读')
  assert.equal(pickSessionResult('', ''), '(无输出)')
  assert.equal(pickSessionResult(undefined, undefined), '(无输出)')
})

// --------------------------------- 查询落空时的近似候选（禁止"用消息探测"）
test('titleSimilarity: 字符 bigram 覆盖率，中文不需要分词', () => {
  // 「量化框架」的 bigram = {量化, 化框, 框架}；标题里只命中「量化」→ 1/3
  assert.equal(titleSimilarity('量化框架', '你是一个量化研究项目的技术'), 1 / 3)
  assert.equal(titleSimilarity('量化框架', '按文档启动OKX策略实验计划'), 0)
  assert.equal(titleSimilarity('', '随便什么'), 0)
  assert.equal(titleSimilarity('单', '单'), 1)
})

test('rankTitleCandidates: 相似者优先、其余按最近更新补位', () => {
  const ranked = rankTitleCandidates('量化框架', [
    { sessionId: 'okx', title: '按文档启动OKX策略实验计划', updatedAt: 200 },
    { sessionId: 'quant', title: '你是一个量化研究项目的技术', updatedAt: 100 },
  ])
  assert.equal(ranked[0].sessionId, 'quant')
  assert.equal(ranked[0].score, 0.333)
  assert.equal(ranked.length, 2)

  // 完全不相似时也不能空手：按最近更新给（调用方至少能看到"最近有哪些会话"）
  const recent = rankTitleCandidates('不相干的词', [
    { sessionId: 'old', title: 'aaaa', updatedAt: 1 },
    { sessionId: 'new', title: 'bbbb', updatedAt: 9 },
  ])
  assert.deepEqual(recent.map((x) => x.sessionId), ['new', 'old'])
  assert.equal(recent[0].score, 0)

  // limit 生效；缺标题/脏数据不炸
  assert.equal(rankTitleCandidates('x', [{ sessionId: 'a', title: '' }, { sessionId: 'b' }, null], 1).length, 1)
  assert.deepEqual(rankTitleCandidates(null, null), [])
})

test('taskResponse: session 目标在 delivered 时明确回显，免得调用方重发', () => {
  const delivered = taskResponse({ taskId: 't', status: 'running', kind: 'task', deliver: 'queue', target: { kind: 'session', sessionId: 's' }, delivered: true })
  assert.equal(delivered.delivered, true)
  const worker = taskResponse({ taskId: 't', status: 'accepted', kind: 'task', cwd: 'E:/p', lane: 'main', delivered: true })
  assert.equal(worker.delivered, undefined)
})
