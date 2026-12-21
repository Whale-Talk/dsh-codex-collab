import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { cp, readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'
import { execFile, spawn } from 'node:child_process'
import http from 'node:http'
import { once } from 'node:events'
import {
  disposeAll, listenOnUsablePort, makeTmp, mcpCall, MCP_PATH, payloadOf, repoRoot, runMcp, startGateway,
} from './helpers/dsh-host.mjs'
import { bridgeHeaders, bridgeKeyPath } from '../codex-plugin/plugins/dsh/skills/dsh-collab/scripts/credentials.mjs'

after(disposeAll)
const fixture = async () => {
  const home = await makeTmp('dsh-desktop-home-')
  const env = { HOME: home, USERPROFILE: home }
  const gateway = await startGateway({
    assocRoot: path.join(home, 'assoc'), desktopAuth: true, env,
  })
  const keys = path.join(home, '.dsh-codex-bridge')
  const names = await readdir(keys)
  assert.equal(names.length, 1)
  const key = (await readFile(path.join(keys, names[0]), 'utf8')).trim()
  return { home, env: { ...env, DSH_BRIDGE_URL: gateway.url }, keys, gateway, key }
}

test('Desktop 默认要求 Peer，只有持有本次回环凭据的本机请求能使用桥接认证', async () => {
  const { gateway, key, keys } = await fixture()
  const url = gateway.url + '/api/dsh-bridge'
  const headers = { 'x-dsh-bridge': key }
  const local = { socket: { remoteAddress: '127.0.0.1' } }
  assert.equal(gateway.authPolicies.size, 10, 'HTTP、审批前缀与 upgrade 均受保护')
  for (const auth of gateway.authPolicies.values()) {
    assert.equal(auth({ ...local, headers: {} }), 'required')
    assert.equal(auth({ ...local, headers }), 'anonymous')
    assert.equal(auth({ ...local, headers: { 'x-dsh-bridge': 'bad' } }), 'deny')
    assert.equal(auth({ socket: { remoteAddress: '192.0.2.1' }, headers }), 'deny')
  }
  assert.equal((await fetch(url + '/status')).status, 401)
  assert.equal((await fetch(url + '/task', { method: 'POST', body: '{}' })).status, 401)
  assert.equal(gateway.starts.length + gateway.prompts.length, 0)
  const status = await fetch(url + '/status', { headers })
  assert.equal(status.status, 200)
  assert.ok(!(await status.text()).includes(key))
  assert.equal((await fetch(url + '/approvals', { headers })).status, 401, '桥接凭据不能批准任务')
  await gateway.close()
  assert.deepEqual(await readdir(keys), [])
  for (const auth of gateway.authPolicies.values()) assert.equal(auth({ ...local, headers }), 'deny')
})

test('MCP 与只包含 Codex 插件的独立缓存都能跨进程取得凭据，401 不误报旧网关', async () => {
  const { home, env, key } = await fixture()
  const origin = 'test-cache'
  const cached = path.join(home, 'cache', 'dsh')
  await cp(path.join(repoRoot, 'codex-plugin/plugins/dsh'), cached, { recursive: true })
  const run = (script, args) => promisify(execFile)(process.execPath,
    [path.join(cached, 'skills/dsh-collab/scripts', script), ...args],
    { env: { ...process.env, ...env }, cwd: home, windowsHide: true })
  const result = await run('task.mjs', ['--my-tasks', '--origin', origin])
  assert.equal(JSON.parse(result.stdout).originThreadId, origin)
  assert.ok(!(result.stdout + result.stderr).includes(key))
  await assert.rejects(run('review.mjs', []), e => e.code === 2 && !e.stderr.includes('ERR_MODULE_NOT_FOUND'))
  const requests = [mcpCall(1, 'dsh_task_status', { originThreadId: origin })]
  const good = payloadOf((await runMcp(env, requests)).get(1))
  assert.equal(good.originThreadId, origin)
  const bad = payloadOf((await runMcp({ ...env, USERPROFILE: cached, HOME: cached }, requests)).get(1))
  assert.equal(bad.reason, 'gateway-auth-failed')
  assert.match(bad.error, /HTTP 401/)
  assert.ok(!JSON.stringify([good, bad]).includes(key))
})

test('不向非本机目标、带用户名的地址或无关路由发送桥接凭据', () => {
  for (const addr of ['https://example.org/', 'http://user@127.0.0.1:3080/', 'file:///tmp']) {
    assert.equal(bridgeKeyPath(new URL(addr)), null)
  }
  assert.deepEqual(bridgeHeaders(new URL('http://127.0.0.1:3080/api/other')), {})
})

test('MCP 单次管道输入关闭后仍返回已在途的慢响应', async () => {
  const server = http.createServer((req, res) => {
    req.resume()
    setTimeout(() => res.end(JSON.stringify({ items: [] })), 400)
  })
  const port = await listenOnUsablePort(server)
  try {
    const proc = spawn(process.execPath, [MCP_PATH], {
      env: { ...process.env, DSH_BRIDGE_URL: 'http://127.0.0.1:' + port },
      windowsHide: true, timeout: 8000,
    })
    let output = ''
    proc.stdout.on('data', chunk => { output += chunk })
    const closed = once(proc, 'close')
    proc.stdin.end(JSON.stringify(mcpCall(1, 'dsh_sessions', { query: 'test' })) + '\n')
    assert.equal((await closed)[0], 0)
    assert.equal(payloadOf(JSON.parse(output)).ok, true)
  } finally { server.close() }
})
