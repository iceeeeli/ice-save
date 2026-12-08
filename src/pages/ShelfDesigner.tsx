import { AnimatePresence, motion } from 'motion/react'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { Icon } from '../components/Icon'
import { ShelfSpecForm } from '../components/ShelfSpecForm'
import { Empty, ErrorBox, Loading, Overlay, Segmented, Sheet, TopBar } from '../components/ui'

const Shelf3D = lazy(() => import('../components/Shelf3D'))
import { boxCapacity } from '../lib/boxPlan'
import { haptic } from '../lib/motion'
import {
  autoFill,
  BOX_COLORS,
  boxIssues,
  columnRest,
  defaultDesign,
  designHints,
  distributeAll,
  dividerXs,
  isBlocking,
  issueText,
  normalizeDesign,
  rectOf,
  segLabel,
  segmentRects,
  snapX,
  type BoxColor,
  type BoxIssue,
  type BoxType,
  type FurnitureKind,
  type PlacedBox,
  type SegRect,
  type ShelfDesign,
} from '../lib/shelf'
import { pathOf } from '../lib/tree'
import { useAsync } from '../lib/useAsync'
import { errorText, uid } from '../lib/util'
import type { Zone } from '../types'

/** 画布四周留白（cm），给尺寸标注用 */
const M = { left: 3, right: 13, top: 9, bottom: 4 }

const KIND_LABEL: Record<FurnitureKind, string> = { shelf: '货架', cabinet: '柜子' }
const DOOR_LABEL = { none: '无门', hinged: '对开门', sliding: '推拉门' } as const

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
  col: number
  seg: number
  x: number
  issues: BoxIssue[]
}

