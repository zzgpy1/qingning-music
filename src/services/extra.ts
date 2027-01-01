import { httpGet, UA } from './http'

export interface SongExtra {
  cover?: string
  lyric?: string
}

/**
 * 网易云的搜索接口不带封面，取链接口也不一定给歌词，
 * 这里用一次 song/detail（拿封面）+ 一次 lyric（拿歌词）补齐。
 * 两条都失败也无所谓，直接返回空。
 */
export async function fetchWyExtra(id: string): Promise<SongExtra> {
  const out: SongExtra = {}
  const headers = { 'User-Agent': UA, Referer: 'https://music.163.com/' }

  try {
    const r = await httpGet(`https://music.163.com/api/song/detail?ids=[${id}]`, { headers, timeout: 6000 })
    const j = JSON.parse(r.text)
    const pic = j?.songs?.[0]?.album?.picUrl
    if (typeof pic === 'string' && pic) out.cover = pic
  } catch {}

  try {
    const r = await httpGet(
      `https://music.163.com/api/song/lyric?os=pc&id=${id}&lv=-1&kv=-1&tv=-1`,
      { headers, timeout: 6000 }
    )
    const j = JSON.parse(r.text)
    const lrc = j?.lrc?.lyric
    if (typeof lrc === 'string' && lrc && !/暂无歌词/.test(lrc)) out.lyric = lrc
  } catch {}

  return out
}
