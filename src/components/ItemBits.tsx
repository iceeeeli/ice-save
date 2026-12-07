import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { childrenOf, descendantIds, fillOf, pathOf, type Fill } from '../lib/tree'
import type { Item, StorageLocation } from '../types'

/** 日本传统色的淡色版：若竹 / 生成 / 藍白 / 桜鼠 / 鶸 / 藤 */
const ROOM_TONES = ['#DCE3D6', '#ECDFCC', '#D8E0E6', '#EBD6CF', '#E3DFC8', '#DDD6E1']

export function roomTone(locations: StorageLocation[], locationId: string | null | undefined) {
  const room = pathOf(locations, locationId)[0]
  const idx = room ? childrenOf(locations, null).findIndex((r) => r.id === room.id) : 0
  return ROOM_TONES[Math.max(0, idx) % ROOM_TONES.length]
}

/** 交错入场动画的序号 */
export const stagger = (i: number) => ({ '--i': i }) as CSSProperties

export function ItemThumb({ item, size }: { item: Pick<Item, 'photo' | 'emoji' | 'name'>; size?: number }) {
  const style = size ? { width: size, height: size, fontSize: size * 0.48 } : undefined
  return (
    <div className={`thumb ${size ? '' : 'fluid'}`} style={style}>
      {item.photo ? <img src={item.photo} alt={item.name} /> : <span>{item.emoji ?? '📦'}</span>}
    </div>
  )
}

export function ItemTile({ item, locations, i = 0 }: { item: Item; locations: StorageLocation[]; i?: number }) {
  const here = pathOf(locations, item.locationId).at(-1)
  return (
    <Link to={`/items/${item.id}`} className="tile rise press" style={stagger(i)}>
      <ItemThumb item={item} />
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
  const count = items.filter((it) => it.locationId && ids.has(it.locationId)).length
  const crowded = locations.some((l) => ids.has(l.id) && fillOf(l, locations, items).over)
  return (
    <Link
      to={`/locations/${room.id}`}
      className="room rise press"
      style={{ ...stagger(i), background: roomTone(locations, room.id) }}
    >
      <span className="room-glyph" aria-hidden="true">
        {room.name.slice(0, 1)}
      </span>
      <span className="room-name">{room.name}</span>
      <span className="room-count">
        {count}
        <small> 件</small>
        {crowded && <i className="dot-shu" title="有位置超过七五一上限" />}
      </span>
    </Link>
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
          {linked ? <Link to={`/locations/${l.id}`}>{l.name}</Link> : l.name}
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

/** 圆环占用率：中间显示百分比，超过七五一上限变朱色 */
export function FillRing({ fill, size = 64 }: { fill: Fill; size?: number }) {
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
        <circle
          cx="32"
          cy="32"
          r={r}
          className="ring-value"
          strokeDasharray={`${c * pct} ${c}`}
          transform="rotate(-90 32 32)"
        />
        <circle cx={lx} cy={ly} r="2.4" className="ring-limit" />
      </svg>
      <span>{Math.round(fill.ratio * 100)}</span>
    </div>
  )
}
