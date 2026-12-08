import { normalizeDesign, type ShelfDesign } from './shelf'

/**
 * 房间布局（俯视图）。坐标 cm，原点在房间内墙左上角，x 向右，y 向下。
 * 家具 rot 顺时针：0 = 正面朝下（背靠上墙），90 = 朝左（背靠右墙），180 = 朝上，270 = 朝右。
 */

export type Wall = 'top' | 'right' | 'bottom' | 'left'
export type Rot = 0 | 90 | 180 | 270

export interface Opening {
  id: string
  /** 门 / 窗 / 口（没有墙的开口，比如客餐厅之间） */
  kind: 'door' | 'window' | 'open'
  wall: Wall
  /** 距这面墙起点（上/下墙从左量，左/右墙从上量） */
  offset: number
  width: number
}

export interface PlanItem {
  id: string
  name: string
  /** 正面宽 */
  w: number
  /** 进深 */
  d: number
  /** 高 */
  h: number
  /** 占地矩形左上角 */
  x: number
  y: number
  rot: Rot
  /** 关联的家具位置（货架 / 柜子） */
  locationId?: string
  /** 正面前方需要留出的距离（开门、拉抽屉、人站着取东西）；0 = 不检查 */
  clear: number
}

export interface RoomPlan {
  w: number
  d: number
  /** 层高 */
  h: number
  openings: Opening[]
  items: PlanItem[]
}

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export const WALL_LABEL: Record<Wall, string> = { top: '上', right: '右', bottom: '下', left: '左' }

/** 窗台大致高度：比这高的家具放在窗前会挡光 */
const SILL = 90
/** 过道最少要留的宽度 */
const AISLE = 60

const round = (x: number) => Math.round(x * 10) / 10

export function defaultPlan(): RoomPlan {
  return {
    w: 360,
    d: 300,
    h: 260,
    openings: [
      { id: 'o-door', kind: 'door', wall: 'bottom', offset: 30, width: 90 },
      { id: 'o-win', kind: 'window', wall: 'top', offset: 110, width: 150 },
    ],
    items: [],
  }
}

/** 常见家具占位（宽 × 深 × 高） */
export const COMMON_ITEMS: Omit<PlanItem, 'id' | 'x' | 'y' | 'rot'>[] = [
  { name: '双人床', w: 150, d: 200, h: 45, clear: 0 },
  { name: '单人床', w: 120, d: 200, h: 45, clear: 0 },
  { name: '沙发', w: 200, d: 90, h: 85, clear: 0 },
  { name: '书桌', w: 120, d: 60, h: 75, clear: 70 },
  { name: '餐桌', w: 140, d: 80, h: 75, clear: 0 },
  { name: '衣柜', w: 100, d: 58, h: 200, clear: 60 },
  { name: '货架', w: 80, d: 35, h: 180, clear: 60 },
]

/** 从货架 / 柜子设计换算成平面图上的家具：前方要留多少取决于门和抽屉 */
export function itemFromDesign(name: string, raw: ShelfDesign | undefined, locationId?: string): Omit<PlanItem, 'id' | 'x' | 'y' | 'rot'> {
  if (!raw) return { name, w: 80, d: 40, h: 180, clear: 60, locationId }
  const d = normalizeDesign(raw)
  let clear = 60
  if (d.doors === 'hinged') clear = Math.max(clear, ...d.columns.map((c) => c.w + d.board))
  if (d.columns.some((c) => c.segments.some((s) => s.kind === 'drawer'))) clear = Math.max(clear, Math.round(d.innerD * 0.8 + 30))
  return { name, w: d.outer.w, d: d.outer.d, h: d.outer.h, clear: Math.round(clear), locationId }
}

// ---------------------------------------------------------------- 几何

export function footprint(it: Pick<PlanItem, 'x' | 'y' | 'w' | 'd' | 'rot'>): Rect {
  const turned = it.rot === 90 || it.rot === 270
  return { x: it.x, y: it.y, w: turned ? it.d : it.w, h: turned ? it.w : it.d }
}

const DIR: Record<Rot, [number, number]> = { 0: [0, 1], 90: [-1, 0], 180: [0, -1], 270: [1, 0] }

/** 正面那条边（画粗线用） */
export function frontEdge(it: PlanItem) {
  const f = footprint(it)
  const [dx, dy] = DIR[it.rot]
  if (dy === 1) return { x1: f.x, y1: f.y + f.h, x2: f.x + f.w, y2: f.y + f.h }
  if (dy === -1) return { x1: f.x, y1: f.y, x2: f.x + f.w, y2: f.y }
  if (dx === 1) return { x1: f.x + f.w, y1: f.y, x2: f.x + f.w, y2: f.y + f.h }
  return { x1: f.x, y1: f.y, x2: f.x, y2: f.y + f.h }
}

