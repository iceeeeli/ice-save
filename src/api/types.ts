import type { HomePlan } from '../lib/homePlan'
import type { Item, ItemLog, Recognition, StorageLocation, Suggestion } from '../types'

export type NewItem = Omit<Item, 'id' | 'createdAt' | 'updatedAt'>
export type ItemPatch = Partial<Omit<Item, 'id' | 'createdAt' | 'updatedAt' | 'locationId'>>
export type NewLocation = Omit<StorageLocation, 'id' | 'createdAt'>
export type LocationPatch = Partial<Omit<StorageLocation, 'id' | 'createdAt' | 'parentId'>>

/**
 * 页面只依赖这个接口。
 * 现在由 mock 实现（数据存浏览器 localStorage）；
 * 部署到 Mac mini 后换成 HTTP 实现，页面不用改。
 */
export interface Api {
  listItems(query?: { keyword?: string; locationId?: string }): Promise<Item[]>
  getItem(id: string): Promise<Item>
  createItem(input: NewItem): Promise<Item>
  updateItem(id: string, patch: ItemPatch): Promise<Item>
  moveItem(id: string, toLocationId: string | null, note?: string): Promise<Item>
  deleteItem(id: string): Promise<void>

  listLogs(query?: { itemId?: string; limit?: number }): Promise<ItemLog[]>

  listLocations(): Promise<StorageLocation[]>
  createLocation(input: NewLocation): Promise<StorageLocation>
  updateLocation(id: string, patch: LocationPatch): Promise<StorageLocation>
  /** 有子位置或物品时会拒绝 */
  deleteLocation(id: string): Promise<void>

  /** 全家户型（没导入过为 null） */
  getHome(): Promise<HomePlan | null>
  saveHome(plan: HomePlan | null): Promise<void>

  /** 拍照识别（AI） */
  recognize(photo?: string): Promise<Recognition>
  /** 根据识别结果推荐位置 */
  suggest(rec: Recognition): Promise<Suggestion[]>

  /** 仅 mock：恢复示例数据 */
  reset(): Promise<void>
}
