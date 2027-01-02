import { httpGet, httpProbe, UA } from './http'
import type { Platform, PlayLink, Quality, Song } from '@/types'

/**
 * 播放直链解析（2027-01 起：多链路取链 + 格式校验 + 跨平台同款）。
 *
 * 为什么这么绕：第三方解析服务给回来的东西不一定是能播的音频。
 * 比如 QQ 音乐那条线只给 .mgg（加密容器，WebView 的 audio 根本解不开），
 * 还有一些服务挂掉后返回一个 HTML 错误页。以前只按 HTTP 200/206 判断，
 * 结果「探测通过、播放失败」。现在一律取前 1KB 原始字节认魔数，
 * 认不出是 mp3/aac/m4a/ogg/flac 的一律当不可播，接着换下一条。
 *
 * 如果本平台彻底没有可用音源（QQ、咪咕现在就是这样），就按「歌名 + 歌手」
 * 去网易云 / 酷我 / 酷狗找同款，歌名和歌手都对得上才用，避免放到不相关的歌。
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

/* ------------------------- 音频格式识别 ------------------------- */

type AudioKind = 'mp3' | 'aac' | 'm4a' | 'ogg' | 'flac' | 'wav' | 'html' | 'json' | 'unknown' | 'empty'

const PLAYABLE_KINDS: AudioKind[] = ['mp3', 'aac', 'm4a', 'ogg', 'flac', 'wav']

function ascii(buf: Uint8Array, from: number, len: number): string {
  let s = ''
  for (let i = from; i < Math.min(from + len, buf.length); i++) s += String.fromCharCode(buf[i])
  return s
}

/** 认魔数：认证不出来的一律当不可播（加密容器、错误页、空响应） */
function sniff(buf: Uint8Array): AudioKind {
  if (!buf || buf.length < 4) return 'empty'
  const h4 = ascii(buf, 0, 4)
  if (h4 === 'OggS') return 'ogg'
  if (h4 === 'fLaC') return 'flac'
  if (h4 === 'RIFF') return 'wav'
  if (h4.startsWith('ID3')) return 'mp3'
  if (ascii(buf, 4, 4) === 'ftyp') return 'm4a'
  if (buf[0] === 0xff && (buf[1] & 0xf6) === 0xf0) return 'aac'
  if (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0) return 'mp3'
  const c = h4.charAt(0)
  if (c === '<') return 'html'
  if (c === '{' || c === '[') return 'json'
  return 'unknown'
}

/**
 * 探一下这个地址是不是真能播：取前 1KB 认格式。
 * http 地址顺带试一下 https，能升级就升级。
 */
async function probe(url: string): Promise<string> {
  const tried = url.startsWith('http://') ? [url.replace(/^http:\/\//i, 'https://'), url] : [url]
  for (const u of tried) {
    const r = await httpProbe(u, { timeout: 8000 })
    if (r.status !== 200 && r.status !== 206) continue
    if (PLAYABLE_KINDS.includes(sniff(r.buf))) return u
  }
  return ''
}

/* ------------------------- 各平台候选链路 ------------------------- */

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
      list.push({ url: `https://yy.zddyr.top/lx/api/?source=netease&songmid=${id}&quality=${q}`, label: '星海 wy' })
      break

    case 'kg':
      list.push({ url: `https://mcp.nianxinxz.com/share/ceshi/kg.php?level=${lv}&id=${kgHash(song)}`, label: '念心 kg' })
      list.push({
        url: `https://yy.zddyr.top/lx/api/?source=kugou&songmid=${kgHash(song)}&albumId=${song.extra?.albumId || ''}&quality=${q}`,
        label: '星海 kg'
      })
      break

    case 'kw':
      list.push({ url: `https://music.haitangw.cc/music/kw.php?level=${lv}&id=${id}`, label: '海棠 kw' })
      list.push({ url: `https://mcp.nianxinxz.com/share/ceshi/kw.php?level=${lv}&id=${id}`, label: '念心 kw' })
      list.push({ url: `${TRAESITE}/bodian?id=${id}&json=1`, headers: TRAESITE_KEY, label: '波点 kw' })
      list.push({ url: `https://yy.zddyr.top/lx/api/?source=kuwo&songmid=${id}&quality=${q}`, label: '星海 kw' })
      break

    // QQ 与咪咕目前没有可用的本平台音源：
    // QQ 只剩加密 .mgg 流，咪咕官方接口回「播放失败」，都直接走跨平台同款
    case 'tx':
    case 'mg':
      break
  }
  return list
}