export default function ShelfDesigner() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const nav = useNavigate()
  const { data, error, loading } = useAsync(() => api.listLocations(), [id])
  const location = data?.find((l) => l.id === id)

  const [design, setDesign] = useState<ShelfDesign>()
  const [specOpen, setSpecOpen] = useState(false)
  const [customOpen, setCustomOpen] = useState(false)
  const [doorsClosed, setDoorsClosed] = useState(false)
  const [mode, setMode] = useState<'flat' | '3d'>('flat')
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

  // 第一次进来：有设计就读出来（旧版自动升级），没有就按 ?kind= 用默认值并先弹出规格
  useEffect(() => {
    if (!location || loaded.current) return
    loaded.current = true
    const kind: FurnitureKind = params.get('kind') === 'cabinet' ? 'cabinet' : 'shelf'
    setDesign(location.shelf ? normalizeDesign(location.shelf) : defaultDesign(kind))
    if (!location.shelf) setSpecOpen(true)
  }, [location, params])

  // 自动保存（停手 0.5 秒后）
  useEffect(() => {
    if (!design || !location) return
    const t = setTimeout(() => api.updateLocation(location.id, { shelf: design }).catch(() => {}), 500)
    return () => clearTimeout(t)
  }, [design, location])

  // 3D 分包提前拉下来，切过去不用等
  useEffect(() => {
    if (!design) return
    const t = setTimeout(() => import('../components/Shelf3D').catch(() => {}), 1500)
    return () => clearTimeout(t)
  }, [design !== undefined]) // eslint-disable-line react-hooks/exhaustive-deps

  const rects = useMemo(() => (design ? segmentRects(design) : []), [design])

  /** 屏幕坐标 → 外框坐标（cm） */
  const toShelf = useCallback((clientX: number, clientY: number) => {
    const ctm = svgRef.current?.getScreenCTM()
    if (!ctm) return null
    const p = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse())
    return { x: p.x, y: p.y }
  }, [])

  /** 手指当前位置对应的落点 */
  const computeTarget = useCallback(
    (dr: DragState): Target | null => {
      if (!design) return null
      const p = toShelf(dr.clientX, dr.clientY)
      if (!p) return null
      const t = design.board
      const r = rects.find((r) => p.x >= r.x - t / 2 && p.x <= r.x + r.w + t / 2 && p.y >= r.y - t && p.y <= r.y + r.h + t)
      if (!r) return null
      const x = snapX(design, r.col, r.seg, p.x - r.x - dr.grab, dr.box.w, dr.movingId)
      return { col: r.col, seg: r.seg, x, issues: boxIssues(design, { ...dr.box, col: r.col, seg: r.seg, x, id: dr.movingId }) }
    },
    [design, rects, toShelf],
  )

  // 拖动中的最新状态放在 ref 里，松手时只处理一次
  const dragRef = useRef<DragState | null>(null)
  dragRef.current = drag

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
          setDesign({ ...design, boxes: design.boxes.map((b) => (b.id === d.movingId ? { ...b, col: t.col, seg: t.seg, x: t.x } : b)) })
        } else {
          const box: PlacedBox = { ...d.box, id: uid('b-'), col: t.col, seg: t.seg, x: t.x }
          setDesign({ ...design, boxes: [...design.boxes, box] })
          setSelected(box.id)
        }
      } else if (t) {
        haptic(30)
        setFlashIssue(issueText(t.issues.find((i) => isBlocking([i]))!, design, { ...d.box, col: t.col, seg: t.seg }))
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
        <Empty>这件家具不在了。</Empty>
      </div>
    )
  if (!design) return <Loading />

  const pxPerCm = (svgRef.current?.getBoundingClientRect().width ?? 0) / (design.outer.w + M.left + M.right)
  const hints = designHints(design)
  const selectedBox = design.boxes.find((b) => b.id === selected)
  const single = design.columns.length === 1
  const hasDoors = design.doors !== 'none'
  const lastY = (col: number) => {
    const segs = rects.filter((r) => r.col === col)
    const last = segs[segs.length - 1]
    return last ? last.y + last.h : design.board
  }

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
        setDoorsClosed(false)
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
    const r = rectOf(rects, box.col, box.seg)
    const grab = p && r ? p.x - (r.x + box.x) : box.w / 2
    setDrag({ box, movingId: box.id, grab, clientX: e.clientX, clientY: e.clientY, startX: e.clientX, startY: e.clientY })
  }

  function update(patch: Partial<ShelfDesign>) {
    setDesign((d) => (d ? { ...d, ...patch } : d))
  }

  /** 把设计建成真实位置：每格一个「层/格」，每个箱子一个「收纳盒」 */
  async function buildLocations() {
    if (!design || !location) return
    setBuilding(true)
    setBuildError(undefined)
    const visibility = hasDoors ? 'hidden' : 'open'
    try {
      for (const r of rects) {
        const center = design.outer.h - (r.y + r.h / 2)
        const zone: Zone = center > 155 ? 'upper' : center >= 75 ? 'golden' : 'lower'
        const name = single
          ? `第 ${r.seg + 1} 层`
          : `${r.col + 1} 列 · ${r.kind === 'hang' ? '挂衣区' : r.kind === 'drawer' ? '抽屉' : '格'} ${r.seg + 1}`
        const slot = await api.createLocation({
          parentId: location.id,
          name,
          type: 'slot',
          visibility: r.kind === 'drawer' ? 'hidden' : visibility,
          zone,
          inner: { w: r.w, h: r.h, d: design.innerD },
        })
        const row = design.boxes.filter((b) => b.col === r.col && b.seg === r.seg).sort((a, b) => a.x - b.x)
        for (const [k, b] of row.entries()) {
          await api.createLocation({
            parentId: slot.id,
            name: row.length > 1 ? `${b.name} ${k + 1}` : b.name,
            type: 'box',
            spec: `${BOX_COLORS[b.color].label} · ${b.w}×${b.h}×${b.d} cm`,
            visibility,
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
  const { board: t, outer } = design

  return (
    <div className="page designer">
      <TopBar
        back
        right={
          <span className="designer-topbar">
            <span className="mode-toggle">
              <Segmented
                options={[
                  { value: 'flat', label: '平面' },
                  { value: '3d', label: '3D' },
                ]}
                value={mode}
                onChange={(m) => {
                  setMode(m)
                  setDrag(null)
                }}
              />
            </span>
            <button className="text-btn" onClick={() => setSpecOpen(true)}>
              规格
            </button>
          </span>
        }
      />

      <div className="designer-head">
        <span className="eyebrow">
          {pathOf(data ?? [], location.id)
            .slice(0, -1)
            .map((l) => l.name)
            .join(' · ') || KIND_LABEL[design.kind]}
        </span>
        <h1 className="display small">{location.name}</h1>
        <p className="meta">
          外 {outer.w}×{outer.h}×{outer.d} · 内深 {design.innerD} ·{' '}
          {single ? `${design.columns[0].segments.length} 层` : `${design.columns.length} 列`}
          {hasDoors && ` · ${DOOR_LABEL[design.doors]}`}
        </p>
      </div>

      {mode === '3d' ? (
        <div className="shelf-stage">
          <Suspense fallback={<Loading />}>
            <Shelf3D design={design} doorsClosed={doorsClosed} selectedId={selected} onSelect={setSelected} />
          </Suspense>
        </div>
      ) : (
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
          {/* 外框 + 侧板 + 顶板 */}
          <rect x={0} y={0} width={outer.w} height={outer.h} className="sh-body" />
          <rect x={0} y={0} width={t} height={outer.h} className="sh-panel" />
          <rect x={outer.w - t} y={0} width={t} height={outer.h} className="sh-panel" />
          <rect x={0} y={0} width={outer.w} height={t} className="sh-board" />

          {/* 列之间的竖隔板 */}
          {dividerXs(design).map((x) => (
            <rect key={x} x={x} y={t} width={t} height={outer.h - t} className="sh-panel" />
          ))}

          {/* 每一格 */}
          {rects.map((r) => (
            <SegmentShape key={`${r.col}-${r.seg}`} r={r} board={t} hot={target?.col === r.col && target?.seg === r.seg} />
          ))}

          {/* 每列底部：底板 + 底座 */}
          {design.columns.map((c, col) => {
            const y = lastY(col)
            const rest = columnRest(design, col)
            const x = rects.find((r) => r.col === col)?.x ?? t
            return (
              <g key={col}>
                <rect x={x} y={y} width={c.w} height={t} className="sh-board" />
                {rest > 0.05 && <rect x={x} y={y + t} width={c.w} height={rest} className="sh-plinth" />}
              </g>
            )
          })}

          {/* 尺寸标注：总宽；单列时右侧标层高，多列时每格左上角标高度 */}
          <line x1={0} x2={outer.w} y1={-4} y2={-4} className="sh-dimline" />
          <text x={outer.w / 2} y={-5.5} className="sh-dim" textAnchor="middle">
            {outer.w} cm
          </text>
          {rects.map((r) =>
            single ? (
              <g key={`d-${r.seg}`}>
                <text x={outer.w + 2} y={r.y + r.h / 2} className="sh-dim" dominantBaseline="middle">
                  {r.h}
                </text>
                <text x={-1.2} y={r.y + r.h / 2} className="sh-no" dominantBaseline="middle" textAnchor="end">
                  {r.seg + 1}
                </text>
              </g>
            ) : (
              r.kind !== 'drawer' && (
                <text key={`d-${r.col}-${r.seg}`} x={r.x + 1.5} y={r.y + 4} className="sh-dim small">
                  {r.h}
                </text>
              )
            ),
          )}

          {/* 已摆的箱子 */}
          <AnimatePresence>
            {design.boxes.map((b) => {
              const r = rectOf(rects, b.col, b.seg)
              if (!r) return null
              const issues = boxIssues(design, b)
              const moving = drag?.movingId === b.id
              const h = Math.min(b.h, r.h + t)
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
                    animate={{ x: r.x + b.x, y: r.y + r.h - h, width: b.w, height: h }}
                    transition={{ type: 'spring', stiffness: 500, damping: 34 }}
                    rx={0.8}
                    style={{ fill: BOX_COLORS[b.color].fill }}
                  />
                  <motion.rect
                    className="sh-handle"
                    initial={false}
                    animate={{ x: r.x + b.x + b.w / 2 - Math.min(4, b.w * 0.18), y: r.y + r.h - h + Math.min(3, h * 0.15), width: Math.min(8, b.w * 0.36) }}
                    height={1}
                    rx={0.5}
                  />
                </motion.g>
              )
            })}
          </AnimatePresence>

          {/* 拖动预览 */}
          {drag && target && (() => {
            const r = rectOf(rects, target.col, target.seg)!
            const h = Math.min(drag.box.h, r.h + t)
            return (
              <rect
                x={r.x + target.x}
                y={r.y + r.h - h}
                width={drag.box.w}
                height={h}
                rx={0.8}
                className={`sh-preview ${isBlocking(target.issues) ? 'bad' : target.issues.length ? 'warn' : ''}`}
              />
            )
          })()}

          {/* 门：关上时盖住正面 */}
          {hasDoors && <Doors design={design} closed={doorsClosed} />}
        </svg>
      </div>
      )}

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
              ? issueText(target.issues[0], design, { ...drag.box, col: target.col, seg: target.seg })
              : (hints[0] ?? (mode === '3d' ? '转一转看看；要摆箱子切回平面' : '从下面把收纳箱拖进去')))}
        </motion.p>
      </AnimatePresence>

      {selectedBox ? (
        <div className="selected-bar fold">
          <span className="sw" style={{ background: BOX_COLORS[selectedBox.color].fill }} />
          <span className="selected-name">
            {selectedBox.name}
            <small>
              {selectedBox.w}×{selectedBox.h}×{selectedBox.d} · {segLabel(design, selectedBox.col, selectedBox.seg)}
            </small>
          </span>
          <button
            className="text-btn"
            onClick={() => {
              const x = snapX(design, selectedBox.col, selectedBox.seg, selectedBox.x + selectedBox.w, selectedBox.w)
              const copy: PlacedBox = { ...selectedBox, id: uid('b-'), x }
              if (isBlocking(boxIssues(design, copy))) return setFlashIssue('这一格放不下再一个了')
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
          {hasDoors && (
            <button className="pill press" onClick={() => setDoorsClosed((c) => !c)}>
              {doorsClosed ? '打开门' : '关上门看看'}
            </button>
          )}
          <button className="pill press" onClick={() => (setDoorsClosed(false), update({ boxes: autoFill(design, () => uid('b-')) }))}>
            按推荐摆满
          </button>
          <button className="pill press" disabled={!design.boxes.length} onClick={() => update({ boxes: distributeAll(design) })}>
            均匀排开
          </button>
          <button className="pill ghost press" disabled={!design.boxes.length} onClick={() => update({ boxes: [] })}>
            清空
          </button>
        </div>
      )}

      {mode === 'flat' && (
      <div ref={trayRef} className={`tray ${drag?.movingId ? 'drop-zone' : ''} ${overTray && drag?.movingId ? 'hot' : ''}`}>
        {drag?.movingId ? (
          <p className="tray-drop">拖到这里移除</p>
        ) : (
          <div className="tray-scroll">
            {design.palette.map((tp) => (
              <div key={tp.id} className="tray-item" onPointerDown={(e) => startFromTray(e, tp)}>
                <span className="tray-box" style={{ aspectRatio: `${tp.w} / ${tp.h}`, background: BOX_COLORS[tp.color].fill }} />
                <span className="tray-name">{tp.name}</span>
                <span className="tray-size">
                  {tp.w}×{tp.h}×{tp.d}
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
      )}

      {!hasChildren && (
        <div className="build-row">
          {buildError && <ErrorBox message={buildError} />}
          <button className="text-btn" disabled={building} onClick={buildLocations}>
            {building ? '正在建…' : `建成位置：${rects.length} 格 · ${design.boxes.length} 个收纳盒 →`}
          </button>
        </div>
      )}

      <Sheet open={specOpen} title={`${KIND_LABEL[design.kind]}规格`} onClose={() => setSpecOpen(false)}>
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
          onSubmit={(tp) => {
            update({ palette: [...design.palette, tp] })
            setCustomOpen(false)
          }}
        />
      </Sheet>
    </div>
  )
}

/** 一格：普通格画背板；挂衣区多一根挂杆；抽屉画面板和拉手 */
function SegmentShape({ r, board, hot }: { r: SegRect; board: number; hot: boolean }) {
  if (r.kind === 'drawer') {
    const handleW = Math.min(14, r.w * 0.3)
    return (
      <g>
        <rect x={r.x + 0.4} y={r.y + 0.4} width={r.w - 0.8} height={r.h - 0.8} rx={0.6} className="sh-drawer" />
        <rect x={r.x + r.w / 2 - handleW / 2} y={r.y + Math.min(4, r.h * 0.25)} width={handleW} height={1.2} rx={0.6} className="sh-handle" />
      </g>
    )
  }
  return (
    <g>
      <rect x={r.x} y={r.y} width={r.w} height={r.h} className={`sh-layer ${hot ? 'hot' : ''}`} />
      <rect x={r.x} y={r.y - board} width={r.w} height={board} className="sh-board" />
      {r.kind === 'hang' && (
        <g className="sh-rod">
          <line x1={r.x + 1} x2={r.x + r.w - 1} y1={r.y + 5} y2={r.y + 5} />
          {/* 几个衣架示意 */}
          {[0.25, 0.45, 0.65].map((f) => (
            <path
              key={f}
              d={`M ${r.x + r.w * f} ${r.y + 5} l 0 2 l -5 4 l 10 0 l -5 -4`}
              className="sh-hanger"
            />
          ))}
        </g>
      )}
    </g>
  )
}

/** 门：对开门每列一扇，从铰链一侧转开；推拉门两扇，往两边滑开 */
function Doors({ design, closed }: { design: ShelfDesign; closed: boolean }) {
  const { outer, board } = design
  const plinth = Math.min(...design.columns.map((_, i) => Math.max(0, columnRest(design, i))))
  const h = outer.h - plinth
  const ease = 'transform 0.7s cubic-bezier(0.34, 1.3, 0.64, 1), opacity 0.4s'

  if (design.doors === 'sliding') {
    const w = outer.w / 2 + board
    return (
      <g className="sh-doors" pointerEvents={closed ? 'auto' : 'none'}>
        {[0, 1].map((i) => (
          <g
            key={i}
            style={{
              transform: closed ? 'none' : `translateX(${i === 0 ? -w * 0.9 : w * 0.9}px)`,
              opacity: closed ? 1 : 0,
              transition: ease,
            }}
          >
            <rect x={i === 0 ? 0 : outer.w - w} y={0} width={w} height={h} className="sh-door" />
            <rect x={i === 0 ? w - 4 : outer.w - w + 3} y={h * 0.4} width={1} height={14} rx={0.5} className="sh-handle" />
          </g>
        ))}
      </g>
    )
  }

  // 对开门：每列一扇；左半边的门铰链在左，右半边的在右
  const n = design.columns.length
  let x = 0
  return (
    <g className="sh-doors" pointerEvents={closed ? 'auto' : 'none'}>
      {design.columns.map((c, i) => {
        const left = x
        const w = c.w + board * ((i === 0 ? 1 : 0.5) + (i === n - 1 ? 1 : 0.5))
        x += w
        const hingeLeft = n === 1 || i < n / 2
        const hingeX = hingeLeft ? left : left + w
        return (
          <g
            key={i}
            style={{
              transformOrigin: `${hingeX}px 0px`,
              transform: `scaleX(${closed ? 1 : 0.04})`,
              opacity: closed ? 1 : 0.6,
              transition: ease,
            }}
          >
            <rect x={left} y={0} width={w} height={h} className="sh-door" />
            <rect x={hingeLeft ? left + w - 4 : left + 3} y={h * 0.42} width={1} height={14} rx={0.5} className="sh-handle" />
          </g>
        )
      })}
    </g>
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
