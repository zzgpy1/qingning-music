import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { getPlayLink } from '@/services/link'
import { fetchWyExtra } from '@/services/extra'
import type { LyricLine, Platform, Quality, Song } from '@/types'

const SETTINGS_KEY = 'qn.music.settings'
const HISTORY_KEY = 'qn.music.history'
const LAST_KEY = 'qn.music.last'
const HISTORY_MAX = 120

type PlayMode = 'order' | 'single' | 'shuffle'
type SleepMode = 'off' | 'timer' | 'track'

interface Settings {
  quality: Quality
  volume: number
  mode: PlayMode
}

function readSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (raw) {
      const o = JSON.parse(raw)
      return {
        quality: (o.quality as Quality) || '320k',
        volume: typeof o.volume === 'number' ? o.volume : 0.9,
        mode: (o.mode as PlayMode) || 'order'
      }
    }
  } catch {}
  return { quality: '320k', volume: 0.9, mode: 'order' }
}

function readHistory(): Song[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY)
    const arr = raw ? JSON.parse(raw) : []
    return Array.isArray(arr) ? arr : []
  } catch {
    return []
  }
}

function parseLyric(lrc?: string | null): LyricLine[] {
  if (!lrc) return []
  const out: LyricLine[] = []
  for (const line of String(lrc).split(/\r?\n/)) {
    const matches = [...line.matchAll(/\[(\d{1,3}):(\d{1,2}(?:\.\d{1,3})?)\]/g)]
    if (!matches.length) continue
    const text = line.replace(/\[[^\]]*\]/g, '').trim()
    if (!text) continue
    for (const m of matches) out.push({ time: Number(m[1]) * 60 + Number(m[2]), text })
  }
  return out.sort((a, b) => a.time - b.time)
}

function preferHttps(url: string): string {
  if (url.startsWith('http://')) return 'https://' + url.slice(7)
  return url
}

