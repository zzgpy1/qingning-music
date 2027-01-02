<script setup lang="ts">
import { computed, ref } from 'vue'
import { usePlayer } from '@/stores/player'
import { useLibrary } from '@/stores/library'
import { THEMES, applyTheme, getTheme } from '@/theme'
import { QUALITY_LABEL, type Quality } from '@/types'
import {
  isUpdating,
  openReleasePage,
  refreshUpdate,
  startUpdate,
  updateState
} from '@/services/updater'
import { isAndroidApp, isTauri } from '@/services/versionCheck'
import { getUpdateProxy, setUpdateProxy } from '@/services/updateProxy'

const player = usePlayer()
const lib = useLibrary()
const done = ref('')

const ver = __APP_VERSION__
const qualities: Quality[] = ['128k', '320k', 'flac']
const theme = ref(getTheme())
const sleepChoices = [15, 30, 45, 60, 90]

const modeLabel = computed(() =>
  player.mode === 'order' ? '顺序播放' : player.mode === 'single' ? '单曲循环' : '随机播放'
)

/* ---------- 版本更新 ---------- */
const desktop = isTauri()
const proxy = ref(getUpdateProxy())
const busy = computed(() => isUpdating())
const platformName = computed(() =>
  isTauri() ? 'Windows 桌面端' : isAndroidApp() ? '安卓端' : '网页版'
)
const updText = computed(() => {
  const s = updateState
  if (s.phase === 'checking') return '正在检查…'
  if (s.phase === 'latest') return s.message || '已是最新版本'
  if (s.phase === 'available') return `发现新版本 v${s.latest?.version}`
  if (s.phase === 'downloading')
    return s.percent > 0 ? `正在下载 v${s.latest?.version} ${s.percent}%` : `正在下载 v${s.latest?.version}…`
  if (s.phase === 'installing') return '下载完成，正在启动安装程序…'
  if (s.phase === 'error') return s.message
  return ''
})

async function checkUpdate() {
  await refreshUpdate()
  if (updateState.phase === 'latest') flash(updateState.message)
}

async function doUpdate() {
  if (busy.value) return
  if (updateState.phase === 'available') await startUpdate()
  else await refreshUpdate()
}

function saveProxy() {
  setUpdateProxy(proxy.value)
  flash(proxy.value.trim() ? '下载代理已保存' : '已清空下载代理')
}

const sleepLabel = computed(() => {
  if (player.sleepMode === 'track') return '播完当前这首'
  if (player.sleepMode === 'timer') {
    const m = Math.floor(player.sleepRemain / 60)
    const s = player.sleepRemain % 60
    return `${m}:${String(s).padStart(2, '0')} 后暂停`
  }
  return '未开启'
})

function flash(msg: string) {
  done.value = msg
  setTimeout(() => (done.value = ''), 1600)
}

function pickTheme(k: string) {
  theme.value = k
  applyTheme(k)
}

function setSleep(min: number) {
  player.setSleepMinutes(min)
  flash(min ? `${min} 分钟后自动暂停` : '已关闭定时')
}

function clearAll() {
  lib.clear()
  player.clearHistory()
  try {
    localStorage.removeItem('qn.music.recent_search')
  } catch {}
  flash('已清除收藏、播放记录和搜索记录')
}
</script>

