<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import {
  ChevronDownIcon,
  PlayIcon,
  PauseIcon,
  BackwardIcon,
  ForwardIcon,
  ArrowPathRoundedSquareIcon,
  ArrowsRightLeftIcon,
  MoonIcon,
  SpeakerWaveIcon,
  HeartIcon as HeartSolid
} from '@heroicons/vue/24/solid'
import { HeartIcon } from '@heroicons/vue/24/outline'
import { usePlayer } from '@/stores/player'
import { useLibrary } from '@/stores/library'
import { PLATFORM_LABEL } from '@/types'
import type { Platform } from '@/types'

const emit = defineEmits<{ (e: 'close'): void }>()
const player = usePlayer()
const lib = useLibrary()

const showSleep = ref(false)
const sleepChoices = [15, 30, 45, 60, 90]
const lyricBox = ref<HTMLElement | null>(null)
const lyricEls = ref<HTMLElement[]>([])

const pct = computed(() => (player.duration ? (player.progress / player.duration) * 1000 : 0))
const coverUrl = computed(() => player.cover || player.current?.pic || '')
const hasLyric = computed(() => player.lyric.length > 0)
const isFav = computed(() => (player.current ? lib.has(player.current) : false))

const altLabel = computed(() => {
  const a = player.alt
  if (!a) return ''
  return `${PLATFORM_LABEL[a.source as Platform] || '其他平台'}同款`
})

const grad = computed(() => {
  const k = player.current?.key || ''
  let h = 0
  for (let i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) % 997
  return 'rg' + (h % 12)
})

const sleepLabel = computed(() => {
  if (player.sleepMode === 'track') return '播完这首'
  if (player.sleepMode === 'timer') {
    const m = Math.floor(player.sleepRemain / 60)
    const s = player.sleepRemain % 60
    return `${m}:${String(s).padStart(2, '0')}`
  }
  return ''
})