/** 正面前方需要留空的区域 */
export function frontZone(it: PlanItem, depth = it.clear): Rect {
  const f = footprint(it)
  switch (it.rot) {
    case 0:
      return { x: f.x, y: f.y + f.h, w: f.w, h: depth }
    case 180:
      return { x: f.x, y: f.y - depth, w: f.w, h: depth }
    case 270:
      return { x: f.x + f.w, y: f.y, w: depth, h: f.h }
    case 90:
      return { x: f.x - depth, y: f.y, w: depth, h: f.h }
  }
}

export const intersects = (a: Rect, b: Rect, eps = 0.5) =>
  a.x < b.x + b.w - eps && a.x + a.w > b.x + eps && a.y < b.y + b.h - eps && a.y + a.h > b.y + eps

/** 两个不相交矩形之间的空隙（重叠返回 0；在对角方向返回较大的那个轴向距离） */
export function gap(a: Rect, b: Rect) {
  const gx = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w), 0)
  const gy = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h), 0)
  return Math.max(gx, gy)
}

/** 门窗在墙上的那一段（画图 / 判断贴墙用） */
export function openingSpan(plan: RoomPlan, o: Opening): Rect {
  const T = 1
  switch (o.wall) {
    case 'top':
      return { x: o.offset, y: -T, w: o.width, h: T }
    case 'bottom':
      return { x: o.offset, y: plan.d, w: o.width, h: T }
    case 'left':
      return { x: -T, y: o.offset, w: T, h: o.width }
    case 'right':
      return { x: plan.w, y: o.offset, w: T, h: o.width }
  }
}

/** 门向屋内开合扫过的区域（按门宽的正方形近似） */
export function doorSwing(plan: RoomPlan, o: Opening): Rect {
  const s = o.width
  switch (o.wall) {
    case 'top':
      return { x: o.offset, y: 0, w: s, h: s }
    case 'bottom':
      return { x: o.offset, y: plan.d - s, w: s, h: s }
    case 'left':
      return { x: 0, y: o.offset, w: s, h: s }
    case 'right':
      return { x: plan.w - s, y: o.offset, w: s, h: s }
  }
}

/** 窗前的一条区域：高过窗台的家具放在这里会挡光 */
function windowZone(plan: RoomPlan, o: Opening): Rect {
  const z = 15
  switch (o.wall) {
    case 'top':
      return { x: o.offset, y: 0, w: o.width, h: z }
    case 'bottom':
      return { x: o.offset, y: plan.d - z, w: o.width, h: z }
    case 'left':
      return { x: 0, y: o.offset, w: z, h: o.width }
    case 'right':
      return { x: plan.w - z, y: o.offset, w: z, h: o.width }
  }
}

/** 正面前方实际有多少空间（直到墙或别的家具） */
export function frontSpace(plan: RoomPlan, it: PlanItem) {
  const f = footprint(it)
  const others = plan.items.filter((o) => o.id !== it.id).map(footprint)
  const overlapX = (o: Rect) => o.x < f.x + f.w - 0.5 && o.x + o.w > f.x + 0.5
  const overlapY = (o: Rect) => o.y < f.y + f.h - 0.5 && o.y + o.h > f.y + 0.5
  switch (it.rot) {
    case 0:
      return Math.min(plan.d, ...others.filter((o) => overlapX(o) && o.y >= f.y + f.h - 0.5).map((o) => o.y)) - (f.y + f.h)
    case 180:
      return f.y - Math.max(0, ...others.filter((o) => overlapX(o) && o.y + o.h <= f.y + 0.5).map((o) => o.y + o.h))
    case 270:
      return Math.min(plan.w, ...others.filter((o) => overlapY(o) && o.x >= f.x + f.w - 0.5).map((o) => o.x)) - (f.x + f.w)
    case 90:
      return f.x - Math.max(0, ...others.filter((o) => overlapY(o) && o.x + o.w <= f.x + 0.5).map((o) => o.x + o.w))
  }
}

// ---------------------------------------------------------------- 检查

export type ItemIssueKind = 'out' | 'overlap' | 'door' | 'window' | 'tall' | 'front'

export interface ItemIssue {
  kind: ItemIssueKind
  text: string
}

export function itemIssues(plan: RoomPlan, it: PlanItem): ItemIssue[] {
  const f = footprint(it)
  const issues: ItemIssue[] = []
  if (f.x < -0.5 || f.y < -0.5 || f.x + f.w > plan.w + 0.5 || f.y + f.h > plan.d + 0.5) issues.push({ kind: 'out', text: '超出房间了' })

  const hit = plan.items.find((o) => o.id !== it.id && intersects(f, footprint(o)))
  if (hit) issues.push({ kind: 'overlap', text: `和「${hit.name}」重叠了` })

  if (plan.openings.some((o) => o.kind === 'door' && intersects(f, doorSwing(plan, o)))) issues.push({ kind: 'door', text: '挡住门的开合了' })

  if (it.h > SILL && plan.openings.some((o) => o.kind === 'window' && intersects(f, windowZone(plan, o)))) {
    issues.push({ kind: 'window', text: `高 ${it.h} cm，会挡住窗户` })
  }

  if (it.h > plan.h - 5) issues.push({ kind: 'tall', text: `高 ${it.h} cm，层高只有 ${plan.h} cm` })

  if (it.clear > 0) {
    const space = round(frontSpace(plan, it))
    if (space < it.clear - 0.5) issues.push({ kind: 'front', text: `正面前方只有 ${Math.max(0, space)} cm，开门 / 取东西要留 ${it.clear} cm` })
  }
  return issues
}

