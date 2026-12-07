import { planBoxes } from './boxPlan'

/**
 * 家具设计模型（货架 + 柜子共用）。
 * 货架 = 1 列、无门、全是「格」的柜子。
 * 坐标：cm，以外框左上角为原点，y 向下。
 */

export type FurnitureKind = 'shelf' | 'cabinet'
export type DoorKind = 'none' | 'hinged' | 'sliding'
/** 格：隔板层（可放箱）/ 挂：挂衣区（有挂杆，下方可放箱）/ 屉：抽屉（不能放箱） */
export type SegmentKind = 'space' | 'hang' | 'drawer'

export interface Segment {
  kind: SegmentKind
  /** 内高 */
  h: number
}

export interface Column {
  /** 内宽 */
  w: number
  /** 从上到下 */
  segments: Segment[]
}

export type BoxColor = 'white' | 'wood' | 'rattan' | 'ink' | 'clear'

/** 一种收纳箱（模板 / 自定义） */
export interface BoxType {
  id: string
  name: string
  w: number
  h: number
  d: number
  color: BoxColor
}

/** 摆进去的一个箱子 */
export interface PlacedBox extends Omit<BoxType, 'id'> {
  id: string
  col: number
  seg: number
  /** 距离这一格内侧左壁 */
  x: number
}

export interface ShelfDesign {
  kind: FurnitureKind
  outer: { w: number; h: number; d: number }
  /** 板厚 */
  board: number
  innerD: number
  doors: DoorKind
  columns: Column[]
  boxes: PlacedBox[]
  palette: BoxType[]
}

export const BOX_COLORS: Record<BoxColor, { label: string; fill: string }> = {
  white: { label: '白', fill: '#f4f1ea' },
  wood: { label: '原木', fill: '#d6b88f' },
  rattan: { label: '藤编', fill: '#b8945f' },
  ink: { label: '墨', fill: '#4a4740' },
  clear: { label: '半透明', fill: 'rgba(214, 222, 226, 0.75)' },
}

export const SEGMENT_LABEL: Record<SegmentKind, string> = { space: '格', hang: '挂', drawer: '屉' }

export const DEFAULT_PALETTE: BoxType[] = [
  { id: 'p-s', name: '小盒', w: 18, h: 15, d: 25, color: 'white' },
  { id: 'p-m', name: '中盒', w: 26, h: 24, d: 32, color: 'white' },
  { id: 'p-l', name: '大箱', w: 34, h: 28, d: 38, color: 'white' },
  { id: 'p-flat', name: '扁抽屉', w: 26, h: 12, d: 32, color: 'wood' },
  { id: 'p-basket', name: '藤编筐', w: 30, h: 22, d: 30, color: 'rattan' },
]

const round = (x: number) => Math.round(x * 10) / 10
const floorHalf = (x: number) => Math.floor(x * 2) / 2

// ---------------------------------------------------------------- 尺寸推导

/** 外宽 → 各列内宽（平分；列与列之间、两侧各一块板） */
export function splitColumns(outerW: number, board: number, count: number) {
  const usable = outerW - board * (count + 1)
  return Array.from({ length: count }, () => Math.max(0, Math.floor((usable / count) * 10) / 10))
}

/** 一列可用的总内高（上下和每格之间各一块板） */
export const columnUsable = (outerH: number, board: number, segCount: number) => outerH - board * (segCount + 1)

/** 一列平分层高；抽屉固定较矮，其余平分 */
export function splitSegments(outerH: number, board: number, kinds: SegmentKind[], drawerH = 20): Segment[] {
  const usable = columnUsable(outerH, board, kinds.length)
  const drawers = kinds.filter((k) => k === 'drawer').length
  const others = kinds.length - drawers
  const dh = others ? drawerH : usable / Math.max(1, drawers)
  const rest = others ? (usable - drawers * dh) / others : 0
  return kinds.map((kind) => ({ kind, h: Math.max(0, floorHalf(kind === 'drawer' ? dh : rest)) }))
}

export const defaultInnerD = (outerD: number, doors: DoorKind) => round(Math.max(0, outerD - (doors === 'none' ? 1 : 3)))

