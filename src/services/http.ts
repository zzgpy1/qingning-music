import { Capacitor, CapacitorHttp } from '@capacitor/core'

export interface ReqOpts {
  headers?: Record<string, string>
  timeout?: number
}

export interface HttpResult {
  status: number
  text: string
  via: 'native' | 'fetch' | 'proxy'
}

/** 安卓原生环境：用 CapacitorHttp 发请求，天然绕过 WebView 的跨域限制 */
export function isAndroidNative(): boolean {
  try {
    return !!(window as any).Capacitor?.isNativePlatform?.() && Capacitor.getPlatform() === 'android'
  } catch {
    return false
  }
}

/** 桌面 Tauri（WebView2，带 --disable-web-security）或普通浏览器 */
export function isTauri(): boolean {
  return !!(window as any).__TAURI_INTERNALS__ || !!(window as any).__TAURI__
}

let proxyWarned = false

async function viaFetch(url: string, opts: ReqOpts): Promise<HttpResult> {
  const timeout = opts.timeout ?? 12000
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), timeout)
  try {
    const r = await fetch(url, { headers: opts.headers, signal: ctl.signal, cache: 'no-store' })
    const text = await r.text()
    return { status: r.status, text, via: 'fetch' }
  } finally {
    clearTimeout(timer)
  }
}

/** 网页版（Docker / fpk）走同源小代理，解决浏览器跨域；请求头随 h 参数转发给上游 */
async function viaProxy(url: string, opts: ReqOpts): Promise<HttpResult> {
  const timeout = opts.timeout ?? 15000
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), timeout)
  const h = opts.headers ? encodeURIComponent(JSON.stringify(opts.headers)) : ''
  try {
    const r = await fetch(`/api/fetch?url=${encodeURIComponent(url)}&h=${h}`, {
      signal: ctl.signal,
      cache: 'no-store'
    })
    const text = await r.text()
    return { status: r.status, text, via: 'proxy' }
  } finally {
    clearTimeout(timer)
  }
}

/**
 * 统一的 GET。三种运行环境自动分流：
 * - 安卓原生：CapacitorHttp（原生 HTTP，无 CORS）
 * - 桌面 Tauri / 浏览器：fetch
 * - 网页版跨域失败：回退同源代理 /api/fetch
 */
export async function httpGet(url: string, opts: ReqOpts = {}): Promise<HttpResult> {
  if (isAndroidNative()) {
    const timeout = opts.timeout ?? 12000
    try {
      const res = await CapacitorHttp.get({
        url,
        headers: opts.headers,
        responseType: 'text',
        connectTimeout: timeout,
        readTimeout: timeout
      })
      const data = (res as any).data
      const text = typeof data === 'string' ? data : JSON.stringify(data)
      return { status: res.status, text, via: 'native' }
    } catch (e: any) {
      throw new Error(`网络请求失败：${e?.message || e}`)
    }
  }

  try {
    return await viaFetch(url, opts)
  } catch (e) {
    const canProxy = typeof location !== 'undefined' && /^https?:$/.test(location.protocol)
    if (!canProxy) throw e
    if (!proxyWarned) {
      proxyWarned = true
      console.warn('[http] fetch 被跨域拦截，改走同源代理')
    }
    return await viaProxy(url, opts)
  }
}

export async function httpJson<T = any>(url: string, opts: ReqOpts = {}): Promise<{ status: number; body: T | null; raw: string }> {
  const r = await httpGet(url, opts)
  let body: any = null
  try {
    body = JSON.parse(r.text)
  } catch {
    body = null
  }
  return { status: r.status, body, raw: r.text }
}

function base64ToBytes(b64: string): Uint8Array {
  try {
    const bin = atob(b64)
    const out = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
    return out
  } catch {
    return new Uint8Array(0)
  }
}

export interface ProbeResult {
  status: number
  buf: Uint8Array
}

/**
 * 取一个地址的前 1KB 原始字节，用来判断它到底是不是能解码的音频。
 * 只发 Range 请求，不整段下载。安卓走 CapacitorHttp（native），其余走 fetch。
 */
export async function httpProbe(url: string, opts: ReqOpts = {}): Promise<ProbeResult> {
  const timeout = opts.timeout ?? 8000
  const headers = { 'User-Agent': UA, Range: 'bytes=0-1023', ...(opts.headers || {}) }
  if (isAndroidNative()) {
    try {
      const res = await CapacitorHttp.get({
        url,
        headers,
        responseType: 'arraybuffer',
        connectTimeout: timeout,
        readTimeout: timeout
      })
      const data = (res as any).data
      let buf = new Uint8Array(0)
      if (typeof data === 'string') buf = base64ToBytes(data)
      else if (data instanceof ArrayBuffer) buf = new Uint8Array(data)
      else if (Array.isArray(data)) buf = new Uint8Array(data)
      else if (data && typeof data === 'object' && 'byteLength' in data) buf = new Uint8Array(data as any)
      return { status: res.status, buf }
    } catch {
      return { status: 0, buf: new Uint8Array(0) }
    }
  }
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), timeout)
  try {
    const r = await fetch(url, { headers, signal: ctl.signal, cache: 'no-store' })
    return { status: r.status, buf: new Uint8Array(await r.arrayBuffer()) }
  } catch {
    return { status: 0, buf: new Uint8Array(0) }
  } finally {
    clearTimeout(timer)
  }
}

export const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
