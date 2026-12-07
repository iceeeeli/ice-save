import { describe, expect, it } from 'vitest'
import {
  autoFill,
  boxIssues,
  defaultDesign,
  deriveInner,
  designHints,
  distributeLayer,
  layerRects,
  plinth,
  snapX,
  type PlacedBox,
  type ShelfDesign,
} from './shelf'

let n = 0
const id = () => `b${++n}`
const box = (layer: number, x: number, w = 26, h = 24, d = 30): PlacedBox => ({ id: id(), name: '中盒', w, h, d, color: 'white', layer, x })
const withBoxes = (boxes: PlacedBox[], patch: Partial<ShelfDesign> = {}): ShelfDesign => ({ ...defaultDesign(), ...patch, boxes })

describe('几何', () => {
  it('按外尺寸、板厚、层数推出内宽 / 内深 / 均分层高', () => {
    const r = deriveInner({ w: 80, h: 180, d: 35 }, 1.8, 5)
    expect(r.innerW).toBe(76.4)
    expect(r.innerD).toBe(34)
    expect(r.layers).toHaveLength(5)
    expect(r.layers[0]).toBe(33.5)
  })

  it('层板之外的剩余高度是底座；超了为负', () => {
    const d = defaultDesign()
    expect(plinth(d)).toBeGreaterThanOrEqual(0)
    expect(plinth({ ...d, layers: d.layers.map((h) => h + 5) })).toBeLessThan(0)
  })

  it('各层的内部区域从上往下排，相隔一块板厚', () => {
    const d = defaultDesign()
    const [a, b] = layerRects(d)
    expect(a.y).toBe(d.board)
    expect(b.y).toBeCloseTo(a.y + a.h + d.board)
    expect(a.x).toBeCloseTo((d.outer.w - d.innerW) / 2)
  })
})

describe('放置检查', () => {
  it('太高 / 顶上太紧 / 太深 / 重叠 / 越界', () => {
    const a = box(0, 0)
    const d = withBoxes([a])
    expect(boxIssues(d, { ...box(0, 40), h: 40 })).toContain('too-tall')
    expect(boxIssues(d, { ...box(0, 40), h: 33 })).toContain('tight-top')
    expect(boxIssues(d, { ...box(0, 40), d: 40 })).toContain('too-deep')
    expect(boxIssues(d, box(0, 10))).toContain('overlap')
    expect(boxIssues(d, box(0, 70))).toContain('out')
    expect(boxIssues(d, box(0, 30))).toEqual([])
  })

  it('靠近内壁或相邻箱子 2 cm 内会吸附，并限制在层内', () => {
    const a = box(0, 0)
    const d = withBoxes([a])
    expect(snapX(d, 0, 27.2, 26)).toBe(26) // 贴到 a 的右边
    expect(snapX(d, 0, 49, 26)).toBe(50.4) // 贴右壁
    expect(snapX(d, 0, 37.3, 26)).toBe(37.5) // 普通取整
    expect(snapX(d, 0, 90, 26)).toBe(50.4) // 不越界
  })

  it('落点重叠时自动挪到最近的空位；真的满了就不挪', () => {
    const a = box(0, 2.5)
    const d = withBoxes([a])
    expect(snapX(d, 0, 25, 26)).toBe(28.5) // 贴到 a 右边
    const full = withBoxes([box(0, 0), box(0, 26), box(0, 52, 24.4)])
    expect(boxIssues(full, { ...box(0, snapX(full, 0, 30, 26)), id: 'new' })).toContain('overlap')
  })
})

describe('整理与提示', () => {
  it('均匀排开：间隙相等', () => {
    // 3 × 24 = 72 cm，小于内宽 76.4 cm
    const d = withBoxes([box(1, 0, 24), box(1, 30, 24), box(1, 52.4, 24)])
    const row = distributeLayer(d, 1).filter((b) => b.layer === 1).sort((a, b) => a.x - b.x)
    const gaps = [row[0].x, row[1].x - (row[0].x + 24), row[2].x - (row[1].x + 24)]
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(0.2)
  })

  it('按推荐摆满空层，并和已摆层的个数一致', () => {
    const d = withBoxes([box(0, 0), box(0, 30)])
    const all = autoFill(d, id)
    for (let layer = 1; layer < d.layers.length; layer++) {
      expect(all.filter((b) => b.layer === layer)).toHaveLength(2)
    }
    expect(all.every((b) => boxIssues({ ...d, boxes: all }, b).filter((i) => i !== 'tight-top').length === 0)).toBe(true)
  })

  it('提示：个数不一致、空位、全部整齐', () => {
    const uneven = withBoxes([box(0, 0), box(0, 26), box(0, 52), box(1, 0)])
    expect(designHints(uneven).join()).toContain('对不齐')
    expect(designHints(withBoxes([box(2, 0)])).join()).toContain('还空着')
    const tidy = withBoxes([box(0, 0, 25), box(0, 25.5, 25), box(0, 51, 25)])
    expect(designHints(tidy)).toEqual(['很整齐，每层都刚好'])
  })
})
