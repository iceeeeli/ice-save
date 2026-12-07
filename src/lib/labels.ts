import type { Frequency, ItemSize, LocationType, Visibility, Zone } from '../types'

export const CATEGORIES = [
  '工具',
  '文具',
  '数码配件',
  '证件文件',
  '药品医护',
  '厨房用品',
  '衣物配饰',
  '日用消耗品',
  '纪念收藏',
  '其它',
]

export const FREQUENCY_LABEL: Record<Frequency, string> = {
  daily: '每天',
  weekly: '每周',
  monthly: '每月',
  rare: '很少',
}

export const SIZE_LABEL: Record<ItemSize, string> = {
  S: '小件',
  M: '中件',
  L: '大件',
}

export const TYPE_LABEL: Record<LocationType, string> = {
  room: '房间',
  furniture: '家具',
  slot: '层/格',
  box: '收纳盒',
}

export const VISIBILITY_LABEL: Record<Visibility, string> = {
  hidden: '隐藏收纳',
  open: '开放收纳',
  display: '展示收纳',
}

/** 七五一法则上限 */
export const VISIBILITY_LIMIT: Record<Visibility, number> = {
  hidden: 0.7,
  open: 0.5,
  display: 0.1,
}

export const ZONE_LABEL: Record<Zone, string> = {
  golden: '黄金区',
  upper: '高处',
  lower: '低处',
  deep: '深处',
}

/** 新建子位置时默认的下一级类型 */
export const CHILD_TYPE: Record<LocationType, LocationType> = {
  room: 'furniture',
  furniture: 'slot',
  slot: 'box',
  box: 'box',
}

export function options<T extends string>(record: Record<T, string>) {
  return (Object.keys(record) as T[]).map((value) => ({ value, label: record[value] }))
}
