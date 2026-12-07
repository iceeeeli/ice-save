import type { CSSProperties, ReactNode } from 'react'
import { useCountUp, useReveal } from '../lib/motion'

/** 逐字「落墨」：每个字从模糊到清晰 */
export function Ink({ text, delay = 0 }: { text: string; delay?: number }) {
  let n = 0
  return (
    <>
      {text.split('\n').map((line, li) => (
        <span key={li} className="ink-line">
          {[...line].map((ch, ci) => (
            <span key={ci} className="ink-char" style={{ '--c': n++, '--d': `${delay}ms` } as CSSProperties}>
              {ch}
            </span>
          ))}
        </span>
      ))}
    </>
  )
}

export function CountUp({ value, duration }: { value: number; duration?: number }) {
  return <>{useCountUp(value, duration)}</>
}

/** 滚动到视口才浮现 */
export function Reveal({ children, className = '', as: Tag = 'section' }: { children: ReactNode; className?: string; as?: 'section' | 'div' }) {
  const { ref, shown } = useReveal<HTMLElement>()
  return (
    <Tag ref={ref as never} className={`reveal ${shown ? 'in' : ''} ${className}`}>
      {children}
    </Tag>
  )
}

/** view-transition-name：同名元素在页面切换时会平滑变形 */
export const vt = (name: string) => ({ viewTransitionName: name }) as CSSProperties
