import { AnimatePresence, motion } from 'motion/react'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api'
import { Icon } from '../components/Icon'
import { Empty, ErrorBox, Loading, Overlay, Segmented, Sheet, TopBar } from '../components/ui'
import type { ShelfDesign } from '../lib/shelf'

const Room3D = lazy(() => import('../components/Room3D'))
import { haptic } from '../lib/motion'
import {
  COMMON_ITEMS,
  defaultPlan,
  doorSwing,
  footprint,
  frontEdge,
  frontZone,
  isBlockingItem,
  itemFromDesign,
  itemIssues,
  openingSpan,
  planHints,
  snapItem,
  suggestSpots,
  WALL_LABEL,
  type Opening,
  type PlanItem,
  type RoomPlan,
  type Rot,
  type Spot,
  type Wall,
} from '../lib/roomPlan'
import { childrenOf } from '../lib/tree'
import { useAsync } from '../lib/useAsync'
import { uid } from '../lib/util'

/** 画布留白（cm）：四周标尺寸 */
const PAD = 22

type TrayEntry = Omit<PlanItem, 'id' | 'x' | 'y' | 'rot'>

interface DragState {
  item: PlanItem
  /** 新放进来的（还不在 plan 里） */
  fresh: boolean
  /** 手指相对占地左上角的偏移（cm） */
  gx: number
  gy: number
  clientX: number
  clientY: number
  startX: number
  startY: number
}

