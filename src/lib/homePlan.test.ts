import { describe, expect, it } from 'vitest'
import { matchRooms, MY_HOME, roomContains, roomPlanFromTemplate, roomRect, roomsOverlap, WALL } from './homePlan'

describe('我家户型', () => {
  it('房间互不重叠（嵌套的除外），都在户型范围内，门窗都在墙的长度内', () => {
    for (const a of MY_HOME.rooms) {
      expect(a.x + a.w).toBeLessThanOrEqual(MY_HOME.w)
      expect(a.y + a.d).toBeLessThanOrEqual(MY_HOME.d)
      for (const o of a.openings) {
        const len = o.wall === 'top' || o.wall === 'bottom' ? a.w : a.d
        expect(o.offset + o.width).toBeLessThanOrEqual(len + 0.01)
      }
      for (const b of MY_HOME.rooms) {
        if (a === b) continue
        const nested = a.inside === b.id || b.inside === a.id
        expect(roomsOverlap(a, b), `${a.name} / ${b.name}`).toBe(nested)
      }
    }
  })

  it('嵌套的房间整个在外面那间里', () => {
    for (const r of MY_HOME.rooms) {
      if (!r.inside) continue
      const outer = MY_HOME.rooms.find((x) => x.id === r.inside)!
      expect(roomContains(outer, r)).toBe(true)
    }
    expect(MY_HOME.rooms.find((r) => r.id === 'bath-master')!.inside).toBe('bed-master')
  })

  it('相邻房间之间留的是一道墙的厚度', () => {
    const kitchen = MY_HOME.rooms.find((r) => r.id === 'kitchen')!
    const garden = MY_HOME.rooms.find((r) => r.id === 'garden')!
    expect(garden.x - (kitchen.x + kitchen.w)).toBe(WALL)
    const mid = MY_HOME.rooms.find((r) => r.id === 'bed-mid')!
    const master = MY_HOME.rooms.find((r) => r.id === 'bed-master')!
    expect(master.x - (mid.x + mid.w)).toBe(WALL)
  })

  it('次卧门和主卧门在走道尽头拐角处成直角', () => {
    const hall = MY_HOME.rooms.find((r) => r.id === 'hall2')!
    const mid = MY_HOME.rooms.find((r) => r.id === 'bed-mid')!
    const master = MY_HOME.rooms.find((r) => r.id === 'bed-master')!
    const midDoor = mid.openings.find((o) => o.kind === 'door')!
    const masterDoor = master.openings.find((o) => o.kind === 'door')!
    expect(midDoor.wall).toBe('top')
    expect(masterDoor.wall).toBe('left')
    // 次卧门贴着走道右端，主卧门贴着走道顶端
    expect(mid.x + midDoor.offset + midDoor.width).toBeGreaterThan(hall.x + hall.w - 20)
    expect(master.y + masterDoor.offset).toBe(hall.y)
  })

  it('已有房间按名字归位，同名优先于别名，一间只归一次，缺的留空', () => {
    const rooms = [
      { id: 'r-dining', name: '餐厅' },
      { id: 'r-living', name: '客厅' },
      { id: 'r-bed', name: '卧室' },
      { id: 'r-kitchen', name: '厨房' },
      { id: 'r-study', name: '书房' },
    ]
    const m = matchRooms(MY_HOME, rooms)
    expect(m.get('living')).toBe('r-living')
    expect(m.get('kitchen')).toBe('r-kitchen')
    expect(m.get('bed-master')).toBe('r-bed')
    expect(m.get('storage')).toBe('r-study')
    expect(m.get('bed-mid')).toBeUndefined()
    expect(m.get('entry')).toBeUndefined()
    const used = [...m.values()].filter(Boolean)
    expect(new Set(used).size).toBe(used.length)
  })

  it('模板房间能生成房间布局；房间页改过尺寸后全家图跟着用新尺寸', () => {
    const tr = MY_HOME.rooms.find((r) => r.id === 'bed-mid')!
    let n = 0
    const plan = roomPlanFromTemplate(tr, 270, () => `o-${n++}`)
    expect(plan).toMatchObject({ w: 215, d: 271, h: 270 })
    expect(plan.openings.map((o) => o.id)).toEqual(['o-0', 'o-1'])
    expect(roomRect(tr, { ...plan, w: 230 })).toMatchObject({ x: tr.x, y: tr.y, w: 230, d: 271 })
  })
})
