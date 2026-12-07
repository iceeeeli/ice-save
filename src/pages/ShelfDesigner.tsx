import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api } from '../api'
import { Icon } from '../components/Icon'
import { ShelfSpecForm } from '../components/ShelfSpecForm'
import { Empty, ErrorBox, Loading, Overlay, Sheet, TopBar } from '../components/ui'
import { boxCapacity } from '../lib/boxPlan'
import { haptic } from '../lib/motion'
import {
  autoFill,
  BOX_COLORS,
  boxIssues,
  defaultDesign,
  designHints,
  distributeLayer,
  isBlocking,
  issueText,
  layerRects,
  plinth,
  snapX,
  type BoxColor,
  type BoxIssue,
  type BoxType,
  type PlacedBox,
  type ShelfDesign,
} from '../lib/shelf'
import { pathOf } from '../lib/tree'
import { useAsync } from '../lib/useAsync'
import { errorText, uid } from '../lib/util'
import type { Zone } from '../types'

/** 画布四周留白（cm），给尺寸标注用 */
const M = { left: 3, right: 13, top: 9, bottom: 4 }

type DragBox = Pick<PlacedBox, 'name' | 'w' | 'h' | 'd' | 'color'>

interface DragState {
  box: DragBox
  /** 拖已摆好的箱子时是它的 id；从托盘拖新的为 undefined */
  movingId?: string
  /** 手指按在箱子上的位置（距左边 cm） */
  grab: number
  clientX: number
  clientY: number
  startX: number
  startY: number
}

interface Target {
  layer: number
  x: number
  issues: BoxIssue[]
}

