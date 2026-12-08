import { AnimatePresence, motion, useMotionValueEvent, useScroll } from 'motion/react'
import { useEffect, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { haptic } from '../lib/motion'
import { Icon, type IconName } from './Icon'
import { vt } from './motion'

const SPRING = { type: 'spring', stiffness: 520, damping: 36 } as const

/**
 * 底部浮动导航：
 * - 选中块在两个 tab 之间弹性滑动，选中的 tab 展开文字
 * - 往下滚自动收起，往上滚立即回来
 * - 快门和拍照页的大快门是同一个 view-transition 元素，点了会「变」过去
 */
export function TabBar() {
  const { pathname } = useLocation()
  const [hidden, setHidden] = useState(false)
  const { scrollY } = useScroll()

  useMotionValueEvent(scrollY, 'change', (y) => {
    const prev = scrollY.getPrevious() ?? 0
    if (y > prev + 4 && y > 120) setHidden(true)
    else if (y < prev - 4 || y < 60) setHidden(false)
  })

  // 换页时总是先露出来
  useEffect(() => setHidden(false), [pathname])

  // 拍照页自己有快门，不显示底栏
  if (['/capture', '/shelf', '/room', '/house'].some((p) => pathname.startsWith(p))) return null

  return (
    <motion.nav
      className="dock"
      initial={{ y: 90, opacity: 0 }}
      animate={hidden ? { y: 110, opacity: 0, scale: 0.92 } : { y: 0, opacity: 1, scale: 1 }}
      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
      layout
    >
      <Tab to="/" end icon="home" label="首页" />
      <NavLink to="/capture" viewTransition aria-label="拍照收纳" className="shutter" style={vt('shutter')} onClick={() => haptic(14)}>
        <motion.span className="shutter-icon" whileTap={{ scale: 0.82, rotate: -12 }} transition={SPRING}>
          <Icon name="camera" size={24} />
        </motion.span>
      </NavLink>
      <Tab to="/locations" icon="box" label="位置" />
    </motion.nav>
  )
}

function Tab({ to, end, icon, label }: { to: string; end?: boolean; icon: IconName; label: string }) {
  return (
    <NavLink to={to} end={end} viewTransition aria-label={label} className="tab" onClick={() => haptic(8)}>
      {({ isActive }) => (
        <motion.span className="tab-inner" layout transition={SPRING} whileTap={{ scale: 0.9 }}>
          {isActive && <motion.span layoutId="dock-bubble" className="dock-bubble" transition={SPRING} />}
          <motion.span
            className="tab-icon"
            key={isActive ? 'on' : 'off'}
            initial={isActive ? { y: 0, scale: 1 } : false}
            animate={isActive ? { y: [0, -5, 0], scale: [1, 1.15, 1] } : { y: 0, scale: 1 }}
            transition={{ duration: 0.45, ease: 'easeOut' }}
          >
            <Icon name={icon} />
          </motion.span>
          <AnimatePresence initial={false}>
            {isActive && (
              <motion.span
                className="tab-label"
                initial={{ width: 0, opacity: 0 }}
                animate={{ width: 'auto', opacity: 1 }}
                exit={{ width: 0, opacity: 0 }}
                transition={SPRING}
              >
                {label}
              </motion.span>
            )}
          </AnimatePresence>
        </motion.span>
      )}
    </NavLink>
  )
}
