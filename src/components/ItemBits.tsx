import { motion, useMotionValue, useSpring, useTransform } from 'motion/react'
import type { CSSProperties, PointerEvent } from 'react'
import { Link } from 'react-router-dom'
import { resolveItemIcon } from '../lib/itemIcons'
import { Svg } from './Svg'
import { haptic, useCountUp } from '../lib/motion'
import { childrenOf, descendantIds, fillOf, pathOf, type Fill } from '../lib/tree'
import type { Item, StorageLocation } from '../types'
import { vt } from './motion'

/** 房间色取自主题变量 --tone-0..5（日本传统色的淡色版，深色主题里是对应的暗色） */
const TONE_COUNT = 6

export function roomTone(locations: StorageLocation[], locationId: string | null | undefined) {
  const room = pathOf(locations, locationId)[0]
  const idx = room ? childrenOf(locations, null).findIndex((r) => r.id === room.id) : 0
  return `var(--tone-${Math.max(0, idx) % TONE_COUNT})`
}

/** 交错入场动画的序号 */
export const stagger = (i: number) => ({ '--i': i }) as CSSProperties

export function ItemThumb({
  item,
  size,
  transitionName,
}: {
  item: Pick<Item, 'photo' | 'icon' | 'name'> & { category?: string }
  size?: number
  transitionName?: string
}) {
  const style = {
    ...(size ? { width: size, height: size } : {}),
    ...(transitionName ? vt(transitionName) : {}),
  }
  return (
    <div className={`thumb ${size ? '' : 'fluid'}`} style={style}>
      {item.photo ? (
        <img src={item.photo} alt={item.name} />
      ) : (
        <Svg svg={resolveItemIcon(item)} className="thumb-icon" label={item.name} />
      )}
    </div>
  )
}

export function ItemTile({ item, locations, i = 0 }: { item: Item; locations: StorageLocation[]; i?: number }) {
  const here = pathOf(locations, item.locationId).at(-1)
  return (
    <Link to={`/items/${item.id}`} viewTransition className="tile rise press" style={stagger(i)} onClick={() => haptic(6)}>
      <ItemThumb item={item} transitionName={`item-${item.id}`} />
      <div className="tile-name">
        {item.name}
        {item.quantity > 1 && <small> ×{item.quantity}</small>}
      </div>
      <div className="tile-sub">{here?.name ?? '未放置'}</div>
    </Link>
  )
}

export function ItemGrid({ items, locations }: { items: Item[]; locations: StorageLocation[] }) {
  return (
    <div className="grid">
      {items.map((item, i) => (
        <ItemTile key={item.id} item={item} locations={locations} i={i} />
      ))}
    </div>
  )
}

const MotionLink = motion.create(Link)

/** 房间卡片：手指/鼠标移动时 3D 倾斜，背景大字有景深视差 */
export function RoomTile({
  room,
  locations,
  items,
  i = 0,
}: {
  room: StorageLocation
  locations: StorageLocation[]
  items: Item[]
  i?: number
}) {
  const ids = descendantIds(locations, room.id)
  const count = useCountUp(items.filter((it) => it.locationId && ids.has(it.locationId)).length, 900)
  const crowded = locations.some((l) => ids.has(l.id) && fillOf(l, locations, items).over)

  const px = useMotionValue(0)
  const py = useMotionValue(0)
  const spring = { stiffness: 220, damping: 18 }
  const rotateY = useSpring(useTransform(px, [-0.5, 0.5], [-10, 10]), spring)
  const rotateX = useSpring(useTransform(py, [-0.5, 0.5], [9, -9]), spring)
  const glyphX = useSpring(useTransform(px, [-0.5, 0.5], [-14, 14]), spring)
  const glyphY = useSpring(useTransform(py, [-0.5, 0.5], [-10, 10]), spring)

  function track(e: PointerEvent<HTMLElement>) {
    const r = e.currentTarget.getBoundingClientRect()
    px.set((e.clientX - r.left) / r.width - 0.5)
    py.set((e.clientY - r.top) / r.height - 0.5)
  }
  function reset() {
    px.set(0)
    py.set(0)
  }

  return (
    <div className="room-wrap rise" style={stagger(i)}>
      <MotionLink
        to={`/locations/${room.id}`}
        viewTransition
        className="room"
        style={{ ...vt(`loc-${room.id}`), background: roomTone(locations, room.id), rotateX, rotateY }}
        onPointerMove={track}
        onPointerLeave={reset}
        onPointerUp={reset}
        whileTap={{ scale: 0.96 }}
        onClick={() => haptic(8)}
      >
        <motion.span className="room-glyph" aria-hidden="true" style={{ x: glyphX, y: glyphY }}>
          {room.name.slice(0, 1)}
        </motion.span>
        <span className="room-name">{room.name}</span>
        <span className="room-count">
          {count}
          <small> 件</small>
          {crowded && <i className="dot-shu" title="有位置超过七五一上限" />}
        </span>
      </MotionLink>
    </div>
  )
}

export function LocationPath({
  locations,
  id,
  linked,
  last,
}: {
  locations: StorageLocation[]
  id: string | null | undefined
  linked?: boolean
  last?: number
}) {
  let path = pathOf(locations, id)
  if (!path.length) return <span className="muted">未放置</span>
  if (last !== undefined) path = path.slice(-last)
  return (
    <span className="loc-path">
      {path.map((l, idx) => (
        <span key={l.id}>
          {idx > 0 && <span className="sep"> · </span>}
          {linked ? (
            <Link to={`/locations/${l.id}`} viewTransition>
              {l.name}
            </Link>
          ) : (
            l.name
          )}
        </span>
      ))}
    </span>
  )
}

export function FillBar({ fill }: { fill: Fill }) {
  if (fill.ratio === undefined) return null
  return (
    <div className={`fillbar ${fill.over ? 'over' : ''}`}>
      <i style={{ width: `${Math.min(100, fill.ratio * 100)}%` }} />
      <b style={{ left: `${fill.limit * 100}%` }} />
    </div>
  )
}

/** 圆环占用率：数字滚动，超过七五一上限变朱色 */
export function FillRing({ fill, size = 64 }: { fill: Fill; size?: number }) {
  const pctNumber = useCountUp(Math.round((fill.ratio ?? 0) * 100), 1100)
  if (fill.ratio === undefined) return null
  const r = 26
  const c = 2 * Math.PI * r
  const pct = Math.min(1, fill.ratio)
  const limitAngle = fill.limit * 360 - 90
  const lx = 32 + r * Math.cos((limitAngle * Math.PI) / 180)
  const ly = 32 + r * Math.sin((limitAngle * Math.PI) / 180)
  return (
    <div className={`ring ${fill.over ? 'over' : ''}`} style={{ width: size, height: size }}>
      <svg viewBox="0 0 64 64" width={size} height={size}>
        <circle cx="32" cy="32" r={r} className="ring-track" />
        <circle cx="32" cy="32" r={r} className="ring-value" strokeDasharray={`${c * pct} ${c}`} transform="rotate(-90 32 32)" />
        <circle cx={lx} cy={ly} r="2.4" className="ring-limit" />
      </svg>
      <span>{pctNumber}</span>
    </div>
  )
}
