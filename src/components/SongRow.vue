<script setup lang="ts">
import { computed } from 'vue'
import { PlayIcon, HeartIcon as HeartSolid, PauseIcon } from '@heroicons/vue/24/solid'
import { HeartIcon } from '@heroicons/vue/24/outline'
import { useLibrary } from '@/stores/library'
import { usePlayer } from '@/stores/player'
import { PLATFORM_SHORT, type Song } from '@/types'

const props = defineProps<{ song: Song; index?: number; dense?: boolean }>()
const emit = defineEmits<{ (e: 'play', song: Song): void }>()

const lib = useLibrary()
const player = usePlayer()

const isFav = computed(() => lib.has(props.song))
const isCurrent = computed(() => player.current?.key === props.song.key)
const isPlaying = computed(() => isCurrent.value && player.playing)

function fmt(sec: number) {
  if (!sec) return '--:--'
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

/** 没封面时按 key 生成稳定渐变，避免一排灰块 */
const grad = computed(() => {
  const k = props.song.key
  let h = 0
  for (let i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) % 997
  return 'rg' + (h % 12)
})

function onClick() {
  emit('play', props.song)
}
</script>

<template>
  <div
    class="group relative flex items-center gap-3 px-3 sm:px-4 h-[56px] cursor-pointer transition-colors"
    :class="isCurrent ? 'bg-lime-400/[0.06]' : 'hover:bg-white/[0.04]'"
    @dblclick="onClick"
    @click="onClick"
  >
    <!-- 序号 / 播放键 -->
    <div class="w-7 h-7 shrink-0 grid place-items-center relative">
      <span v-if="isCurrent" class="eq" :class="isPlaying ? '' : 'paused'"><i /><i /><i /></span>
      <span
        v-else-if="index !== undefined"
        class="text-xs text-slate-600 tabular-nums group-hover:opacity-0 transition"
      >
        {{ index + 1 }}
      </span>
      <span
        class="absolute inset-0 grid place-items-center rounded-full text-lime-400 opacity-0 group-hover:opacity-100 transition"
        :class="index === undefined ? 'opacity-100' : ''"
      >
        <PauseIcon v-if="isPlaying" class="w-3.5 h-3.5" />
        <PlayIcon v-else class="w-3.5 h-3.5" />
      </span>
    </div>

    <!-- 封面 -->
    <div class="w-10 h-10 rounded-lg shrink-0 overflow-hidden grid place-items-center ring-1 ring-white/5 relative" :class="song.pic ? 'bg-ink-800' : grad">
      <img v-if="song.pic" :src="song.pic" class="w-full h-full object-cover" alt="" loading="lazy" />
      <span v-else class="text-white/70 text-sm drop-shadow">♪</span>
      <span v-if="song.pic" class="absolute inset-0 ring-1 ring-inset ring-white/10 rounded-lg" />
    </div>

    <!-- 歌名 -->
    <div class="min-w-0 flex-1">
      <div class="text-[13.5px] truncate" :class="isCurrent ? 'text-lime-400 font-medium' : 'text-slate-100'">
        {{ song.name }}
        <span v-if="song.source === 'mg'" class="ml-1 text-[10px] text-slate-600">试听</span>
      </div>
      <div class="text-[11.5px] text-slate-500 truncate">{{ song.singer }}</div>
    </div>

    <!-- 专辑 -->
    <div class="hidden md:block w-44 text-xs text-slate-600 truncate">{{ song.album || '—' }}</div>

    <!-- 平台 -->
    <span class="hidden sm:inline px-1.5 py-0.5 rounded text-[10px] bg-white/[0.05] text-slate-400 shrink-0">
      {{ PLATFORM_SHORT[song.source] }}
    </span>

    <!-- 时长 -->
    <span class="w-11 text-right text-[11.5px] text-slate-600 tabular-nums shrink-0">{{ fmt(song.interval) }}</span>

    <!-- 收藏 -->
    <button
      class="w-8 h-8 grid place-items-center rounded-full shrink-0 transition"
      :class="isFav ? 'text-lime-400' : 'text-slate-600 hover:text-slate-300 opacity-0 group-hover:opacity-100'"
      :style="isFav ? '' : 'opacity:1'"
      @click.stop="lib.toggle(song)"
    >
      <HeartSolid v-if="isFav" class="w-4 h-4" />
      <HeartIcon v-else class="w-4 h-4" />
    </button>
  </div>
</template>