export default function ShelfDesigner() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const { data, error, loading } = useAsync(() => api.listLocations(), [id])
  const location = data?.find((l) => l.id === id)

  const [design, setDesign] = useState<ShelfDesign>()
  const [specOpen, setSpecOpen] = useState(false)
  const [customOpen, setCustomOpen] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const [drag, setDrag] = useState<DragState | null>(null)
  const [target, setTarget] = useState<Target | null>(null)
  const [overTray, setOverTray] = useState(false)
  const [flashIssue, setFlashIssue] = useState<string>()
  const [building, setBuilding] = useState(false)
  const [buildError, setBuildError] = useState<string>()

  const svgRef = useRef<SVGSVGElement>(null)
  const trayRef = useRef<HTMLDivElement>(null)
  const loaded = useRef(false)

  // 第一次进来：有设计就读出来，没有就用默认值并先弹出规格
  useEffect(() => {
    if (!location || loaded.current) return
    loaded.current = true
    setDesign(location.shelf ?? defaultDesign())
    if (!location.shelf) setSpecOpen(true)
  }, [location])

  // 自动保存（停手 0.5 秒后）
  useEffect(() => {
    if (!design || !location) return
    const t = setTimeout(() => api.updateLocation(location.id, { shelf: design }).catch(() => {}), 500)
    return () => clearTimeout(t)
  }, [design, location])

  const rects = useMemo(() => (design ? layerRects(design) : []), [design])

  /** 屏幕坐标 → 货架外框坐标（cm） */
  const toShelf = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current
    const ctm = svg?.getScreenCTM()
    if (!svg || !ctm) return null
    const p = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse())
    return { x: p.x, y: p.y }
  }, [])

  /** 手指当前位置对应的落点 */
  const computeTarget = useCallback(
    (d: DragState): Target | null => {
      if (!design) return null
      const p = toShelf(d.clientX, d.clientY)
      if (!p) return null
      const layer = rects.findIndex((r) => p.y >= r.y - design.board && p.y <= r.y + r.h + design.board)
      if (layer < 0 || p.x < -2 || p.x > design.outer.w + 2) return null
      const x = snapX(design, layer, p.x - rects[layer].x - d.grab, d.box.w, d.movingId)
      return { layer, x, issues: boxIssues(design, { ...d.box, layer, x, id: d.movingId }) }
    },
    [design, rects, toShelf],
  )

  // 拖动中的最新状态放在 ref 里，松手时只处理一次（不在 state updater 里做副作用）
  const dragRef = useRef<DragState | null>(null)
  dragRef.current = drag

  // 拖动中：跟随手指，松手时放下 / 移除 / 视为点击
  useEffect(() => {
    if (!drag) return
    const onMove = (e: PointerEvent) => {
      setDrag((d) => (d ? { ...d, clientX: e.clientX, clientY: e.clientY } : d))
      const tray = trayRef.current?.getBoundingClientRect()
      setOverTray(!!tray && e.clientY >= tray.top)
    }
    const onUp = (e: PointerEvent) => {
      const d = dragRef.current ? { ...dragRef.current, clientX: e.clientX, clientY: e.clientY } : null
      setDrag(null)
      setTarget(null)
      setOverTray(false)
      if (!d || !design) return

      const t = computeTarget(d)
      const moved = Math.hypot(d.clientX - d.startX, d.clientY - d.startY) > 6
      const tray = trayRef.current?.getBoundingClientRect()

      if (d.movingId && !moved) {
        setSelected((s) => (s === d.movingId ? null : d.movingId!))
      } else if (t && !isBlocking(t.issues)) {
        haptic(10)
        if (d.movingId) {
          setDesign({ ...design, boxes: design.boxes.map((b) => (b.id === d.movingId ? { ...b, layer: t.layer, x: t.x } : b)) })
        } else {
          const box: PlacedBox = { ...d.box, id: uid('b-'), layer: t.layer, x: t.x }
          setDesign({ ...design, boxes: [...design.boxes, box] })
          setSelected(box.id)
        }
      } else if (t) {
        haptic(30)
        setFlashIssue(issueText(t.issues.find((i) => isBlocking([i]))!, design, { ...d.box, layer: t.layer }))
      } else if (d.movingId && tray && d.clientY >= tray.top) {
        haptic(14)
        setDesign({ ...design, boxes: design.boxes.filter((b) => b.id !== d.movingId) })
        setSelected(null)
      }
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [drag !== null, design, computeTarget]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (drag) setTarget(computeTarget(drag))
  }, [drag, computeTarget])

  useEffect(() => {
    if (!flashIssue) return
    const t = setTimeout(() => setFlashIssue(undefined), 2200)
    return () => clearTimeout(t)
  }, [flashIssue])

  if (loading && !data) return <Loading />
  if (error) return <ErrorBox message={error} />
  if (!location)
    return (
      <div className="page">
        <TopBar back />
        <Empty>这个货架不在了。</Empty>
      </div>
    )
  if (!design) return <Loading />

  const pxPerCm = (svgRef.current?.getBoundingClientRect().width ?? 0) / (design.outer.w + M.left + M.right)
  const hints = designHints(design)
  const selectedBox = design.boxes.find((b) => b.id === selected)
  const rest = plinth(design)

  /** 从托盘开始拖：竖着拖才算，横着滑是滚动托盘 */
  function startFromTray(e: ReactPointerEvent, type: BoxType) {
    const sx = e.clientX
    const sy = e.clientY
    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - sx
      const dy = ev.clientY - sy
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) return cleanup()
      if (Math.abs(dy) > 6) {
        cleanup()
        haptic(6)
        setSelected(null)
        setDrag({ box: type, grab: type.w / 2, clientX: ev.clientX, clientY: ev.clientY, startX: sx, startY: sy })
      }
    }
    const cleanup = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', cleanup)
      window.removeEventListener('pointercancel', cleanup)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', cleanup)
    window.addEventListener('pointercancel', cleanup)
  }

  function startMove(e: ReactPointerEvent, box: PlacedBox) {
    e.preventDefault()
    const p = toShelf(e.clientX, e.clientY)
    const r = rects[box.layer]
    const grab = p && r ? p.x - (r.x + box.x) : box.w / 2
    setDrag({ box, movingId: box.id, grab, clientX: e.clientX, clientY: e.clientY, startX: e.clientX, startY: e.clientY })
  }

  function update(patch: Partial<ShelfDesign>) {
    setDesign((d) => (d ? { ...d, ...patch } : d))
  }

  async function buildLocations() {
    if (!design || !location) return
    setBuilding(true)
    setBuildError(undefined)
    try {
      for (let i = 0; i < design.layers.length; i++) {
        const r = rects[i]
        const center = design.outer.h - (r.y + r.h / 2)
        const zone: Zone = center > 155 ? 'upper' : center >= 75 ? 'golden' : 'lower'
        const slot = await api.createLocation({
          parentId: location.id,
          name: `第 ${i + 1} 层`,
          type: 'slot',
          visibility: 'open',
          zone,
          inner: { w: design.innerW, h: design.layers[i], d: design.innerD },
        })
        const row = design.boxes.filter((b) => b.layer === i).sort((a, b) => a.x - b.x)
        for (const [k, b] of row.entries()) {
          await api.createLocation({
            parentId: slot.id,
            name: row.length > 1 ? `${b.name} ${k + 1}` : b.name,
            type: 'box',
            spec: `${BOX_COLORS[b.color].label} · ${b.w}×${b.h}×${b.d} cm`,
            visibility: 'open',
            zone,
            ...boxCapacity(b.w, b.h, b.d),
          })
        }
      }
      haptic(20)
      nav(`/locations/${location.id}`, { replace: true, viewTransition: true })
    } catch (e) {
      setBuildError(errorText(e))
    } finally {
      setBuilding(false)
    }
  }

  const hasChildren = (data ?? []).some((l) => l.parentId === location.id)
  const vbW = design.outer.w + M.left + M.right
  const vbH = design.outer.h + M.top + M.bottom
  const side = (design.outer.w - design.innerW) / 2

  return (
    <div className="page designer">
      <TopBar
        back
        right={
          <button className="text-btn" onClick={() => setSpecOpen(true)}>
            规格
          </button>
        }
      />

      <div className="designer-head">
        <span className="eyebrow">
          {pathOf(data ?? [], location.id)
            .slice(0, -1)
            .map((l) => l.name)
            .join(' · ') || '货架'}
        </span>
        <h1 className="display small">{location.name}</h1>
        <p className="meta">
          外 {design.outer.w}×{design.outer.h}×{design.outer.d} · 内宽 {design.innerW} · 内深 {design.innerD} · {design.layers.length} 层
        </p>
      </div>

      <div className={`shelf-stage ${drag ? 'dragging' : ''}`}>
        <svg
          ref={svgRef}
          className="shelf-svg"
          viewBox={`${-M.left} ${-M.top} ${vbW} ${vbH}`}
          preserveAspectRatio="xMidYMid meet"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) setSelected(null)
          }}
        >
          {/* 外框与侧板 */}
          <rect x={0} y={0} width={design.outer.w} height={design.outer.h} className="sh-body" />
          <rect x={0} y={0} width={side} height={design.outer.h} className="sh-panel" />
          <rect x={design.outer.w - side} y={0} width={side} height={design.outer.h} className="sh-panel" />

          {/* 每层：背板 + 下方层板 + 层高标注 */}
          {rects.map((r, i) => (
            <g key={i}>
              <rect x={r.x} y={r.y} width={r.w} height={r.h} className={`sh-layer ${target?.layer === i ? 'hot' : ''}`} />
              <rect x={side} y={r.y - design.board} width={design.innerW} height={design.board} className="sh-board" />
              <text x={design.outer.w + 2} y={r.y + r.h / 2} className="sh-dim" dominantBaseline="middle">
                {r.h}
              </text>
              <text x={-1.2} y={r.y + r.h / 2} className="sh-no" dominantBaseline="middle" textAnchor="end">
                {i + 1}
              </text>
            </g>
          ))}
          {rects.length > 0 && (
            <rect
              x={side}
              y={rects[rects.length - 1].y + rects[rects.length - 1].h}
              width={design.innerW}
              height={design.board}
              className="sh-board"
            />
          )}
          {rest > 0.05 && rects.length > 0 && (
            <rect
              x={side}
              y={rects[rects.length - 1].y + rects[rects.length - 1].h + design.board}
              width={design.innerW}
              height={rest}
              className="sh-plinth"
            />
          )}

          {/* 宽度标注 */}
          <line x1={0} x2={design.outer.w} y1={-4} y2={-4} className="sh-dimline" />
          <text x={design.outer.w / 2} y={-5.5} className="sh-dim" textAnchor="middle">
            {design.outer.w} cm
          </text>

          {/* 已摆的箱子 */}
          <AnimatePresence>
            {design.boxes.map((b) => {
              const r = rects[b.layer]
              if (!r) return null
              const issues = boxIssues(design, b)
              const moving = drag?.movingId === b.id
              return (
                <motion.g
                  key={b.id}
                  className={`sh-box ${issues.length ? 'warn' : ''} ${isBlocking(issues) ? 'bad' : ''} ${selected === b.id ? 'selected' : ''}`}
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: moving ? 0.25 : 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                  onPointerDown={(e) => startMove(e, b)}
                >
                  <motion.rect
                    initial={false}
                    animate={{ x: r.x + b.x, y: r.y + r.h - Math.min(b.h, r.h + design.board), width: b.w, height: Math.min(b.h, r.h + design.board) }}
                    transition={{ type: 'spring', stiffness: 500, damping: 34 }}
                    rx={0.8}
                    style={{ fill: BOX_COLORS[b.color].fill }}
                  />
                  <motion.rect
                    className="sh-handle"
                    initial={false}
                    animate={{ x: r.x + b.x + b.w / 2 - Math.min(4, b.w * 0.18), y: r.y + r.h - Math.min(b.h, r.h) + Math.min(3, b.h * 0.15), width: Math.min(8, b.w * 0.36) }}
                    height={1}
                    rx={0.5}
                  />
                </motion.g>
              )
            })}
          </AnimatePresence>

          {/* 拖动预览：落点 */}
          {drag && target && (
            <rect
              x={rects[target.layer].x + target.x}
              y={rects[target.layer].y + rects[target.layer].h - Math.min(drag.box.h, rects[target.layer].h + design.board)}
              width={drag.box.w}
              height={Math.min(drag.box.h, rects[target.layer].h + design.board)}
              rx={0.8}
              className={`sh-preview ${isBlocking(target.issues) ? 'bad' : target.issues.length ? 'warn' : ''}`}
            />
          )}
        </svg>
      </div>

      {/* 拖到画布外时，箱子跟着手指走 */}
      {drag && !target && (
        <Overlay>
        <div
          className={`drag-ghost ${overTray && drag.movingId ? 'removing' : ''}`}
          style={{
            left: drag.clientX - drag.grab * pxPerCm,
            top: drag.clientY - drag.box.h * pxPerCm * 0.5,
            width: drag.box.w * pxPerCm,
            height: drag.box.h * pxPerCm,
            background: BOX_COLORS[drag.box.color].fill,
          }}
        />
        </Overlay>
      )}

      <AnimatePresence mode="wait">
        <motion.p
          key={flashIssue ?? (drag && target?.issues[0]) ?? hints[0] ?? 'empty'}
          className={`designer-hint ${flashIssue || (drag && target && isBlocking(target.issues)) ? 'bad' : ''}`}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18 }}
        >
          {flashIssue ??
            (drag && target && target.issues.length
              ? issueText(target.issues[0], design, { ...drag.box, layer: target.layer })
              : (hints[0] ?? '从下面把收纳箱拖到货架上'))}
        </motion.p>
      </AnimatePresence>

      {selectedBox ? (
        <div className="selected-bar fold">
          <span className="sw" style={{ background: BOX_COLORS[selectedBox.color].fill }} />
          <span className="selected-name">
            {selectedBox.name}
            <small>
              {selectedBox.w}×{selectedBox.h}×{selectedBox.d} · 第 {selectedBox.layer + 1} 层
            </small>
          </span>
          <button
            className="text-btn"
            onClick={() => {
              const free = snapX(design, selectedBox.layer, selectedBox.x + selectedBox.w, selectedBox.w)
              const copy: PlacedBox = { ...selectedBox, id: uid('b-'), x: free }
              const ok = !isBlocking(boxIssues(design, copy))
              if (!ok) return setFlashIssue('这一层放不下再一个了')
              update({ boxes: [...design.boxes, copy] })
              setSelected(copy.id)
            }}
          >
            复制
          </button>
          <button
            className="text-btn danger"
            onClick={() => {
              update({ boxes: design.boxes.filter((b) => b.id !== selectedBox.id) })
              setSelected(null)
            }}
          >
            移除
          </button>
        </div>
      ) : (
        <div className="designer-tools">
          <button className="pill press" onClick={() => update({ boxes: autoFill(design, () => uid('b-')) })}>
            按推荐摆满
          </button>
          <button
            className="pill press"
            disabled={!design.boxes.length}
            onClick={() => {
              let boxes = design.boxes
              design.layers.forEach((_, i) => (boxes = distributeLayer({ ...design, boxes }, i)))
              update({ boxes })
            }}
          >
            均匀排开
          </button>
          <button className="pill ghost press" disabled={!design.boxes.length} onClick={() => update({ boxes: [] })}>
            清空
          </button>
        </div>
      )}

      <div ref={trayRef} className={`tray ${drag?.movingId ? 'drop-zone' : ''} ${overTray && drag?.movingId ? 'hot' : ''}`}>
        {drag?.movingId ? (
          <p className="tray-drop">拖到这里移除</p>
        ) : (
          <div className="tray-scroll">
            {design.palette.map((t) => (
              <div key={t.id} className="tray-item" onPointerDown={(e) => startFromTray(e, t)}>
                <span className="tray-box" style={{ aspectRatio: `${t.w} / ${t.h}`, background: BOX_COLORS[t.color].fill }} />
                <span className="tray-name">{t.name}</span>
                <span className="tray-size">
                  {t.w}×{t.h}×{t.d}
                </span>
              </div>
            ))}
            <button className="tray-item tray-add" onClick={() => setCustomOpen(true)}>
              <Icon name="plus" size={22} />
              <span className="tray-name">自定义</span>
            </button>
          </div>
        )}
      </div>

      {!hasChildren && design.boxes.length > 0 && (
        <div className="build-row">
          {buildError && <ErrorBox message={buildError} />}
          <button className="text-btn" disabled={building} onClick={buildLocations}>
            {building ? '正在建…' : `建成位置：${design.layers.length} 层 · ${design.boxes.length} 个收纳盒 →`}
          </button>
        </div>
      )}

      <Sheet open={specOpen} title="货架规格" onClose={() => setSpecOpen(false)}>
        <ShelfSpecForm
          initial={design}
          onSubmit={(d) => {
            setDesign(d)
            setSpecOpen(false)
            haptic(12)
          }}
        />
      </Sheet>

      <Sheet open={customOpen} title="自定义收纳箱" onClose={() => setCustomOpen(false)}>
        <CustomBoxForm
          onSubmit={(t) => {
            update({ palette: [...design.palette, t] })
            setCustomOpen(false)
          }}
        />
      </Sheet>
    </div>
  )
}

