import type { ItemSize, Visibility, Zone } from '../types'

/** 一层（或一个柜格）的内部尺寸，单位 cm */
export interface InnerSize {
  w: number
  h: number
  d: number
}

export interface Range {
  min: number
  max: number
}

export interface BoxPlan {
  /** 这一层放几个 */
  count: number
  /** 每个箱子的建议尺寸范围 */
  width: Range
  height: Range
  depth: Range
  score: number
  /** 推荐 / 不推荐的理由 */
  notes: string[]
}

/** 左右总共留出的空隙（太紧抽不出来，太松会歪） */
const SIDE_GAP = 1.5
/** 箱子顶上留出的空间（抬起、抽出、掀盖） */
const HEADROOM = { min: 3, max: 5 }
/** 理想的单个箱子宽度：一只手能抽出、装得下常见物品 */
const IDEAL_WIDTH = 30
const MIN_WIDTH = 12

const half = (x: number) => Math.round(x * 2) / 2

/**
 * 根据一层的内部尺寸，给出几种「放几个箱子」的方案，按推荐程度排序。
 * preferCount：同一个货架其它层已经放的个数，优先保持一致，竖线能对齐。
 */
export function planBoxes(inner: InnerSize, preferCount?: number): BoxPlan[] {
  const { w, h, d } = inner
  if (!(w > 0 && h > 0 && d > 0)) return []

  const height: Range = { min: half(Math.max(1, h - HEADROOM.max)), max: half(Math.max(1, h - HEADROOM.min)) }
  const depth: Range = { min: half(d * 0.9), max: half(Math.max(d * 0.9, d - 1)) }

  const plans: BoxPlan[] = []
  for (let count = 1; count <= 5; count++) {
    const maxWidth = (w - SIDE_GAP) / count
    if (maxWidth < MIN_WIDTH) break

    let score = 100 - Math.abs(maxWidth - IDEAL_WIDTH) * 2
    const notes: string[] = []

    if (count === 1 && w > 50) {
      score -= 30
      notes.push('一层只放一个大箱，拿底下的东西要全部翻出来')
    }
    if (count >= 5) {
      score -= 25
      notes.push('一排超过 4 个会显得碎')
    } else if (count === 4 && w < 100) {
      score -= 15
      notes.push('这个宽度放 4 个偏窄')
    }
    if (count === 3) {
      score += 6
      notes.push('3 个最平衡，视觉最安静')
    }
    if (maxWidth / d < 0.35) {
      score -= 10
      notes.push('箱子又窄又深，里面的东西不好拿')
    }
    if (preferCount && count === preferCount) {
      score += 20
      notes.unshift(`和同一个家具其它层一样放 ${count} 个，竖线能对齐`)
    }

    plans.push({
      count,
      width: { min: half(maxWidth - 1.5), max: half(maxWidth) },
      height,
      depth,
      score: Math.round(score),
      notes,
    })
  }

  return plans.sort((a, b) => b.score - a.score)
}

/** 按层的位置给一两句选箱提示 */
export function boxTips(inner: InnerSize, zone?: Zone, visibility?: Visibility): string[] {
  const tips: string[] = []
  if (zone === 'golden') tips.push('黄金区放每天用的东西，选抽屉式或开口式，一拉就拿到')
  else if (zone === 'upper') tips.push('高处选带把手、轻一点的箱子，取下来不费劲')
  else if (zone === 'lower' || zone === 'deep') tips.push('低处 / 深处适合带盖的大箱，放换季和备用品')

  if (visibility === 'open') tips.push('开放层的箱子统一一种颜色，东西只放五成')

  const stackHeight = (inner.h - HEADROOM.max) / 2
  if (inner.h > 40 && stackHeight >= 12) tips.push(`层高较高，也可以叠两层矮箱（每个高约 ${half(stackHeight)} cm），上层放常用的`)
  return tips.slice(0, 2)
}

/** 由箱子尺寸估算：最大能放多大的物品、大约能放几件 */
export function boxCapacity(width: number, height: number, depth: number): { maxSize: ItemSize; capacity: number } {
  const shortest = Math.min(width, height)
  const maxSize: ItemSize = shortest < 15 ? 'S' : shortest < 30 ? 'M' : 'L'
  const liters = (width * height * depth) / 1000
  const capacity = Math.min(20, Math.max(4, Math.round(liters / 2.5)))
  return { maxSize, capacity }
}

export const formatRange = (r: Range) => (r.min === r.max ? `${r.max}` : `${r.min}–${r.max}`)
