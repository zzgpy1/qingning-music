<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ArrowPathIcon, StarIcon, PlayIcon } from '@heroicons/vue/24/solid'
import { StarIcon as StarOutline } from '@heroicons/vue/24/outline'
import { fetchRankList, RANK_LABEL, type RankItem, type RankSource } from '@/services/rank'

const router = useRouter()

const source = ref<RankSource>('wy')
const lists = ref<Record<string, RankItem[]>>({})
const loading = ref(false)
const errorMsg = ref('')
const updatedAt = ref('')

const FAV_KEY = 'qn.music.rank_favs'
const favs = ref<string[]>([])

const sources: RankSource[] = ['wy', 'kg', 'tx']

const items = computed<RankItem[]>(() => lists.value[source.value] || [])

function readFavs() {
  try {
    const raw = localStorage.getItem(FAV_KEY)
    favs.value = raw ? JSON.parse(raw) || [] : []
  } catch {
    favs.value = []
  }
}

function favKey(r: RankItem) {
  return `${r.source}:${r.id}`
}

function isFav(r: RankItem) {
  return favs.value.includes(favKey(r))
}

function toggleFav(r: RankItem) {
  const k = favKey(r)
  favs.value = isFav(r) ? favs.value.filter((x) => x !== k) : [k, ...favs.value]
  try {
    localStorage.setItem(FAV_KEY, JSON.stringify(favs.value))
  } catch {}
}

function stamp() {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  updatedAt.value = `${p(d.getHours())}:${p(d.getMinutes())}`
}

async function load(force = false) {
  if (lists.value[source.value]?.length && !force) return
  loading.value = true
  errorMsg.value = ''
  try {
    const list = await fetchRankList(source.value)
    lists.value = { ...lists.value, [source.value]: list }
    if (!list.length) errorMsg.value = '这个平台暂时没拿到榜单'
    stamp()
  } catch (e: any) {
    errorMsg.value = e?.message || '加载失败'
  } finally {
    loading.value = false
  }
}

function switchTo(s: RankSource) {
  source.value = s
  load()
}

function refreshAll() {
  lists.value = {}
  load(true)
}

function go(r: RankItem) {
  router.push({
    name: 'rank-detail',
    params: { source: r.source, id: r.id },
    query: { name: r.name, pic: r.pic || '' }
  })
}

function gradient(i: number) {
  return 'rg' + (i % 12)
}

onMounted(() => {
  readFavs()
  load()
})
</script>

<template>
  <div class="max-w-6xl mx-auto px-4 sm:px-6 py-5 pb-24">
    <div class="mb-4">
      <h1 class="text-xl sm:text-2xl font-bold tracking-tight">排行榜</h1>
      <p class="text-xs text-slate-500 mt-1">各家榜单都在这儿，点开就是一整张歌单</p>
    </div>

    <!-- 平台 tab + 刷新 -->
    <div class="flex items-center gap-1.5 overflow-x-auto scrollbar-hide">
      <button
        v-for="s in sources"
        :key="s"
        class="shrink-0 px-3.5 h-9 rounded-full text-sm border transition"
        :class="source === s ? 'border-lime-400/60 bg-lime-400/10 text-lime-300' : 'border-ink-700 text-slate-400 hover:text-slate-200'"
        @click="switchTo(s)"
      >
        {{ RANK_LABEL[s] }}
      </button>

      <div class="ml-auto flex items-center gap-2 shrink-0">
        <button
          class="h-9 px-3 rounded-full border border-ink-700 text-xs text-slate-400 hover:text-slate-200 flex items-center gap-1.5"
          :disabled="loading"
          @click="refreshAll"
        >
          <ArrowPathIcon class="w-3.5 h-3.5" :class="loading ? 'animate-spin' : ''" />
          刷新
        </button>
        <span v-if="updatedAt" class="hidden sm:inline text-xs text-slate-600">{{ updatedAt }} 更新</span>
      </div>
    </div>

    <!-- 骨架 -->
    <div v-if="loading" class="mt-5 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-x-4 gap-y-6">
      <div v-for="i in 10" :key="i">
        <div class="aspect-[4/3] rounded-xl bg-ink-850/70 animate-pulse" />
        <div class="mt-2 h-4 w-2/3 rounded bg-ink-850/70 animate-pulse" />
      </div>
    </div>

    <div v-else-if="!items.length" class="py-20 text-center text-sm text-slate-500">
      {{ errorMsg || '没有榜单' }}
    </div>

    <!-- 卡片网格 -->
    <div v-else class="mt-5 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-x-4 gap-y-6">
      <div v-for="(r, i) in items" :key="favKey(r)" class="group cursor-pointer" @click="go(r)">
        <div class="relative aspect-[4/3] rounded-xl overflow-hidden shadow-lg shadow-black/30 ring-1 ring-white/5 lift">
          <div class="absolute inset-0" :class="gradient(i)" />
          <img
            v-if="r.pic"
            :src="r.pic"
            class="absolute inset-0 w-full h-full object-cover"
            alt=""
            loading="lazy"
            @error="(ev) => ((ev.target as HTMLImageElement).style.display = 'none')"
          />
          <div class="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-black/25" />

          <div class="absolute inset-0 p-3 flex items-start">
            <span class="text-base sm:text-lg font-bold text-white leading-tight line-clamp-2 drop-shadow-md">{{ r.name }}</span>
          </div>

          <div class="absolute bottom-2 left-2 px-1.5 py-0.5 rounded text-[10px] bg-black/35 backdrop-blur text-white/90">
            {{ RANK_LABEL[r.source] }}
          </div>

          <div class="absolute inset-0 grid place-items-center opacity-0 group-hover:opacity-100 transition">
            <span class="w-10 h-10 rounded-full bg-lime-400 text-ink-950 grid place-items-center shadow-lg shadow-lime-500/30 scale-90 group-hover:scale-100 transition">
              <PlayIcon class="w-[18px] h-[18px] translate-x-[1px]" />
            </span>
          </div>

          <button
            class="absolute top-1.5 right-1.5 w-7 h-7 grid place-items-center rounded-full bg-black/25 backdrop-blur opacity-0 group-hover:opacity-100 transition"
            :class="isFav(r) ? 'opacity-100 text-amber-300' : 'text-white/80'"
            @click.stop="toggleFav(r)"
          >
            <StarIcon v-if="isFav(r)" class="w-4 h-4" />
            <StarOutline v-else class="w-4 h-4" />
          </button>
        </div>

        <div class="mt-2 text-sm text-slate-200 truncate group-hover:text-lime-300">{{ r.name }}</div>
        <div class="text-xs text-slate-500 truncate">{{ r.desc || '定期更新' }}</div>
      </div>
    </div>
  </div>
</template>