export const usePlayer = defineStore('player', () => {
  const s = readSettings()

  const current = ref<Song | null>(null)
  const playlist = ref<Song[]>([])
  const index = ref(-1)
  const playing = ref(false)
  const loading = ref(false)
  const error = ref('')
  const progress = ref(0)
  const duration = ref(0)
  const buffered = ref(0)
  const volume = ref(s.volume)
  const quality = ref<Quality>(s.quality)
  const mode = ref<PlayMode>(s.mode)
  const lyric = ref<LyricLine[]>([])
  const cover = ref('')
  const alt = ref<{ source: Platform; name: string; singer: string } | null>(null)
  const history = ref<Song[]>(readHistory())
  const lastPos = ref(0)
  const muted = ref(false)
  let lastSaveAt = 0

  /** 睡眠定时 */
  const sleepMode = ref<SleepMode>('off')
  const sleepEndAt = ref(0)
  const nowTick = ref(Date.now())
  const sleepToast = ref('')

  let audio: HTMLAudioElement | null = null
  let loadToken = 0
  let retriedScheme = false
  let failStreak = 0
  let tickTimer: ReturnType<typeof setInterval> | null = null

  const lyricIndex = computed(() => {
    if (!lyric.value.length) return -1
    const t = progress.value
    let idx = -1
    for (let i = 0; i < lyric.value.length; i++) {
      if (lyric.value[i].time <= t + 0.15) idx = i
      else break
    }
    return idx
  })

  const sleepRemain = computed(() =>
    sleepMode.value === 'timer' && sleepEndAt.value
      ? Math.max(0, Math.round((sleepEndAt.value - nowTick.value) / 1000))
      : 0
  )

  function startTick() {
    if (tickTimer) return
    tickTimer = setInterval(() => {
      nowTick.value = Date.now()
      if (sleepMode.value === 'timer' && sleepEndAt.value && nowTick.value >= sleepEndAt.value) {
        stopSleep('定时到，已暂停播放')
      }
    }, 1000)
  }

  function persist() {
    try {
      localStorage.setItem(
        SETTINGS_KEY,
        JSON.stringify({ quality: quality.value, volume: volume.value, mode: mode.value })
      )
    } catch {}
  }

  function saveLast(song: Song, pos: number) {
    try {
      localStorage.setItem(LAST_KEY, JSON.stringify({ song, pos, at: Date.now() }))
    } catch {}
  }

  /** 启动时恢复上次的歌（只恢复信息和进度，不自动播放） */
  function restore() {
    try {
      const raw = localStorage.getItem(LAST_KEY)
      if (!raw) return
      const o = JSON.parse(raw)
      if (!o?.song?.key) return
      current.value = o.song as Song
      playlist.value = [o.song as Song]
      index.value = 0
      duration.value = (o.song as Song).interval || 0
      lastPos.value = Number(o.pos) || 0
      cover.value = (o.song as Song).pic || ''
      const el = ensureAudio()
      el.volume = volume.value
    } catch {}
  }

  /** 恢复后点播放，从上次的位置继续 */
  function resumeLast() {
    if (!current.value) return
    const el = ensureAudio()
    if (el.src) {
      el.play().catch(() => undefined)
      return
    }
    playSong(current.value, playlist.value.length ? playlist.value : undefined).then(() => {
      if (lastPos.value > 3 && el.duration) el.currentTime = Math.min(lastPos.value, el.duration - 3)
    })
  }

  function pushHistory(song: Song) {
    const list = history.value.filter((x) => x.key !== song.key)
    list.unshift(song)
    history.value = list.slice(0, HISTORY_MAX)
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history.value))
    } catch {}
  }

  function ensureAudio(): HTMLAudioElement {
    if (audio) return audio
    const el = new Audio()
    el.preload = 'auto'
    el.volume = volume.value
    el.addEventListener('timeupdate', () => {
      progress.value = el.currentTime || 0
      const now = Date.now()
      if (current.value && now - lastSaveAt > 4000) {
        lastSaveAt = now
        saveLast(current.value, el.currentTime || 0)
      }
    })
    el.addEventListener('loadedmetadata', () => {
      duration.value = Number.isFinite(el.duration) ? el.duration : 0
    })
    el.addEventListener('durationchange', () => {
      duration.value = Number.isFinite(el.duration) ? el.duration : 0
    })
    el.addEventListener('progress', () => {
      try {
        if (el.buffered.length) buffered.value = el.buffered.end(el.buffered.length - 1)
      } catch {}
    })
    el.addEventListener('playing', () => {
      playing.value = true
      loading.value = false
      failStreak = 0
      error.value = ''
    })
    el.addEventListener('pause', () => {
      playing.value = false
    })
    el.addEventListener('waiting', () => {
      loading.value = true
    })
    el.addEventListener('canplay', () => {
      loading.value = false
    })
    el.addEventListener('ended', () => handleEnded())
    el.addEventListener('error', () => handleError())
    el.style.display = 'none'
    try {
      document.body.appendChild(el)
    } catch {}
    ;(window as any).__qnAudio = el
    audio = el
    return el
  }

  /** 一首歌放不出来：先换协议再试，还不行就计数并跳下一首 */
  function noteFail(msg: string) {
    loading.value = false
    playing.value = false
    failStreak++
    if (failStreak >= 5) {
      error.value = '连着几首都放不出来，先停一下，换一首或稍后再试'
      return
    }
    error.value = msg
    const token = loadToken
    setTimeout(() => {
      if (token === loadToken && current.value) next(true)
    }, 700)
  }

  function handleError() {
    const el = audio
    if (!el || !current.value) {
      loading.value = false
      error.value = '播放失败'
      return
    }
    // 有的源只认 http、有的只认 https，换一次协议再试
    if (!retriedScheme) {
      retriedScheme = true
      if (el.src.startsWith('https://')) {
        el.src = 'http://' + el.src.slice(8)
      } else if (el.src.startsWith('http://')) {
        el.src = 'https://' + el.src.slice(7)
      } else {
        noteFail('这首放不出来，换下一首')
        return
      }
      el.load()
      el.play().catch(() => undefined)
      return
    }
    const code = el.error?.code
    noteFail(code === 4 ? '音源格式不支持，换下一首' : '这首放不出来，换下一首')
  }

  function handleEnded() {
    if (sleepMode.value === 'track') {
      stopSleep('已播完当前这首，自动暂停')
      return
    }
    if (mode.value === 'single') {
      if (audio) {
        audio.currentTime = 0
        audio.play().catch(() => undefined)
      }
      return
    }
    next(true)
  }

  async function playSong(song: Song, list?: Song[]) {
    if (list && list.length) {
      playlist.value = list
      index.value = list.findIndex((x) => x.key === song.key)
    } else if (!playlist.value.some((x) => x.key === song.key)) {
      playlist.value = [song]
      index.value = 0
    } else {
      index.value = playlist.value.findIndex((x) => x.key === song.key)
    }

    const token = ++loadToken
    current.value = song
    error.value = ''
    loading.value = true
    progress.value = 0
    duration.value = song.interval || 0
    lyric.value = []
    cover.value = song.pic || ''
    alt.value = null
    playing.value = false
    retriedScheme = false
    pushHistory(song)
    saveLast(song, 0)

    const el = ensureAudio()
    el.pause()

    try {
      const link = await getPlayLink(song, quality.value)
      if (token !== loadToken) return
      const url = preferHttps(link.url)
      if (link.lyric) lyric.value = parseLyric(link.lyric)
      if (link.cover) cover.value = link.cover
      alt.value = link.alt ? { source: link.alt.source, name: link.alt.name, singer: link.alt.singer } : null

      // 网易云补封面/歌词（不阻塞播放）
      if (song.source === 'wy' && (!link.cover || !link.lyric)) {
        fetchWyExtra(song.id)
          .then((extra) => {
            if (token !== loadToken) return
            if (!cover.value && extra.cover) cover.value = extra.cover
            if (!lyric.value.length && extra.lyric) lyric.value = parseLyric(extra.lyric)
          })
          .catch(() => undefined)
      }

      el.src = url
      el.load()
      await el.play()
    } catch (e: any) {
      if (token !== loadToken) return
      const raw = String(e?.message || '')
      // 取链失败给的是中文文案；audio.play() 失败是浏览器英文原文，统一换成好懂的说法
      const msg = /[\u4e00-\u9fa5]/.test(raw) ? raw : '这首放不出来，换下一首'
      noteFail(msg)
    }
  }

  function toggle() {
    const el = ensureAudio()
    if (!current.value) return
    if (!el.src) {
      resumeLast()
      return
    }
    if (el.paused) el.play().catch(() => undefined)
    else el.pause()
  }

  function next(auto = false) {
    if (!playlist.value.length) return
    if (mode.value === 'shuffle' && auto) {
      const pool = playlist.value.filter((x) => x.key !== current.value?.key)
      const pick = pool.length ? pool[Math.floor(Math.random() * pool.length)] : playlist.value[0]
      playSong(pick)
      return
    }
    const i = index.value
    if (i + 1 >= playlist.value.length) {
      playSong(playlist.value[0])
      return
    }
    playSong(playlist.value[i + 1])
  }

  function prev() {
    if (!playlist.value.length) return
    const i = index.value
    if (i <= 0) {
      playSong(playlist.value[playlist.value.length - 1])
      return
    }
    playSong(playlist.value[i - 1])
  }

  function seek(sec: number) {
    const el = ensureAudio()
    if (!Number.isFinite(sec)) return
    el.currentTime = Math.max(0, Math.min(sec, duration.value || sec))
    progress.value = el.currentTime
  }

  function seekRatio(r: number) {
    if (!duration.value) return
    seek(duration.value * Math.max(0, Math.min(1, r)))
  }

  function setVolume(v: number) {
    volume.value = Math.max(0, Math.min(1, v))
    ensureAudio().volume = volume.value
    persist()
  }

  function setQuality(q: Quality) {
    quality.value = q
    persist()
    if (current.value) playSong(current.value)
  }

  function cycleMode() {
    mode.value = mode.value === 'order' ? 'single' : mode.value === 'single' ? 'shuffle' : 'order'
    persist()
  }

  /* ---------------- 播放队列 ---------------- */
  function playAt(i: number) {
    const song = playlist.value[i]
    if (song) playSong(song)
  }

  function removeAt(i: number) {
    if (i < 0 || i >= playlist.value.length) return
    const wasCurrent = i === index.value
    const next2 = playlist.value.filter((_, k) => k !== i)
    playlist.value = next2
    if (wasCurrent) {
      if (!next2.length) {
        stop()
        return
      }
      index.value = Math.min(i, next2.length - 1)
      playSong(next2[index.value])
    } else if (i < index.value) {
      index.value = index.value - 1
    }
  }

  function clearQueue() {
    if (!playlist.value.length) return
    stop()
    playlist.value = []
    index.value = -1
  }

  function toggleMute() {
    const el = ensureAudio()
    muted.value = !muted.value
    el.muted = muted.value
  }

  /* ---------------- 睡眠定时 ---------------- */
  function setSleepMinutes(minutes: number) {
    startTick()
    if (!minutes || minutes <= 0) {
      sleepMode.value = 'off'
      sleepEndAt.value = 0
      return
    }
    sleepMode.value = 'timer'
    sleepEndAt.value = Date.now() + minutes * 60 * 1000
    nowTick.value = Date.now()
  }

  function setSleepTrack(on: boolean) {
    startTick()
    if (on) {
      sleepMode.value = 'track'
      sleepEndAt.value = 0
    } else if (sleepMode.value === 'track') {
      sleepMode.value = 'off'
    }
  }

  function stopSleep(msg: string) {
    sleepMode.value = 'off'
    sleepEndAt.value = 0
    const el = ensureAudio()
    el.pause()
    sleepToast.value = msg
    setTimeout(() => (sleepToast.value = ''), 4000)
  }

  function stop() {
    const el = ensureAudio()
    el.pause()
    el.removeAttribute('src')
    el.load()
    current.value = null
    playing.value = false
    progress.value = 0
    duration.value = 0
    lyric.value = []
    alt.value = null
  }

  function clearHistory() {
    history.value = []
    localStorage.removeItem(HISTORY_KEY)
  }

  return {
    current,
    playlist,
    index,
    playing,
    loading,
    error,
    progress,
    duration,
    buffered,
    volume,
    quality,
    mode,
    lyric,
    cover,
    alt,
    history,
    lyricIndex,
    sleepMode,
    sleepRemain,
    sleepToast,
    muted,
    restore,
    resumeLast,
    playSong,
    toggle,
    next,
    prev,
    seek,
    seekRatio,
    setVolume,
    setQuality,
    cycleMode,
    playAt,
    removeAt,
    clearQueue,
    toggleMute,
    setSleepMinutes,
    setSleepTrack,
    stopSleep,
    stop,
    clearHistory
  }
})
