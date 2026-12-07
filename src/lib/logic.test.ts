import { describe, expect, it } from 'vitest'
import { createMockApi } from '../api/mock/mockApi'
import { createSeed } from '../api/mock/seed'
import { suggestLocations } from './suggest'
import { descendantIds, fillOf, pathOf } from './tree'

function memory() {
  const m = new Map<string, string>()
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  }
}

const fastApi = () => createMockApi({ storage: memory(), latency: 0, recognizeLatency: 0, random: () => 0 })

describe('tree', () => {
  const { locations, items } = createSeed(0)

  it('pathOf 返回从根到目标的路径', () => {
    expect(pathOf(locations, 'b-desk-tray').map((l) => l.name)).toEqual(['书房', '书桌', '抽屉 1', '文具分隔盒'])
    expect(pathOf(locations, null)).toEqual([])
  })

  it('descendantIds 包含自身和所有后代', () => {
    const ids = descendantIds(locations, 'f-desk')
    expect(ids).toContain('f-desk')
    expect(ids).toContain('b-desk-tray')
    expect(ids).not.toContain('f-cabinet')
  })

  it('fillOf 按七五一判断是否超量', () => {
    const tray = locations.find((l) => l.id === 'b-desk-tray')!
    const fill = fillOf(tray, locations, items)
    expect(fill.count).toBe(5)
    expect(fill.limit).toBe(0.7)
    expect(fill.over).toBe(true)
  })
})

describe('suggestLocations', () => {
  const { locations, items } = createSeed(0)

  it('优先推荐有同类物品的位置', () => {
    const s = suggestLocations({ category: '数码配件', size: 'S', frequency: 'weekly' }, locations, items)
    expect(s[0].locationId).toBe('b-tv-cable')
    expect(s[0].reasons.join()).toContain('同类')
  })

  it('同类聚集比分区匹配更重要（很少用的扳手 → 放工具的抽屉）', () => {
    const s = suggestLocations({ category: '工具', size: 'M', frequency: 'rare' }, locations, items)
    expect(s[0].locationId).toBe('s-tv-right')
  })

  it('不推荐放不下的位置', () => {
    const s = suggestLocations({ category: '数码配件', size: 'L', frequency: 'weekly' }, locations, items, 50)
    expect(s.map((x) => x.locationId)).not.toContain('b-tv-cable')
  })

  it('超过七五一上限的位置会被扣分并说明', () => {
    const s = suggestLocations({ category: '文具', size: 'S', frequency: 'daily' }, locations, items, 50)
    const tray = s.find((x) => x.locationId === 'b-desk-tray')!
    expect(tray.reasons.join()).toContain('超过七五一')
  })

  it('只推荐叶子位置，不推荐房间', () => {
    const s = suggestLocations({ category: '其它', size: 'S', frequency: 'rare' }, locations, items, 100)
    const ids = s.map((x) => x.locationId)
    expect(ids.some((id) => id.startsWith('r-'))).toBe(false)
    expect(ids).not.toContain('s-desk-d1') // 有子位置（分隔盒）
  })
})

describe('mockApi', () => {
  it('新建物品会写一条 create 记录', async () => {
    const api = fastApi()
    const item = await api.createItem({
      name: '充电宝',
      category: '数码配件',
      size: 'S',
      frequency: 'weekly',
      quantity: 1,
      locationId: 'b-tv-cable',
      tags: [],
    })
    const logs = await api.listLogs({ itemId: item.id })
    expect(logs).toHaveLength(1)
    expect(logs[0]).toMatchObject({ type: 'create', toLocationId: 'b-tv-cable' })
  })

  it('移动物品会记录来源和去向，原地移动不记录', async () => {
    const api = fastApi()
    await api.moveItem('i-1', 's-desk-d2', '换个地方')
    await api.moveItem('i-1', 's-desk-d2')
    const logs = await api.listLogs({ itemId: 'i-1' })
    expect(logs.filter((l) => l.type === 'move')).toHaveLength(1)
    expect(logs[0]).toMatchObject({ type: 'move', fromLocationId: 'b-desk-tray', toLocationId: 's-desk-d2' })
  })

  it('编辑只记录真正变化的字段', async () => {
    const api = fastApi()
    await api.updateItem('i-1', { name: '剪刀', quantity: 2 })
    const [log] = await api.listLogs({ itemId: 'i-1' })
    expect(log.note).toBe('修改了数量')
  })

  it('搜索能匹配位置名', async () => {
    const api = fastApi()
    const res = await api.listItems({ keyword: '玄关' })
    expect(res.map((i) => i.name).sort()).toEqual(['备用钥匙', '折叠伞'].sort())
  })

  it('按位置筛选包含子位置里的物品', async () => {
    const api = fastApi()
    const res = await api.listItems({ locationId: 'f-desk' })
    expect(res).toHaveLength(7) // 分隔盒 5 + 抽屉 2 的 2（相机已移走）
  })

  it('有物品或子位置的位置不能删除', async () => {
    const api = fastApi()
    await expect(api.deleteLocation('b-desk-tray')).rejects.toThrow('物品')
    await expect(api.deleteLocation('f-desk')).rejects.toThrow('子位置')
    const loc = await api.createLocation({ parentId: 'f-desk', name: '临时格', type: 'slot' })
    await expect(api.deleteLocation(loc.id)).resolves.toBeUndefined()
  })

  it('返回的是副本，外部修改不影响数据', async () => {
    const api = fastApi()
    const item = await api.getItem('i-1')
    item.name = '被改了'
    expect((await api.getItem('i-1')).name).toBe('剪刀')
  })

  it('数据持久化到 storage，重新创建后仍在', async () => {
    const storage = memory()
    const a = createMockApi({ storage, latency: 0 })
    await a.deleteItem('i-1')
    const b = createMockApi({ storage, latency: 0 })
    await expect(b.getItem('i-1')).rejects.toThrow()
  })
})
