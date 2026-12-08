import { AnimatePresence, motion } from 'motion/react'
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api'
import { Icon } from '../components/Icon'
import { Empty, ErrorBox, Loading, Segmented, TopBar } from '../components/ui'
import { matchRooms, MY_HOME, roomPlanFromTemplate, roomRect, WALL, type HomeRoom } from '../lib/homePlan'
import { haptic } from '../lib/motion'
import { footprint, frontEdge, openingSpan, type RoomPlan } from '../lib/roomPlan'
import type { ShelfDesign } from '../lib/shelf'
import { useAsync } from '../lib/useAsync'
import { errorText, uid } from '../lib/util'

const House3D = lazy(() => import('../components/House3D'))

const PAD = 30

/** 全家视角：整套户型 + 各房间 + 各房间里摆的家具 */
export default function House() {
  const nav = useNavigate()
  const { data, error, loading, reload } = useAsync(async () => ({ home: await api.getHome(), locations: await api.listLocations() }), [])
  const [mode, setMode] = useState<'flat' | '3d'>('flat')
  const [selected, setSelected] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)
  const [importError, setImportError] = useState<string>()

  const home = data?.home ?? null
  const locations = useMemo(() => data?.locations ?? [], [data])

  const plans = useMemo(() => {
    const m: Record<string, RoomPlan | undefined> = {}
    for (const l of locations) if (l.type === 'room' && l.plan) m[l.id] = l.plan
    return m
  }, [locations])
  const designs = useMemo(() => {
    const m: Record<string, ShelfDesign | undefined> = {}
    for (const l of locations) if (l.type === 'furniture' && l.shelf) m[l.id] = l.shelf
    return m
  }, [locations])

  useEffect(() => {
    if (!home) return
    const t = setTimeout(() => import('../components/House3D').catch(() => {}), 1200)
    return () => clearTimeout(t)
  }, [home !== null]) // eslint-disable-line react-hooks/exhaustive-deps

  /** 按户型把已有房间归位、缺的建出来，并给每间写上尺寸和门窗 */
  async function importTemplate() {
    setImporting(true)
    setImportError(undefined)
    try {
      const rooms = locations.filter((l) => l.type === 'room')
      // 已经导入过：沿用上次的归位；第一次：按名字匹配
      const matched = home ? new Map(home.rooms.map((r) => [r.id, r.locationId])) : matchRooms(MY_HOME, rooms)
      const result: HomeRoom[] = []
      for (const tr of MY_HOME.rooms) {
        let locationId = matched.get(tr.id)
        const existing = locationId ? rooms.find((r) => r.id === locationId) : undefined
        const plan = roomPlanFromTemplate(tr, MY_HOME.h, () => uid('o-'))
        if (!locationId) {
          const created = await api.createLocation({ parentId: null, name: tr.name, type: 'room', plan })
          locationId = created.id
        } else {
          // 尺寸、门窗按户型来；已经摆进去的家具留着，超出新尺寸的拉回房间里
          const items = (existing?.plan?.items ?? []).map((it) => {
            const f = footprint(it)
            return { ...it, x: Math.max(0, Math.min(it.x, plan.w - f.w)), y: Math.max(0, Math.min(it.y, plan.d - f.h)) }
          })
          await api.updateLocation(locationId, { plan: { ...plan, items } })
        }
        result.push({ id: tr.id, name: existing?.name ?? tr.name, locationId, x: tr.x, y: tr.y, w: tr.w, d: tr.d, inside: tr.inside })
      }
      await api.saveHome({ name: MY_HOME.name, w: MY_HOME.w, d: MY_HOME.d, h: MY_HOME.h, rooms: result })
      haptic(20)
      await reload()
    } catch (e) {
      setImportError(errorText(e))
    } finally {
      setImporting(false)
    }
  }

  if (loading && !data) return <Loading />
  if (error) return <ErrorBox message={error} onRetry={reload} />

  if (!home) {
    const rooms = locations.filter((l) => l.type === 'room')
    const matched = matchRooms(MY_HOME, rooms)
    const kept = MY_HOME.rooms.filter((r) => matched.get(r.id)).map((r) => rooms.find((x) => x.id === matched.get(r.id))!.name)
    const fresh = MY_HOME.rooms.filter((r) => !matched.get(r.id)).map((r) => r.name)
    return (
      <div className="page designer">
        <TopBar back />
        <div className="designer-head">
          <span className="eyebrow">全家视角</span>
          <h1 className="display small">{MY_HOME.name}</h1>
          <p className="meta">
            {MY_HOME.w}×{MY_HOME.d} cm · 层高 {MY_HOME.h} · {MY_HOME.rooms.length} 间
          </p>
        </div>
        <Empty>
          按你家的户型图，把房间一间间摆进整套房子里。
          {kept.length > 0 && <small>已有的 {kept.join('、')} 会归到对应位置；</small>}
          {fresh.length > 0 && <small>再新建 {fresh.join('、')}。</small>}
          <small>各房间的尺寸、门窗按户型图比例估的，可在房间页「尺寸」里改；已摆的家具会保留。</small>
        </Empty>
        {importError && <ErrorBox message={importError} />}
        <div className="form-actions">
          <button className="btn-ink press" disabled={importing} onClick={importTemplate}>
            {importing ? '正在归位…' : '导入我家户型'}
          </button>
        </div>
      </div>
    )
  }

  const selectedRoom = home.rooms.find((r) => r.id === selected)
  const selectedPlan = selectedRoom?.locationId ? plans[selectedRoom.locationId] : undefined
  const furnitureCount = home.rooms.reduce((n, r) => n + (r.locationId ? (plans[r.locationId]?.items.length ?? 0) : 0), 0)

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
                onChange={setMode}
              />
            </span>
          </span>
        }
      />

      <div className="designer-head">
        <span className="eyebrow">全家视角</span>
        <h1 className="display small">{home.name}</h1>
        <p className="meta">
          {home.w}×{home.d} cm · 层高 {home.h} · {home.rooms.length} 间 · {furnitureCount} 件家具
        </p>
      </div>

      {mode === '3d' ? (
        <div className="shelf-stage">
          <Suspense fallback={<Loading />}>
            <House3D home={home} plans={plans} designs={designs} selectedId={selected} onSelect={setSelected} />
          </Suspense>
        </div>
      ) : (
        <div className="shelf-stage">
          <svg
            className="shelf-svg room-svg house-svg"
            viewBox={`${-PAD} ${-PAD} ${home.w + PAD * 2} ${home.d + PAD * 2}`}
            preserveAspectRatio="xMidYMid meet"
            onPointerDown={(e) => {
              if (e.target === e.currentTarget) setSelected(null)
            }}
          >
            <rect x={-WALL / 2} y={-WALL / 2} width={home.w + WALL} height={home.d + WALL} className="hp-outline" />
            {[...home.rooms.filter((r) => !r.inside), ...home.rooms.filter((r) => r.inside)].map((room) => (
              <HouseRoomShape
                key={room.id}
                room={room}
                plan={room.locationId ? plans[room.locationId] : undefined}
                selected={selected === room.id}
                onTap={() => {
                  haptic(5)
                  setSelected((s) => (s === room.id ? null : room.id))
                }}
              />
            ))}
            <text x={home.w / 2} y={-12} textAnchor="middle" className="rp-dim">
              {home.w}
            </text>
            <text x={-12} y={home.d / 2} textAnchor="middle" className="rp-dim" transform={`rotate(-90 ${-12} ${home.d / 2})`}>
              {home.d}
            </text>
          </svg>
        </div>
      )}

      <AnimatePresence mode="wait">
        <motion.p
          key={selectedRoom?.id ?? 'none'}
          className="designer-hint"
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18 }}
        >
          {selectedRoom ? `${selectedRoom.name}：${selectedPlan ? `${selectedPlan.w}×${selectedPlan.d} · ${selectedPlan.items.length} 件家具` : '还没量尺寸'}` : '点一间房，可以进去摆家具'}
        </motion.p>
      </AnimatePresence>

      {selectedRoom && (
        <div className="selected-bar fold">
          <span className="selected-name">
            {selectedRoom.name}
            <small>
              {roomRect(selectedRoom, selectedPlan).w}×{roomRect(selectedRoom, selectedPlan).d}
            </small>
          </span>
          {selectedRoom.locationId && (
            <>
              <button className="text-btn" onClick={() => nav(`/room/${selectedRoom.locationId}`, { viewTransition: true })}>
                去布局
              </button>
              <Link className="text-btn" to={`/locations/${selectedRoom.locationId}`} viewTransition>
                看物品
              </Link>
            </>
          )}
        </div>
      )}

      <p className="meta center">
        尺寸按户型图比例估算，以量房为准。
        <Link to="/locations" viewTransition className="text-btn">
          所有位置
        </Link>
        <button className="text-btn" disabled={importing} onClick={importTemplate}>
          {importing ? '重排中…' : '按户型重排'}
        </button>
      </p>
      {importError && <ErrorBox message={importError} />}
      <p className="meta center">
        <Icon name="home" size={14} /> 在房间页改尺寸、摆家具，这里会跟着变
      </p>
    </div>
  )
}

