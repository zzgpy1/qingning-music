import { httpGet, UA } from './http'
import type { Platform, PlayLink, Quality, Song } from '@/types'

/**
 * 播放直链解析（2027-01 起）：多链路取链。
 *
 * 为什么这么做：以前只挂一个第三方后端（yy.kxwa.top），它一挂或者一收紧，
 * 全站就听不了歌。现在每个平台都排了一串解析服务，按顺序试，
 * 哪条先给出能播的地址就用哪条，全都不行才回退到旧的统一后端。
 *
 * 每条链路都做一次 Range 探测（取前 64 字节），避免返回一个「看着像地址、
 * 其实 403 / 已过期」的链接，让播放器直接原地失败。
 */

interface Cand {
  url: string
  headers?: Record<string, string>
  label: string
}

const TRAESITE = 'https://37sxf14o7xlr1dr7u08.traesite.cn'
const TRAESITE_KEY: Record<string, string> = { 'X-API-Key': 'molan', key: 'molan' }

/** 各家服务的音质参数口径不一样，分开维护 */
const HAITANG_LEVEL: Record<Quality, string> = { '128k': 'standard', '320k': 'exhigh', flac: 'lossless' }
const PLAIN_Q: Record<Quality, string> = { '128k': '128k', '320k': '320k', flac: 'flac' }
const MIGU_TONE: Record<Quality, string> = { '128k': 'PQ', '320k': 'HQ', flac: 'SQ' }

const BASE_HEADERS: Record<string, string> = {
  'User-Agent': UA,
  Accept: 'application/json, text/plain, */*'
}

