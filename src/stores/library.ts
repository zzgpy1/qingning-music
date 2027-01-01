import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { Song } from '@/types'

const FAV_KEY = 'qn.music.favorites'

function read(): Song[] {
  try {
    const raw = localStorage.getItem(FAV_KEY)
    const arr = raw ? JSON.parse(raw) : []
    return Array.isArray(arr) ? arr : []
  } catch {
    return []
  }
}

export const useLibrary = defineStore('library', () => {
  const favorites = ref<Song[]>(read())

  function persist() {
    try {
      localStorage.setItem(FAV_KEY, JSON.stringify(favorites.value))
    } catch {}
  }

  function has(song: Song) {
    return favorites.value.some((x) => x.key === song.key)
  }

  function toggle(song: Song) {
    if (has(song)) {
      favorites.value = favorites.value.filter((x) => x.key !== song.key)
    } else {
      favorites.value = [song, ...favorites.value]
    }
    persist()
    return has(song)
  }

  function clear() {
    favorites.value = []
    persist()
  }

  return { favorites, has, toggle, clear }
})