function fmt(sec: number) {
  if (!sec || !Number.isFinite(sec)) return '0:00'
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

function seekInput(e: Event) {
  player.seekRatio(Number((e.target as HTMLInputElement).value) / 1000)
}

function pickSleep(min: number) {
  player.setSleepMinutes(min)
  showSleep.value = false
}

watch(
  () => player.lyricIndex,
  async (i) => {
    if (i < 0) return
    await nextTick()
    const box = lyricBox.value
    const el = lyricEls.value[i]
    if (!box || !el) return
    const delta = el.getBoundingClientRect().top - box.getBoundingClientRect().top
    box.scrollTo({
      top: box.scrollTop + delta - box.clientHeight / 2 + el.clientHeight / 2,
      behavior: 'smooth'
    })
  }
)
</script>

<template>
  <div class="fixed inset-0 z-50 bg-ink-950 overflow-hidden">
    <!-- 背景模糊封面 -->
    <div class="absolute inset-0">
      <img
        v-if="coverUrl"
        :src="coverUrl"
        class="w-full h-full object-cover scale-125 blur-[70px] opacity-30"
        alt=""
      />
      <div v-else class="w-full h-full scale-125 blur-[90px] opacity-25" :class="grad" />
      <div class="absolute inset-0 bg-gradient-to-b from-ink-950/70 via-ink-950/85 to-ink-950" />
    </div>

    <div class="relative h-full flex flex-col">
      <!-- 顶栏 -->
      <div class="shrink-0 h-14 px-3 flex items-center gap-2">
        <button class="w-9 h-9 grid place-items-center rounded-full hover:bg-white/10 transition" @click="emit('close')">
          <ChevronDownIcon class="w-5 h-5" />
        </button>
        <div class="text-xs text-slate-400 truncate">正在播放 · {{ player.current?.album || '未知专辑' }}</div>
        <button
          v-if="player.current"
          class="ml-auto w-9 h-9 grid place-items-center rounded-full hover:bg-white/10 transition"
          :class="isFav ? 'text-lime-400' : 'text-slate-400'"
          @click="lib.toggle(player.current)"
        >
          <HeartSolid v-if="isFav" class="w-[18px] h-[18px]" />
          <HeartIcon v-else class="w-[18px] h-[18px]" />
        </button>
        <div class="relative">
          <button
            class="h-9 px-3 rounded-full text-xs flex items-center gap-1.5 border transition"
            :class="player.sleepMode === 'off' ? 'border-white/10 text-slate-400' : 'border-lime-400/60 text-lime-300 bg-lime-400/10'"
            @click="showSleep = !showSleep"
          >
            <MoonIcon class="w-3.5 h-3.5" />
            {{ player.sleepMode === 'off' ? '定时' : sleepLabel }}
          </button>
          <div v-if="showSleep" class="absolute right-0 mt-2 w-44 rounded-xl glass border border-white/10 p-2 shadow-2xl z-10">
            <button
              v-for="m in sleepChoices"
              :key="m"
              class="w-full text-left px-3 py-2 rounded-lg text-sm hover:bg-white/10"
              @click="pickSleep(m)"
            >
              {{ m }} 分钟后暂停
            </button>
            <button class="w-full text-left px-3 py-2 rounded-lg text-sm hover:bg-white/10" @click="player.setSleepTrack(true); showSleep = false">
              播完这首暂停
            </button>
            <button
              class="w-full text-left px-3 py-2 rounded-lg text-sm text-slate-400 hover:bg-white/10"
              @click="player.setSleepMinutes(0); showSleep = false"
            >
              关闭定时
            </button>
          </div>
        </div>
      </div>

      <!-- 主体 -->
      <div class="flex-1 min-h-0 flex flex-col lg:flex-row items-center lg:items-stretch gap-6 px-6 pb-4 max-w-5xl mx-auto w-full">
        <!-- 封面 -->
        <div class="flex-none w-full lg:w-[38%] flex flex-col items-center justify-center">
          <div
            class="relative w-[56vw] max-w-[260px] lg:w-full lg:max-w-[270px] aspect-square rounded-full overflow-hidden shadow-2xl shadow-black/60 ring-1 ring-white/10"
            :class="player.playing ? 'spin-slow' : 'spin-slow paused'"
          >
            <img v-if="coverUrl" :src="coverUrl" class="w-full h-full object-cover" alt="" @error="player.cover = ''" />
            <div v-else class="w-full h-full grid place-items-center" :class="grad">
              <span class="text-6xl text-white/70 drop-shadow-lg">♪</span>
            </div>
            <div class="absolute inset-0 rounded-full ring-1 ring-inset ring-white/10" />
            <div class="absolute inset-0 grid place-items-center">
              <div class="w-[18%] aspect-square rounded-full bg-ink-950/85 border border-white/10" />
            </div>
          </div>

          <div class="mt-5 text-center px-2">
            <div class="text-lg font-semibold truncate max-w-[82vw]">{{ player.current?.name || '未在播放' }}</div>
            <div class="text-sm text-slate-400 truncate max-w-[82vw] mt-1">{{ player.current?.singer }}</div>
            <div
              v-if="altLabel"
              class="mt-2 inline-flex items-center gap-1.5 px-2.5 h-6 rounded-full bg-lime-400/10 border border-lime-400/30 text-[11px] text-lime-300"
              :title="`${player.alt?.name} - ${player.alt?.singer}`"
            >
              <span class="w-1 h-1 rounded-full bg-lime-400" />
              此曲无本平台音源，正在放{{ altLabel }}
            </div>
          </div>
        </div>

        <!-- 歌词 -->
        <div
          ref="lyricBox"
          class="flex-1 min-h-0 max-h-[38vh] lg:max-h-full w-full overflow-y-auto scrollbar-hide"
        >
          <div v-if="!hasLyric" class="h-full min-h-[24vh] grid place-items-center text-sm text-slate-500">
            {{ player.error || '这首歌没有歌词，安静听吧' }}
          </div>
          <div v-else class="pt-28 pb-28 space-y-3.5">
            <div
              v-for="(l, i) in player.lyric"
              :key="i"
              :ref="(el) => { if (el) lyricEls[i] = el as HTMLElement }"
              class="text-center text-[14.5px] leading-7 transition-all duration-300 cursor-pointer px-4"
              :class="
                i === player.lyricIndex
                  ? 'text-lime-300 font-semibold scale-[1.08] drop-shadow-[0_0_12px_rgba(163,230,53,0.25)]'
                  : i === player.lyricIndex - 1 || i === player.lyricIndex + 1
                    ? 'text-slate-300'
                    : 'text-slate-500'
              "
              @click="player.seek(l.time)"
            >
              {{ l.text }}
            </div>
          </div>
        </div>
      </div>

      <!-- 控制 -->
      <div class="shrink-0 px-6 pb-6 safe-bottom max-w-3xl mx-auto w-full">
        <div class="flex items-center gap-2.5 text-[11px] text-slate-500 tabular-nums">
          <span>{{ fmt(player.progress) }}</span>
          <input
            type="range"
            min="0"
            max="1000"
            :value="pct"
            class="flex-1"
            :disabled="!player.duration"
            @input="seekInput"
          />
          <span>{{ fmt(player.duration) }}</span>
        </div>

        <div class="mt-3 flex items-center justify-center gap-5 sm:gap-7">
          <button class="w-9 h-9 grid place-items-center rounded-full text-slate-400 hover:text-slate-200 transition" @click="player.cycleMode()">
            <ArrowPathRoundedSquareIcon v-if="player.mode === 'single'" class="w-5 h-5" />
            <ArrowsRightLeftIcon v-else-if="player.mode === 'shuffle'" class="w-5 h-5" />
            <span v-else class="text-[11px] font-semibold">顺序</span>
          </button>
          <button class="w-11 h-11 grid place-items-center rounded-full text-slate-300 hover:text-white transition" @click="player.prev()">
            <BackwardIcon class="w-6 h-6" />
          </button>
          <button
            class="w-16 h-16 grid place-items-center rounded-full bg-lime-400 text-ink-950 shadow-xl shadow-lime-500/25 hover:bg-lime-300 hover:scale-105 transition"
            @click="player.toggle()"
          >
            <PauseIcon v-if="player.playing" class="w-7 h-7" />
            <PlayIcon v-else class="w-7 h-7 translate-x-[1px]" />
          </button>
          <button class="w-11 h-11 grid place-items-center rounded-full text-slate-300 hover:text-white transition" @click="player.next()">
            <ForwardIcon class="w-6 h-6" />
          </button>
          <div class="w-9 h-9 grid place-items-center text-slate-500">
            <span v-if="player.loading" class="w-4 h-4 rounded-full border-2 border-lime-400/30 border-t-lime-400 animate-spin" />
          </div>
        </div>

        <div class="mt-4 hidden lg:flex items-center gap-2 max-w-xs mx-auto">
          <SpeakerWaveIcon class="w-4 h-4 text-slate-500" />
          <input
            type="range"
            min="0"
            max="100"
            :value="player.volume * 100"
            class="flex-1"
            @input="player.setVolume(Number(($event.target as HTMLInputElement).value) / 100)"
          />
        </div>
      </div>
    </div>
  </div>
</template>
