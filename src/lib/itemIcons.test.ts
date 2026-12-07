import { describe, expect, it } from 'vitest'
import { createSeed, RECOGNITION_POOL } from '../api/mock/seed'
import { ITEM_ICONS, resolveItemIcon } from './itemIcons'

describe('resolveItemIcon', () => {
  it('优先用指定的 icon key', () => {
    expect(resolveItemIcon({ icon: 'umbrella', name: '随便什么' })).toBe(ITEM_ICONS.umbrella)
  })

  it('没有 key 时按名称关键词，具体的词优先（铅笔 ≠ 笔）', () => {
    expect(resolveItemIcon({ name: '自动铅笔' })).toBe(ITEM_ICONS.pencil)
    expect(resolveItemIcon({ name: '中性笔' })).toBe(ITEM_ICONS.pen)
    expect(resolveItemIcon({ name: '美工刀' })).toBe(ITEM_ICONS.knife)
    expect(resolveItemIcon({ name: '充电宝' })).toBe(ITEM_ICONS['battery-charging'])
  })

  it('名称匹配不到时按分类，再不行用方块', () => {
    expect(resolveItemIcon({ name: '某个零件', category: '工具' })).toBe(ITEM_ICONS.toolbox)
    expect(resolveItemIcon({ name: '某个东西', category: '未知分类' })).toBe(ITEM_ICONS.cube)
  })

  it('示例数据和识别池里的 icon key 都存在', () => {
    const keys = [...createSeed(0).items.map((i) => i.icon), ...RECOGNITION_POOL.map((r) => r.icon)]
    for (const k of keys) expect(k && ITEM_ICONS[k], `缺少图标 ${k}`).toBeTruthy()
  })
})
