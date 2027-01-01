<script setup lang="ts">
import { XMarkIcon, TrashIcon, PlayIcon } from '@heroicons/vue/24/solid'
import { XCircleIcon } from '@heroicons/vue/24/outline'
import { usePlayer } from '@/stores/player'
import { PLATFORM_SHORT } from '@/types'

const emit = defineEmits<{ (e: 'close'): void }>()
const player = usePlayer()
</script>

<template>
  <div class="fixed inset-0 z-[55]">
    <div class="absolute inset-0 bg-black/50" @click="emit('close')" />
    <aside class="absolute inset-y-0 right-0 w-full sm:w-[380px] bg-ink-900 border-l border-ink-800 flex flex-col">
      <div class="shrink-0 h-14 px-4 flex items-center gap-2 border-b border-ink-800/70">
        <div class="text-sm font-medium">播放队列</div>
        <span class="text-xs text-slate-500">{{ player.playlist.length }} 首</span>
        <div class="ml-auto flex items-center gap-1">
          <button
            v-if="player.playlist.length"
            class="h-8 px-2.5 rounded-full text-xs text-slate-400 hover:text-red-400 flex items-center gap-1"
            @click="player.clearQueue()"
          >
            <TrashIcon class="w-3.5 h-3.5" />
            清空
          </button>
          <button class="w-8 h-8 grid place-items-center rounded-full hover:bg-ink-850" @click="emit('close')">
            <XMarkIcon class="w-4 h-4" />
          </button>
        </div>
      </div>

      <div class="flex-1 min-h-0 overflow-y-auto py-2">
        <div v-if="!player.playlist.length" class="py-16 text-center text-sm text-slate-500">
          队列还是空的，去搜一首歌
        </div>

        <div
          v-for="(s, i) in player.playlist"
          :key="s.key + i"
          class="group px-3 py-2 flex items-center gap-2.5 cursor-pointer hover:bg-ink-850/70"
          :class="player.current?.key === s.key ? 'bg-ink-850/50' : ''"
          @click="player.playAt(i)"
        >
          <div class="w-5 text-center text-xs text-slate-600 tabular-nums shrink-0">
            <span v-if="player.current?.key === s.key" class="eq" :class="player.playing ? '' : 'paused'"><i /><i /><i /></span>
            <span v-else>{{ i + 1 }}</span>
          </div>
          <div class="w-9 h-9 rounded shrink-0 overflow-hidden bg-ink-800 grid place-items-center">
            <img v-if="s.pic" :src="s.pic" class="w-full h-full object-cover" alt="" loading="lazy" />
            <span v-else class="text-slate-600 text-xs">♪</span>
          </div>
          <div class="min-w-0 flex-1">
            <div class="text-sm truncate" :class="player.current?.key === s.key ? 'text-lime-400' : 'text-slate-100'">{{ s.name }}</div>
            <div class="text-xs text-slate-500 truncate">{{ s.singer }} · {{ PLATFORM_SHORT[s.source] }}</div>
          </div>
          <button
            class="w-7 h-7 grid place-items-center rounded text-slate-600 opacity-0 group-hover:opacity-100 hover:text-red-400 shrink-0"
            @click.stop="player.removeAt(i)"
          >
            <XCircleIcon class="w-4 h-4" />
          </button>
        </div>
      </div>

      <div class="shrink-0 p-3 border-t border-ink-800/70">
        <button
          class="w-full h-10 rounded-xl bg-lime-400 text-ink-950 text-sm font-semibold flex items-center justify-center gap-1.5 hover:bg-lime-300 disabled:opacity-40"
          :disabled="!player.playlist.length"
          @click="player.playAt(0)"
        >
          <PlayIcon class="w-4 h-4" />
          从头开始播
        </button>
      </div>
    </aside>
  </div>
</template>
