import { httpGet } from './http'
import type { Platform, PlayLink, Quality, Song } from '@/types'

/** 取链后端（星海音乐源同款服务，与百宝箱里配置的那套一致） */
const BACKEND = 'https://yy.kxwa.top/lx/api/'
const TOKEN_API = `${BACKEND}token.php`
const CLIENT = 'XingHaiMusicSource/v3.2.23 (Windows)'
const TOKEN_TTL = 4 * 60 * 1000

const SOURCE_MAP: Record<Platform, string> = {
  wy: 'wy',
  tx: 'qq',
  kw: 'kw',
  kg: 'kg',
  mg: 'migu'
}

let deviceId = ''
let token = ''
let tokenAt = 0
let inflight: Promise<string> | null = null

function makeDeviceId() {
  return 'lx-online-' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4)
}

async function fetchToken(): Promise<string> {
  if (!deviceId) deviceId = makeDeviceId()
  try {
    const r = await httpGet(`${TOKEN_API}?device_id=${encodeURIComponent(deviceId)}`, {
      headers: { 'User-Agent': 'lx-music', 'X-Client': CLIENT },
      timeout: 8000
    })
    const j = JSON.parse(r.text)
    const tk = j?.data?.token
    return typeof tk === 'string' ? tk : ''
  } catch {
    return ''
  }
}

async function ensureToken(force = false): Promise<string> {
  if (!force && token && Date.now() - tokenAt <= TOKEN_TTL) return token
  if (!inflight) inflight = fetchToken()
  const tk = await inflight
  inflight = null
  if (tk) {
    token = tk
    tokenAt = Date.now()
  }
  return token
}

function needRefresh(status: number, body: any): boolean {
  if (status === 401 || status === 403) return true
  const a = body?.auth
  if (!a) return false
  return a.tk_mismatch === true || a.device_id === 'untrusted-token' || !!a.tk_error
}

function buildParams(song: Song, quality: Quality): URLSearchParams {
  const source = SOURCE_MAP[song.source]
  const p = new URLSearchParams()
  p.set('source', source)
  p.set('quality', quality)

  if (source === 'kg') {
    p.set('songmid', song.extra?.hash || song.id)
    p.set('albumId', song.extra?.albumId || '')
    p.set('mainHash', song.extra?.hash || song.id)
    const q = quality === 'flac' ? song.extra?.sqhash : quality === '320k' ? song.extra?.['320hash'] : ''
    if (q) p.set('hash', q)
  } else {
    p.set('name', song.name)
    p.set('singer', song.singer)
    p.set('songmid', song.id)
    p.set('interval', song.interval ? String(song.interval) : '')
    p.set('albumName', song.album || '')
  }
  return p
}

/**
 * 取播放直链。走 服务端签发令牌 -> /lx/api/ 的顺序，
 * 令牌失效（换网/IP 变化）时自动换一次重试。
 */
export async function getPlayLink(song: Song, quality: Quality, retried = false): Promise<PlayLink> {
  const tk = await ensureToken()
  if (!tk) throw new Error('取链服务不可用（拿不到令牌），请检查网络后重试')

  const url = `${BACKEND}?${buildParams(song, quality).toString()}`
  const r = await httpGet(url, {
    headers: {
      'User-Agent': 'lx-music',
      'X-Client': CLIENT,
      'X-Token': tk
    },
    timeout: 15000
  })

  let j: any = null
  try {
    j = JSON.parse(r.text)
  } catch {
    throw new Error(`取链返回异常（HTTP ${r.status}）`)
  }

  if (!retried && needRefresh(r.status, j)) {
    token = ''
    tokenAt = 0
    inflight = null
    await ensureToken(true)
    return getPlayLink(song, quality, true)
  }

  if (r.status !== 200) throw new Error(`取链失败（HTTP ${r.status}）`)
  if (j?.code !== 200) throw new Error(j?.msg || '没有可用音源')

  const streamUrl: string = j.url || j?.data?.url || ''
  if (!streamUrl) throw new Error(j?.msg || '没有可用音源')

  const data = j.data || {}
  return {
    url: streamUrl,
    quality: j.quality || quality,
    format: j.format,
    lyric: j.lrc || data.lrc || data.lyric || null,
    cover: j.picture || data.picture || data.cover || data.picUrl || null
  }
}

export function resetToken() {
  token = ''
  tokenAt = 0
  inflight = null
}
