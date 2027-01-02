<script setup lang="ts">
import { computed } from 'vue'
import {
  PlayIcon,
  PauseIcon,
  ForwardIcon,
  BackwardIcon,
  ArrowsRightLeftIcon,
  ArrowPathRoundedSquareIcon,
  SpeakerWaveIcon,
  SpeakerXMarkIcon,
  QueueListIcon,
  MusicalNoteIcon,
  ChevronUpIcon
} from '@heroicons/vue/24/solid'
import { usePlayer } from '@/stores/player'
import { PLATFORM_SHORT, QUALITY_LABEL } from '@/types'

const emit = defineEmits<{ (e: 'expand'): void; (e: 'queue'): void }>()
const player = usePlayer()

const pct = computed(() => (player.duration ? (player.progress / player.duration) * 1000 : 0))

function fmt(sec: number) {
  if (!Number.isFinite(sec) || sec <= 0) return '00:00'
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function onSeekBar(e: MouseEvent) {
  if (!player.duration) return
  const el = e.currentTarget as HTMLElement
  const rect = el.getBoundingClientRect()
  const ratio = (e.clientX - rect.left) / rect.width
  player.seekRatio(ratio)
}

const modeText = computed(() =>
  player.mode === 'order' ? '顺序' : player.mode === 'single' ? '单曲' : '随机'
)
</script>

<template>
  <div class="shrink-0 safe-bottom relative border-t border-ink-800/60 bg-ink-900/85 backdrop-blur-xl">
    <!-- 顶部细进度 -->
    <div class="px-3 sm:px-4 pt-2 pb-1 group cursor-pointer" @click="onSeekBar">
      <div class="h-1 rounded-full bg-white/[0.08] overflow-hidden transition group-hover:h-1.5">
        <div
          class="h-full rounded-full bg-gradient-to-r from-lime-300 to-lime-500 transition-[width] duration-150"
          :style="{ width: pct / 10 + '%' }"
        />
      </div>
    </div>

    <div class="h-[66px] px-3 sm:px-4 flex items-center gap-3">
      <!-- 当前歌曲 -->
      <div class="flex items-center gap-3 min-w-0 flex-1">
        <button
          class="w-11 h-11 rounded-xl overflow-hidden bg-ink-800 grid place-items-center shrink-0 ring-1 ring-white/5 relative group"
          @click="emit('expand')"
        >
          <img v-if="player.cover" :src="player.cover" class="w-full h-full object-cover" alt="" @error="player.cover = ''" />
          <MusicalNoteIcon v-else class="w-5 h-5 text-slate-600" />
          <span class="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition grid place-items-center">
            <ChevronUpIcon class="w-4 h-4 text-white" />
          </span>
        </button>
        <div class="min-w-0">
          <div class="text-sm font-medium truncate flex items-center gap-1.5">
            <span :class="player.playing ? 'text-slate-100' : 'text-slate-200'">{{ player.current?.name || '还没有播放音乐' }}</span>
            <span v-if="player.loading" class="w-3 h-3 rounded-full border-2 border-lime-400/30 border-t-lime-400 animate-spin shrink-0" />
          </div>
          <div class="text-xs text-slate-500 truncate">
            <template v-if="player.error"><span class="text-red-400">{{ player.error }}</span></template>
            <template v-else-if="player.current">
              {{ player.current.singer }}
              <span class="text-slate-700">·</span>
              {{ PLATFORM_SHORT[player.current.source] }}
              <span class="text-slate-700">·</span>
              {{ QUALITY_LABEL[player.quality] }}
              <span v-if="player.alt" class="text-lime-400/80">
                <span class="text-slate-700">·</span>
                {{ PLATFORM_SHORT[player.alt.source] }}同款
              </span>
            </template>
            <template v-else>搜一首想听的歌</template>
          </div>
        </div>
      </div>

      <!-- 时间（桌面） -->
      <div class="hidden md:flex items-center gap-2 text-[11px] text-slate-500 tabular-nums">
        <span>{{ fmt(player.progress) }}</span>
        <span class="text-slate-700">/</span>
        <span>{{ fmt(player.duration) }}</span>
      </div>

      <!-- 控制 -->
      <div class="flex items-center gap-0.5 sm:gap-1">
        <button
          class="w-9 h-9 grid place-items-center rounded-full text-slate-400 hover:text-slate-100 disabled:opacity-30 transition"
          :disabled="!player.playlist.length"
          @click="player.prev()"
        >
          <BackwardIcon class="w-5 h-5" />
        </button>
        <button
          class="w-11 h-11 grid place-items-center rounded-full bg-lime-400 text-ink-950 hover:bg-lime-300 hover:scale-105 disabled:opacity-40 transition shadow-lg shadow-lime-500/20"
          :disabled="!player.current"
          @click="player.toggle()"
        >
          <PauseIcon v-if="player.playing" class="w-5 h-5" />
          <PlayIcon v-else class="w-5 h-5 translate-x-[1px]" />
        </button>
        <button
          class="w-9 h-9 grid place-items-center rounded-full text-slate-400 hover:text-slate-100 disabled:opacity-30 transition"
          :disabled="!player.playlist.length"
          @click="player.next()"
        >
          <ForwardIcon class="w-5 h-5" />
        </button>
      </div>

      <!-- 右侧工具 -->
      <div class="flex items-center gap-1 sm:gap-1.5 md:pl-2 md:border-l md:border-ink-800">
        <button
          class="hidden md:grid w-8 h-8 place-items-center rounded-lg text-slate-400 hover:text-slate-100 hover:bg-ink-850"
          :title="`播放模式：${modeText}`"
          @click="player.cycleMode()"
        >
          <ArrowPathRoundedSquareIcon v-if="player.mode === 'single'" class="w-4 h-4" />
          <ArrowsRightLeftIcon v-else-if="player.mode === 'shuffle'" class="w-4 h-4" />
          <span v-else class="text-[11px] font-semibold">{{ modeText }}</span>
        </button>

        <div class="hidden lg:flex items-center gap-1.5">
          <button class="w-8 h-8 grid place-items-center rounded-lg text-slate-400 hover:text-slate-100" @click="player.toggleMute()">
            <SpeakerXMarkIcon v-if="player.muted || player.volume === 0" class="w-4 h-4" />
            <SpeakerWaveIcon v-else class="w-4 h-4" />
          </button>
          <input
            type="range"
            min="0"
            max="100"
            :value="player.muted ? 0 : player.volume * 100"
            class="w-20"
            @input="player.setVolume(Number(($event.target as HTMLInputElement).value) / 100)"
          />
        </div>

        <button
          class="w-9 h-9 grid place-items-center rounded-lg text-slate-400 hover:text-slate-100 hover:bg-ink-850 relative"
          title="播放队列"
          @click="emit('queue')"
        >
          <QueueListIcon class="w-4.5 h-4.5 w-[18px] h-[18px]" />
          <span
            v-if="player.playlist.length"
            class="absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-lime-400 text-ink-950 text-[10px] font-bold grid place-items-center"
          >
            {{ player.playlist.length > 99 ? '99+' : player.playlist.length }}
          </span>
        </button>
      </div>
    </div>
  </div>
</template>
