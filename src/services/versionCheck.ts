import { getUpdateProxy } from './updateProxy'

export interface ReleaseInfo {
  version: string
  /** 安卓安装包直链（有 apk 资产时） */
  apkUrl?: string
  /** Windows 安装包直链（有 exe 资产时） */
  exeUrl?: string
  /** Release 页面，兜底用它 */
  pageUrl: string
  releaseNotes?: string
}

const REPO = 'zzgpy1/qingning-music'
const GH_API = `https://api.github.com/repos/${REPO}/releases/latest`
const MIRROR_API = `https://gh-proxy.com/https://api.github.com/repos/${REPO}/releases/latest`
const API_URLS = [GH_API, MIRROR_API]

/**
 * Release 资产下载的中转前缀（顺序即优先级）。
 * GitHub 直链在国内常常连不上，走这些中转就不用开代理。
 */
export const GH_MIRRORS = ['https://gh-proxy.com/', 'https://ghproxy.net/']

export const REPO_URL = `https://github.com/${REPO}`

/** 当前是不是 Tauri 桌面壳 */
export const isTauri = (): boolean => {
  if (typeof window === 'undefined') return false
  const w = window as any
  return !!(w.__TAURI_INTERNALS__ || w.__TAURI__)
}

/** 当前是不是 Capacitor 安卓壳 */
export const isAndroidApp = (): boolean => {
  if (typeof window === 'undefined') return false
  const c = (window as any).Capacitor
  if (!c) return false
  try {
    return typeof c.isNativePlatform === 'function' ? c.isNativePlatform() : c.platform === 'android'
  } catch {
    return false
  }
}

/**
 * 把一个 GitHub 直链展开成「各中转 + 直连」的候选列表（去重，保持顺序）。
 * directFirst=true 时直连排第一：桌面端走 Rust 侧网络栈，用户开着代理时直连最快，
 * 公共中转反而限速；安卓端原生下载不走系统代理，所以默认先走中转。
 */
export const mirrorUrls = (raw?: string, directFirst = false): string[] => {
  if (!raw) return []
  const out: string[] = []
  const push = (u: string) => {
    if (u && !out.includes(u)) out.push(u)
  }
  if (directFirst) push(raw)
  for (const prefix of GH_MIRRORS) push(`${prefix}${raw}`)
  if (!directFirst) push(raw)
  return out
}

/** 挨个试，返回第一个能拿到 200/206 的地址；全不通返回 null */
export const pickReachable = async (raw?: string, timeoutMs = 8000): Promise<string | null> => {
  const list = mirrorUrls(raw)
  for (const u of list) {
    try {
      const ctrl = new AbortController()
      const timer = setTimeout(() => ctrl.abort(), timeoutMs)
      const res = await fetch(u, {
        method: 'GET',
        headers: { Range: 'bytes=0-1023' },
        signal: ctrl.signal
      })
      clearTimeout(timer)
      if (res.ok || res.status === 206) {
        res.body?.cancel?.()
        return u
      }
    } catch {
      /* 这个通道不通，试下一个 */
    }
  }
  return null
}

const toReleaseInfo = (data: any): ReleaseInfo | null => {
  if (!data || !data.tag_name) return null
  const tag: string = data.tag_name
  const version = tag.startsWith('v') ? tag.substring(1) : tag
  const assets: any[] = data.assets || []
  const apk = assets.find((a) => String(a.name).toLowerCase().endsWith('.apk'))
  const exe = assets.find((a) => String(a.name).toLowerCase().endsWith('.exe'))
  return {
    version,
    apkUrl: apk?.browser_download_url,
    exeUrl: exe?.browser_download_url,
    pageUrl: data.html_url || `${REPO_URL}/releases/latest`,
    releaseNotes: data.body
  }
}

/** 获取最新 Release：桌面端走 Rust 命令（带 UA/超时/镜像兜底），其它环境走 fetch */
export const fetchLatestRelease = async (): Promise<ReleaseInfo | null> => {
  if (isTauri()) {
    try {
      const core = await import('@tauri-apps/api/core')
      const data = await core.invoke<any>('fetch_latest_release', {
        proxy: getUpdateProxy() || null
      })
      const info = toReleaseInfo(data)
      if (info) return info
    } catch (e) {
      console.warn('[更新] 桌面通道获取失败，降级到 fetch:', e)
    }
  }

  for (const url of API_URLS) {
    try {
      const response = await fetch(url, {
        headers: { Accept: 'application/vnd.github.v3+json' }
      })
      if (!response.ok) continue
      const info = toReleaseInfo(await response.json())
      if (info) return info
    } catch {
      /* 换下一个接口 */
    }
  }
  return null
}

export const compareVersions = (v1: string, v2: string): number => {
  const p1 = v1.split('.').map(Number)
  const p2 = v2.split('.').map(Number)
  for (let i = 0; i < Math.max(p1.length, p2.length); i++) {
    const n1 = p1[i] || 0
    const n2 = p2[i] || 0
    if (n1 > n2) return 1
    if (n1 < n2) return -1
  }
  return 0
}
