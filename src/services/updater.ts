import { reactive } from 'vue'
import {
  compareVersions,
  fetchLatestRelease,
  isAndroidApp,
  isTauri,
  mirrorUrls,
  pickReachable,
  REPO_URL,
  type ReleaseInfo
} from './versionCheck'
import { getUpdateProxy } from './updateProxy'

export type UpdatePhase =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'installing'
  | 'latest'
  | 'error'

export interface UpdateState {
  phase: UpdatePhase
  /** 0~100，安卓端原生下载拿不到进度时一直是 0 */
  percent: number
  received: number
  total: number
  latest: ReleaseInfo | null
  message: string
  current: string
}

export const currentVersion = (): string => {
  try {
    return __APP_VERSION__
  } catch {
    return '0.0.0'
  }
}

export const updateState = reactive<UpdateState>({
  phase: 'idle',
  percent: 0,
  received: 0,
  total: 0,
  latest: null,
  message: '',
  current: currentVersion()
})

const set = (patch: Partial<UpdateState>) => Object.assign(updateState, patch)

export const isUpdating = () =>
  updateState.phase === 'downloading' || updateState.phase === 'installing'

/** 这个平台该用的资产 */
const assetUrl = (info: ReleaseInfo): string | undefined => {
  if (isAndroidApp()) return info.apkUrl
  if (isTauri()) return info.exeUrl
  return undefined
}

/** 检查更新；silent=true 时只在真有新版时改状态，不打扰 */
export const refreshUpdate = async (silent = false): Promise<UpdateState> => {
  if (silent && (isUpdating() || updateState.phase === 'available')) return updateState
  set({ phase: 'checking', message: '正在检查更新…' })
  try {
    const latest = await fetchLatestRelease()
    if (!latest) {
      set({ phase: 'error', message: '获取更新信息失败，检查下网络再试' })
      return updateState
    }
    if (compareVersions(updateState.current, latest.version) < 0) {
      set({ phase: 'available', latest, percent: 0, received: 0, total: 0, message: `发现新版本 v${latest.version}` })
    } else {
      set({ phase: 'latest', latest: null, message: `已是最新版本 v${updateState.current}` })
    }
  } catch (e) {
    set({ phase: 'error', message: (e as Error)?.message || '检查更新失败' })
  }
  return updateState
}

/** 桌面端：把 Rust 侧的 update-progress 事件接进状态 */
let detachProgress: (() => void) | null = null
const bindDesktopProgress = async () => {
  if (detachProgress) return
  try {
    const ev = await import('@tauri-apps/api/event')
    const un = await ev.listen<any>('update-progress', (e) => {
      const p = e.payload || {}
      set({
        phase: 'downloading',
        percent: Math.max(0, Math.min(100, p.percent || 0)),
        received: p.received || 0,
        total: p.total || 0
      })
    })
    detachProgress = () => {
      void un()
    }
  } catch {
    /* 拿不到事件就只显示不确定进度条 */
  }
}

/** 桌面端：Rust 下载 + 拉起安装包 */
const runDesktop = async (info: ReleaseInfo): Promise<boolean> => {
  const url = info.exeUrl
  if (!url) {
    set({ phase: 'error', message: '这个版本没有 Windows 安装包' })
    return false
  }
  const proxy = getUpdateProxy()
  // 有代理时直连排第一（最快）；没代理就先走公共中转，别死磕 GitHub 直链
  const urls = mirrorUrls(url, !!proxy)
  await bindDesktopProgress()
  set({
    phase: 'downloading',
    percent: 0,
    received: 0,
    total: 0,
    message: `正在下载 v${info.version}…`
  })

  let core: any
  try {
    core = await import('@tauri-apps/api/core')
  } catch {
    set({ phase: 'error', message: '当前环境不支持应用内更新' })
    return false
  }

  // 文件名保持纯 ASCII：安装包要用 VBS 拉起，中文路径容易出岔子
  const res = await core.invoke<{ path: string | null; error: string }>('download_update', {
    urls,
    fileName: `qingning-music-setup-${info.version}.exe`,
    proxy: proxy || null
  })
  if (!res?.path) {
    set({ phase: 'error', message: `下载失败：${res?.error || '所有下载通道均失败'}` })
    return false
  }
  set({ phase: 'installing', percent: 100, message: '下载完成，应用会自动退出并启动安装程序…' })
  const started = await core.invoke<boolean>('install_downloaded', { filePath: res.path })
  if (!started) {
    set({ phase: 'error', message: '安装包校验没通过或启动失败，点下面用浏览器重新下载' })
    return false
  }
  return true
}

