import { motion } from 'motion/react'
import { useState, type MouseEvent } from 'react'
import { haptic } from '../lib/motion'
import { getThemeChoice, setTheme, THEMES, type ThemeChoice } from '../lib/theme'

/** 主题选择：每个色卡是该主题的缩影，点一下新主题从指尖晕开 */
export function ThemePicker() {
  const [choice, setChoice] = useState<ThemeChoice>(getThemeChoice)

  function pick(next: ThemeChoice, e: MouseEvent<HTMLButtonElement>) {
    if (next === choice) return
    haptic(10)
    setChoice(next)
    setTheme(next, { x: e.clientX, y: e.clientY })
  }

  return (
    <div className="themes">
      {THEMES.map((t, i) => (
        <motion.button
          key={t.id}
          className={`theme-card ${choice === t.id ? 'on' : ''}`}
          onClick={(e) => pick(t.id, e)}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.05, type: 'spring', stiffness: 300, damping: 24 }}
          whileTap={{ scale: 0.94 }}
          aria-pressed={choice === t.id}
        >
          <span className="theme-swatch" style={{ background: t.paper, color: t.ink }}>
            <i className="sw-dot" style={{ background: t.accent }} />
            <b>{t.name.slice(0, 1)}</b>
            <i className="sw-bar" style={{ background: t.card }} />
          </span>
          <span className="theme-name">
            {t.name}
            <small>{t.sub}</small>
          </span>
        </motion.button>
      ))}
      <motion.button
        className={`theme-card ${choice === 'auto' ? 'on' : ''}`}
        onClick={(e) => pick('auto', e)}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: THEMES.length * 0.05, type: 'spring', stiffness: 300, damping: 24 }}
        whileTap={{ scale: 0.94 }}
        aria-pressed={choice === 'auto'}
      >
        <span className="theme-swatch auto">
          <b>自</b>
        </span>
        <span className="theme-name">
          自动
          <small>System</small>
        </span>
      </motion.button>
    </div>
  )
}
