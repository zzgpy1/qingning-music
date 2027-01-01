<script setup lang="ts">
import { computed, ref } from 'vue'
import { HeartIcon, ClockIcon, TrashIcon, PlayIcon } from '@heroicons/vue/24/outline'
import SongRow from '@/components/SongRow.vue'
import { useLibrary } from '@/stores/library'
import { usePlayer } from '@/stores/player'
import type { Song } from '@/types'

const lib = useLibrary()
const player = usePlayer()

const tab = ref<'fav' | 'history'>('fav')

const list = computed<Song[]>(() => (tab.value === 'fav' ? lib.favorites : player.history))

function play(song: Song) {
  player.playSong(song, list.value)
}

function playAll() {
  if (list.value.length) player.playSong(list.value[0], list.value)
}

function clearCurrent() {
  if (tab.value === 'fav') lib.clear()
  else player.clearHistory()
}
</script>

<template>
  <div class="max-w-5xl mx-auto px-4 sm:px-6 pt-6 pb-24">
    <!-- 统计 -->
    <div class="grid grid-cols-2 gap-3">
      <button
        class="text-left rounded-2xl p-4 border transition lift"
        :class="tab === 'fav' ? 'border-lime-400/40 bg-lime-400/[0.07]' : 'border-white/[0.06] bg-white/[0.03]'"
        @click="tab = 'fav'"
      >
        <HeartIcon class="w-4 h-4" :class="tab === 'fav' ? 'text-lime-400' : 'text-slate-500'" />
        <div class="mt-2 text-2xl font-bold tabular-nums">{{ lib.favorites.length }}</div>
        <div class="text-xs text-slate-500 mt-0.5">我的收藏</div>
      </button>
      <button
        class="text-left rounded-2xl p-4 border transition lift"
        :class="tab === 'history' ? 'border-lime-400/40 bg-lime-400/[0.07]' : 'border-white/[0.06] bg-white/[0.03]'"
        @click="tab = 'history'"
      >
        <ClockIcon class="w-4 h-4" :class="tab === 'history' ? 'text-lime-400' : 'text-slate-500'" />
        <div class="mt-2 text-2xl font-bold tabular-nums">{{ player.history.length }}</div>
        <div class="text-xs text-slate-500 mt-0.5">最近播放</div>
      </button>
    </div>

    <!-- 操作 -->
    <div class="mt-5 flex items-center gap-2">
      <button
        class="h-9 px-4 rounded-full bg-lime-400 text-ink-950 text-sm font-semibold flex items-center gap-1.5 hover:bg-lime-300 disabled:opacity-40 transition"
        :disabled="!list.length"
        @click="playAll"
      >
        <PlayIcon class="w-4 h-4" />
        播放全部
      </button>
      <button
        v-if="list.length"
        class="ml-auto h-9 px-3 rounded-full text-xs text-slate-500 hover:text-red-400 flex items-center gap-1 transition"
        @click="clearCurrent()"
      >
        <TrashIcon class="w-4 h-4" />
        清空{{ tab === 'fav' ? '收藏' : '记录' }}
      </button>
    </div>

    <!-- 列表 -->
    <div class="mt-4 rounded-2xl overflow-hidden bg-white/[0.02] border border-white/[0.05]">
      <SongRow v-for="(s, i) in list" :key="s.key + i" :song="s" :index="i" @play="play(s)" />
      <div v-if="!list.length" class="py-20 text-center">
        <div class="text-3xl mb-2">{{ tab === 'fav' ? '💚' : '🎵' }}</div>
        <div class="text-sm text-slate-500">
          {{ tab === 'fav' ? '还没有收藏，点歌曲右边的爱心就行' : '还没听过歌，去搜一首' }}
        </div>
      </div>
    </div>
  </div>
</template>