/** 安卓端：原生下载 APK，再交给系统安装器 */
const runAndroid = async (info: ReleaseInfo): Promise<boolean> => {
  const urls = mirrorUrls(info.apkUrl)
  if (!urls.length) {
    set({ phase: 'error', message: '这个版本没有安卓安装包' })
    return false
  }
  set({ phase: 'downloading', percent: 0, message: `正在下载 v${info.version}…` })

  let Filesystem: any = null
  let Directory: any = null
  let FileOpener: any = null
  try {
    const fs = await import('@capacitor/filesystem')
    Filesystem = fs.Filesystem
    Directory = fs.Directory
  } catch (e) {
    console.warn('[更新] Filesystem 不可用:', e)
  }
  try {
    const fo = await import('@capacitor-community/file-opener')
    FileOpener = fo.FileOpener
  } catch (e) {
    console.warn('[更新] FileOpener 不可用:', e)
  }

  if (Filesystem && FileOpener) {
    const fileName = `qingning-music-${info.version}.apk`
    // 先写应用缓存目录：不需要任何存储权限，安装器通过 FileOpener 自带的
    // FileProvider（cache-path）能读到；个别机器缓存盘紧，再退到公开文档目录
    const dirs = [Directory.Cache, Directory.Documents].filter(Boolean)
    for (const url of urls) {
      for (const dir of dirs) {
        try {
          try {
            await Filesystem.deleteFile({ path: fileName, directory: dir })
          } catch {
            /* 首次没有旧文件 */
          }
          await Filesystem.downloadFile({ url, path: fileName, directory: dir })
          let filePath: string = fileName
          try {
            const got = await Filesystem.getUri({ path: fileName, directory: dir })
            if (got?.uri) filePath = got.uri
          } catch {
            /* 拿不到绝对路径就用文件名凑 */
          }
          set({ phase: 'installing', percent: 100, message: '下载完成，正在打开安装程序…' })
          await FileOpener.open({
            filePath,
            contentType: 'application/vnd.android.package-archive'
          })
          return true
        } catch (e) {
          console.warn('[更新] 这个通道下载失败:', url, (e as Error)?.message)
          set({ phase: 'error', message: `下载失败：${(e as Error)?.message || '通道不通'}` })
        }
      }
    }
  }

  // 兜底：系统浏览器下（不用开代理也能下）
  try {
    const target = (await pickReachable(info.apkUrl)) || urls[0]
    const { Browser } = await import('@capacitor/browser')
    await Browser.open({ url: target })
    set({ phase: 'idle', percent: 0, message: '已转到浏览器下载，装完覆盖安装即可' })
    return true
  } catch (e) {
    set({ phase: 'error', message: '打开下载页失败：' + ((e as Error)?.message || '') })
    return false
  }
}

/** 开始更新（按平台自动选路径） */
export const startUpdate = async (): Promise<boolean> => {
  if (!updateState.latest) {
    await refreshUpdate()
    if (!updateState.latest) return false
  }
  if (isUpdating()) return false
  const info = updateState.latest!

  if (isTauri()) return runDesktop(info)
  if (isAndroidApp()) return runAndroid(info)

  // 网页版 / 飞牛版：新标签打开 release 页
  const url = (await pickReachable(assetUrl(info))) || info.pageUrl
  window.open(url, '_blank', 'noopener')
  set({ phase: 'idle', message: '已打开下载页' })
  return true
}

/** 打开 Release 页（兜底出口，系统浏览器走自己的网络） */
export const openReleasePage = async (version?: string) => {
  const target = version ? `${REPO_URL}/releases/tag/v${version}` : `${REPO_URL}/releases/latest`
  if (isTauri()) {
    try {
      const core = await import('@tauri-apps/api/core')
      await core.invoke('open_external', { url: target })
      return
    } catch {
      /* 落到 window.open */
    }
  }
  if (isAndroidApp()) {
    try {
      const { Browser } = await import('@capacitor/browser')
      await Browser.open({ url: target })
      return
    } catch {
      /* 落到 window.open */
    }
  }
  window.open(target, '_blank', 'noopener')
}

/** 启动后延迟一点自动静默检查一次 */
export const autoCheckOnBoot = (delayMs = 5000) => {
  setTimeout(() => {
    void refreshUpdate(true)
  }, delayMs)
}