export default function RoomPlanner() {
  const { id = '' } = useParams()
  const { data, error, loading } = useAsync(() => api.listLocations(), [id])
  const room = data?.find((l) => l.id === id)

  const [plan, setPlan] = useState<RoomPlan>()
  const [specOpen, setSpecOpen] = useState(false)
  const [customOpen, setCustomOpen] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const [mode, setMode] = useState<'flat' | '3d'>('flat')
  const [spots, setSpots] = useState<Spot[]>([])
  const [drag, setDrag] = useState<DragState | null>(null)
  const [overTray, setOverTray] = useState(false)
  const svgRef = useRef<SVGSVGElement>(null)
  const trayRef = useRef<HTMLDivElement>(null)
  const loaded = useRef(false)

  useEffect(() => {
    if (!room || loaded.current) return
    loaded.current = true
    setPlan(room.plan ?? defaultPlan())
    if (!room.plan) setSpecOpen(true)
  }, [room])

  // 自动保存
  useEffect(() => {
    if (!plan || !room) return
    const t = setTimeout(() => api.updateLocation(room.id, { plan }).catch(() => {}), 500)
    return () => clearTimeout(t)
  }, [plan, room])

  /** 托盘：这个房间里的货架 / 柜子（按设计尺寸）+ 常见家具 */
  const tray = useMemo<TrayEntry[]>(() => {
    if (!data || !room) return []
    const furniture = childrenOf(data, room.id)
      .filter((l) => l.type === 'furniture')
      .map((l) => itemFromDesign(l.name, l.shelf, l.id))
    return [...furniture, ...COMMON_ITEMS]
  }, [data, room])

  /** 3D 里用：家具位置 id → 设计 */
  const designs = useMemo(() => {
    const m: Record<string, ShelfDesign | undefined> = {}
    for (const l of data ?? []) if (l.type === 'furniture' && l.shelf) m[l.id] = l.shelf
    return m
  }, [data])

  // 3D 分包提前拉下来，切过去不用等
  useEffect(() => {
    if (!plan) return
    const t = setTimeout(() => import('../components/Room3D').catch(() => {}), 1500)
    return () => clearTimeout(t)
  }, [plan !== undefined]) // eslint-disable-line react-hooks/exhaustive-deps

  const toRoom = useCallback((clientX: number, clientY: number) => {
    const ctm = svgRef.current?.getScreenCTM()
    if (!ctm) return null
    const p = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse())
    return { x: p.x, y: p.y }
  }, [])

  /** 拖动中的家具：吸附后的位置 */
  const dragged = useMemo(() => {
    if (!drag || !plan) return null
    const p = toRoom(drag.clientX, drag.clientY)
    if (!p) return null
    const inRoom = p.x > -PAD && p.y > -PAD && p.x < plan.w + PAD && p.y < plan.d + PAD
    if (!inRoom) return null
    const others = { ...plan, items: plan.items.filter((i) => i.id !== drag.item.id) }
    const pos = snapItem(others, drag.item, p.x - drag.gx, p.y - drag.gy)
    const item = { ...drag.item, ...pos }
    return { item, issues: itemIssues({ ...others, items: [...others.items, item] }, item) }
  }, [drag, plan, toRoom])

  const dragRef = useRef({ drag, dragged })
  dragRef.current = { drag, dragged }

  useEffect(() => {
    if (!drag) return
    const onMove = (e: PointerEvent) => {
      setDrag((d) => (d ? { ...d, clientX: e.clientX, clientY: e.clientY } : d))
      const t = trayRef.current?.getBoundingClientRect()
      setOverTray(!!t && e.clientY >= t.top)
    }
    const onUp = (e: PointerEvent) => {
      const { drag: d, dragged: dd } = dragRef.current
      setDrag(null)
      setOverTray(false)
      if (!d || !plan) return
      const moved = Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > 6
      const t = trayRef.current?.getBoundingClientRect()

      if (!d.fresh && !moved) {
        setSelected((s) => (s === d.item.id ? null : d.item.id))
        setSpots([])
        return
      }
      if (!d.fresh && t && e.clientY >= t.top) {
        haptic(14)
        setPlan({ ...plan, items: plan.items.filter((i) => i.id !== d.item.id) })
        setSelected(null)
        return
      }
      if (dd && !isBlockingItem(dd.issues)) {
        haptic(10)
        setPlan({ ...plan, items: d.fresh ? [...plan.items, dd.item] : plan.items.map((i) => (i.id === dd.item.id ? dd.item : i)) })
        setSelected(dd.item.id)
        setSpots([])
      } else if (dd) {
        haptic(30)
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
  }, [drag !== null, plan]) // eslint-disable-line react-hooks/exhaustive-deps

  if (loading && !data) return <Loading />
  if (error) return <ErrorBox message={error} />
  if (!room)
    return (
      <div className="page">
        <TopBar back />
        <Empty>这个房间不在了。</Empty>
      </div>
    )
  if (!plan) return <Loading />

  const selectedItem = plan.items.find((i) => i.id === selected)
  const hints = planHints(plan)
  const placedLocations = new Set(plan.items.map((i) => i.locationId).filter(Boolean))
  const pxPerCm = (svgRef.current?.getBoundingClientRect().width ?? 0) / (plan.w + PAD * 2)
  const fontSize = Math.max(9, Math.min(plan.w, plan.d) * 0.035)

  function startFromTray(e: ReactPointerEvent, entry: TrayEntry) {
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
        setSpots([])
        const item: PlanItem = { ...entry, id: uid('f-'), x: 0, y: 0, rot: 0 }
        setDrag({ item, fresh: true, gx: entry.w / 2, gy: entry.d / 2, clientX: ev.clientX, clientY: ev.clientY, startX: sx, startY: sy })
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

  function startMove(e: ReactPointerEvent, item: PlanItem) {
    e.preventDefault()
    const p = toRoom(e.clientX, e.clientY)
    setDrag({ item, fresh: false, gx: p ? p.x - item.x : 0, gy: p ? p.y - item.y : 0, clientX: e.clientX, clientY: e.clientY, startX: e.clientX, startY: e.clientY })
  }

  function rotate(item: PlanItem) {
    if (!plan) return
    const rot = ((item.rot + 90) % 360) as Rot
    const f0 = footprint(item)
    // 绕中心转，再吸附回房间内
    const turned = { ...item, rot }
    const f1 = footprint(turned)
    const cx = f0.x + f0.w / 2 - f1.w / 2
    const cy = f0.y + f0.h / 2 - f1.h / 2
    const others = { ...plan, items: plan.items.filter((i) => i.id !== item.id) }
    const pos = snapItem(others, turned, cx, cy)
    haptic(8)
    setSpots([])
    setPlan({ ...plan, items: plan.items.map((i) => (i.id === item.id ? { ...turned, ...pos } : i)) })
  }

  function applySpot(item: PlanItem, sp: Spot) {
    if (!plan) return
    haptic(12)
    setPlan({ ...plan, items: plan.items.map((i) => (i.id === item.id ? { ...i, x: sp.x, y: sp.y, rot: sp.rot } : i)) })
    setSpots([])
  }

  const shown = dragged?.item
  const renderItems = plan.items.filter((i) => !(drag && !drag.fresh && drag.item.id === i.id))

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
                  setSpots([])
                }}
              />
            </span>
            <button className="text-btn" onClick={() => setSpecOpen(true)}>
              尺寸
            </button>
          </span>
        }
      />

      <div className="designer-head">
        <span className="eyebrow">房间布局</span>
        <h1 className="display small">{room.name}</h1>
        <p className="meta">
          {plan.w}×{plan.d} cm · 层高 {plan.h} · {plan.openings.filter((o) => o.kind === 'door').length} 门{' '}
          {plan.openings.filter((o) => o.kind === 'window').length} 窗
        </p>
      </div>

      {mode === '3d' ? (
        <div className="shelf-stage">
          <Suspense fallback={<Loading />}>
            <Room3D plan={plan} designs={designs} selectedId={selected} onSelect={(id) => (setSelected(id), setSpots([]))} />
          </Suspense>
        </div>
      ) : (
      <div className="shelf-stage">
        <svg
          ref={svgRef}
          className="shelf-svg room-svg"
          viewBox={`${-PAD} ${-PAD} ${plan.w + PAD * 2} ${plan.d + PAD * 2}`}
          preserveAspectRatio="xMidYMid meet"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget || (e.target as Element).classList.contains('rp-floor')) {
              setSelected(null)
              setSpots([])
            }
          }}
          style={{ fontSize }}
        >
          {/* 地面 + 墙 */}
          <rect x={0} y={0} width={plan.w} height={plan.d} className="rp-floor" />
          <rect x={-4} y={-4} width={plan.w + 8} height={plan.d + 8} className="rp-wall" />

          {/* 门窗 */}
          {plan.openings.map((o) => (
            <OpeningShape key={o.id} plan={plan} o={o} />
          ))}

          {/* 尺寸 */}
          <text x={plan.w / 2} y={-9} textAnchor="middle" className="rp-dim">
            {plan.w}
          </text>
          <text x={-9} y={plan.d / 2} textAnchor="middle" className="rp-dim" transform={`rotate(-90 ${-9} ${plan.d / 2})`}>
            {plan.d}
          </text>

          {/* 推荐位置 */}
          {selectedItem &&
            spots.map((sp, i) => {
              const f = footprint({ ...selectedItem, ...sp })
              return (
                <g key={i} className="rp-spot" onPointerDown={(e) => (e.stopPropagation(), applySpot(selectedItem, sp))}>
                  <rect x={f.x} y={f.y} width={f.w} height={f.h} rx={2} />
                  <text x={f.x + f.w / 2} y={f.y + f.h / 2} textAnchor="middle" dominantBaseline="middle">
                    {i + 1}
                  </text>
                </g>
              )
            })}

          {/* 家具 */}
          <AnimatePresence>
            {renderItems.map((it) => (
              <FurnitureShape
                key={it.id}
                it={it}
                plan={plan}
                selected={selected === it.id}
                onPointerDown={(e) => startMove(e, it)}
              />
            ))}
          </AnimatePresence>

          {/* 拖动中的家具 */}
          {shown && (
            <FurnitureShape it={shown} plan={{ ...plan, items: [...plan.items.filter((i) => i.id !== shown.id), shown] }} ghost bad={isBlockingItem(dragged!.issues)} />
          )}
        </svg>
      </div>
      )}

      {drag && !dragged && (
        <Overlay>
          <div
            className={`drag-ghost ${overTray && !drag.fresh ? 'removing' : ''}`}
            style={{
              left: drag.clientX - drag.gx * pxPerCm,
              top: drag.clientY - drag.gy * pxPerCm,
              width: footprint(drag.item).w * pxPerCm,
              height: footprint(drag.item).h * pxPerCm,
              background: 'var(--paper-2)',
            }}
          />
        </Overlay>
      )}

      <AnimatePresence mode="wait">
        <motion.p
          key={(dragged && dragged.issues[0]?.text) ?? hints[0] ?? 'empty'}
          className={`designer-hint ${dragged && dragged.issues.length ? 'bad' : ''}`}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18 }}
        >
          {(dragged && dragged.issues[0]?.text) ?? hints[0] ?? (mode === '3d' ? '转一转看看；要摆家具切回平面' : '从下面把家具拖进房间')}
        </motion.p>
      </AnimatePresence>

      {selectedItem && (
        <div className="selected-bar fold">
          <span className="selected-name">
            {selectedItem.name}
            <small>
              {selectedItem.w}×{selectedItem.d}×{selectedItem.h}
              {selectedItem.clear > 0 && ` · 前方留 ${selectedItem.clear}`}
            </small>
          </span>
          <button className="text-btn" onClick={() => rotate(selectedItem)}>
            转向
          </button>
          {selectedItem.clear > 0 && (
            <button
              className="text-btn"
              onClick={() => {
                const s = suggestSpots(plan, selectedItem)
                setSpots(s)
                haptic(8)
                if (!s.length) haptic(30)
              }}
            >
              帮我找位置
            </button>
          )}
          <button
            className="text-btn danger"
            onClick={() => {
              setPlan({ ...plan, items: plan.items.filter((i) => i.id !== selectedItem.id) })
              setSelected(null)
              setSpots([])
            }}
          >
            移除
          </button>
        </div>
      )}
      {selectedItem && spots.length > 0 && mode === 'flat' && <p className="meta center">点虚线框 1–{spots.length} 就放过去（背靠墙、不挡门窗、前面留够）</p>}
      {selectedItem && spots.length > 0 && mode === '3d' && <p className="meta center">找到 {spots.length} 个位置，切回平面点虚线框放过去</p>}
      {selectedItem && selectedItem.clear > 0 && spots.length === 0 && <p className="meta center">点「帮我找位置」，按门窗和前方空间找合适的墙</p>}

      {mode === 'flat' && (
      <div ref={trayRef} className={`tray ${drag && !drag.fresh ? 'drop-zone' : ''} ${overTray && drag && !drag.fresh ? 'hot' : ''}`}>
        {drag && !drag.fresh ? (
          <p className="tray-drop">拖到这里移除</p>
        ) : (
          <div className="tray-scroll">
            {tray.map((t, i) => {
              const placed = !!t.locationId && placedLocations.has(t.locationId)
              return (
                <div
                  key={`${t.name}-${i}`}
                  className={`tray-item ${placed ? 'placed' : ''} ${t.locationId ? 'mine' : ''}`}
                  onPointerDown={(e) => !placed && startFromTray(e, t)}
                >
                  <span className="tray-box" style={{ aspectRatio: `${t.w} / ${t.d}` }} />
                  <span className="tray-name">{t.name}</span>
                  <span className="tray-size">{placed ? '已摆放' : `${t.w}×${t.d}`}</span>
                </div>
              )
            })}
            <button className="tray-item tray-add" onClick={() => setCustomOpen(true)}>
              <Icon name="plus" size={22} />
              <span className="tray-name">自定义</span>
            </button>
          </div>
        )}
      </div>
      )}

      <p className="meta center">
        托盘里带「我的」的是这个房间的货架 / 柜子，尺寸来自它们的设计。
        <Link to={`/locations/${room.id}`} viewTransition className="text-btn">
          去房间
        </Link>
      </p>

      <Sheet open={specOpen} title="房间尺寸" onClose={() => setSpecOpen(false)}>
        <RoomSpecForm
          initial={plan}
          onSubmit={(p) => {
            setPlan(p)
            setSpecOpen(false)
            haptic(12)
          }}
        />
      </Sheet>

      <Sheet open={customOpen} title="自定义家具" onClose={() => setCustomOpen(false)}>
        <CustomItemForm
          onSubmit={(entry) => {
            const item: PlanItem = { ...entry, id: uid('f-'), x: 0, y: 0, rot: 0 }
            const pos = snapItem(plan, item, plan.w / 2 - entry.w / 2, plan.d / 2 - entry.d / 2)
            setPlan({ ...plan, items: [...plan.items, { ...item, ...pos }] })
            setSelected(item.id)
            setCustomOpen(false)
          }}
        />
      </Sheet>
    </div>
  )
}

