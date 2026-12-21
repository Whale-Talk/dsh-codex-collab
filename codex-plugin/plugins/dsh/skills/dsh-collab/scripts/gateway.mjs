import http from 'node:http'
import https from 'node:https'
import { bridgeHeaders, bridgeKeyPath } from './credentials.mjs'

// Always use a literal loopback address for authenticated connections.
const base = new URL(process.env.DSH_BRIDGE_URL || 'http://127.0.0.1:3080')
if (base.hostname === 'localhost') base.hostname = '127.0.0.1'
export const GATEWAY = base.href.replace(/\/$/, '')

function headersFor(url, extraHeaders) {
  if (!bridgeKeyPath(url) || !url.pathname.startsWith('/api/dsh-bridge/')) {
    throw new Error('DSH_BRIDGE_URL must point to the local DSH bridge on 127.0.0.1 or [::1]')
  }
  return { ...extraHeaders, ...bridgeHeaders(url) }
}

export function authFailure(status) {
  const err = new Error('DSH gateway HTTP ' + status + ': check the active profile, matching bridge and client versions, user account and port. Restart DSH and refresh the MCP client after updating.')
  err.code = 'gateway-auth-failed'
  return err
}

export async function gatewayFetch(url, init = {}) {
  const res = await fetch(url, { ...init, headers: headersFor(new URL(url), init.headers), redirect: 'error' })
  // Preserve the bridge's structured approval denials. The host rejects
  // unauthenticated requests before the handler with a plain-text response.
  if ([401, 403].includes(res.status) && !res.headers.get('content-type')?.includes('application/json')) {
    await res.body?.cancel()
    throw authFailure(res.status)
  }
  return res
}

// The CLI closes each connection, including when exiting immediately.
export function request(method, urlStr, body, extraHeaders) {
  return new Promise((resolve, reject) => {
    let u
    try { u = new URL(urlStr) } catch (e) { reject(e); return }
    const payload = body !== undefined ? JSON.stringify(body) : undefined
    const headers = { 'Content-Type': 'application/json', Connection: 'close', ...headersFor(u, extraHeaders) }
    if (payload !== undefined) headers['Content-Length'] = Buffer.byteLength(payload)
    const transport = u.protocol === 'https:' ? https : http
    const req = transport.request(u, {
      method,
      headers,
    }, (res) => {
      const chunks = []
      res.on('data', (c) => chunks.push(c))
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8')
        let json = null
        try { json = text === '' ? null : JSON.parse(text) } catch (e) { /* non-JSON body */ }
        if (json === null && [401, 403].includes(res.statusCode)) { reject(authFailure(res.statusCode)); return }
        resolve({ status: res.statusCode || 0, text, json })
      })
    })
    req.setTimeout(30000, () => req.destroy(new Error('request timeout')))
    req.on('error', reject)
    if (payload !== undefined) req.write(payload)
    req.end()
  })
}