export function defaultDesign(kind: FurnitureKind = 'shelf'): ShelfDesign {
  if (kind === 'cabinet') {
    const outer = { w: 100, h: 200, d: 58 }
    const board = 1.8
    const doors: DoorKind = 'hinged'
    const [lw, rw] = splitColumns(outer.w, board, 2)
    return {
      kind,
      outer,
      board,
      doors,
      innerD: defaultInnerD(outer.d, doors),
      columns: [
        { w: lw, segments: [{ kind: 'hang', h: 120 }, ...splitSegments(outer.h - 120 - board, board, ['space', 'space']).map((s) => s)] },
        { w: rw, segments: splitSegments(outer.h, board, ['space', 'space', 'space', 'drawer', 'drawer'], 28) },
      ],
      boxes: [],
      palette: DEFAULT_PALETTE,
    }
  }
  const outer = { w: 80, h: 180, d: 35 }
  const board = 1.8
  return {
    kind,
    outer,
    board,
    doors: 'none',
    innerD: defaultInnerD(outer.d, 'none'),
    columns: [{ w: splitColumns(outer.w, board, 1)[0], segments: splitSegments(outer.h, board, Array(5).fill('space')) }],
    boxes: [],
    palette: DEFAULT_PALETTE,
  }
}

/** 旧版货架数据（innerW + layers）升级到新模型 */
export function normalizeDesign(raw: unknown): ShelfDesign {
  const d = raw as Partial<ShelfDesign> & { innerW?: number; layers?: number[] }
  if (d.columns) return d as ShelfDesign
  const legacyBoxes = (d.boxes ?? []) as (Omit<PlacedBox, 'col' | 'seg'> & { layer?: number; seg?: number })[]
  return {
    kind: 'shelf',
    outer: d.outer ?? { w: 80, h: 180, d: 35 },
    board: d.board ?? 1.8,
    innerD: d.innerD ?? 34,
    doors: 'none',
    columns: [{ w: d.innerW ?? 76.4, segments: (d.layers ?? []).map((h) => ({ kind: 'space' as const, h })) }],
    boxes: legacyBoxes.map(({ layer, ...b }) => ({ ...b, col: 0, seg: layer ?? b.seg ?? 0 })),
    palette: d.palette ?? DEFAULT_PALETTE,
  }
}

// ---------------------------------------------------------------- 几何

/** 宽度方向：各列内宽 + 板加起来和外宽的差（>0 余量，<0 超了） */
export const widthRest = (d: ShelfDesign) => round(d.outer.w - d.columns.reduce((s, c) => s + c.w, 0) - d.board * (d.columns.length + 1))

/** 某一列底下剩的高度（>0 是底座，<0 说明这一列层高加起来超了） */
export const columnRest = (d: ShelfDesign, col: number) => {
  const c = d.columns[col]
  return round(d.outer.h - c.segments.reduce((s, g) => s + g.h, 0) - d.board * (c.segments.length + 1))
}

export interface SegRect {
  col: number
  seg: number
  kind: SegmentKind
  x: number
  y: number
  w: number
  h: number
}

/** 每一格内部区域的位置 */
export function segmentRects(d: ShelfDesign): SegRect[] {
  const rects: SegRect[] = []
  let x = d.board
  d.columns.forEach((c, col) => {
    let y = d.board
    c.segments.forEach((s, seg) => {
      rects.push({ col, seg, kind: s.kind, x, y, w: c.w, h: s.h })
      y += s.h + d.board
    })
    x += c.w + d.board
  })
  return rects
}

export const rectOf = (rects: SegRect[], col: number, seg: number) => rects.find((r) => r.col === col && r.seg === seg)

/** 列之间竖隔板的 x */
export function dividerXs(d: ShelfDesign) {
  const xs: number[] = []
  let x = d.board
  d.columns.forEach((c, i) => {
    x += c.w
    if (i < d.columns.length - 1) xs.push(x)
    x += d.board
  })
  return xs
}

