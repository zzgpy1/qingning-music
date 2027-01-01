<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  MagnifyingGlassIcon,
  XMarkIcon,
  PlayIcon,
  ClockIcon,
  TrashIcon,
  ChartBarIcon,
  HeartIcon,
  ArrowRightIcon
} from '@heroicons/vue/24/solid'
import SongRow from '@/components/SongRow.vue'
import { searchAll, searchPlatform, type SearchResult } from '@/services/search'
import { fetchRankList, fetchRankSongs } from '@/services/rank'
import { usePlayer } from '@/stores/player'
import { useLibrary } from '@/stores/library'
import { PLATFORM_LABEL, type Platform, type Song } from '@/types'

const player = usePlayer()
const lib = useLibrary()
const libCount = computed(() => lib.favorites.length)

const keyword = ref('')
const platform = ref<'all' | Platform>('all')
const loading = ref(false)
const searched = ref(false)
const results = ref<SearchResult[]>([])
const expandedMap = ref<Record<string, boolean>>({})
const hotSongs = ref<Song[]>([])
const recent = ref<string[]>([])

const RECENT_KEY = 'qn.music.recent_search'
const HOT = ['晴天', '起风了', '夜曲', '孤勇者', '后来', '匆匆那年', '光年之外', '我们不一样', '红豆', '海阔天空']

const platforms: { key: 'all' | Platform; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'wy', label: PLATFORM_LABEL.wy },
  { key: 'tx', label: PLATFORM_LABEL.tx },
  { key: 'kg', label: PLATFORM_LABEL.kg },
  { key: 'kw', label: PLATFORM_LABEL.kw },
  { key: 'mg', label: PLATFORM_LABEL.mg }
]

const total = computed(() => results.value.reduce((n, r) => n + r.songs.length, 0))
const hasAny = computed(() => results.value.some((r) => r.songs.length > 0))
const okCount = computed(() => results.value.filter((r) => r.songs.length).length)

onMounted(() => {
  try {
    const raw = localStorage.getItem(RECENT_KEY)
    if (raw) recent.value = JSON.parse(raw) || []
  } catch {}

  // 今日热歌：只取一次飙升榜，失败就算了，不影响搜索
  ;(async () => {
    try {
      const list = await fetchRankList('wy')
      const top = list.find((r) => r.name.includes('飙升')) || list[0]
      if (!top) return
      const songs = await fetchRankSongs(top, 12)
      hotSongs.value = songs.slice(0, 12)
    } catch {}
  })()
})

function saveRecent(kw: string) {
  const list = [kw, ...recent.value.filter((x) => x !== kw)].slice(0, 12)
  recent.value = list
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list))
  } catch {}
}

function clearRecent() {
  recent.value = []
  try {
    localStorage.removeItem(RECENT_KEY)
  } catch {}
}

async function doSearch(kw?: string) {
  const q = (kw ?? keyword.value).trim()
  if (!q) return
  keyword.value = q
  saveRecent(q)
  loading.value = true
  searched.value = true
  expandedMap.value = {}
  try {
    results.value =
      platform.value === 'all'
        ? await searchAll(q, ['wy', 'tx', 'kg', 'kw', 'mg'], 20)
        : [await searchPlatform(platform.value, q, 50)]
  } catch {
    results.value = []
  } finally {
    loading.value = false
  }
}

function clearSearch() {
  keyword.value = ''
  searched.value = false
  results.value = []
}

function play(song: Song, list: Song[]) {
  player.playSong(song, list)
}

function shownSongs(r: SearchResult): Song[] {
  return expandedMap.value[r.platform] ? r.songs : r.songs.slice(0, 6)
}

function toggleExpand(p: string) {
  expandedMap.value = { ...expandedMap.value, [p]: !expandedMap.value[p] }
}
</script>