function OpeningShape({ plan, o }: { plan: RoomPlan; o: Opening }) {
  const span = openingSpan(plan, o)
  const horizontal = o.wall === 'top' || o.wall === 'bottom'
  // 墙上开口：用地面色盖住墙线
  const gapRect = horizontal ? { x: span.x, y: o.wall === 'top' ? -5 : plan.d - 1, w: span.w, h: 6 } : { x: o.wall === 'left' ? -5 : plan.w - 1, y: span.y, w: 6, h: span.h }
  if (o.kind === 'open') {
    return <rect x={gapRect.x} y={gapRect.y} width={gapRect.w} height={gapRect.h} className="rp-gap floor" />
  }
  if (o.kind === 'window') {
    return (
      <g className="rp-window">
        <rect x={gapRect.x} y={gapRect.y} width={gapRect.w} height={gapRect.h} className="rp-gap" />
        {horizontal ? (
          <>
            <line x1={span.x} x2={span.x + span.w} y1={gapRect.y + 1.5} y2={gapRect.y + 1.5} />
            <line x1={span.x} x2={span.x + span.w} y1={gapRect.y + 4.5} y2={gapRect.y + 4.5} />
          </>
        ) : (
          <>
            <line y1={span.y} y2={span.y + span.h} x1={gapRect.x + 1.5} x2={gapRect.x + 1.5} />
            <line y1={span.y} y2={span.y + span.h} x1={gapRect.x + 4.5} x2={gapRect.x + 4.5} />
          </>
        )}
      </g>
    )
  }
  // 门：开口 + 门扇 + 开合弧线
  const s = doorSwing(plan, o)
  const r = o.width
  let hinge: [number, number], leaf: [number, number], arcEnd: [number, number], sweep: number
  switch (o.wall) {
    case 'bottom':
      hinge = [s.x, plan.d]
      leaf = [s.x, plan.d - r]
      arcEnd = [s.x + r, plan.d]
      sweep = 1
      break
    case 'top':
      hinge = [s.x, 0]
      leaf = [s.x, r]
      arcEnd = [s.x + r, 0]
      sweep = 0
      break
    case 'left':
      hinge = [0, s.y]
      leaf = [r, s.y]
      arcEnd = [0, s.y + r]
      sweep = 1
      break
    case 'right':
      hinge = [plan.w, s.y]
      leaf = [plan.w - r, s.y]
      arcEnd = [plan.w, s.y + r]
      sweep = 0
      break
  }
  return (
    <g className="rp-door">
      <rect x={gapRect.x} y={gapRect.y} width={gapRect.w} height={gapRect.h} className="rp-gap" />
      <rect x={s.x} y={s.y} width={s.w} height={s.h} className="rp-swing-zone" />
      <line x1={hinge[0]} y1={hinge[1]} x2={leaf[0]} y2={leaf[1]} className="rp-leaf" />
      <path d={`M ${leaf[0]} ${leaf[1]} A ${r} ${r} 0 0 ${sweep} ${arcEnd[0]} ${arcEnd[1]}`} className="rp-arc" />
    </g>
  )
}

