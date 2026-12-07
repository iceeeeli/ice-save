import { prefersReducedMotion } from './motion'

export type ThemeId = 'washi' | 'sumi' | 'ai' | 'matcha' | 'sakura'
export type ThemeChoice = ThemeId | 'auto'

export interface ThemeInfo {
  id: ThemeId
  name: string
  sub: string
  /** 预览用：纸 / 墨 / 点缀色 / 卡片 */
  paper: string
  ink: string
  accent: string
  card: string
}

export const THEMES: ThemeInfo[] = [
  { id: 'washi', name: '和纸', sub: 'Washi', paper: '#f3efe6', ink: '#1e1e1c', accent: '#d0452b', card: '#e9e3d6' },
  { id: 'sumi', name: '墨', sub: 'Sumi', paper: '#161614', ink: '#ece6da', accent: '#e2603f', card: '#26251f' },
  { id: 'ai', name: '藍', sub: 'Ai', paper: '#1b2838', ink: '#eef0ea', accent: '#e9a83e', card: '#26364a' },
  { id: 'matcha', name: '抹茶', sub: 'Matcha', paper: '#eef0e2', ink: '#24301f', accent: '#c8553d', card: '#d9e3c4' },
  { id: 'sakura', name: '桜', sub: 'Sakura', paper: '#f7eeec', ink: '#2c2224', accent: '#c43d5a', card: '#f0d5d8' },
]

const KEY = 'ice-save:theme'
const darkQuery = () => window.matchMedia('(prefers-color-scheme: dark)')

export function getThemeChoice(): ThemeChoice {
  try {
    const v = localStorage.getItem(KEY) as ThemeChoice | null
    if (v === 'auto' || THEMES.some((t) => t.id === v)) return v as ThemeChoice
  } catch {
    /* 隐私模式等读不到就用默认 */
  }
  return 'washi'
}

export function resolveTheme(choice: ThemeChoice): ThemeId {
  if (choice !== 'auto') return choice
  return darkQuery().matches ? 'sumi' : 'washi'
}

function paint(id: ThemeId) {
  document.documentElement.dataset.theme = id
  const info = THEMES.find((t) => t.id === id)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', info?.paper ?? '#f3efe6')
}

/**
 * 切换主题。传入点击坐标时，新主题会从这个点圆形晕开（View Transitions），
 * 不支持的浏览器退化为颜色渐变。
 */
export function setTheme(choice: ThemeChoice, origin?: { x: number; y: number }) {
  try {
    localStorage.setItem(KEY, choice)
  } catch {
    /* 存不了也照样切 */
  }
  const next = resolveTheme(choice)
  if (document.documentElement.dataset.theme === next) return

  const root = document.documentElement
  const doc = document as Document & { startViewTransition?: (cb: () => void) => { finished: Promise<void> } }

  if (doc.startViewTransition && !prefersReducedMotion()) {
    root.style.setProperty('--vt-x', origin ? `${origin.x}px` : '50%')
    root.style.setProperty('--vt-y', origin ? `${origin.y}px` : '50%')
    root.classList.add('theme-switching')
    doc
      .startViewTransition(() => paint(next))
      .finished.finally(() => root.classList.remove('theme-switching'))
    return
  }

  root.classList.add('theme-fade')
  paint(next)
  setTimeout(() => root.classList.remove('theme-fade'), 450)
}

/** 「自动」模式下跟随系统深浅色变化 */
export function watchSystemTheme() {
  const q = darkQuery()
  const onChange = () => {
    if (getThemeChoice() === 'auto') paint(resolveTheme('auto'))
  }
  q.addEventListener('change', onChange)
  return () => q.removeEventListener('change', onChange)
}

/** 启动时同步一次（index.html 里已有内联脚本防闪烁，这里兜底） */
export function initTheme() {
  paint(resolveTheme(getThemeChoice()))
  return watchSystemTheme()
}