/** 摆放 / 推荐时不可接受的问题 */
export const isBlockingItem = (issues: ItemIssue[]) => issues.some((i) => i.kind === 'out' || i.kind === 'overlap')

/** 整体提示：最多两条 */
export function planHints(plan: RoomPlan): string[] {
  const hints: string[] = []
  for (const it of plan.items) {
    const [first] = itemIssues(plan, it)
    if (first) {
      hints.push(`「${it.name}」${first.text}`)
      if (hints.length >= 2) return hints
    }
  }
  // 过道：家具之间留得太窄
  for (let i = 0; i < plan.items.length; i++) {
    for (let j = i + 1; j < plan.items.length; j++) {
      const a = plan.items[i]
      const b = plan.items[j]
      const g = round(gap(footprint(a), footprint(b)))
      if (g > 1 && g < AISLE) {
        hints.push(`「${a.name}」和「${b.name}」之间只剩 ${g} cm，过道至少留 ${AISLE} cm`)
        return hints.slice(0, 2)
      }
    }
  }
  if (!hints.length && plan.items.length) hints.push('都放得下，过道也够宽')
  return hints.slice(0, 2)
}

// ---------------------------------------------------------------- 摆放

/** 吸附：贴墙（8 cm 内）、贴别的家具边（5 cm 内），并限制在房间内 */
export function snapItem(plan: RoomPlan, it: PlanItem, x: number, y: number) {
  const f = footprint({ ...it, x, y })
  const others = plan.items.filter((o) => o.id !== it.id).map(footprint)
  const xs = [0, plan.w - f.w, ...others.flatMap((o) => [o.x + o.w, o.x - f.w, o.x, o.x + o.w - f.w])]
  const ys = [0, plan.d - f.h, ...others.flatMap((o) => [o.y + o.h, o.y - f.h, o.y, o.y + o.h - f.h])]
  const pick = (v: number, cands: number[], wallSnap: number) => {
    let best = v
    let dist = Infinity
    cands.forEach((c, i) => {
      const limit = i < 2 ? wallSnap : 5
      const dd = Math.abs(c - v)
      if (dd < limit && dd < dist) {
        best = c
        dist = dd
      }
    })
    return Math.round(best)
  }
  return {
    x: Math.min(Math.max(0, pick(x, xs, 8)), Math.max(0, plan.w - f.w)),
    y: Math.min(Math.max(0, pick(y, ys, 8)), Math.max(0, plan.d - f.h)),
  }
}

/** 背靠这面墙时的朝向 */
const BACK_TO: Record<Wall, Rot> = { top: 0, right: 90, bottom: 180, left: 270 }

export interface Spot {
  x: number
  y: number
  rot: Rot
  wall: Wall
  score: number
}

/**
 * 帮货架 / 柜子找位置：沿每面墙背靠墙、每 5 cm 试一个位置，
 * 去掉有问题的（挡门窗、前方不够、重叠…），按「靠墙角、离门远」打分，取前 3 个互不重叠的。
 */
export function suggestSpots(plan: RoomPlan, it: PlanItem, limit = 3): Spot[] {
  const STEP = 5
  const doors = plan.openings.filter((o) => o.kind === 'door').map((o) => doorSwing(plan, o))
  const spots: Spot[] = []
  for (const wall of ['top', 'right', 'bottom', 'left'] as Wall[]) {
    const rot = BACK_TO[wall]
    const probe = { ...it, rot, x: 0, y: 0 }
    const f = footprint(probe)
    const along = wall === 'top' || wall === 'bottom' ? plan.w - f.w : plan.d - f.h
    for (let s = 0; s <= along + 0.01; s += STEP) {
      const pos =
        wall === 'top'
          ? { x: s, y: 0 }
          : wall === 'bottom'
            ? { x: s, y: plan.d - f.h }
            : wall === 'left'
              ? { x: 0, y: s }
              : { x: plan.w - f.w, y: s }
      const cand: PlanItem = { ...it, rot, ...pos }
      if (itemIssues(plan, cand).length) continue
      const r = footprint(cand)
      const corner = Math.min(s, along - s)
      const fromDoor = doors.length ? Math.min(...doors.map((d) => gap(r, d))) : 200
      const score = 100 - corner * 0.3 + Math.min(fromDoor, 200) * 0.2
      spots.push({ ...pos, rot, wall, score })
    }
  }
  spots.sort((a, b) => b.score - a.score)
  const chosen: Spot[] = []
  for (const sp of spots) {
    const r = footprint({ ...it, ...sp })
    if (chosen.every((c) => !intersects(r, footprint({ ...it, ...c })))) chosen.push(sp)
    if (chosen.length >= limit) break
  }
  return chosen
}