export function segLabel(d: ShelfDesign, col: number, seg: number) {
  if (d.columns.length === 1) return `第 ${seg + 1} 层`
  return `${col + 1} 列第 ${seg + 1} ${SEGMENT_LABEL[d.columns[col]?.segments[seg]?.kind ?? 'space']}`
}

// ---------------------------------------------------------------- 放置检查

export type BoxIssue = 'too-tall' | 'tight-top' | 'too-deep' | 'overlap' | 'out' | 'drawer'

type BoxAt = Pick<PlacedBox, 'w' | 'h' | 'd' | 'col' | 'seg' | 'x'> & { id?: string }

export function boxIssues(d: ShelfDesign, box: BoxAt): BoxIssue[] {
  const column = d.columns[box.col]
  const segment = column?.segments[box.seg]
  if (!column || !segment) return ['out']
  if (segment.kind === 'drawer') return ['drawer']
  const issues: BoxIssue[] = []
  if (box.h > segment.h) issues.push('too-tall')
  else if (segment.h - box.h < 2) issues.push('tight-top')
  if (box.d > d.innerD) issues.push('too-deep')
  if (box.x < -0.01 || box.x + box.w > column.w + 0.01) issues.push('out')
  const others = d.boxes.filter((b) => b.col === box.col && b.seg === box.seg && b.id !== box.id)
  if (others.some((b) => box.x < b.x + b.w - 0.01 && box.x + box.w > b.x + 0.01)) issues.push('overlap')
  return issues
}

export const isBlocking = (issues: BoxIssue[]) => issues.some((i) => i === 'too-tall' || i === 'overlap' || i === 'out' || i === 'drawer')

export function issueText(issue: BoxIssue, d: ShelfDesign, box: Pick<PlacedBox, 'h' | 'd' | 'col' | 'seg'>) {
  const segH = d.columns[box.col]?.segments[box.seg]?.h ?? 0
  switch (issue) {
    case 'too-tall':
      return `比格子高 ${round(box.h - segH)} cm，放不进去`
    case 'tight-top':
      return `顶上只剩 ${round(segH - box.h)} cm，不好拿出来`
    case 'too-deep':
      return `比进深深 ${round(box.d - d.innerD)} cm，会凸出来`
    case 'overlap':
      return '和旁边的箱子重叠了'
    case 'out':
      return '超出这一格了'
    case 'drawer':
      return '这是抽屉，不能再放箱子'
  }
}

/**
 * 吸附：靠近内壁或相邻箱子的边（2 cm 内）就贴上去，其余按 0.5 cm 取整并限制在格内；
 * 和别的箱子重叠时挪到最近的空位（真放不下才保持原样，由检查报错）。
 */
export function snapX(d: ShelfDesign, col: number, seg: number, x: number, w: number, excludeId?: string) {
  const SNAP = 2
  const width = d.columns[col]?.w ?? 0
  const others = d.boxes.filter((b) => b.col === col && b.seg === seg && b.id !== excludeId)
  const candidates = [0, width - w, ...others.flatMap((b) => [b.x + b.w, b.x - w])]
  let best = x
  let bestDist = SNAP
  for (const c of candidates) {
    const dist = Math.abs(c - x)
    if (dist < bestDist) {
      best = c
      bestDist = dist
    }
  }
  const snapped = bestDist < SNAP ? best : Math.round(x * 2) / 2
  const clamped = round(Math.min(Math.max(0, snapped), Math.max(0, width - w)))

  const overlaps = (cx: number) => others.some((b) => cx < b.x + b.w - 0.01 && cx + w > b.x + 0.01)
  if (!overlaps(clamped)) return clamped
  const free = candidates
    .map(round)
    .filter((c) => c >= -0.01 && c + w <= width + 0.01 && !overlaps(c))
    .sort((a, b) => Math.abs(a - x) - Math.abs(b - x))
  return free.length ? Math.max(0, free[0]) : clamped
}

// ---------------------------------------------------------------- 整理

