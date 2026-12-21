// Shared by the host, MCP and the self-contained Codex marketplace plugin.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'

const KEY_PATTERN = /^[0-9a-f]{64}$/

export const sha256Hex = (value) => crypto.createHash('sha256').update(String(value)).digest('hex')

export const controlKeyPath = (explicit) => {
  if (typeof explicit === 'string' && explicit.trim() !== '') return path.resolve(explicit)
  if (typeof process.env.DSH_APPROVAL_CONTROL_KEY_PATH === 'string' && process.env.DSH_APPROVAL_CONTROL_KEY_PATH.trim() !== '') {
    return path.resolve(process.env.DSH_APPROVAL_CONTROL_KEY_PATH)
  }
  return path.join(os.homedir(), '.dsh-codex-approval', 'control.key')
}

/** 非认证用途的指纹（域分离，不可反推、也不可当 header 用）。 */
export const keyFingerprint8 = (key) => sha256Hex('dsh-approval-key-fp:' + String(key)).slice(0, 8)

/** 离线原子初始化控制 key（只在不存在时创建；force 才轮换，轮换=撤销全部旧 grant）。 */
export const initControlKey = (options = {}) => {
  const file = controlKeyPath(options.path)
  const force = options.force === true
  const dir = path.dirname(file)
  fs.mkdirSync(dir, { recursive: true })
  const tmp = path.join(dir, '.key-' + crypto.randomUUID())
  const raw = crypto.randomBytes(32).toString('hex')
  fs.writeFileSync(tmp, raw + '\n', { encoding: 'utf8', mode: 0o600 })
  let rotated = false
  try {
    if (force) {
      fs.renameSync(tmp, file)
      rotated = true
    } else {
      try {
        fs.linkSync(tmp, file)
      } catch (e) {
        if (e !== null && typeof e === 'object' && e.code === 'EEXIST') {
          fs.unlinkSync(tmp)
          throw new Error('control key already exists at ' + file + ' (use explicit rotate to replace it; rotating revokes every existing grant)')
        }
        throw e
      }
      fs.unlinkSync(tmp)
    }
  } finally {
    try { fs.unlinkSync(tmp) } catch (e) { /* temp 已转正或已删 */ }
  }
  return { path: file, fp8: keyFingerprint8(raw), rotated }
}

/**
 * 读 key；**格式不合法按"没有 key"处理**（能力关闭）。避免把任意配置/文件内容当 header 发出去。
 * @returns {string|null}
 */
export const readControlKey = (explicitPath) => readKeyFile(controlKeyPath(explicitPath))

export function readKeyFile(file) {
  let value
  try {
    value = fs.readFileSync(file, 'utf8').trim()
  } catch (e) {
    return null
  }
  if (!KEY_PATTERN.test(value)) return null
  return value
}

/** 客户端用：raw key 作为认证 header；无 key/格式不合规 → null（调用方零执行拒绝）。 */
export const controlHeaderValue = (explicitPath) => {
  const key = readControlKey(explicitPath)
  if (key === null) return null
  return { 'X-Dsh-Control': key }
}

/** 服务端用：与 raw key 等值比较（timingSafeEqual，等长前提）。 */
export const verifyControlHeader = (headerValue, key) => {
  if (typeof headerValue !== 'string' || !KEY_PATTERN.test(headerValue)) return false
  if (typeof key !== 'string' || !KEY_PATTERN.test(key)) return false
  const a = Buffer.from(headerValue, 'utf8')
  const b = Buffer.from(key, 'utf8')
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

// A short-lived credential for one listener. Never borrow the approval key.
export const bridgeHeader = 'x-dsh-bridge'

export function bridgeKeyPath(url) {
  const host = url.hostname === '127.0.0.1' ? 'v4' : url.hostname === '[::1]' ? 'v6' : null
  if (!host || !['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null
  const port = url.port || (url.protocol === 'https:' ? '443' : '80')
  return path.join(os.homedir(), '.dsh-codex-bridge', url.protocol.slice(0, -1) + '-' + host + '-' + port + '.key')
}

export function bridgeHeaders(url) {
  const file = bridgeKeyPath(url)
  if (!file || !url.pathname.startsWith('/api/dsh-bridge/')) return {}
  const key = readKeyFile(file)
  return key === null ? {} : { [bridgeHeader]: key }
}
