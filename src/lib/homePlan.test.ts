import { describe, expect, it } from 'vitest'
import { matchRooms, MY_HOME, roomPlanFromTemplate, roomRect, roomsOverlap, WALL } from './homePlan'

describe('我家户型', () => {
  it('房间互不重叠，都在户型范围内，门窗都在墙的长度内', () => {
    for (const a of MY_HOME.rooms) {
      expect(a.x + a.w).toBeLessThanOrEqual(MY_HOME.w)
      expect(a.y + a.d).toBeLessThanOrEqual(MY_HOME.d)
      for (const o of a.openings) {
        const len = o.wall === 'top' || o.wall === 'bottom' ? a.w : a.d
        expect(o.offset + o.width).toBeLessThanOrEqual(len + 0.01)
      }
      for (const b of MY_HOME.rooms) if (a !== b) expect(roomsOverlap(a, b)).toBe(false)
    }
  })

  it('相邻房间之间留的是一道墙的厚度', () => {
    const kitchen = MY_HOME.rooms.find((r) => r.id === 'kitchen')!
    const garden = MY_HOME.rooms.find((r) => r.id === 'garden')!
    expect(garden.x - (kitchen.x + kitchen.w)).toBe(WALL)
  })

  it('已有房间按名字归位，一间只归一次，缺的留空', () => {
    const rooms = [
      { id: 'r-entry', name: '玄关' },
      { id: 'r-living', name: '客厅' },
      { id: 'r-bed', name: '卧室' },
      { id: 'r-kitchen', name: '厨房' },
      { id: 'r-study', name: '书房' },
    ]
    const m = matchRooms(MY_HOME, rooms)
    expect(m.get('entry')).toBe('r-entry')
    expect(m.get('living')).toBe('r-living')
    expect(m.get('kitchen')).toBe('r-kitchen')
    expect(m.get('bed-master')).toBe('r-bed')
    expect(m.get('bed-north')).toBe('r-study')
    expect(m.get('bed-mid')).toBeUndefined()
    expect(m.get('dining')).toBeUndefined()
    const used = [...m.values()].filter(Boolean)
    expect(new Set(used).size).toBe(used.length)
  })

  it('模板房间能生成房间布局；房间页改过尺寸后全家图跟着用新尺寸', () => {
    const tr = MY_HOME.rooms.find((r) => r.id === 'bed-master')!
    let n = 0
    const plan = roomPlanFromTemplate(tr, 270, () => `o-${n++}`)
    expect(plan).toMatchObject({ w: 264, d: 320, h: 270 })
    expect(plan.openings.map((o) => o.id)).toEqual(['o-0', 'o-1', 'o-2', 'o-3'])
    expect(roomRect(tr, { ...plan, w: 280 })).toMatchObject({ x: tr.x, y: tr.y, w: 280, d: 320 })
  })
})