/** 把一格里的箱子均匀排开 */
export function distributeSegment(d: ShelfDesign, col: number, seg: number): PlacedBox[] {
  const width = d.columns[col]?.w ?? 0
  const row = d.boxes.filter((b) => b.col === col && b.seg === seg).sort((a, b) => a.x - b.x)
  const total = row.reduce((s, b) => s + b.w, 0)
  if (!row.length || total > width) return d.boxes
  const gap = (width - total) / (row.length + 1)
  let x = gap
  const moved = new Map<string, number>()
  for (const b of row) {
    moved.set(b.id, round(x))
    x += b.w + gap
  }
  return d.boxes.map((b) => (moved.has(b.id) ? { ...b, x: moved.get(b.id)! } : b))
}

export function distributeAll(d: ShelfDesign): PlacedBox[] {
  let boxes = d.boxes
  d.columns.forEach((c, col) => c.segments.forEach((_, seg) => (boxes = distributeSegment({ ...d, boxes }, col, seg))))
  return boxes
}

/** 给空着的「格」按推荐方案摆满，同一列里个数尽量一致（竖线对齐） */
export function autoFill(d: ShelfDesign, makeId: () => string): PlacedBox[] {
  const added: PlacedBox[] = []
  d.columns.forEach((column, col) => {
    const counts = column.segments.map((_, seg) => d.boxes.filter((b) => b.col === col && b.seg === seg).length)
    const used = counts.filter((n) => n > 0)
    const prefer = used.length ? mode(used) : undefined
    column.segments.forEach((s, seg) => {
      if (s.kind !== 'space' || counts[seg] > 0) return
      const [plan] = planBoxes({ w: column.w, h: s.h, d: d.innerD }, prefer)
      if (!plan) return
      const w = plan.width.max
      const gap = (column.w - w * plan.count) / (plan.count + 1)
      for (let i = 0; i < plan.count; i++) {
        added.push({ id: makeId(), name: '推荐', w, h: plan.height.max, d: plan.depth.max, color: 'white', col, seg, x: round(gap + i * (w + gap)) })
      }
    })
  })
  return [...d.boxes, ...added]
}

function mode(xs: number[]) {
  const freq = new Map<number, number>()
  xs.forEach((n) => freq.set(n, (freq.get(n) ?? 0) + 1))
  return [...freq.entries()].sort((a, b) => b[1] - a[1])[0][0]
}

/** 整体提示：最多两条，先说问题，再说和谐度，再说空位 */
export function designHints(d: ShelfDesign): string[] {
  const hints: string[] = []
  const wr = widthRest(d)
  if (wr < -0.05) hints.push(`各列加起来比外宽多了 ${round(-wr)} cm，改一下列宽`)
  d.columns.forEach((_, col) => {
    const r = columnRest(d, col)
    if (r < -0.05) hints.push(`${d.columns.length > 1 ? `第 ${col + 1} 列` : '各层'}加起来比外高多了 ${round(-r)} cm`)
  })

  for (const b of d.boxes) {
    const issues = boxIssues(d, b)
    if (issues.length) {
      hints.push(`${segLabel(d, b.col, b.seg)}「${b.name}」${issueText(issues[0], d, b)}`)
      break
    }
  }

  d.columns.forEach((column, col) => {
    const counts = column.segments.map((_, seg) => d.boxes.filter((b) => b.col === col && b.seg === seg).length).filter((n) => n > 0)
    if (counts.length >= 2 && new Set(counts).size > 1) {
      hints.push(`${d.columns.length > 1 ? `第 ${col + 1} 列` : ''}各层个数不一样（${counts.join(' / ')}），竖线对不齐`)
    }
  })

  if (hints.length < 2) {
    for (const r of segmentRects(d)) {
      if (hints.length >= 2) break
      if (r.kind === 'drawer') continue
      const row = d.boxes.filter((b) => b.col === r.col && b.seg === r.seg)
      if (!row.length) continue
      const free = round(r.w - row.reduce((s, b) => s + b.w, 0))
      if (free >= 15) hints.push(`${segLabel(d, r.col, r.seg)}还空着 ${free} cm`)
    }
  }

  if (!hints.length && d.boxes.length) hints.push('很整齐，每格都刚好')
  return hints.slice(0, 2)
}