<template>
  <div class="max-w-2xl mx-auto px-4 sm:px-6 py-5 pb-24">
    <div class="mb-4">
      <h1 class="text-xl font-bold tracking-tight">设置</h1>
      <p class="text-xs text-slate-500 mt-1">主题、音质、定时都在这儿</p>
    </div>

    <!-- 主题 -->
    <div class="text-xs text-slate-500 mb-2">主题</div>
    <div class="rounded-xl bg-ink-900/60 border border-ink-800/70 p-4">
      <div class="flex flex-wrap gap-3">
        <button
          v-for="t in THEMES"
          :key="t.key"
          class="flex flex-col items-center gap-1.5"
          @click="pickTheme(t.key)"
        >
          <span
            class="w-9 h-9 rounded-full ring-2 transition"
            :class="theme === t.key ? 'ring-lime-400' : 'ring-transparent'"
            :style="{ background: t.swatch }"
          />
          <span class="text-[11px]" :class="theme === t.key ? 'text-lime-300' : 'text-slate-500'">{{ t.name }}</span>
        </button>
      </div>
      <div class="mt-2 text-xs text-slate-600">换主题即时生效，桌面和手机都记住</div>
    </div>

    <!-- 音质 -->
    <div class="text-xs text-slate-500 mt-6 mb-2">音质</div>
    <div class="rounded-xl bg-ink-900/60 border border-ink-800/70 divide-y divide-ink-800/60">
      <button
        v-for="q in qualities"
        :key="q"
        class="w-full px-4 py-3 flex items-center justify-between hover:bg-ink-850/60"
        @click="player.setQuality(q); flash('音质已切换为' + QUALITY_LABEL[q])"
      >
        <div class="text-left">
          <div class="text-sm">{{ QUALITY_LABEL[q] }}</div>
          <div class="text-xs text-slate-500">
            {{ q === '128k' ? '省流量，速度快' : q === '320k' ? '日常听够用（默认）' : '最好音质，文件较大、起播稍慢' }}
          </div>
        </div>
        <span v-if="player.quality === q" class="text-lime-400 text-sm">✓</span>
      </button>
    </div>

    <!-- 定时 -->
    <div class="text-xs text-slate-500 mt-6 mb-2">定时</div>
    <div class="rounded-xl bg-ink-900/60 border border-ink-800/70 p-4">
      <div class="flex items-center justify-between">
        <div class="text-sm">睡眠定时</div>
        <div class="text-xs text-slate-400 tabular-nums">{{ sleepLabel }}</div>
      </div>
      <div class="mt-3 flex flex-wrap gap-2">
        <button
          v-for="m in sleepChoices"
          :key="m"
          class="px-3 py-1.5 rounded-full text-xs border transition"
          :class="
            player.sleepMode === 'timer' && player.sleepRemain > (m - 1) * 60 && player.sleepRemain <= m * 60
              ? 'border-lime-400/60 bg-lime-400/10 text-lime-300'
              : 'border-ink-700 text-slate-400 hover:text-slate-200'
          "
          @click="setSleep(m)"
        >
          {{ m }} 分钟
        </button>
        <button
          class="px-3 py-1.5 rounded-full text-xs border transition"
          :class="player.sleepMode === 'track' ? 'border-lime-400/60 bg-lime-400/10 text-lime-300' : 'border-ink-700 text-slate-400'"
          @click="player.setSleepTrack(true); flash('播完当前这首就暂停')"
        >
          播完这首
        </button>
        <button class="px-3 py-1.5 rounded-full text-xs border border-ink-700 text-slate-400" @click="setSleep(0)">关闭</button>
      </div>
      <div class="mt-2 text-xs text-slate-600">到点自动暂停，不会关掉应用</div>
    </div>

    <!-- 播放 -->
    <div class="text-xs text-slate-500 mt-6 mb-2">播放</div>
    <div class="rounded-xl bg-ink-900/60 border border-ink-800/70 divide-y divide-ink-800/60">
      <button class="w-full px-4 py-3 flex items-center justify-between hover:bg-ink-850/60" @click="player.cycleMode()">
        <div class="text-left">
          <div class="text-sm">播放模式</div>
          <div class="text-xs text-slate-500">点一下换一种</div>
        </div>
        <span class="text-sm text-slate-300">{{ modeLabel }}</span>
      </button>
      <div class="px-4 py-3">
        <div class="text-sm">音量 {{ Math.round(player.volume * 100) }}%</div>
        <input
          type="range"
          min="0"
          max="100"
          :value="player.volume * 100"
          class="w-full mt-2"
          @input="player.setVolume(Number(($event.target as HTMLInputElement).value) / 100)"
        />
      </div>
    </div>

    <!-- 版本更新 -->
    <div class="text-xs text-slate-500 mt-6 mb-2">版本更新</div>
    <div class="rounded-xl bg-ink-900/60 border border-ink-800/70 divide-y divide-ink-800/60">
      <div class="px-4 py-3 flex items-center justify-between gap-3">
        <div class="min-w-0">
          <div class="text-sm">当前版本</div>
          <div class="text-xs text-slate-500 truncate">v{{ ver }} · {{ platformName }}</div>
        </div>
        <button
          class="shrink-0 px-3 py-1.5 rounded-full text-xs border transition disabled:opacity-50"
          :class="
            updateState.phase === 'available'
              ? 'border-lime-400/60 bg-lime-400/10 text-lime-300'
              : 'border-ink-700 text-slate-300 hover:text-lime-300 hover:border-lime-400/50'
          "
          :disabled="busy || updateState.phase === 'checking'"
          @click="updateState.phase === 'available' ? doUpdate() : checkUpdate()"
        >
          {{ updateState.phase === 'available' ? '立即更新' : busy ? '更新中…' : '检查更新' }}
        </button>
      </div>

      <div v-if="updText" class="px-4 py-3">
        <div class="text-xs" :class="updateState.phase === 'error' ? 'text-rose-300' : 'text-slate-400'">
          {{ updText }}
        </div>
        <div v-if="busy" class="mt-2 h-1 rounded-full bg-white/10 overflow-hidden">
          <div
            class="h-full rounded-full bg-lime-400 transition-[width] duration-300"
            :style="updateState.percent ? { width: updateState.percent + '%' } : { width: '40%' }"
          />
        </div>
        <button
          v-if="updateState.phase === 'error' && updateState.latest"
          class="mt-2 text-xs text-slate-400 underline underline-offset-2 hover:text-slate-200"
          @click="openReleasePage(updateState.latest?.version)"
        >
          打不开就点这里去发布页手动下载
        </button>
      </div>

      <div v-if="desktop" class="px-4 py-3">
        <div class="text-sm">下载代理</div>
        <div class="text-xs text-slate-500 mt-0.5">直连 GitHub 太慢时填一下，比如 http://192.168.1.175:7890</div>
        <div class="mt-2 flex gap-2">
          <input
            v-model="proxy"
            type="text"
            placeholder="留空则走公共中转"
            class="flex-1 min-w-0 h-9 px-3 rounded-lg bg-ink-950/70 border border-ink-800 text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-lime-400/50"
          />
          <button
            class="px-3 h-9 rounded-lg text-xs border border-ink-700 text-slate-300 hover:text-lime-300 hover:border-lime-400/50"
            @click="saveProxy"
          >
            保存
          </button>
        </div>
      </div>
    </div>

    <!-- 数据 -->
    <div class="text-xs text-slate-500 mt-6 mb-2">数据</div>
    <div class="rounded-xl bg-ink-900/60 border border-ink-800/70">
      <button class="w-full px-4 py-3 flex items-center justify-between hover:bg-ink-850/60" @click="clearAll">
        <span class="text-sm">清除本地数据</span>
        <span class="text-xs text-slate-500">收藏 {{ lib.favorites.length }} · 记录 {{ player.history.length }}</span>
      </button>
    </div>

    <div class="mt-8 text-xs text-slate-600 leading-relaxed">
      <div>青柠音乐 v{{ ver }}</div>
      <div class="mt-1">
        歌曲搜索来自网易云、QQ、酷我、酷狗、咪咕的公开接口，榜单取自各平台公开榜单，音源由聚合解析服务提供。
        资源版权归各平台与权利人所有，仅供个人试听学习使用。
      </div>
    </div>

    <div
      v-if="done"
      class="fixed bottom-24 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full bg-ink-800 text-sm text-slate-200 shadow-lg"
    >
      {{ done }}
    </div>
  </div>
</template>
