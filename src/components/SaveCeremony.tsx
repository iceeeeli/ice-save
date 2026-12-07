import { lazy, Suspense, useEffect, useMemo, useRef } from 'react'
import { haptic, prefersReducedMotion } from '../lib/motion'
import { Overlay, Stamp } from './ui'

const BoxCeremony3D = lazy(() => import('./BoxCeremony3D'))

function supportsWebGL() {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}

/** 最近几次保存的时间：连续录入时把仪式换成短版，不拖节奏 */
const recentSaves: number[] = []
const STREAK_WINDOW = 3 * 60 * 1000
const STREAK_COUNT = 3

function isStreak(now = Date.now()) {
  while (recentSaves.length && now - recentSaves[0] > STREAK_WINDOW) recentSaves.shift()
  recentSaves.push(now)
  return recentSaves.length >= STREAK_COUNT
}

/**
 * 保存成功的仪式：
 * - 默认：3D 纸盒（约 2.2s）
 * - 不支持 WebGL / 减少动态效果 / 连续录入：平面朱印（短）
 * - 任何时候轻点画面都可以跳过
 */
export function SaveCeremony({
  photo,
  iconSvg,
  caption,
  onDone,
}: {
  photo?: string
  iconSvg?: string
  caption: string
  onDone: () => void
}) {
  const mode = useMemo<'3d' | 'stamp' | 'quick'>(() => {
    if (isStreak()) return 'quick'
    return supportsWebGL() && !prefersReducedMotion() ? '3d' : 'stamp'
  }, [])
  const called = useRef(false)
  const finish = useRef(() => {})
  finish.current = () => {
    if (called.current) return
    called.current = true
    onDone()
  }

  useEffect(() => {
    if (mode !== '3d') haptic(15)
    // 3D 正常 2.2s 内自己结束，4s 兜底防止加载失败卡住
    const ms = mode === '3d' ? 4000 : mode === 'stamp' ? 1100 : 650
    const t = setTimeout(() => finish.current(), ms)
    return () => clearTimeout(t)
  }, [mode])

  return (
    <Overlay>
    <div className="ceremony-skip" onClick={() => finish.current()}>
      {mode === '3d' ? (
        <Suspense fallback={<div className="ceremony" />}>
          <BoxCeremony3D photo={photo} iconSvg={iconSvg} caption={caption} onDone={() => finish.current()} />
        </Suspense>
      ) : (
        <Stamp caption={caption} />
      )}
      {mode === '3d' && <p className="skip-hint">轻点跳过</p>}
    </div>
    </Overlay>
  )
}
