<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { ArrowPathIcon, XMarkIcon } from '@heroicons/vue/24/outline'
import {
  autoCheckOnBoot,
  isUpdating,
  refreshUpdate,
  startUpdate,
  updateState
} from '@/services/updater'

const DISMISS_KEY = 'qn.music.update_dismissed'
const dismissed = ref<string>(localStorage.getItem(DISMISS_KEY) || '')
const visible = ref(false)
let timer: ReturnType<typeof setTimeout> | null = null

const busy = computed(() => isUpdating())
const percent = computed(() => updateState.percent)

const mb = (n: number) => (n / 1048576).toFixed(1)
const sizeText = computed(() => {
  const { received, total } = updateState
  if (!received && !total) return '正在连接下载通道…'
  if (total) return `${mb(received)} MB / ${mb(total)} MB`
  return `已下载 ${mb(received)} MB`
})

const title = computed(() => {
  if (updateState.phase === 'error') return '更新没成功'
  if (updateState.phase === 'installing') return '安装包已就绪'
  if (busy.value) return '正在下载新版本'
  return '有新版本可用'
})

const subtitle = computed(() => {
  const v = updateState.latest?.version || ''
  if (updateState.phase === 'error') return updateState.message || '可以在设置里重试'
  if (updateState.phase === 'installing') return `v${v} ${updateState.message || '正在打开安装程序'}`
  if (updateState.phase === 'downloading') {
    return percent.value > 0 ? `v${v} 下载中 ${percent.value}%` : `v${v} 正在准备下载…`
  }
  return `v${v} 已发布，更新后接着听`
})

const actionText = computed(() => {
  if (updateState.phase === 'error') return '重试'
  if (busy.value) return '下载中…'
  return '立即更新'
})

const dismiss = () => {
  visible.value = false
  if (updateState.latest?.version) {
    dismissed.value = updateState.latest.version
    try {
      localStorage.setItem(DISMISS_KEY, dismissed.value)
    } catch {}
  }
}

const onAction = async () => {
  if (busy.value) return
  if (updateState.phase === 'available') {
    await startUpdate()
    return
  }
  await refreshUpdate()
  if (updateState.phase === 'available') await startUpdate()
}

watch(
  () => updateState.phase,
  (phase) => {
    if (phase !== 'available') return
    const v = updateState.latest?.version || ''
    if (!v || v === dismissed.value) return
    visible.value = true
  }
)

onMounted(() => {
  autoCheckOnBoot(5000)
  timer = setTimeout(() => {
    void refreshUpdate(true)
  }, 10 * 60 * 1000)
})

onUnmounted(() => {
  if (timer) clearTimeout(timer)
})
</script>

<template>
  <Transition
    enter-active-class="transition-all duration-200 ease-out"
    enter-from-class="opacity-0 translate-y-2"
    enter-to-class="opacity-100 translate-y-0"
    leave-active-class="transition-all duration-150 ease-in"
    leave-from-class="opacity-100 translate-y-0"
    leave-to-class="opacity-0 translate-y-2"
  >
    <div
      v-if="visible"
      class="fixed z-[60] left-3 right-3 bottom-[104px] sm:left-auto sm:right-6 sm:bottom-[108px] sm:w-[340px] rounded-2xl border border-white/10 bg-ink-900/95 backdrop-blur-xl shadow-2xl shadow-black/50 p-4"
    >
      <div class="flex items-start gap-3">
        <div class="w-9 h-9 rounded-xl bg-lime-400/15 text-lime-400 grid place-items-center shrink-0">
          <ArrowPathIcon class="w-[18px] h-[18px]" :class="{ 'animate-spin': busy }" />
        </div>
        <div class="flex-1 min-w-0">
          <div class="text-sm font-semibold text-slate-100">{{ title }}</div>
          <div class="text-[12px] text-slate-400 mt-0.5 leading-relaxed">{{ subtitle }}</div>
        </div>
        <button
          class="w-7 h-7 rounded-lg grid place-items-center text-slate-500 hover:text-slate-200 hover:bg-white/5"
          @click="dismiss"
        >
          <XMarkIcon class="w-4 h-4" />
        </button>
      </div>

      <div v-if="busy" class="mt-3 h-1 rounded-full bg-white/10 overflow-hidden">
        <div
          class="h-full rounded-full bg-lime-400 transition-[width] duration-300"
          :class="{ 'indeterminate': !percent }"
          :style="percent ? { width: percent + '%' } : undefined"
        />
      </div>
      <div v-if="busy" class="mt-1.5 flex justify-between text-[11.5px] text-slate-500 tabular-nums">
        <span>{{ sizeText }}</span>
        <span v-if="percent">{{ percent }}%</span>
      </div>

      <button
        class="mt-3 w-full h-10 rounded-xl bg-lime-400 text-ink-950 text-[13.5px] font-semibold hover:bg-lime-300 transition disabled:opacity-60"
        :disabled="busy"
        @click="onAction"
      >
        {{ actionText }}
      </button>
    </div>
  </Transition>
</template>

<style scoped>
.indeterminate {
  width: 40%;
  animation: upd-slide 1.1s ease-in-out infinite;
}
@keyframes upd-slide {
  0% {
    transform: translateX(-100%);
  }
  100% {
    transform: translateX(250%);
  }
}
</style>
