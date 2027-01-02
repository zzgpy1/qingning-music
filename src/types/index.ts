export type Platform = 'wy' | 'tx' | 'kw' | 'kg' | 'mg'

export type Quality = '128k' | '320k' | 'flac'

export interface Song {
  /** 全局唯一键：source:id */
  key: string
  id: string
  source: Platform
  name: string
  singer: string
  album: string
  /** 时长（秒） */
  interval: number
  pic?: string
  /** 平台特有字段（酷狗的 hash / albumId 等） */
  extra?: Record<string, any>
}

export interface PlayLink {
  url: string
  quality: string
  format?: string
  lyric?: string | null
  cover?: string | null
  /** 本平台没音源时，实际用的是哪个平台的同款 */
  alt?: { source: Platform; name: string; singer: string }
}

export interface LyricLine {
  time: number
  text: string
}

export const PLATFORM_LABEL: Record<Platform, string> = {
  wy: '网易云',
  tx: 'QQ音乐',
  kw: '酷我',
  kg: '酷狗',
  mg: '咪咕'
}

export const PLATFORM_SHORT: Record<Platform, string> = {
  wy: '网易',
  tx: 'QQ',
  kw: '酷我',
  kg: '酷狗',
  mg: '咪咕'
}

export const QUALITY_LABEL: Record<Quality, string> = {
  '128k': '标准',
  '320k': '高品',
  flac: '无损'
}
