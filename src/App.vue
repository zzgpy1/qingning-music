<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  MagnifyingGlassIcon,
  HeartIcon,
  Cog6ToothIcon,
  ChartBarIcon,
  MoonIcon
} from '@heroicons/vue/24/outline'
import PlayerBar from '@/components/PlayerBar.vue'
import NowPlaying from '@/components/NowPlaying.vue'
import QueueDrawer from '@/components/QueueDrawer.vue'
import UpdateBanner from '@/components/UpdateBanner.vue'
import { usePlayer } from '@/stores/player'

const route = useRoute()
const router = useRouter()
const player = usePlayer()

const expanded = ref(false)
const queueOpen = ref(false)

const tabs = [
  { name: 'home', label: '搜索', icon: MagnifyingGlassIcon, path: '/' },
  { name: 'rank', label: '榜单', icon: ChartBarIcon, path: '/rank' },
  { name: 'mine', label: '我的', icon: HeartIcon, path: '/mine' },
  { name: 'settings', label: '设置', icon: Cog6ToothIcon, path: '/settings' }
]

const active = computed(() => (route.name === 'rank-detail' ? 'rank' : route.name))

function isTyping(e: KeyboardEvent) {
  const el = e.target as HTMLElement | null
  if (!el) return false
  const tag = el.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || el.isContentEditable
}

function onKey(ev: KeyboardEvent) {
  if (isTyping(ev)) return
  if (expanded.value && ev.key === 'Escape') {
    expanded.value = false
    return
  }
  if (queueOpen.value && ev.key === 'Escape') {
    queueOpen.value = false
    return
  }

  switch (ev.code) {
    case 'Space':
      ev.preventDefault()
      player.toggle()
      break
    case 'ArrowRight':
      if (ev.shiftKey) {
        ev.preventDefault()
        player.next()
      } else if (player.duration) {
        ev.preventDefault()
        player.seek(player.progress + 5)
      }
      break
    case 'ArrowLeft':
      if (ev.shiftKey) {
        ev.preventDefault()
        player.prev()
      } else if (player.duration) {
        ev.preventDefault()
        player.seek(player.progress - 5)
      }
      break
    case 'ArrowUp':
      ev.preventDefault()
      player.setVolume(player.volume + 0.05)
      break
    case 'ArrowDown':
      ev.preventDefault()
      player.setVolume(player.volume - 0.05)
      break
    case 'KeyM':
      player.toggleMute()
      break
    case 'KeyL':
      if (player.current) expanded.value = !expanded.value
      break
    case 'KeyQ':
      queueOpen.value = !queueOpen.value
      break
  }
}

onMounted(() => {
  player.restore()
  window.addEventListener('keydown', onKey)
})

onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="h-full flex flex-col bg-transparent text-slate-100">
    <header
      class="shrink-0 h-14 flex items-center px-4 sm:px-6 gap-4 border-b border-white/[0.05] bg-ink-950/60 backdrop-blur-xl sticky top-0 z-30"
    >
      <button class="flex items-center gap-2 select-none group" @click="router.push('/')">
        <span
          class="w-7 h-7 rounded-lg bg-gradient-to-br from-lime-300 to-lime-500 text-ink-950 grid place-items-center font-black text-sm shadow-md shadow-lime-500/25 group-hover:scale-105 transition"
        >青</span>
        <span class="font-semibold tracking-wide text-[15px]">青柠音乐</span>
      </button>

      <nav class="ml-auto flex items-center gap-0.5 sm:gap-1">
        <button
          v-for="t in tabs"
          :key="t.name"
          class="flex items-center gap-1.5 px-2.5 sm:px-3 h-9 rounded-xl text-sm transition"
          :class="
            active === t.name
              ? 'bg-white/[0.07] text-lime-400'
              : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.04]'
          "
          @click="router.push(t.path)"
        >
          <component :is="t.icon" class="w-[17px] h-[17px]" />
          <span class="hidden sm:inline">{{ t.label }}</span>
        </button>
      </nav>
    </header>

    <main class="flex-1 min-h-0 overflow-y-auto">
      <router-view />
    </main>

    <PlayerBar @expand="expanded = true" @queue="queueOpen = true" />

    <!-- 新版本提示（桌面 / 安卓应用内更新） -->
    <UpdateBanner />

    <NowPlaying v-if="expanded" @close="expanded = false" />

    <transition name="slide">
      <QueueDrawer v-if="queueOpen" @close="queueOpen = false" />
    </transition>

    <!-- 定时结束提示 -->
    <transition name="fade">
      <div
        v-if="player.sleepToast"
        class="fixed top-4 left-1/2 -translate-x-1/2 z-[70] px-4 py-2 rounded-full glass border border-white/10 text-sm text-slate-100 shadow-xl flex items-center gap-2"
      >
        <MoonIcon class="w-4 h-4 text-lime-400" />
        {{ player.sleepToast }}
      </div>
    </transition>
  </div>
</template>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
