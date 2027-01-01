export interface Theme {
  key: string
  name: string
  /** 用于选择器上的小色块 */
  swatch: string
}

export const THEMES: Theme[] = [
  { key: 'lime', name: '青柠绿', swatch: '#a3e635' },
  { key: 'midnight', name: '午夜蓝', swatch: '#60a5fa' },
  { key: 'sunset', name: '暖橙', swatch: '#fb923c' },
  { key: 'sakura', name: '樱粉', swatch: '#f472b6' },
  { key: 'violet', name: '紫罗兰', swatch: '#a78bfa' }
]

const KEY = 'qn.music.theme'

export function getTheme(): string {
  try {
    const k = localStorage.getItem(KEY)
    if (k && THEMES.some((t) => t.key === k)) return k
  } catch {}
  return 'lime'
}

export function applyTheme(key: string) {
  const k = THEMES.some((t) => t.key === key) ? key : 'lime'
  document.documentElement.dataset.theme = k
  try {
    localStorage.setItem(KEY, k)
  } catch {}
}
