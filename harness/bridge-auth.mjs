import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { bridgeHeader, bridgeKeyPath, readKeyFile, verifyControlHeader } from '../codex-plugin/plugins/dsh/skills/dsh-collab/scripts/credentials.mjs'

export function isLoopback(req) {
  const address = req.socket?.remoteAddress
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1'
}

// DSH 0.3 runs this selector before the handler. Keep normal Desktop peer
// authentication for clients without a bridge header. Only a verified local
// request may use the no-peer branch, still subject to DSH Host/Origin checks.
export function installBridgeAuth(ctx) {
  const server = ctx.webServer
  let active = null
  ctx.effect(() => {
    let timer
    const publish = () => {
      if (server.port === undefined) {
        timer = setTimeout(publish, 200)
        timer.unref()
        return
      }
      try {
        const file = bridgeKeyPath(new URL(server.getOrigin()))
        if (!file) throw new Error('non-loopback listener')
        const dir = path.dirname(file)
        fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
        const info = fs.lstatSync(dir)
        if (!info.isDirectory() || (process.platform !== 'win32' &&
            (info.uid !== process.getuid() || (info.mode & 0o077) !== 0))) {
          throw new Error('unsafe credential directory')
        }
        const key = crypto.randomBytes(32).toString('hex')
        const tmp = file + '.' + crypto.randomUUID()
        fs.writeFileSync(tmp, key + '\n', { flag: 'wx', mode: 0o600 })
        try { fs.renameSync(tmp, file) } finally { fs.rmSync(tmp, { force: true }) }
        active = { file, key }
      } catch {
        console.error('[dsh-bridge] Local authentication unavailable. Check loopback binding and private key directory permissions.')
      }
    }
    if (typeof server.getOrigin === 'function') publish()
    return () => {
      clearTimeout(timer)
      const previous = active
      active = null
      if (previous && readKeyFile(previous.file) === previous.key) {
        try { fs.unlinkSync(previous.file) } catch { /* already removed or in use */ }
      }
    }
  })
  return request => {
    const value = request.headers?.[bridgeHeader]
    if (value === undefined) return 'required'
    if (!active || !isLoopback(request) || !verifyControlHeader(value, active.key)) return 'deny'
    return 'anonymous'
  }
}
