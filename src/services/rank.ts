import { httpGet, UA } from './http'
import type { Song } from '@/types'

export type RankSource = 'wy' | 'kg' | 'tx'

export interface RankItem {
  source: RankSource
  id: string
  name: string
  pic?: string
  desc?: string
}

export const RANK_LABEL: Record<RankSource, string> = {
  wy: '网易云',
  kg: '酷狗',
  tx: 'QQ音乐'
}

const TK = (extra: Record<string, string> = {}) => ({ 'User-Agent': UA, ...extra })

function num(v: any): number {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? n : 0
}

const clean = (s: any) =>
  String(s ?? '')
    .replace(/&nbsp;/g, ' ')
    .replace(/<[^>]+>/g, '')
    .trim()

/* ---------------- 榜单列表 ---------------- */

async function wyList(): Promise<RankItem[]> {
  const r = await httpGet('https://music.163.com/api/toplist', {
    headers: TK({ Referer: 'https://music.163.com/' })
  })
  const j = JSON.parse(r.text)
  const list = j?.list || []
  return list.map((x: any) => ({
    source: 'wy' as RankSource,
    id: String(x.id),
    name: clean(x.name),
    pic: x.coverImgUrl,
    desc: clean(x.updateFrequency) || ''
  }))
}

async function kgList(): Promise<RankItem[]> {
  // 酷狗 CDN 的 https 证书主体对不上，只能走 http；安卓端靠 usesCleartextTraffic 放行
  const r = await httpGet(
    'http://mobilecdn.kugou.com/api/v3/rank/list?ranktype=2&plat=0&page=1&pagesize=60',
    { headers: TK() }
  )
  const j = JSON.parse(r.text)
  const list = j?.data?.info || []
  return list.map((x: any) => ({
    source: 'kg' as RankSource,
    id: String(x.rankid),
    name: clean(x.rankname),
    pic: String(x.imgurl || '').replace('{size}', '240'),
    desc: x.ranktype === 2 ? '总榜' : ''
  }))
}

async function txList(): Promise<RankItem[]> {
  const r = await httpGet('https://c.y.qq.com/v8/fcg-bin/fcg_myqq_toplist.fcg?format=json', {
    headers: TK({ Referer: 'https://y.qq.com/' })
  })
  const j = JSON.parse(r.text)
  const list = j?.data?.topList || []
  return list.map((x: any) => ({
    source: 'tx' as RankSource,
    id: String(x.id),
    name: clean(x.topTitle),
    pic: String(x.picUrl || '').replace(/^http:\/\//, 'https://'),
    desc: '每周更新'
  }))
}

export async function fetchRankList(source: RankSource): Promise<RankItem[]> {
  if (source === 'wy') return wyList()
  if (source === 'kg') return kgList()
  if (source === 'tx') return txList()
  return []
}

/* ---------------- 榜单歌曲 ---------------- */

async function wySongs(id: string): Promise<Song[]> {
  const r = await httpGet(`https://music.163.com/api/playlist/detail?id=${id}`, {
    headers: TK({ Referer: 'https://music.163.com/' })
  })
  const j = JSON.parse(r.text)
  const tracks = j?.result?.tracks || j?.playlist?.tracks || []
  return tracks.map((t: any) => {
    const ar = (t.ar || t.artists || []).map((a: any) => a.name).join('/')
    const al = t.al?.name || t.album?.name || ''
    const picRaw = t.al?.picUrl || t.album?.picUrl || ''
    const pic = picRaw ? String(picRaw).replace(/^http:\/\//, 'https://') : ''
    const dur = t.dt ? Math.round(t.dt / 1000) : num(t.duration ? Math.round(t.duration / 1000) : 0)
    return {
      key: `wy:${t.id}`,
      id: String(t.id),
      source: 'wy' as const,
      name: clean(t.name),
      singer: clean(ar) || '未知歌手',
      album: clean(al),
      interval: dur,
      pic: pic || undefined
    }
  })
}

async function kgSongs(id: string): Promise<Song[]> {
  const r = await httpGet(
    `http://mobilecdn.kugou.com/api/v3/rank/song?rankid=${id}&page=1&pagesize=100&ranktype=2`,
    { headers: TK() }
  )
  const j = JSON.parse(r.text)
  const list = j?.data?.info || []
  return list.map((x: any) => {
    const raw = clean(x.filename || x.songname)
    let singer = ''
    let name = raw
    const idx = raw.indexOf(' - ')
    if (idx > 0) {
      singer = raw.slice(0, idx)
      name = raw.slice(idx + 3)
    }
    return {
      key: `kg:${x.hash}`,
      id: String(x.hash),
      source: 'kg' as const,
      name,
      singer: singer || '未知歌手',
      album: '',
      interval: num(x.duration),
      extra: { hash: x.hash, albumId: x.album_id }
    }
  })
}

async function txSongs(id: string): Promise<Song[]> {
  const r = await httpGet(
    `https://c.y.qq.com/v8/fcg-bin/fcg_v8_toplist_cp.fcg?topid=${id}&format=json&page=detail&tpl=3&type=top`,
    { headers: TK({ Referer: 'https://y.qq.com/' }) }
  )
  const j = JSON.parse(r.text)
  const list = j?.songlist || []
  return list
    .map((x: any) => x?.data)
    .filter(Boolean)
    .map((d: any) => ({
      key: `tx:${d.songmid}`,
      id: String(d.songmid),
      source: 'tx' as const,
      name: clean(d.songname),
      singer: clean((d.singer || []).map((s: any) => s.name).join('/')) || '未知歌手',
      album: clean(d.albumname),
      interval: num(d.interval),
      pic: d.albummid ? `https://y.gtimg.cn/music/photo_new/T002R300x300M000${d.albummid}.jpg` : undefined
    }))
}

export async function fetchRankSongs(item: RankItem, limit = 100): Promise<Song[]> {
  let songs: Song[] = []
  if (item.source === 'wy') songs = await wySongs(item.id)
  else if (item.source === 'kg') songs = await kgSongs(item.id)
  else if (item.source === 'tx') songs = await txSongs(item.id)
  return songs.slice(0, limit)
}
