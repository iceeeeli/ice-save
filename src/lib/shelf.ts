import { planBoxes } from './boxPlan'

/** 一种收纳箱（模板 / 自定义），单位 cm */
export interface BoxType {
  id: string
  name: string
  w: number
  h: number
  d: number
  color: BoxColor
}

export type BoxColor = 'white' | 'wood' | 'rattan' | 'ink' | 'clear'

/** 摆到货架上的一个箱子 */
export interface PlacedBox extends Omit<BoxType, 'id'> {
  id: string
  /** 第几层（0 = 最上层） */
  layer: number
  /** 距离这一层内侧左壁的距离 */
  x: number
}

export interface ShelfDesign {
  outer: { w: number; h: number; d: number }
  /** 板厚 */
  board: number
  innerW: number
  innerD: number
  /** 从上到下每层的内高 */
  layers: number[]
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

export const DEFAULT_PALETTE: BoxType[] = [
  { id: 'p-s', name: '小盒', w: 18, h: 15, d: 25, color: 'white' },
  { id: 'p-m', name: '中盒', w: 26, h: 24, d: 32, color: 'white' },
  { id: 'p-l', name: '大箱', w: 34, h: 28, d: 38, color: 'white' },
  { id: 'p-flat', name: '扁抽屉', w: 26, h: 12, d: 32, color: 'wood' },
  { id: 'p-basket', name: '藤编筐', w: 30, h: 22, d: 30, color: 'rattan' },
]

const round = (x: number) => Math.round(x * 10) / 10
const half = (x: number) => Math.round(x * 2) / 2

/** 按外尺寸和层数，算出内宽 / 内深 / 均分的层高 */
export function deriveInner(outer: ShelfDesign['outer'], board: number, layerCount: number) {
  const innerW = round(Math.max(0, outer.w - board * 2))
  const innerD = round(Math.max(0, outer.d - 1))
  const usable = outer.h - board * (layerCount + 1)
  const each = layerCount > 0 ? Math.floor((usable / layerCount) * 2) / 2 : 0
  return { innerW, innerD, layers: Array.from({ length: layerCount }, () => Math.max(0, each)) }
}

export function defaultDesign(): ShelfDesign {
  const outer = { w: 80, h: 180, d: 35 }
  const board = 1.8
  return { outer, board, ...deriveInner(outer, board, 5), boxes: [], palette: DEFAULT_PALETTE }
}

/** 层板以外剩下的高度（>0 是底座，<0 说明层高加起来超了） */
export function plinth(design: ShelfDesign) {
  return round(design.outer.h - design.layers.reduce((a, b) => a + b, 0) - design.board * (design.layers.length + 1))
}

/** 每层内部区域在外框坐标里的位置（y 从顶部往下） */
export function layerRects(design: ShelfDesign) {
  const side = (design.outer.w - design.innerW) / 2
  let y = design.board
  return design.layers.map((h) => {
    const rect = { x: side, y, w: design.innerW, h }
    y += h + design.board
    return rect
  })
}

export type BoxIssue = 'too-tall' | 'tight-top' | 'too-deep' | 'overlap' | 'out'

/** 检查一个箱子放在这里有什么问题 */
export function boxIssues(design: ShelfDesign, box: Pick<PlacedBox, 'w' | 'h' | 'd' | 'layer' | 'x'> & { id?: string }): BoxIssue[] {
  const issues: BoxIssue[] = []
  const layerH = design.layers[box.layer]
  if (layerH === undefined) return ['out']
  if (box.h > layerH) issues.push('too-tall')
  else if (layerH - box.h < 2) issues.push('tight-top')
  if (box.d > design.innerD) issues.push('too-deep')
  if (box.x < -0.01 || box.x + box.w > design.innerW + 0.01) issues.push('out')
  const others = design.boxes.filter((b) => b.layer === box.layer && b.id !== box.id)
  if (others.some((b) => box.x < b.x + b.w - 0.01 && box.x + box.w > b.x + 0.01)) issues.push('overlap')
  return issues
}

export const isBlocking = (issues: BoxIssue[]) => issues.some((i) => i === 'too-tall' || i === 'overlap' || i === 'out')

export function issueText(issue: BoxIssue, design: ShelfDesign, box: Pick<PlacedBox, 'h' | 'd' | 'layer'>) {
  const layerH = design.layers[box.layer] ?? 0
  switch (issue) {
    case 'too-tall':
      return `比层高高 ${round(box.h - layerH)} cm，放不进去`
    case 'tight-top':
      return `顶上只剩 ${round(layerH - box.h)} cm，不好拿出来`
    case 'too-deep':
      return `比进深深 ${round(box.d - design.innerD)} cm，会凸出来`
    case 'overlap':
      return '和旁边的箱子重叠了'
    case 'out':
      return '超出这一层了'
  }
}

/**
 * 吸附：靠近左右内壁或相邻箱子的边（2 cm 内）就贴上去，其余按 0.5 cm 取整，并限制在层内。
 */
export function snapX(design: ShelfDesign, layer: number, x: number, w: number, excludeId?: string) {
  const SNAP = 2
  const others = design.boxes.filter((b) => b.layer === layer && b.id !== excludeId)
  const candidates = [0, design.innerW - w, ...others.flatMap((b) => [b.x + b.w, b.x - w])]
  let best = x
  let bestDist = SNAP
  for (const c of candidates) {
    const dist = Math.abs(c - x)
    if (dist < bestDist) {
      best = c
      bestDist = dist
    }
  }
  const snapped = bestDist < SNAP ? best : half(x)
  const clamped = round(Math.min(Math.max(0, snapped), Math.max(0, design.innerW - w)))

  // 手指不可能精确到厘米：落点和别的箱子重叠时，挪到最近的空位（真的放不下才保持原样，由检查报错）
  const overlaps = (cx: number) => others.some((b) => cx < b.x + b.w - 0.01 && cx + w > b.x + 0.01)
  if (!overlaps(clamped)) return clamped
  const free = candidates
    .map(round)
    .filter((c) => c >= -0.01 && c + w <= design.innerW + 0.01 && !overlaps(c))
    .sort((a, b) => Math.abs(a - x) - Math.abs(b - x))
  return free.length ? Math.max(0, free[0]) : clamped
}

/** 把一层里的箱子均匀排开（间隙相等） */
export function distributeLayer(design: ShelfDesign, layer: number): PlacedBox[] {
  const row = design.boxes.filter((b) => b.layer === layer).sort((a, b) => a.x - b.x)
  const total = row.reduce((s, b) => s + b.w, 0)
  if (!row.length || total > design.innerW) return design.boxes
  const gap = (design.innerW - total) / (row.length + 1)
  let x = gap
  const moved = new Map<string, number>()
  for (const b of row) {
    moved.set(b.id, round(x))
    x += b.w + gap
  }
  return design.boxes.map((b) => (moved.has(b.id) ? { ...b, x: moved.get(b.id)! } : b))
}

/** 给空着的层按推荐方案摆满（和其它已摆的层个数保持一致） */
export function autoFill(design: ShelfDesign, makeId: () => string): PlacedBox[] {
  const counts = design.layers.map((_, i) => design.boxes.filter((b) => b.layer === i).length)
  const common = counts.filter((n) => n > 0)
  const prefer = common.length ? mode(common) : undefined
  const added: PlacedBox[] = []
  design.layers.forEach((h, layer) => {
    if (counts[layer] > 0) return
    const [plan] = planBoxes({ w: design.innerW, h, d: design.innerD }, prefer)
    if (!plan) return
    const w = plan.width.max
    const bh = plan.height.max
    const gap = (design.innerW - w * plan.count) / (plan.count + 1)
    for (let i = 0; i < plan.count; i++) {
      added.push({ id: makeId(), name: '推荐', w, h: bh, d: plan.depth.max, color: 'white', layer, x: round(gap + i * (w + gap)) })
    }
  })
  return [...design.boxes, ...added]
}

function mode(xs: number[]) {
  const freq = new Map<number, number>()
  xs.forEach((n) => freq.set(n, (freq.get(n) ?? 0) + 1))
  return [...freq.entries()].sort((a, b) => b[1] - a[1])[0][0]
}

/** 整体提示：最多两条，先说问题，再说和谐度，再说空位 */
export function designHints(design: ShelfDesign): string[] {
  const hints: string[] = []
  const p = plinth(design)
  if (p < -0.05) hints.push(`各层加起来比外高多了 ${round(-p)} cm，改一下层高`)

  for (const b of design.boxes) {
    const issues = boxIssues(design, b)
    if (issues.length) {
      hints.push(`第 ${b.layer + 1} 层「${b.name}」${issueText(issues[0], design, b)}`)
      break
    }
  }

  const counts = design.layers.map((_, i) => design.boxes.filter((b) => b.layer === i).length).filter((n) => n > 0)
  if (counts.length >= 2 && new Set(counts).size > 1) hints.push(`各层个数不一样（${counts.join(' / ')}），竖线对不齐`)

  if (hints.length < 2) {
    design.layers.forEach((_, i) => {
      if (hints.length >= 2) return
      const row = design.boxes.filter((b) => b.layer === i)
      if (!row.length) return
      const free = round(design.innerW - row.reduce((s, b) => s + b.w, 0))
      if (free >= 15) hints.push(`第 ${i + 1} 层还空着 ${free} cm`)
    })
  }

  if (!hints.length && design.boxes.length) hints.push('很整齐，每层都刚好')
  return hints.slice(0, 2)
}
