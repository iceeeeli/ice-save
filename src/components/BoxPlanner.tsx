import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import { boxTips, formatRange, planBoxes, type BoxPlan, type InnerSize } from '../lib/boxPlan'
import { haptic } from '../lib/motion'
import type { StorageLocation } from '../types'

const SPRING = { type: 'spring', stiffness: 260, damping: 24 } as const

/**
 * 收纳箱规划：填内宽 / 内高 / 进深 → 正面示意图 + 每个箱子的建议尺寸。
 * 可以只保存尺寸，也可以按方案一键建成收纳盒。
 */
export function BoxPlanner({
  location,
  preferCount,
  existingChildren,
  onSave,
}: {
  /** 不传就是「试算」模式：只算，不保存 */
  location?: StorageLocation
  /** 同一家具其它层已放的个数 */
  preferCount?: number
  existingChildren?: number
  onSave?: (inner: InnerSize, create: BoxPlan | null) => Promise<unknown>
}) {
  const [w, setW] = useState(String(location?.inner?.w ?? ''))
  const [h, setH] = useState(String(location?.inner?.h ?? ''))
  const [d, setD] = useState(String(location?.inner?.d ?? ''))
  const [picked, setPicked] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)

  const inner: InnerSize = { w: Number(w), h: Number(h), d: Number(d) }
  const plans = useMemo(() => planBoxes(inner, preferCount), [w, h, d, preferCount]) // eslint-disable-line react-hooks/exhaustive-deps
  const best = plans[0]
  const plan = plans.find((p) => p.count === picked) ?? best
  const tips = plan ? boxTips(inner, location?.zone, location?.visibility) : []

  // 尺寸改了，推荐变了，就跟着推荐走（除非用户手动选的个数仍然可行）
  useEffect(() => {
    if (picked && !plans.some((p) => p.count === picked)) setPicked(null)
  }, [plans, picked])

  async function save(create: boolean) {
    if (!onSave) return
    setBusy(true)
    try {
      await onSave(inner, create && plan ? plan : null)
      haptic(16)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="planner fields">
      <div className="dims">
        <DimInput label="内宽" value={w} onChange={setW} />
        <span className="dims-x">×</span>
        <DimInput label="内高" value={h} onChange={setH} />
        <span className="dims-x">×</span>
        <DimInput label="进深" value={d} onChange={setD} />
        <span className="dims-unit">cm</span>
      </div>

      {plan ? (
        <>
          <ShelfDiagram inner={inner} count={plan.count} boxWidth={plan.width.max} boxHeight={plan.height.max} />

          <div className="plan-counts">
            {[...plans]
              .sort((a, b) => a.count - b.count)
              .map((p) => (
                <button
                  key={p.count}
                  type="button"
                  className={`chip press ${p.count === plan.count ? 'active' : ''}`}
                  onClick={() => {
                    haptic(6)
                    setPicked(p.count)
                  }}
                >
                  {p.count} 个{p.count === best.count && <em>推荐</em>}
                </button>
              ))}
          </div>

          <motion.div key={plan.count} className="plan-result" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
            <p className="plan-size">
              每个约 <b>宽 {formatRange(plan.width)}</b> · 高 {formatRange(plan.height)} · 深 {formatRange(plan.depth)}
              <small> cm</small>
            </p>
            <ul className="plan-notes">
              {[...plan.notes.slice(0, 1), ...tips].map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </motion.div>

          {onSave ? (
          <div className="form-actions">
            <button type="button" className="text-btn" disabled={busy} onClick={() => save(false)}>
              只保存尺寸
            </button>
            <button type="button" className="btn-ink press" disabled={busy} onClick={() => save(true)}>
              建成 {plan.count} 个收纳盒
            </button>
          </div>
          ) : (
            <p className="meta center">这是试算。要建成收纳盒，进到具体那一层里再用「量一量」。</p>
          )}
          {!!existingChildren && <p className="meta">这里已经有 {existingChildren} 个子位置，会再加 {plan.count} 个。</p>}
        </>
      ) : (
        <p className="meta">量一下这一层的内部尺寸（不是外框），就能算出放几个箱子、每个多大。</p>
      )}
    </div>
  )
}

function DimInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="dim">
      <input type="number" inputMode="decimal" min={0} step="any" value={value} onChange={(e) => onChange(e.target.value)} placeholder="0" />
      <span>{label}</span>
    </label>
  )
}

/** 正面示意图：层框 + 等宽箱子，个数变化时弹性重排 */
function ShelfDiagram({ inner, count, boxWidth, boxHeight }: { inner: InnerSize; count: number; boxWidth: number; boxHeight: number }) {
  const pad = 2
  const vbW = inner.w + pad * 2
  const vbH = inner.h + pad * 2 + 6
  const gap = (inner.w - boxWidth * count) / (count + 1)
  return (
    <svg className="shelf-diagram" viewBox={`0 0 ${vbW} ${vbH}`} role="img" aria-label={`每层放 ${count} 个箱子的示意图`}>
      {/* 层板 */}
      <rect x={pad} y={pad} width={inner.w} height={inner.h} className="sd-frame" />
      <AnimatePresence initial={false}>
        {Array.from({ length: count }, (_, i) => {
          const x = pad + gap + i * (boxWidth + gap)
          const y = pad + inner.h - boxHeight
          return (
            <motion.g
              key={i}
              initial={{ opacity: 0, y: -inner.h * 0.4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: inner.h * 0.2 }}
              transition={{ ...SPRING, delay: i * 0.04 }}
            >
              <motion.rect
                className="sd-box"
                rx={1.2}
                initial={false}
                animate={{ x, y, width: boxWidth, height: boxHeight }}
                transition={SPRING}
              />
              {/* 拉手 */}
              <motion.rect
                className="sd-handle"
                rx={0.6}
                initial={false}
                animate={{ x: x + boxWidth / 2 - Math.min(5, boxWidth * 0.2), y: y + Math.min(4, boxHeight * 0.18), width: Math.min(10, boxWidth * 0.4), height: 1.2 }}
                transition={SPRING}
              />
            </motion.g>
          )
        })}
      </AnimatePresence>
      <text x={vbW / 2} y={vbH - 1} className="sd-label">
        {inner.w} cm
      </text>
    </svg>
  )
}
