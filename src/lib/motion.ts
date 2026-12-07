import { createContext, useContext, useEffect, useRef, useState } from 'react'

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/**
 * 是否播放完整入场动画。页面第一次打开时为 true；
 * 之后再回到同一页（比如从详情返回首页）为 false，只做很快的淡入，
 * 免得每次都重播、也不和返回时的共享元素过渡打架。
 */
export const EntranceContext = createContext(true)

const playedEntrances = new Set<string>()

export function useFirstEntrance(key: string) {
  const [first] = useState(() => !playedEntrances.has(key))
  useEffect(() => {
    playedEntrances.add(key)
  }, [key])
  return first
}

/**
 * iPhone 侧滑返回时 Safari 自己已经播了动画，
 * 这时跳过我们的 view transition，避免同一次返回播两段。
 * 需在 React Router 的 popstate 监听之前生效（用捕获阶段）。
 */
export function guardNativeBackGesture() {
  window.addEventListener(
    'popstate',
    (e) => {
      if ((e as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition) {
        const root = document.documentElement
        root.classList.add('ua-transition')
        setTimeout(() => root.classList.remove('ua-transition'), 700)
      }
    },
    { capture: true },
  )
}

/** 轻触感（仅 Android Chrome 等支持 vibrate 的设备） */
export function haptic(ms = 10) {
  try {
    navigator.vibrate?.(ms)
  } catch {
    /* 不支持就算了 */
  }
}

/** 数字从上一次的值滚动到目标值 */
export function useCountUp(target: number, duration = 800) {
  const fullEntrance = useContext(EntranceContext)
  const instant = !fullEntrance || prefersReducedMotion()
  const [value, setValue] = useState(() => (instant ? target : 0))
  const from = useRef(value)

  useEffect(() => {
    if (instant) {
      setValue(target)
      from.current = target
      return
    }
    const start = performance.now()
    const begin = from.current
    let raf = 0
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - t, 3)
      const v = Math.round(begin + (target - begin) * eased)
      setValue(v)
      from.current = v
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, duration, instant])

  return value
}

/** 进入视口时才显示（用于首屏以下的内容） */
export function useReveal<T extends Element>() {
  const ref = useRef<T>(null)
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || shown) return
    if (typeof IntersectionObserver === 'undefined') {
      setShown(true)
      return
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true)
          io.disconnect()
        }
      },
      { rootMargin: '0px 0px -10% 0px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [shown])
  return { ref, shown }
}

/** 每隔 ms 轮换一次下标 */
export function useCycle(length: number, ms: number, active = true) {
  const [i, setI] = useState(0)
  useEffect(() => {
    if (!active || length < 2) return
    const t = setInterval(() => setI((x) => (x + 1) % length), ms)
    return () => clearInterval(t)
  }, [length, ms, active])
  return i
}

const GREETINGS: [number, string][] = [
  [5, '早上'],
  [11, '中午'],
  [14, '午后'],
  [18, '晚上'],
  [23, '夜里'],
]

export function greeting(date = new Date()) {
  const h = date.getHours()
  let word = '夜里'
  for (const [from, w] of GREETINGS) if (h >= from) word = w
  return word
}

/** 二十四节气（取常见公历日期，够用） */
const SOLAR_TERMS: [number, number, string][] = [
  [1, 5, '小寒'], [1, 20, '大寒'], [2, 4, '立春'], [2, 19, '雨水'], [3, 5, '惊蛰'], [3, 20, '春分'],
  [4, 4, '清明'], [4, 20, '谷雨'], [5, 5, '立夏'], [5, 21, '小满'], [6, 5, '芒种'], [6, 21, '夏至'],
  [7, 7, '小暑'], [7, 22, '大暑'], [8, 7, '立秋'], [8, 23, '处暑'], [9, 7, '白露'], [9, 23, '秋分'],
  [10, 8, '寒露'], [10, 23, '霜降'], [11, 7, '立冬'], [11, 22, '小雪'], [12, 7, '大雪'], [12, 21, '冬至'],
]

export function solarTerm(date = new Date()) {
  const m = date.getMonth() + 1
  const d = date.getDate()
  let term = '冬至' // 1 月 5 日前仍属冬至
  for (const [tm, td, name] of SOLAR_TERMS) if (m > tm || (m === tm && d >= td)) term = name
  return term
}
