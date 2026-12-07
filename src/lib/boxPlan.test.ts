import { describe, expect, it } from 'vitest'
import { boxCapacity, boxTips, planBoxes } from './boxPlan'

describe('planBoxes', () => {
  it.each([
    [40, 1],
    [60, 2],
    [80, 3],
    [90, 3],
    [120, 4],
  ])('内宽 %i cm 推荐放 %i 个', (w, n) => {
    expect(planBoxes({ w, h: 30, d: 35 })[0].count).toBe(n)
  })

  it('宽度留 1.5 cm 总空隙，高度留 3–5 cm，深度 90% 以上', () => {
    const plan = planBoxes({ w: 80, h: 30, d: 35 }).find((p) => p.count === 3)!
    expect(plan.width.max).toBe(26)
    expect(plan.height).toEqual({ min: 25, max: 27 })
    expect(plan.depth.min).toBeGreaterThanOrEqual(31)
    expect(plan.depth.max).toBeLessThan(35)
  })

  it('同一货架其它层的个数优先（竖线对齐）', () => {
    const [best] = planBoxes({ w: 80, h: 30, d: 35 }, 2)
    expect(best.count).toBe(2)
    expect(best.notes[0]).toContain('对齐')
  })

  it('太窄的方案不出现，非法尺寸返回空', () => {
    expect(planBoxes({ w: 30, h: 30, d: 30 }).map((p) => p.count)).toEqual([1, 2])
    expect(planBoxes({ w: 0, h: 30, d: 30 })).toEqual([])
  })

  it('宽层放一个大箱会被扣分并说明原因', () => {
    const one = planBoxes({ w: 90, h: 30, d: 35 }).find((p) => p.count === 1)!
    expect(one.notes.join()).toContain('翻出来')
  })
})

describe('boxTips / boxCapacity', () => {
  it('按区域给提示，层高高时建议叠放', () => {
    const tips = boxTips({ w: 80, h: 45, d: 35 }, 'golden')
    expect(tips[0]).toContain('抽屉')
    expect(tips.join()).toContain('叠两层')
  })

  it('按尺寸估算能放多大、放几件', () => {
    expect(boxCapacity(26, 25, 32)).toEqual({ maxSize: 'M', capacity: 8 })
    expect(boxCapacity(14, 10, 20).maxSize).toBe('S')
  })
})