function CustomBoxForm({ onSubmit }: { onSubmit: (t: BoxType) => void }) {
  const [name, setName] = useState('')
  const [w, setW] = useState('26')
  const [h, setH] = useState('24')
  const [d, setD] = useState('32')
  const [color, setColor] = useState<BoxColor>('white')
  const dims = [Number(w), Number(h), Number(d)]
  const ok = dims.every((x) => x > 0)

  return (
    <form
      noValidate
      className="fields"
      onSubmit={(e) => {
        e.preventDefault()
        if (ok) onSubmit({ id: uid('t-'), name: name.trim() || '收纳箱', w: dims[0], h: dims[1], d: dims[2], color })
      }}
    >
      <input className="big-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="叫它什么？比如：无印 PP 盒" />
      <div className="spec-row">
        {(
          [
            ['宽', w, setW],
            ['高', h, setH],
            ['深', d, setD],
          ] as const
        ).map(([label, v, set]) => (
          <label key={label} className="spec-num">
            <input type="number" inputMode="decimal" min={0} step="any" value={v} onChange={(e) => set(e.target.value)} />
            <span>{label}</span>
          </label>
        ))}
      </div>
      <div className="color-row">
        {(Object.keys(BOX_COLORS) as BoxColor[]).map((c) => (
          <button key={c} type="button" className={`color-swatch ${c === color ? 'on' : ''}`} onClick={() => setColor(c)}>
            <i style={{ background: BOX_COLORS[c].fill }} />
            <span>{BOX_COLORS[c].label}</span>
          </button>
        ))}
      </div>
      <div className="form-actions">
        <button type="submit" className="btn-ink press" disabled={!ok}>
          加到托盘
        </button>
      </div>
    </form>
  )
}

