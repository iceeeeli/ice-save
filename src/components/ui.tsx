import { AnimatePresence, motion, useDragControls } from 'motion/react'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { haptic } from '../lib/motion'
import { Icon } from './Icon'

/**
 * 浮层统一挂到 <body> 下：页面容器上有入场动画（会形成独立层叠上下文），
 * 浮层放在里面时 z-index 再高也越不出去，会被底栏等压住。
 */
export function Overlay({ children }: { children: ReactNode }) {
  return createPortal(children, document.body)
}

/** 顶部浮动条：只放返回和右侧操作，标题交给页面自己排版 */
export function TopBar({ back, right }: { back?: boolean; right?: ReactNode }) {
  const nav = useNavigate()
  return (
    <div className="topbar">
      {back ? (
        <button className="round-btn press" onClick={() => nav(-1)} aria-label="返回">
          <Icon name="back" size={20} />
        </button>
      ) : (
        <span />
      )}
      <div className="topbar-right">{right}</div>
    </div>
  )
}

/** 分段选择：选中块用 layoutId 在选项间滑动 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[]
  value: T | undefined
  onChange: (v: T) => void
}) {
  const groupId = options.map((o) => o.value).join('-')
  return (
    <div className="segmented" role="radiogroup">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          className={o.value === value ? 'active' : ''}
          onClick={() => {
            haptic(5)
            onChange(o.value)
          }}
        >
          {o.value === value && (
            <motion.i className="seg-thumb" layoutId={`seg-${groupId}`} transition={{ type: 'spring', stiffness: 500, damping: 34 }} />
          )}
          <span>{o.label}</span>
        </button>
      ))}
    </div>
  )
}

/** 底部抽屉：可以按住顶部往下拖来关闭 */
export function Sheet({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const drag = useDragControls()

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  return (
    <Overlay>
    <AnimatePresence>
      {open && (
        <motion.div className="sheet-mask" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div
            className="sheet"
            role="dialog"
            aria-label={title}
            onClick={(e) => e.stopPropagation()}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 36 }}
            drag="y"
            dragControls={drag}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.05, bottom: 0.7 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 110 || info.velocity.y > 600) onClose()
            }}
          >
            <div className="sheet-handle" onPointerDown={(e) => drag.start(e)}>
              <div className="sheet-grip" />
              <div className="sheet-head">
                <h2>{title}</h2>
                <button className="round-btn press" onClick={onClose} onPointerDown={(e) => e.stopPropagation()} aria-label="关闭">
                  <Icon name="close" size={18} />
                </button>
              </div>
            </div>
            <div className="sheet-body">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
    </Overlay>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>
}

export function Loading() {
  return (
    <div className="loading" aria-label="加载中">
      <i />
      <i />
      <i />
    </div>
  )
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="error-box">
      <span>{message}</span>
      {onRetry && (
        <button className="text-btn" onClick={onRetry}>
          重试
        </button>
      )}
    </div>
  )
}

const SPLATTER = Array.from({ length: 9 }, (_, i) => ({
  angle: (i / 9) * 360 + (i % 2 ? 14 : -8),
  dist: 74 + ((i * 37) % 30),
  size: 4 + ((i * 13) % 6),
}))

/** 平面朱印（WebGL 不可用 / 减少动态效果时的兜底，也用于「换好了」） */
export function Stamp({ caption }: { caption: string }) {
  return (
    <Overlay>
    <div className="stamp-mask">
      <div className="stamp-wrap">
        <div className="stamp">
          <span>收</span>
        </div>
        {SPLATTER.map((s, i) => (
          <i
            key={i}
            className="splat"
            style={
              {
                '--a': `${s.angle}deg`,
                '--r': `${s.dist}px`,
                width: s.size,
                height: s.size,
              } as CSSProperties
            }
          />
        ))}
      </div>
      <p className="stamp-caption">{caption}</p>
    </div>
    </Overlay>
  )
}

/**
 * 长按确认：按住时颜色像墨一样从左往右填满，填满才执行；中途松手就取消。
 * 代替浏览器自带的 confirm() 弹窗，既防误触也和整体风格一致。
 */
export function HoldButton({
  label,
  holdingLabel = '继续按住…',
  onConfirm,
  duration = 900,
  disabled,
}: {
  label: string
  holdingLabel?: string
  onConfirm: () => void
  duration?: number
  disabled?: boolean
}) {
  const [holding, setHolding] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const confirmRef = useRef(onConfirm)
  confirmRef.current = onConfirm

  const cancel = () => {
    if (timer.current !== undefined) {
      clearTimeout(timer.current)
      timer.current = undefined
    }
    setHolding(false)
  }

  const start = () => {
    if (disabled || timer.current !== undefined) return
    setHolding(true)
    haptic(6)
    timer.current = window.setTimeout(() => {
      timer.current = undefined
      setHolding(false)
      haptic(24)
      confirmRef.current()
    }, duration)
  }

  useEffect(() => cancel, [])

  return (
    <button
      type="button"
      className={`hold-btn ${holding ? 'holding' : ''}`}
      style={{ '--hold': `${duration}ms` } as CSSProperties}
      disabled={disabled}
      aria-label={`${label}（按住确认）`}
      onPointerDown={(e) => {
        e.preventDefault()
        start()
      }}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
          e.preventDefault()
          start()
        }
      }}
      onKeyUp={cancel}
    >
      <i className="hold-fill" />
      <span>{holding ? holdingLabel : label}</span>
    </button>
  )
}