<template>
  <div class="max-w-5xl mx-auto px-4 sm:px-6 pb-24">
    <!-- Hero -->
    <div :class="searched ? 'pt-5' : 'pt-10 sm:pt-16'" class="transition-all">
      <div v-if="!searched" class="mb-6">
        <h1 class="text-2xl sm:text-4xl font-bold tracking-tight">
          想听什么<span class="text-lime-400">，</span>搜一下
        </h1>
        <p class="mt-2 text-sm text-slate-500">
          网易云、QQ、酷狗、酷我、咪咕五个平台一起找，点开就能听
        </p>
      </div>

      <!-- 搜索框 -->
      <div
        class="flex items-center gap-2 h-12 sm:h-14 pl-4 pr-1.5 rounded-2xl bg-ink-850/80 glass border border-white/[0.06] focus-within:border-lime-400/50 transition shadow-lg shadow-black/20"
      >
        <MagnifyingGlassIcon class="w-5 h-5 text-slate-500 shrink-0" />
        <input
          v-model="keyword"
          class="flex-1 min-w-0 bg-transparent outline-none text-[15px] placeholder:text-slate-600"
          :placeholder="searched ? '换首歌名或歌手' : '歌名、歌手，随便搜'"
          enterkeyhint="search"
          @keyup.enter="doSearch()"
        />
        <button
          v-if="keyword"
          class="w-7 h-7 grid place-items-center rounded-full text-slate-500 hover:text-slate-300 shrink-0"
          @click="clearSearch"
        >
          <XMarkIcon class="w-4 h-4" />
        </button>
        <button
          class="h-9 sm:h-11 px-4 sm:px-5 rounded-xl bg-lime-400 text-ink-950 text-sm font-semibold hover:bg-lime-300 disabled:opacity-50 shrink-0 transition"
          :disabled="loading"
          @click="doSearch()"
        >
          搜索
        </button>
      </div>

      <!-- 平台 -->
      <div class="mt-3 flex items-center gap-1.5 overflow-x-auto scrollbar-hide">
        <button
          v-for="p in platforms"
          :key="p.key"
          class="shrink-0 px-3.5 h-8 rounded-full text-xs border transition"
          :class="
            platform === p.key
              ? 'border-lime-400/60 bg-lime-400/10 text-lime-300'
              : 'border-white/[0.07] text-slate-400 hover:text-slate-200 hover:border-white/15'
          "
          @click="platform = p.key; searched && doSearch()"
        >
          {{ p.label }}
          <span
            v-if="platform === 'all' && searched && p.key !== 'all'"
            class="ml-1 text-[10px] text-slate-600"
          >{{ results.find((r) => r.platform === p.key)?.songs.length || '' }}</span>
        </button>
      </div>
    </div>

    <!-- 未搜索 -->
    <div v-if="!searched" class="mt-9">
      <!-- 快捷入口 -->
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          class="group relative overflow-hidden rounded-2xl p-4 text-left lift bg-gradient-to-br from-violet-500/25 to-violet-700/15 border border-white/[0.07]"
          @click="$router.push('/rank')"
        >
          <ChartBarIcon class="w-5 h-5 text-violet-300" />
          <div class="mt-3 text-[15px] font-semibold">排行榜</div>
          <div class="text-xs text-slate-400 mt-0.5">网易云 / 酷狗 / QQ 共 100+ 张榜</div>
          <ArrowRightIcon class="w-4 h-4 absolute top-4 right-4 text-white/20 group-hover:text-white/60 group-hover:translate-x-0.5 transition" />
        </button>

        <button
          class="group relative overflow-hidden rounded-2xl p-4 text-left lift bg-gradient-to-br from-pink-500/25 to-rose-700/15 border border-white/[0.07]"
          @click="$router.push('/mine')"
        >
          <HeartIcon class="w-5 h-5 text-pink-300" />
          <div class="mt-3 text-[15px] font-semibold">我的收藏</div>
          <div class="text-xs text-slate-400 mt-0.5">{{ libCount }} 首喜欢的歌</div>
          <ArrowRightIcon class="w-4 h-4 absolute top-4 right-4 text-white/20 group-hover:text-white/60 group-hover:translate-x-0.5 transition" />
        </button>

        <button
          class="group relative overflow-hidden rounded-2xl p-4 text-left lift bg-gradient-to-br from-sky-500/25 to-cyan-700/15 border border-white/[0.07]"
          @click="$router.push('/mine')"
        >
          <ClockIcon class="w-5 h-5 text-sky-300" />
          <div class="mt-3 text-[15px] font-semibold">接着上次听</div>
          <div class="text-xs text-slate-400 mt-0.5">
            {{ player.current?.name || '还没有播放记录' }}
          </div>
          <ArrowRightIcon class="w-4 h-4 absolute top-4 right-4 text-white/20 group-hover:text-white/60 group-hover:translate-x-0.5 transition" />
        </button>
      </div>

      <!-- 今日热歌 -->
      <template v-if="hotSongs.length">
        <div class="flex items-center gap-2 mt-9 mb-3">
          <span class="text-xs text-slate-500">今日热歌</span>
          <button class="ml-auto text-[11px] text-lime-400/80 hover:text-lime-300" @click="$router.push('/rank')">
            看全部榜单 →
          </button>
        </div>
        <div class="flex gap-3 overflow-x-auto scrollbar-hide pb-1 -mx-1 px-1">
          <button
            v-for="(s, i) in hotSongs"
            :key="s.key"
            class="w-[122px] shrink-0 text-left group"
            @click="play(s, hotSongs)"
          >
            <div
              class="relative w-full aspect-square rounded-xl overflow-hidden ring-1 ring-white/5"
              :class="s.pic ? 'bg-ink-800' : 'rg' + (i % 12)"
            >
              <img
                v-if="s.pic"
                :src="s.pic"
                class="w-full h-full object-cover group-hover:scale-105 transition"
                alt=""
                loading="lazy"
              />
              <span v-else class="absolute inset-0 grid place-items-center text-white/70 text-xl">♪</span>
              <span class="absolute top-1 left-1 text-[10px] px-1 rounded bg-black/40 text-white/85 tabular-nums">{{ i + 1 }}</span>
              <span class="absolute bottom-1.5 right-1.5 w-6 h-6 rounded-full bg-lime-400 text-ink-950 grid place-items-center opacity-0 group-hover:opacity-100 transition shadow">
                <PlayIcon class="w-3 h-3 translate-x-[0.5px]" />
              </span>
            </div>
            <div class="mt-1.5 text-[12.5px] truncate text-slate-200 group-hover:text-lime-300">{{ s.name }}</div>
            <div class="text-[11px] text-slate-500 truncate">{{ s.singer }}</div>
          </button>
        </div>
      </template>

      <div class="flex items-center gap-2 mt-9 mb-3">
        <span class="text-xs text-slate-500">大家都在听</span>
      </div>
      <div class="flex flex-wrap gap-2">
        <button
          v-for="(h, i) in HOT"
          :key="h"
          class="group px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/[0.06] text-sm text-slate-300 hover:border-lime-400/40 hover:text-lime-300 transition flex items-center gap-2"
          @click="doSearch(h)"
        >
          <span class="text-[10px] text-slate-600 tabular-nums w-3">{{ i + 1 }}</span>
          {{ h }}
        </button>
      </div>

      <template v-if="recent.length">
        <div class="flex items-center gap-2 mt-9 mb-3">
          <ClockIcon class="w-3.5 h-3.5 text-slate-500" />
          <span class="text-xs text-slate-500">最近搜索</span>
          <button class="ml-auto text-xs text-slate-600 hover:text-red-400 flex items-center gap-1" @click="clearRecent">
            <TrashIcon class="w-3 h-3" />
            清除
          </button>
        </div>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="h in recent"
            :key="h"
            class="px-3 py-1.5 rounded-lg bg-ink-900/70 border border-white/[0.05] text-sm text-slate-400 hover:text-slate-200 transition"
            @click="doSearch(h)"
          >
            {{ h }}
          </button>
        </div>
      </template>
    </div>

    <!-- 结果 -->
    <div v-else class="mt-5">
      <div v-if="loading" class="space-y-2">
        <div v-for="i in 7" :key="i" class="h-14 rounded-xl bg-white/[0.035] animate-pulse" />
      </div>

      <template v-else>
        <div v-if="!hasAny" class="py-20 text-center">
          <div class="text-3xl mb-2">🎧</div>
          <div class="text-sm text-slate-500">没找到结果，换个关键词试试</div>
        </div>

        <template v-else>
          <div class="mb-4 text-xs text-slate-500">
            共 <span class="text-slate-300 font-medium">{{ total }}</span> 首 · 来自 {{ okCount }} 个平台
          </div>

          <div class="space-y-5">
            <section v-for="r in results" :key="r.platform">
              <div v-if="r.songs.length" class="rounded-2xl overflow-hidden bg-white/[0.02] border border-white/[0.05]">
                <div class="flex items-center gap-2 px-4 h-11 border-b border-white/[0.05]">
                  <span class="text-[13px] font-medium text-slate-200">{{ PLATFORM_LABEL[r.platform] }}</span>
                  <span class="text-[11px] text-slate-600">{{ r.songs.length }} 首</span>
                  <div class="ml-auto flex items-center gap-2">
                    <button
                      class="h-7 px-2.5 rounded-full text-[11px] text-slate-400 hover:text-lime-300 hover:bg-lime-400/10 flex items-center gap-1 transition"
                      @click="play(r.songs[0], r.songs)"
                    >
                      <PlayIcon class="w-3 h-3" />
                      播放全部
                    </button>
                    <button
                      v-if="r.songs.length > 6"
                      class="h-7 px-2.5 rounded-full text-[11px] text-lime-400/90 hover:text-lime-300 hover:bg-lime-400/10 transition"
                      @click="toggleExpand(r.platform)"
                    >
                      {{ expandedMap[r.platform] ? '收起' : '展开全部' }}
                    </button>
                  </div>
                </div>
                <SongRow
                  v-for="(s, i) in shownSongs(r)"
                  :key="s.key"
                  :song="s"
                  :index="i"
                  @play="play(s, r.songs)"
                />
              </div>
              <div
                v-else-if="r.error"
                class="px-4 py-2.5 rounded-xl bg-white/[0.02] border border-white/[0.04] text-[11px] text-slate-600"
              >
                {{ PLATFORM_LABEL[r.platform] }}：{{ r.error }}
              </div>
            </section>
          </div>
        </template>
      </template>
    </div>
  </div>
</template>
