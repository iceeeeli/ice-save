import { describe, expect, it } from 'vitest'
import {
  autoFill,
  boxIssues,
  columnRest,
  defaultDesign,
  designHints,
  distributeSegment,
  dividerXs,
  normalizeDesign,
  segmentRects,
  snapX,
  splitColumns,
  splitSegments,
  widthRest,
  type PlacedBox,
  type ShelfDesign,
} from './shelf'

let n = 0
const id = () => `b${++n}`
const box = (seg: number, x: number, w = 26, h = 24, d = 30, col = 0): PlacedBox => ({ id: id(), name: '中盒', w, h, d, color: 'white', col, seg, x })
const shelf = (boxes: PlacedBox[] = []): ShelfDesign => ({ ...defaultDesign('shelf'), boxes })

describe('尺寸推导', () => {
  it('外宽按列平分，扣掉两侧和中间的板', () => {
    expect(splitColumns(80, 1.8, 1)).toEqual([76.4])
    expect(splitColumns(100, 1.8, 2)).toEqual([47.3, 47.3])
  })

  it('一列平分层高，抽屉固定矮一些', () => {
    const segs = splitSegments(180, 1.8, ['space', 'space', 'drawer'], 20)
    expect(segs[2]).toEqual({ kind: 'drawer', h: 20 })
    expect(segs[0].h).toBe(segs[1].h)
  })

  it('货架默认 1 列 5 层无门；柜子默认 2 列、对开门、含挂衣区和抽屉，且尺寸都放得下', () => {
    const s = defaultDesign('shelf')
    expect(s.columns).toHaveLength(1)
    expect(s.doors).toBe('none')
    const c = defaultDesign('cabinet')
    expect(c.columns).toHaveLength(2)
    expect(c.doors).toBe('hinged')
    const kinds = c.columns.flatMap((col) => col.segments.map((g) => g.kind))
    expect(kinds).toContain('hang')
    expect(kinds).toContain('drawer')
    expect(widthRest(c)).toBeGreaterThanOrEqual(0)
    c.columns.forEach((_, i) => expect(columnRest(c, i)).toBeGreaterThanOrEqual(0))
  })

  it('旧版货架数据（innerW + layers）自动升级', () => {
    const d = normalizeDesign({
      outer: { w: 80, h: 180, d: 35 },
      board: 1.8,
      innerW: 76.4,
      innerD: 34,
      layers: [42.5, 42.5],
      boxes: [{ id: 'x', name: '中盒', w: 26, h: 24, d: 30, color: 'white', layer: 1, x: 0 }],
      palette: [],
    })
    expect(d.kind).toBe('shelf')
    expect(d.columns[0]).toEqual({ w: 76.4, segments: [{ kind: 'space', h: 42.5 }, { kind: 'space', h: 42.5 }] })
    expect(d.boxes[0]).toMatchObject({ col: 0, seg: 1 })
  })
})

describe('几何', () => {
  it('每格的位置：列从左往右，格从上往下，相隔一块板', () => {
    const c = defaultDesign('cabinet')
    const rects = segmentRects(c)
    const a = rects.find((r) => r.col === 0 && r.seg === 0)!
    const b = rects.find((r) => r.col === 1 && r.seg === 0)!
    expect(a.x).toBe(c.board)
    expect(b.x).toBeCloseTo(c.board * 2 + c.columns[0].w)
    expect(dividerXs(c)).toEqual([c.board + c.columns[0].w])
  })
})

describe('放置检查', () => {
  it('太高 / 顶上太紧 / 太深 / 重叠 / 越界', () => {
    const d = shelf([box(0, 0)])
    expect(boxIssues(d, { ...box(0, 40), h: 40 })).toContain('too-tall')
    expect(boxIssues(d, { ...box(0, 40), h: 33 })).toContain('tight-top')
    expect(boxIssues(d, { ...box(0, 40), d: 40 })).toContain('too-deep')
    expect(boxIssues(d, box(0, 10))).toContain('overlap')
    expect(boxIssues(d, box(0, 70))).toContain('out')
    expect(boxIssues(d, box(0, 30))).toEqual([])
  })

  it('抽屉里不能放箱子', () => {
    const c = defaultDesign('cabinet')
    const drawerSeg = c.columns[1].segments.findIndex((s) => s.kind === 'drawer')
    expect(boxIssues(c, box(drawerSeg, 0, 20, 10, 20, 1))).toEqual(['drawer'])
  })

  it('吸附内壁 / 相邻箱子，限制在格内', () => {
    const d = shelf([box(0, 0)])
    expect(snapX(d, 0, 0, 27.2, 26)).toBe(26)
    expect(snapX(d, 0, 0, 49.5, 26)).toBe(50.4)
    expect(snapX(d, 0, 0, 37.3, 26)).toBe(37.5)
    expect(snapX(d, 0, 0, 90, 26)).toBe(50.4)
  })

  it('落点重叠时自动挪到最近的空位', () => {
    const d = shelf([box(0, 2.5)])
    expect(snapX(d, 0, 0, 25, 26)).toBe(28.5)
  })
})

describe('整理与提示', () => {
  it('均匀排开：间隙相等', () => {
    const d = shelf([box(1, 0, 24), box(1, 30, 24), box(1, 52, 24)])
    const row = distributeSegment(d, 0, 1).filter((b) => b.seg === 1).sort((a, b) => a.x - b.x)
    const gaps = [row[0].x, row[1].x - (row[0].x + 24), row[2].x - (row[1].x + 24)]
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(0.2)
  })

  it('按推荐摆满空格：同列个数一致，不往抽屉里放', () => {
    const d = shelf([box(0, 0), box(0, 30)])
    const all = autoFill(d, id)
    for (let seg = 1; seg < d.columns[0].segments.length; seg++) expect(all.filter((b) => b.seg === seg)).toHaveLength(2)

    const c = defaultDesign('cabinet')
    const filled = autoFill(c, id)
    const drawerSegs = c.columns[1].segments.map((s, i) => (s.kind === 'drawer' ? i : -1)).filter((i) => i >= 0)
    expect(filled.some((b) => b.col === 1 && drawerSegs.includes(b.seg))).toBe(false)
    expect(filled.some((b) => c.columns[b.col].segments[b.seg].kind === 'hang')).toBe(false)
  })

  it('提示：个数不一致、空位、全部整齐', () => {
    expect(designHints(shelf([box(0, 0), box(0, 26), box(0, 52), box(1, 0)])).join()).toContain('对不齐')
    expect(designHints(shelf([box(2, 0)])).join()).toContain('还空着')
    expect(designHints(shelf([box(0, 0, 25), box(0, 25.5, 25), box(0, 51, 25)]))).toEqual(['很整齐，每格都刚好'])
  })
})