/** 各家返回结构不一，统一在这里挖出直链 */
function pickUrl(j: any): string {
  if (!j) return ''
  const cands = [
    j.url,
    j.data?.url,
    j.data?.items?.[0]?.url,
    j.data?.[0]?.url,
    j.result?.url,
    j.song?.url,
    j.musicUrl,
    j.data?.musicUrl
  ]
  for (const c of cands) {
    if (typeof c === 'string' && /^https?:\/\//i.test(c)) return c
  }
  return ''
}

function fmtOf(url: string): string | undefined {
  const m = /\.(mp3|flac|m4a|aac|ogg|opus|wav)(\?|#|$)/i.exec(url)
  return m ? m[1].toLowerCase() : undefined
}

function kgHash(song: Song): string {
  return song.extra?.hash || song.extra?.mainHash || song.id
}

/** gdstudio 统一接口（限流比较狠，放到靠后的位置当备用） */
function gdstudio(source: string, id: string, quality: Quality): Cand {
  const br = quality === 'flac' ? 999 : quality === '320k' ? 320 : 128
  return { url: `https://music-api.gdstudio.xyz/api.php?types=url&source=${source}&id=${id}&br=${br}`, label: 'gdstudio ' + source }
}

/** 按平台和音质排出候选链路（顺序即优先级） */
function candidates(song: Song, quality: Quality): Cand[] {
  const id = song.id
  const lv = HAITANG_LEVEL[quality]
  const q = PLAIN_Q[quality]
  const list: Cand[] = []

  switch (song.source) {
    case 'wy':
      list.push({ url: `https://mcp.nianxinxz.com/share/ceshi/wy.php?level=${lv}&id=${id}`, label: '念心 wy' })
      list.push({ url: `https://music.haitangw.cc/music/wy.php?level=${lv}&id=${id}`, label: '海棠 wy' })
      list.push({ url: `${TRAESITE}/wangyiyun?id=${id}&quality=${q}&json=1`, headers: TRAESITE_KEY, label: 'traesite wy' })
      list.push({
        url: `https://oiapi.net/api/Music_163?id=${id}&quality=${quality === 'flac' ? '999' : quality === '320k' ? '320' : '128'}`,
        label: 'oiapi wy'
      })
      list.push({ url: `https://yy.zddyr.top/lx/api/?source=netease&songmid=${id}&quality=${q}`, label: '星海 wy' })
      list.push(gdstudio('netease', id, quality))
      break

    case 'kg':
      list.push({ url: `https://mcp.nianxinxz.com/share/ceshi/kg.php?level=${lv}&id=${kgHash(song)}`, label: '念心 kg' })
      list.push({
        url: `https://yy.zddyr.top/lx/api/?source=kugou&songmid=${kgHash(song)}&albumId=${song.extra?.albumId || ''}&quality=${q}`,
        label: '星海 kg'
      })
      list.push(gdstudio('kugou', kgHash(song), quality))
      break

    case 'kw':
      list.push({ url: `https://music.haitangw.cc/music/kw.php?level=${lv}&id=${id}`, label: '海棠 kw' })
      list.push({ url: `https://mcp.nianxinxz.com/share/ceshi/kw.php?level=${lv}&id=${id}`, label: '念心 kw' })
      list.push({ url: `${TRAESITE}/bodian?id=${id}&json=1`, headers: TRAESITE_KEY, label: '波点 kw' })
      list.push({ url: `https://yy.zddyr.top/lx/api/?source=kuwo&songmid=${id}&quality=${q}`, label: '星海 kw' })
      break

    case 'tx':
      list.push({ url: `${TRAESITE}/qqyinyue?id=${id}&quality=${q}&json=1`, headers: TRAESITE_KEY, label: 'traesite tx' })
      list.push({ url: `https://yy.zddyr.top/lx/api/?source=qq&songmid=${id}&quality=${q}`, label: '星海 tx' })
      list.push(gdstudio('tencent', id, quality))
      break

    case 'mg': {
      const cid = song.extra?.copyrightId || ''
      const contentId = song.extra?.contentId || id
      if (cid) {
        list.push({
          url:
            `https://c.musicapp.migu.cn/MIGUM2.0/v2.0/content/listen-url?netType=00&resourceType=2` +
            `&toneFlag=${MIGU_TONE[quality]}&copyrightId=${cid}&contentId=${contentId}`,
          label: '咪咕官方'
        })
      }
      list.push({ url: `https://yy.zddyr.top/lx/api/?source=migu&songmid=${id}&quality=${q}`, label: '星海 mg' })
      break
    }
  }
  return list
}

/** 探一下这个地址是不是真能播；http 地址顺带试一下 https，能升级就升级 */
async function probe(url: string): Promise<string> {
  const tried = url.startsWith('http://') ? [url.replace(/^http:\/\//i, 'https://'), url] : [url]
  for (const u of tried) {
    try {
      const r = await httpGet(u, {
        headers: { 'User-Agent': UA, Range: 'bytes=0-63' },
        timeout: 6000
      })
      if (r.status === 200 || r.status === 206) return u
    } catch {
      /* 试下一个写法 */
    }
  }
  return ''
}

/* --------------------------- 旧后端（最后兜底） --------------------------- */

const BACKEND = 'https://yy.kxwa.top/lx/api/'
const TOKEN_API = `${BACKEND}token.php`
const CLIENT = 'XingHaiMusicSource/v3.2.23 (Windows)'
const TOKEN_TTL = 4 * 60 * 1000

const SOURCE_MAP: Record<Platform, string> = { wy: 'wy', tx: 'qq', kw: 'kw', kg: 'kg', mg: 'migu' }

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
    p.set('songmid', kgHash(song))
    p.set('albumId', song.extra?.albumId || '')
    p.set('mainHash', kgHash(song))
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

async function legacyGetPlayLink(song: Song, quality: Quality, retried = false): Promise<PlayLink> {
  const tk = await ensureToken()
  if (!tk) throw new Error('取链服务不可用，请稍后重试')

  const url = `${BACKEND}?${buildParams(song, quality).toString()}`
  const r = await httpGet(url, {
    headers: { 'User-Agent': 'lx-music', 'X-Client': CLIENT, 'X-Token': tk },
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
    return legacyGetPlayLink(song, quality, true)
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

/* ------------------------------- 对外接口 ------------------------------- */

interface CacheItem {
  at: number
  link: PlayLink
}
const cache = new Map<string, CacheItem>()
const CACHE_TTL = 10 * 60 * 1000

/** 按当前歌的候选链路跑一遍，成功就返回 */
async function tryCandidates(song: Song, quality: Quality, deadline: number): Promise<PlayLink | null> {
  for (const c of candidates(song, quality)) {
    if (Date.now() > deadline) return null
    try {
      const r = await httpGet(c.url, {
        headers: { ...BASE_HEADERS, ...(c.headers || {}) },
        timeout: 7000
      })
      if (r.status < 200 || r.status >= 300) continue
      let link = ''
      try {
        link = pickUrl(JSON.parse(r.text))
      } catch {
        link = ''
      }
      if (!link) continue
      const okUrl = await probe(link)
      if (!okUrl) continue
      return { url: okUrl, quality, format: fmtOf(okUrl), lyric: null, cover: null }
    } catch {
      /* 换下一条 */
    }
  }
  return null
}

/**
 * 本平台彻底拿不到音源时，用「歌名 + 第一位歌手」去网易云找同款。
 * 只在歌手名对得上时才用，避免放到一首完全不相干的歌。
 */
async function crossPlatformFallback(song: Song, quality: Quality, deadline: number): Promise<PlayLink | null> {
  if (song.source === 'wy') return null
  const firstSinger = (song.singer || '').split('/')[0].trim()
  if (!song.name || !firstSinger) return null

  try {
    const kw = encodeURIComponent(`${song.name} ${firstSinger}`)
    const r = await httpGet(`https://music.163.com/api/search/get/web?s=${kw}&type=1&limit=6`, {
      headers: { ...BASE_HEADERS, Referer: 'https://music.163.com/' },
      timeout: 10000
    })
    const list: any[] = JSON.parse(r.text)?.result?.songs || []
    for (const x of list) {
      const singers = (x.artists || []).map((a: any) => a.name).join('/')
      if (!singers.includes(firstSinger)) continue
      const alt: Song = {
        key: `wy:${x.id}`,
        id: String(x.id),
        source: 'wy',
        name: x.name,
        singer: singers,
        album: x.album?.name || '',
        interval: Math.round(Number(x.duration || 0) / 1000)
      }
      const out = await tryCandidates(alt, quality, deadline)
      if (out) return out
    }
  } catch {
    /* 兜底失败就算了 */
  }
  return null
}

/**
 * 取播放直链：同平台多链路 → 跨平台同款兜底 → 旧后端。
 * 单次总预算 25 秒左右，避免一首歌卡住整个播放队列。
 */
export async function getPlayLink(song: Song, quality: Quality): Promise<PlayLink> {
  const cacheKey = `${song.source}:${song.id}:${quality}`
  const hit = cache.get(cacheKey)
  if (hit && Date.now() - hit.at < CACHE_TTL) return { ...hit.link }

  const deadline = Date.now() + 20000
  const keep = (link: PlayLink) => {
    cache.set(cacheKey, { at: Date.now(), link })
    return { ...link }
  }

  // 1) 本平台，用户选的音质
  let out = await tryCandidates(song, quality, deadline)
  if (out) return keep(out)

  // 2) 本平台拿不到，先用「歌名 + 歌手」去网易云找同款；单独给 10 秒预算
  out = await crossPlatformFallback(song, quality, Date.now() + 10000)
  if (out) return keep(out)

  // 3) 本平台降一档（flac → 320k → 128k）
  if (quality !== '128k') {
    const lower: Quality = quality === 'flac' ? '320k' : '128k'
    out = await tryCandidates(song, lower, deadline)
    if (out) return keep(out)
  }

  // 4) 旧后端兜底
  const legacy = await legacyGetPlayLink(song, quality)
  return keep(legacy)
}

export function resetToken() {
  token = ''
  tokenAt = 0
  inflight = null
  cache.clear()
}


