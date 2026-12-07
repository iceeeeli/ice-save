/** 位置层级：房间 → 家具 → 层/格 → 收纳盒 */
export type LocationType = 'room' | 'furniture' | 'slot' | 'box'

/** 七五一法则：隐藏收纳 70% / 开放收纳 50% / 展示收纳 10% */
export type Visibility = 'hidden' | 'open' | 'display'

/** 取用难度分区：黄金区（腰到眼）/ 高处 / 低处 / 深处 */
export type Zone = 'golden' | 'upper' | 'lower' | 'deep'

export type ItemSize = 'S' | 'M' | 'L'

export type Frequency = 'daily' | 'weekly' | 'monthly' | 'rare'

import type { RoomPlan } from './lib/roomPlan'
import type { ShelfDesign } from './lib/shelf'

export interface StorageLocation {
  id: string
  parentId: string | null
  name: string
  type: LocationType
  /** 规格，如「无印 PP 盒 15×22×8 cm」 */
  spec?: string
  visibility?: Visibility
  zone?: Zone
  /** 大约能放几件物品，用于计算占用率 */
  capacity?: number
  /** 能放下的最大尺寸 */
  maxSize?: ItemSize
  /** 内部尺寸（cm），用于规划收纳箱 */
  inner?: { w: number; h: number; d: number }
  /** 货架设计（家具用）：外尺寸、层高、摆放的收纳箱 */
  shelf?: ShelfDesign
  /** 房间布局（房间用）：尺寸、门窗、家具摆放 */
  plan?: RoomPlan
  note?: string
  createdAt: number
}

export interface Item {
  id: string
  name: string
  category: string
  size: ItemSize
  frequency: Frequency
  quantity: number
  locationId: string | null
  /** 压缩后的图片 dataURL；接入后端后改为图片 URL */
  photo?: string
  /** 无照片时显示的图标 key（见 lib/itemIcons），没有则按名称/分类自动选 */
  icon?: string
  tags: string[]
  note?: string
  createdAt: number
  updatedAt: number
}

export type LogType = 'create' | 'move' | 'edit'

export interface ItemLog {
  id: string
  itemId: string
  itemName: string
  type: LogType
  fromLocationId?: string | null
  toLocationId?: string | null
  note?: string
  at: number
}

/** AI 识别结果 */
export interface Recognition {
  name: string
  category: string
  size: ItemSize
  frequency: Frequency
  tags: string[]
  confidence: number
  icon?: string
}

/** 位置推荐 */
export interface Suggestion {
  locationId: string
  /** 0–100 */
  score: number
  reasons: string[]
}