/** 一间房：墙线、门窗开口、名字、里面家具的脚印 */
function HouseRoomShape({ room, plan, selected, onTap }: { room: HomeRoom; plan?: RoomPlan; selected: boolean; onTap: () => void }) {
  const r = roomRect(room, plan)
  const local: RoomPlan = plan ?? { w: r.w, d: r.d, h: 0, openings: [], items: [] }
  const fontSize = Math.min(44, Math.max(26, Math.min(r.w, r.d) * 0.18))
  return (
    <g className={`hp-room ${selected ? 'selected' : ''}`} transform={`translate(${r.x} ${r.y})`} onPointerDown={(e) => (e.stopPropagation(), onTap())}>
      <rect x={0} y={0} width={r.w} height={r.d} className="hp-floor" />
      <rect x={-WALL / 2} y={-WALL / 2} width={r.w + WALL} height={r.d + WALL} className="hp-wall" />
      {local.openings.map((o) => {
        const span = openingSpan(local, o)
        const horizontal = o.wall === 'top' || o.wall === 'bottom'
        const gap = horizontal
          ? { x: span.x, y: o.wall === 'top' ? -WALL : r.d, w: span.w, h: WALL }
          : { x: o.wall === 'left' ? -WALL : r.w, y: span.y, w: WALL, h: span.h }
        return (
          <g key={o.id} className={`hp-open ${o.kind}`}>
            <rect x={gap.x} y={gap.y} width={gap.w} height={gap.h} />
            {o.kind === 'window' &&
              (horizontal ? (
                <line x1={span.x} x2={span.x + span.w} y1={gap.y + WALL / 2} y2={gap.y + WALL / 2} />
              ) : (
                <line y1={span.y} y2={span.y + span.h} x1={gap.x + WALL / 2} x2={gap.x + WALL / 2} />
              ))}
            {o.kind === 'door' &&
              (horizontal ? (
                <line x1={span.x} x2={span.x + span.w * 0.95} y1={o.wall === 'top' ? 0 : r.d} y2={o.wall === 'top' ? span.w * 0.9 : r.d - span.w * 0.9} />
              ) : (
                <line y1={span.y} y2={span.y + span.h * 0.95} x1={o.wall === 'left' ? 0 : r.w} x2={o.wall === 'left' ? span.h * 0.9 : r.w - span.h * 0.9} />
              ))}
          </g>
        )
      })}
      {local.items.map((it) => {
        const f = footprint(it)
        const e = frontEdge(it)
        return (
          <g key={it.id} className={`hp-item ${it.locationId ? 'mine' : ''}`}>
            <rect x={f.x} y={f.y} width={f.w} height={f.h} rx={1.5} />
            <line x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2} />
          </g>
        )
      })}
      <text x={r.w / 2} y={r.d / 2} textAnchor="middle" dominantBaseline="middle" className="hp-name" style={{ fontSize }}>
        {room.name}
      </text>
    </g>
  )
}
