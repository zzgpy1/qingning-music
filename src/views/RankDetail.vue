<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ChevronLeftIcon, PlayIcon } from '@heroicons/vue/24/solid'
import SongRow from '@/components/SongRow.vue'
import { fetchRankSongs, RANK_LABEL, type RankSource } from '@/services/rank'
import { usePlayer } from '@/stores/player'
import type { Song } from '@/types'

const route = useRoute()
const router = useRouter()
const player = usePlayer()

const source = route.params.source as RankSource
const id = String(route.params.id)
const title = (route.query.name as string) || '榜单'
const pic = (route.query.pic as string) || ''

const songs = ref<Song[]>([])
const loading = ref(true)
const err = ref('')

const platform = computed(() => RANK_LABEL[source] || '')

async function load() {
  loading.value = true
  err.value = ''
  try {
    songs.value = await fetchRankSongs({ source, id, name: title })
    if (!songs.value.length) err.value = '这个榜单没取到歌曲'
  } catch (e: any) {
    err.value = e?.message || '加载失败'
  } finally {
    loading.value = false
  }
}

function playAll() {
  if (songs.value.length) player.playSong(songs.value[0], songs.value)
}

function play(s: Song) {
  player.playSong(s, songs.value)
}

onMounted(load)
</script>

<template>
  <div class="relative">
    <!-- 背景 -->
    <div class="absolute top-0 left-0 right-0 h-64 overflow-hidden pointer-events-none">
      <img v-if="pic" :src="pic" class="w-full h-full object-cover blur-[50px] opacity-25 scale-110" alt="" />
      <div class="absolute inset-0 bg-gradient-to-b from-transparent to-ink-950" />
    </div>

    <div class="relative max-w-5xl mx-auto px-4 sm:px-6 py-4 pb-24">
      <div class="flex items-center gap-2">
        <button class="w-9 h-9 grid place-items-center rounded-full hover:bg-white/10 transition" @click="router.back()">
          <ChevronLeftIcon class="w-5 h-5" />
        </button>
        <div class="text-sm text-slate-400 truncate">{{ platform }} · 榜单</div>
      </div>

      <div class="mt-4 flex items-end gap-4 sm:gap-6">
        <div class="w-24 h-24 sm:w-32 sm:h-32 rounded-2xl overflow-hidden shrink-0 ring-1 ring-white/10 shadow-xl shadow-black/40">
          <img v-if="pic" :src="pic" class="w-full h-full object-cover" alt="" />
          <div v-else class="w-full h-full grid place-items-center bg-gradient-to-br from-lime-300 to-lime-500 text-ink-950 text-2xl font-black">榜</div>
        </div>
        <div class="flex-1 min-w-0 pb-1">
          <div class="text-[11px] text-slate-500 mb-1">{{ platform }}</div>
          <h1 class="text-xl sm:text-2xl font-bold truncate">{{ title }}</h1>
          <div class="text-xs text-slate-500 mt-1">
            {{ loading ? '正在拉取…' : `${songs.length} 首` }}
          </div>
        </div>
        <button
          class="h-11 px-5 rounded-full bg-lime-400 text-ink-950 text-sm font-semibold flex items-center gap-1.5 hover:bg-lime-300 disabled:opacity-50 transition shrink-0 shadow-lg shadow-lime-500/20"
          :disabled="!songs.length"
          @click="playAll"
        >
          <PlayIcon class="w-4 h-4" />
          播放全部
        </button>
      </div>

      <div v-if="loading" class="mt-6 space-y-2">
        <div v-for="i in 10" :key="i" class="h-14 rounded-lg bg-white/[0.035] animate-pulse" />
      </div>

      <div v-else-if="err" class="py-16 text-center text-sm text-slate-500">{{ err }}</div>

      <div v-else class="mt-5 rounded-2xl overflow-hidden bg-white/[0.02] border border-white/[0.05]">
        <SongRow v-for="(s, i) in songs" :key="s.key" :song="s" :index="i" @play="play(s)" />
      </div>
    </div>
  </div>
</template>
