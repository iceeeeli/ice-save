import { lazy, Suspense, useEffect, useMemo, useRef } from 'react'
import { haptic, prefersReducedMotion } from '../lib/motion'
import { Stamp } from './ui'

const BoxCeremony3D = lazy(() => import('./BoxCeremony3D'))

function supportsWebGL() {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}

/** 保存成功的仪式：支持 WebGL 用 3D 纸盒，否则（或减少动态效果时）用平面朱印 */
export function SaveCeremony({
  photo,
  emoji,
  caption,
  onDone,
}: {
  photo?: string
  emoji?: string
  caption: string
  onDone: () => void
}) {
  const use3D = useMemo(() => supportsWebGL() && !prefersReducedMotion(), [])
  const called = useRef(false)
  const finish = useRef(() => {})
  finish.current = () => {
    if (called.current) return
    called.current = true
    onDone()
  }

  useEffect(() => {
    if (!use3D) haptic(15)
    // 平面印章 1.1s；3D 版本正常 2.2s 内自己结束，4s 兜底防止加载失败卡住
    const t = setTimeout(() => finish.current(), use3D ? 4000 : 1100)
    return () => clearTimeout(t)
  }, [use3D])

  if (!use3D) return <Stamp caption={caption} />
  return (
    <Suspense fallback={<div className="ceremony" />}>
      <BoxCeremony3D photo={photo} emoji={emoji} caption={caption} onDone={() => finish.current()} />
    </Suspense>
  )
}
