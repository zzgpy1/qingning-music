import { httpGet, UA } from './http'
import type { Platform, Song } from '@/types'

const plain = (s: any): string =>
  String(s ?? '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/<[^>]+>/g, '')
    .trim()

const num = (v: any): number => {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? n : 0
}

const toSong = (
  source: Platform,
  id: string,
  name: string,
  singer: string,
  album: string,
  interval: number,
  pic?: string,
  extra?: Record<string, any>
): Song => ({
  key: `${source}:${id}`,
  id,
  source,
  name: plain(name),
  singer: plain(singer) || '未知歌手',
  album: plain(album),
  interval,
  pic,
  extra
})

/** 网易云 */
async function searchWy(kw: string, limit = 30): Promise<Song[]> {
  const url = `https://music.163.com/api/search/get/web?s=${encodeURIComponent(kw)}&type=1&limit=${limit}`
  const r = await httpGet(url, { headers: { 'User-Agent': UA, Referer: 'https://music.163.com/' } })
  const j = JSON.parse(r.text)
  const list = j?.result?.songs || []
  return list.map((x: any) =>
    toSong(
      'wy',
      String(x.id),
      x.name,
      (x.artists || []).map((a: any) => a.name).join('/'),
      x.album?.name,
      Math.round(num(x.duration) / 1000)
    )
  )
}

/** 酷狗（取链需要 hash + albumId）
 *  注意：mobilecdn.kugou.com 的 https 证书主体对不上（SEC_E_WRONG_PRINCIPAL），
 *  只能用 http，安卓端靠 AndroidManifest 里的 usesCleartextTraffic 放行。*/
async function searchKg(kw: string, limit = 30): Promise<Song[]> {
  const url = `http://mobilecdn.kugou.com/api/v3/search/song?format=json&keyword=${encodeURIComponent(kw)}&page=1&pagesize=${limit}`
  const r = await httpGet(url, { headers: { 'User-Agent': UA } })
  const j = JSON.parse(r.text)
  const list = j?.data?.info || []
  return list.map((x: any) =>
    toSong(
      'kg',
      String(x.hash),
      x.songname,
      x.singername,
      x.album_name,
      num(x.duration),
      x.album_id ? `https://imge.kugou.com/stdmusic/240/${x.album_id}.jpg` : undefined,
      {
        hash: x.hash,
        albumId: x.album_id,
        '320hash': x['320hash'],
        sqhash: x.sqhash
      }
    )
  )
}

/** QQ音乐 */
async function searchTx(kw: string, limit = 30): Promise<Song[]> {
  const url = `https://c.y.qq.com/soso/fcgi-bin/client_search_cp?format=json&n=${limit}&p=1&w=${encodeURIComponent(kw)}`
  const r = await httpGet(url, { headers: { 'User-Agent': UA, Referer: 'https://y.qq.com/' } })
  const j = JSON.parse(r.text)
  const list = j?.data?.song?.list || []
  return list.map((x: any) =>
    toSong(
      'tx',
      String(x.songmid),
      x.songname,
      (x.singer || []).map((s: any) => s.name).join('/'),
      x.albumname,
      num(x.interval),
      x.albummid ? `https://y.gtimg.cn/music/photo_new/T002R300x300M000${x.albummid}.jpg` : undefined
    )
  )
}

/** 酷我（接口返回单引号伪 JSON，替换后即可解析） */
async function searchKw(kw: string, limit = 30): Promise<Song[]> {
  const url = `https://search.kuwo.cn/r.s?all=${encodeURIComponent(kw)}&ft=music&itemset=web_2013&client=kt&pn=0&rn=${limit}&rformat=json&encoding=utf8`
  const r = await httpGet(url, { headers: { 'User-Agent': UA } })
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
  const list = j?.abslist || []
  return list
    .filter((x: any) => x?.MUSICRID)
    .map((x: any) =>
      toSong(
        'kw',
        String(x.MUSICRID).replace(/^MUSIC_/, ''),
        x.SONGNAME || x.NAME,
        (x.ARTIST || '').split('&').join('/'),
        x.ALBUM,
        num(x.DURATION)
      )
    )
}

/** 咪咕 */
async function searchMg(kw: string, limit = 30): Promise<Song[]> {
  const sw = encodeURIComponent('{"song":1}')
  const url = `https://app.c.nf.migu.cn/MIGUM2.0/v1.0/content/search_all.do?text=${encodeURIComponent(kw)}&pageNo=1&pageSize=${limit}&searchSwitch=${sw}`
  const r = await httpGet(url, { headers: { 'User-Agent': UA } })
  const j = JSON.parse(r.text)
  const list = j?.songResultData?.result || []
  return list.map((x: any) => {
    const id = String(x.copyrightId || x.contentId || x.id || '')
    const singers = (x.singers || []).map((s: any) => s.name).join('/') || x.singer
    const album = x.albums?.[0]?.name || x.albumName || ''
    const pic = x.imgItems?.find((i: any) => i.imgSizeType === '03')?.img || x.imgItems?.[0]?.img
    return toSong('mg', id, x.name || x.songName, singers, album, num(x.length || x.duration), pic, {
      contentId: x.contentId,
      copyrightId: x.copyrightId
    })
  })
}

const SEARCHERS: Record<Platform, (kw: string, limit?: number) => Promise<Song[]>> = {
  wy: searchWy,
  tx: searchTx,
  kw: searchKw,
  kg: searchKg,
  mg: searchMg
}

export interface SearchResult {
  platform: Platform
  songs: Song[]
  error?: string
}

export async function searchPlatform(p: Platform, kw: string, limit = 30): Promise<SearchResult> {
  try {
    const songs = await SEARCHERS[p](kw, limit)
    return { platform: p, songs }
  } catch (e: any) {
    return { platform: p, songs: [], error: e?.message || String(e) }
  }
}

/** 全平台并发搜索 */
export async function searchAll(kw: string, platforms: Platform[], limit = 30): Promise<SearchResult[]> {
  const tasks = platforms.map((p) => searchPlatform(p, kw, limit))
  return Promise.all(tasks)
}
