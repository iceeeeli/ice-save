import type { Item, StorageLocation } from '../types'
import { VISIBILITY_LIMIT } from './labels'

export function childrenOf(locations: StorageLocation[], parentId: string | null) {
  return locations.filter((l) => l.parentId === parentId)
}

/** 从根到 id 的路径（含自身）；id 不存在时返回空数组 */
export function pathOf(locations: StorageLocation[], id: string | null | undefined): StorageLocation[] {
  const byId = new Map(locations.map((l) => [l.id, l]))
  const path: StorageLocation[] = []
  const seen = new Set<string>()
  let cur = id ? byId.get(id) : undefined
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id)
    path.unshift(cur)
    cur = cur.parentId ? byId.get(cur.parentId) : undefined
  }
  return path
}

/** id 及其所有后代的 id */
export function descendantIds(locations: StorageLocation[], id: string): Set<string> {
  const result = new Set<string>([id])
  let frontier = [id]
  while (frontier.length) {
    const next: string[] = []
    for (const l of locations) {
      if (l.parentId && frontier.includes(l.parentId) && !result.has(l.id)) {
        result.add(l.id)
        next.push(l.id)
      }
    }
    frontier = next
  }
  return result
}

export interface Fill {
  /** 位置及其后代里的物品条目数 */
  count: number
  /** 占用率（未设置容量时为 undefined） */
  ratio?: number
  /** 七五一上限 */
  limit: number
  over: boolean
}

export function fillOf(location: StorageLocation, locations: StorageLocation[], items: Item[], extra = 0): Fill {
  const ids = descendantIds(locations, location.id)
  const count = items.filter((i) => i.locationId && ids.has(i.locationId)).length + extra
  const limit = VISIBILITY_LIMIT[location.visibility ?? 'hidden']
  if (!location.capacity) return { count, limit, over: false }
  const ratio = count / location.capacity
  return { count, ratio, limit, over: ratio > limit }
}