function FurnitureShape({
  it,
  plan,
  selected,
  ghost,
  bad,
  onPointerDown,
}: {
  it: PlanItem
  plan: RoomPlan
  selected?: boolean
  ghost?: boolean
  bad?: boolean
  onPointerDown?: (e: ReactPointerEvent<SVGGElement>) => void
}) {
  const f = footprint(it)
  const issues = itemIssues(plan, it)
  const edge = frontEdge(it)
  const zone = it.clear > 0 ? frontZone(it) : null
  const frontBad = issues.some((i) => i.kind === 'front')
  const turned = it.rot === 90 || it.rot === 270
  return (
    <motion.g
      className={`rp-item ${it.locationId ? 'mine' : ''} ${issues.length ? 'warn' : ''} ${bad ? 'bad' : ''} ${selected ? 'selected' : ''} ${ghost ? 'ghost' : ''}`}
      initial={ghost ? false : { opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      style={{ transformOrigin: `${f.x + f.w / 2}px ${f.y + f.h / 2}px` }}
      onPointerDown={onPointerDown}
    >
      {zone && (selected || ghost || frontBad) && <rect x={zone.x} y={zone.y} width={zone.w} height={zone.h} className={`rp-zone ${frontBad ? 'bad' : ''}`} />}
      <rect x={f.x} y={f.y} width={f.w} height={f.h} rx={1.5} className="rp-body" />
      <line x1={edge.x1} y1={edge.y1} x2={edge.x2} y2={edge.y2} className="rp-front" />
      <text
        x={f.x + f.w / 2}
        y={f.y + f.h / 2}
        textAnchor="middle"
        dominantBaseline="middle"
        className="rp-name"
        transform={turned && f.h > f.w * 1.6 ? `rotate(-90 ${f.x + f.w / 2} ${f.y + f.h / 2})` : undefined}
      >
        {it.name}
      </text>
    </motion.g>
  )
}

function RoomSpecForm({ initial, onSubmit }: { initial: RoomPlan; onSubmit: (p: RoomPlan) => void }) {
  const [p, setP] = useState<RoomPlan>(initial)
  const ok = [p.w, p.d, p.h].every((x) => x > 0) && p.openings.every((o) => o.width > 0 && o.offset >= 0)

  const setOpening = (id: string, patch: Partial<Opening>) => setP((cur) => ({ ...cur, openings: cur.openings.map((o) => (o.id === id ? { ...o, ...patch } : o)) }))
  const wallLen = (w: Wall) => (w === 'top' || w === 'bottom' ? p.w : p.d)

  return (
    <form
      noValidate
      className="fields spec-form"
      onSubmit={(e) => {
        e.preventDefault()
        if (ok) onSubmit(p)
      }}
    >
      <fieldset>
        <legend>
          房间内尺寸 <small>墙到墙</small>
        </legend>
        <div className="spec-row">
          <NumField label="宽（左右）" value={p.w} onChange={(w) => setP({ ...p, w })} />
          <NumField label="深（前后）" value={p.d} onChange={(d) => setP({ ...p, d })} />
          <NumField label="层高" value={p.h} onChange={(h) => setP({ ...p, h })} />
        </div>
      </fieldset>

      <fieldset>
        <legend>
          门和窗 <small>距离从墙的左端 / 上端量起</small>
        </legend>
        {p.openings.map((o) => (
          <div key={o.id} className="opening-row">
            <div className="opening-head">
              <span className="opening-kind">{o.kind === 'door' ? '门' : o.kind === 'window' ? '窗' : '口'}</span>
              <Segmented<Wall>
                options={(Object.keys(WALL_LABEL) as Wall[]).map((w) => ({ value: w, label: `${WALL_LABEL[w]}墙` }))}
                value={o.wall}
                onChange={(wall) => setOpening(o.id, { wall, offset: Math.min(o.offset, Math.max(0, wallLen(wall) - o.width)) })}
              />
              <button type="button" className="seg-del" aria-label="删掉" onClick={() => setP({ ...p, openings: p.openings.filter((x) => x.id !== o.id) })}>
                ×
              </button>
            </div>
            <div className="spec-row">
              <NumField label="距离" value={o.offset} onChange={(offset) => setOpening(o.id, { offset })} />
              <NumField label="宽" value={o.width} onChange={(width) => setOpening(o.id, { width })} />
            </div>
          </div>
        ))}
        <div className="seg-foot">
          <button type="button" className="text-btn" onClick={() => setP({ ...p, openings: [...p.openings, { id: uid('o-'), kind: 'door', wall: 'bottom', offset: 20, width: 90 }] })}>
            + 加门
          </button>
          <button type="button" className="text-btn" onClick={() => setP({ ...p, openings: [...p.openings, { id: uid('o-'), kind: 'window', wall: 'top', offset: 60, width: 120 }] })}>
            + 加窗
          </button>
          <button type="button" className="text-btn" onClick={() => setP({ ...p, openings: [...p.openings, { id: uid('o-'), kind: 'open', wall: 'left', offset: 20, width: 120 }] })}>
            + 加口
          </button>
        </div>
      </fieldset>

      <div className="form-actions">
        <button type="submit" className="btn-ink press" disabled={!ok}>
          画出来
        </button>
      </div>
    </form>
  )
}

function CustomItemForm({ onSubmit }: { onSubmit: (e: TrayEntry) => void }) {
  const [name, setName] = useState('')
  const [w, setW] = useState(100)
  const [d, setD] = useState(50)
  const [h, setH] = useState(80)
  const [storage, setStorage] = useState(false)
  const ok = [w, d, h].every((x) => x > 0)
  return (
    <form
      noValidate
      className="fields"
      onSubmit={(e) => {
        e.preventDefault()
        if (ok) onSubmit({ name: name.trim() || '家具', w, d, h, clear: storage ? 60 : 0 })
      }}
    >
      <input className="big-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="叫它什么？比如：五斗柜" />
      <div className="spec-row">
        <NumField label="宽" value={w} onChange={setW} />
        <NumField label="深" value={d} onChange={setD} />
        <NumField label="高" value={h} onChange={setH} />
      </div>
      <Segmented
        options={[
          { value: 'no', label: '普通家具' },
          { value: 'yes', label: '收纳家具（前面要留空）' },
        ]}
        value={storage ? 'yes' : 'no'}
        onChange={(v) => setStorage(v === 'yes')}
      />
      <div className="form-actions">
        <button type="submit" className="btn-ink press" disabled={!ok}>
          放进房间
        </button>
      </div>
    </form>
  )
}

function NumField({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const [text, setText] = useState(String(value))
  useEffect(() => {
    if (Number(text) !== value) setText(Number.isFinite(value) ? String(value) : '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  return (
    <label className="spec-num">
      <input
        type="number"
        inputMode="decimal"
        min={0}
        step="any"
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          onChange(e.target.value.trim() === '' ? NaN : Number(e.target.value))
        }}
      />
      <span>{label}</span>
    </label>
  )
}
