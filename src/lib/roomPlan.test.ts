import { describe, expect, it } from 'vitest'
import { defaultDesign } from './shelf'
import {
  defaultPlan,
  doorSwing,
  footprint,
  frontSpace,
  itemFromDesign,
  itemIssues,
  planHints,
  snapItem,
  suggestSpots,
  type PlanItem,
  type RoomPlan,
} from './roomPlan'

const shelfItem = (patch: Partial<PlanItem> = {}): PlanItem => ({ id: 's', name: '货架', w: 80, d: 35, h: 180, x: 0, y: 0, rot: 0, clear: 60, ...patch })
const room = (items: PlanItem[] = [], patch: Partial<RoomPlan> = {}): RoomPlan => ({ ...defaultPlan(), ...patch, items })

describe('几何', () => {
  it('旋转 90° 时占地宽深互换', () => {
    expect(footprint(shelfItem())).toMatchObject({ w: 80, h: 35 })
    expect(footprint(shelfItem({ rot: 90 }))).toMatchObject({ w: 35, h: 80 })
  })

  it('门的开合区域贴着门所在的墙', () => {
    const p = defaultPlan()
    const door = p.openings.find((o) => o.kind === 'door')!
    expect(doorSwing(p, door)).toEqual({ x: 30, y: 300 - 90, w: 90, h: 90 })
  })

  it('正面前方空间：算到墙或前面的家具为止', () => {
    const a = shelfItem({ x: 0, y: 0 })
    expect(frontSpace(room([a]), a)).toBe(300 - 35)
    const b = shelfItem({ id: 'b', x: 20, y: 80 })
    expect(frontSpace(room([a, b]), a)).toBe(80 - 35)
  })
})

describe('检查', () => {
  it('挡门 / 挡窗 / 超出 / 重叠 / 前方不够 / 太高', () => {
    const kinds = (it: PlanItem, others: PlanItem[] = []) => itemIssues(room([it, ...others]), it).map((i) => i.kind)
    expect(kinds(shelfItem({ x: 40, y: 300 - 35, rot: 180 }))).toContain('door')
    expect(kinds(shelfItem({ x: 130, y: 0 }))).toContain('window')
    expect(kinds(shelfItem({ x: 130, y: 0, h: 80 }))).not.toContain('window')
    expect(kinds(shelfItem({ x: 320, y: 100 }))).toContain('out')
    expect(kinds(shelfItem({ x: 0, y: 0 }), [shelfItem({ id: 'b', x: 40, y: 10 })])).toContain('overlap')
    expect(kinds(shelfItem({ x: 0, y: 0 }), [shelfItem({ id: 'b', x: 0, y: 70, rot: 180 })])).toContain('front')
    expect(kinds(shelfItem({ x: 0, y: 0, h: 258 }))).toContain('tall')
    expect(kinds(shelfItem({ x: 0, y: 0 }))).toEqual([])
  })

  it('过道太窄会提示', () => {
    const a = shelfItem({ x: 0, y: 0 })
    const b = shelfItem({ id: 'b', name: '书桌', x: 0, y: 35 + 40, clear: 0 })
    expect(planHints(room([a, b])).join()).toContain('过道')
  })
})

describe('摆放', () => {
  it('靠近墙 8 cm 内贴墙，并限制在房间内', () => {
    const it0 = shelfItem()
    expect(snapItem(room([it0]), it0, 6, 50)).toEqual({ x: 0, y: 50 })
    expect(snapItem(room([it0]), it0, 999, 999)).toEqual({ x: 360 - 80, y: 300 - 35 })
  })

  it('帮货架找位置：背靠墙、不挡门窗、前方够、互不重叠', () => {
    const it0 = shelfItem({ x: 100, y: 100 })
    const p = room([it0])
    const spots = suggestSpots(p, it0)
    expect(spots.length).toBeGreaterThan(0)
    for (const sp of spots) {
      const cand = { ...it0, ...sp }
      expect(itemIssues(p, cand)).toEqual([])
      const f = footprint(cand)
      const touchesWall = f.x === 0 || f.y === 0 || Math.abs(f.x + f.w - p.w) < 0.01 || Math.abs(f.y + f.h - p.d) < 0.01
      expect(touchesWall).toBe(true)
    }
  })

  it('从柜子设计换算：对开门要留出门宽，有抽屉要留出拉出的距离', () => {
    const cab = itemFromDesign('衣柜', defaultDesign('cabinet'), 'l-1')
    expect(cab).toMatchObject({ w: 100, d: 58, h: 200, locationId: 'l-1' })
    expect(cab.clear).toBeGreaterThanOrEqual(60)
    expect(itemFromDesign('货架', defaultDesign('shelf')).clear).toBe(60)
  })
})