/* ------------------------- 歌名 / 歌手匹配 ------------------------- */

const BAD_VERSION = /(伴奏|纯音乐|instrumental|karaoke|消音|铃声|铃音|彩铃|试听版|片段)/i

function normName(s: string): string {
  return String(s || '')
    .toLowerCase()
    .replace(/&nbsp;/g, ' ')
    .replace(/[（(【\[].*?[)）】\]]/g, '')
    .replace(/[\s\-_·•.,，。!！?？'"“”‘’~～|]/g, '')
}

/** 歌名要求高度相似，避免「鸿雁」配上「鸿雁湖」、「山歌好比春江水」配上「小路·喀秋莎」 */
function nameOk(want: string, got: string): boolean {
  const wantBad = BAD_VERSION.test(want)
  if (!wantBad && BAD_VERSION.test(got)) return false
  const a = normName(want)
  const b = normName(got)
  if (!a || !b) return false
  if (a === b) return true
  if (!b.includes(a) && !a.includes(b)) return false
  const ratio = Math.min(a.length, b.length) / Math.max(a.length, b.length)
  return ratio >= 0.75
}

function singerOk(want: string, got: string): boolean {
  const a = normName(String(want || '').split('/')[0])
  const b = normName(got)
  if (!a || !b) return false
  return b.includes(a) || a.includes(b)
}

/* ------------------------- 跨平台同款 ------------------------- */

async function searchWyAlt(name: string, singer: string): Promise<Song[]> {
  const kw = encodeURIComponent(`${name} ${singer}`)
  const r = await httpGet(`https://music.163.com/api/search/get/web?s=${kw}&type=1&limit=10`, {
    headers: { ...BASE_HEADERS, Referer: 'https://music.163.com/' },
    timeout: 9000
  })
  const list: any[] = JSON.parse(r.text)?.result?.songs || []
  return list
    .filter((x) => nameOk(name, x.name) && singerOk(singer, (x.artists || []).map((a: any) => a.name).join('/')))
    .map((x) => ({
      key: `wy:${x.id}`,
      id: String(x.id),
      source: 'wy' as Platform,
      name: x.name,
      singer: (x.artists || []).map((a: any) => a.name).join('/'),
      album: x.album?.name || '',
      interval: Math.round(Number(x.duration || 0) / 1000)
    }))
}

async function searchKwAlt(name: string, singer: string): Promise<Song[]> {
  const kw = encodeURIComponent(`${name} ${singer}`)
  const r = await httpGet(
    `https://search.kuwo.cn/r.s?all=${kw}&ft=music&itemset=web_2013&client=kt&pn=0&rn=10&rformat=json&encoding=utf8`,
    { headers: BASE_HEADERS, timeout: 9000 }
  )
  let j: any = null
  try {
    j = JSON.parse(r.text)
  } catch {
    try {
      j = JSON.parse(r.text.replace(/'/g, '"'))
    } catch {
      j = null
    }
  }
  const list: any[] = j?.abslist || []
  return list
    .filter((x) => x?.MUSICRID && nameOk(name, x.SONGNAME || x.NAME) && singerOk(singer, String(x.ARTIST || '').replace(/&nbsp;/g, ' ')))
    .map((x) => ({
      key: `kw:${String(x.MUSICRID).replace(/^MUSIC_/, '')}`,
      id: String(x.MUSICRID).replace(/^MUSIC_/, ''),
      source: 'kw' as Platform,
      name: String(x.SONGNAME || x.NAME),
      singer: String(x.ARTIST || '').replace(/&nbsp;/g, ' ').split('&').join('/'),
      album: String(x.ALBUM || ''),
      interval: Number(x.DURATION) || 0
    }))
}

async function searchKgAlt(name: string, singer: string): Promise<Song[]> {
  const kw = encodeURIComponent(`${name} ${singer}`)
  const r = await httpGet(
    `http://mobilecdn.kugou.com/api/v3/search/song?format=json&keyword=${kw}&page=1&pagesize=10`,
    { headers: BASE_HEADERS, timeout: 9000 }
  )
  const j = JSON.parse(r.text)
  const list: any[] = j?.data?.info || []
  return list
    .filter((x) => nameOk(name, x.songname) && singerOk(singer, x.singername))
    .map((x) => ({
      key: `kg:${x.hash}`,
      id: String(x.hash),
      source: 'kg' as Platform,
      name: String(x.songname),
      singer: String(x.singername),
      album: String(x.album_name || ''),
      interval: Number(x.duration) || 0,
      extra: { hash: x.hash, albumId: x.album_id, '320hash': x['320hash'], sqhash: x.sqhash }
    }))
}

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
 * 本平台拿不到音源时，按「歌名 + 歌手」去网易云 / 酷我 / 酷狗找同款。
 * 歌名和歌手都要对得上才用，宁可跳歌也不要放错。
 */
async function crossPlatformFallback(song: Song, quality: Quality, deadline: number): Promise<PlayLink | null> {
  const firstSinger = (song.singer || '').split('/')[0].trim()
  if (!song.name || !firstSinger) return null

  const searchers: Array<(n: string, s: string) => Promise<Song[]>> = [searchWyAlt, searchKwAlt, searchKgAlt]
  for (const search of searchers) {
    if (Date.now() > deadline) return null
    let list: Song[] = []
    try {
      list = await search(song.name, firstSinger)
    } catch {
      continue
    }
    for (const alt of list.slice(0, 3)) {
      if (Date.now() > deadline) return null
      const out = await tryCandidates(alt, quality, deadline)
      if (out) {
        return {
          ...out,
          alt: { source: alt.source, name: alt.name, singer: alt.singer }
        }
      }
    }
  }
  return null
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
  if (!tk) throw new Error('这首歌暂时没有可用音源')

  const url = `${BACKEND}?${buildParams(song, quality).toString()}`
  const r = await httpGet(url, {
    headers: { 'User-Agent': 'lx-music', 'X-Client': CLIENT, 'X-Token': tk },
    timeout: 15000
  })

  let j: any = null
  try {
    j = JSON.parse(r.text)
  } catch {
    throw new Error('这首歌暂时没有可用音源')
  }

  if (!retried && needRefresh(r.status, j)) {
    token = ''
    tokenAt = 0
    inflight = null
    await ensureToken(true)
    return legacyGetPlayLink(song, quality, true)
  }

  if (r.status !== 200) throw new Error('这首歌暂时没有可用音源')
  if (j?.code !== 200) throw new Error(j?.msg || '这首歌暂时没有可用音源')

  const streamUrl: string = j.url || j?.data?.url || ''
  if (!streamUrl) throw new Error(j?.msg || '这首歌暂时没有可用音源')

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

/** 天然有可用音源的平台；QQ 和咪咕现在只能靠同款兜底 */
const DIRECT_PLATFORMS: Platform[] = ['wy', 'kg', 'kw']

/**
 * 取播放直链：本平台多链路 → 跨平台同款 → 降档 → 旧后端。
 * 总预算 25 秒左右，避免一首歌把整个队列卡死。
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

  // 1) 本平台直连音源
  if (DIRECT_PLATFORMS.includes(song.source)) {
    let out = await tryCandidates(song, quality, deadline)
    if (out) return keep(out)

    // 1.1) 降一档再试
    if (quality !== '128k') {
      const lower: Quality = quality === 'flac' ? '320k' : '128k'
      out = await tryCandidates(song, lower, Date.now() + 8000)
      if (out) return keep(out)
    }
  }

  // 2) 跨平台同款（QQ、咪咕直接从这一步开始）
  const alt = await crossPlatformFallback(song, quality, Date.now() + 14000)
  if (alt) return keep(alt)

  // 3) 旧后端，这次要探测过才用，免得再放一个死链给播放器
  try {
    const legacy = await legacyGetPlayLink(song, quality)
    const okUrl = await probe(legacy.url)
    if (okUrl) return keep({ ...legacy, url: okUrl, format: legacy.format || fmtOf(okUrl) })
  } catch {
    /* 忽略，往下抛统一文案 */
  }

  throw new Error('没找到能播的音源')
}

export function resetToken() {
  token = ''
  tokenAt = 0
  inflight = null
  cache.clear()
}
