import type { Item, ItemLog, StorageLocation } from '../../types'
import { suggestLocations } from '../../lib/suggest'
import { descendantIds, pathOf } from '../../lib/tree'
import { uid } from '../../lib/util'
import type { Api, ItemPatch } from '../types'
import { createSeed, RECOGNITION_POOL, type MockDB } from './seed'

type KV = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

const KEY = 'ice-save:mock:v2'

const FIELD_LABEL: Partial<Record<keyof ItemPatch, string>> = {
  name: '名称',
  category: '分类',
  size: '尺寸',
  frequency: '使用频率',
  quantity: '数量',
  photo: '照片',
  note: '备注',
  tags: '标签',
}

function memoryStorage(): KV {
  const m = new Map<string, string>()
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
  }
}

export interface MockOptions {
  storage?: KV
  /** 模拟网络延迟（ms） */
  latency?: number
  /** 模拟 AI 识别耗时（ms） */
  recognizeLatency?: number
  random?: () => number
}

export function createMockApi(opts: MockOptions = {}): Api {
  const storage = opts.storage ?? (typeof localStorage !== 'undefined' ? localStorage : memoryStorage())
  const latency = opts.latency ?? 120
  const recognizeLatency = opts.recognizeLatency ?? 1400
  const random = opts.random ?? Math.random

  function persist(next: MockDB) {
    try {
      storage.setItem(KEY, JSON.stringify(next))
    } catch {
      throw new Error('本地存储空间不足（mock 模式照片存在浏览器里），请删除一些带照片的物品或重置示例数据')
    }
  }

  function load(): MockDB {
    const raw = storage.getItem(KEY)
    if (raw) {
      try {
        return JSON.parse(raw) as MockDB
      } catch {
        /* 数据损坏则重建 */
      }
    }
    const seed = createSeed()
    persist(seed)
    return seed
  }

  let db = load()

  function reply<T>(value: T, ms = latency): Promise<T> {
    const copy = structuredClone(value)
    return new Promise((resolve) => setTimeout(() => resolve(copy), ms))
  }

  function fail(message: string, ms = latency): Promise<never> {
    return new Promise((_, reject) => setTimeout(() => reject(new Error(message)), ms))
  }

  function commit(mutate: (draft: MockDB) => void) {
    const next = structuredClone(db)
    mutate(next)
    persist(next)
    db = next
  }

  function findItem(id: string) {
    return db.items.find((i) => i.id === id)
  }

  function log(draft: MockDB, entry: Omit<ItemLog, 'id' | 'at'>) {
    draft.logs.push({ ...entry, id: uid('log-'), at: Date.now() })
  }

  return {
    async listItems(query = {}) {
      let result = db.items
      if (query.locationId) {
        const ids = descendantIds(db.locations, query.locationId)
        result = result.filter((i) => i.locationId && ids.has(i.locationId))
      }
      const k = query.keyword?.trim().toLowerCase()
      if (k) {
        result = result.filter((i) =>
          [i.name, i.category, i.note ?? '', ...i.tags, ...pathOf(db.locations, i.locationId).map((l) => l.name)]
            .join(' ')
            .toLowerCase()
            .includes(k),
        )
      }
      return reply([...result].sort((a, b) => b.updatedAt - a.updatedAt))
    },

    async getItem(id) {
      const item = findItem(id)
      return item ? reply(item) : fail('物品不存在或已删除')
    },

    async createItem(input) {
      const now = Date.now()
      const item: Item = { ...input, id: uid('i-'), createdAt: now, updatedAt: now }
      commit((d) => {
        d.items.push(item)
        log(d, { itemId: item.id, itemName: item.name, type: 'create', toLocationId: item.locationId })
      })
      return reply(item)
    },

    async updateItem(id, patch) {
      const current = findItem(id)
      if (!current) return fail('物品不存在或已删除')
      const changed = (Object.keys(patch) as (keyof ItemPatch)[]).filter(
        (k) => JSON.stringify(patch[k]) !== JSON.stringify(current[k]),
      )
      if (!changed.length) return reply(current)
      const updated: Item = { ...current, ...patch, updatedAt: Date.now() }
      commit((d) => {
        d.items = d.items.map((i) => (i.id === id ? updated : i))
        log(d, {
          itemId: id,
          itemName: updated.name,
          type: 'edit',
          note: `修改了${changed.map((k) => FIELD_LABEL[k] ?? k).join('、')}`,
        })
      })
      return reply(updated)
    },

    async moveItem(id, toLocationId, note) {
      const current = findItem(id)
      if (!current) return fail('物品不存在或已删除')
      if (toLocationId && !db.locations.some((l) => l.id === toLocationId)) return fail('目标位置不存在')
      if (current.locationId === toLocationId) return reply(current)
      const updated: Item = { ...current, locationId: toLocationId, updatedAt: Date.now() }
      commit((d) => {
        d.items = d.items.map((i) => (i.id === id ? updated : i))
        log(d, { itemId: id, itemName: updated.name, type: 'move', fromLocationId: current.locationId, toLocationId, note })
      })
      return reply(updated)
    },

    async deleteItem(id) {
      if (!findItem(id)) return fail('物品不存在或已删除')
      commit((d) => {
        d.items = d.items.filter((i) => i.id !== id)
        d.logs = d.logs.filter((l) => l.itemId !== id)
      })
      return reply(undefined)
    },

    async listLogs(query = {}) {
      let logs = query.itemId ? db.logs.filter((l) => l.itemId === query.itemId) : db.logs
      logs = [...logs].sort((a, b) => b.at - a.at)
      return reply(query.limit ? logs.slice(0, query.limit) : logs)
    },

    async listLocations() {
      return reply(db.locations)
    },

    async createLocation(input) {
      if (input.parentId && !db.locations.some((l) => l.id === input.parentId)) return fail('上级位置不存在')
      const loc: StorageLocation = { ...input, id: uid('l-'), createdAt: Date.now() }
      commit((d) => void d.locations.push(loc))
      return reply(loc)
    },

    async updateLocation(id, patch) {
      const current = db.locations.find((l) => l.id === id)
      if (!current) return fail('位置不存在')
      const updated = { ...current, ...patch }
      commit((d) => {
        d.locations = d.locations.map((l) => (l.id === id ? updated : l))
      })
      return reply(updated)
    },

    async deleteLocation(id) {
      if (!db.locations.some((l) => l.id === id)) return fail('位置不存在')
      if (db.locations.some((l) => l.parentId === id)) return fail('请先删除或清空它下面的子位置')
      if (db.items.some((i) => i.locationId === id)) return fail('这里还放着物品，请先移走')
      commit((d) => {
        d.locations = d.locations.filter((l) => l.id !== id)
      })
      return reply(undefined)
    },

    async getHome() {
      return reply(db.home ?? null)
    },

    async saveHome(plan) {
      commit((d) => {
        d.home = plan ?? undefined
      })
      return reply(undefined)
    },

    async recognize() {
      const pick = RECOGNITION_POOL[Math.floor(random() * RECOGNITION_POOL.length)]
      return reply(pick, recognizeLatency)
    },

    async suggest(rec) {
      return reply(suggestLocations(rec, db.locations, db.items))
    },

    async reset() {
      const seed = createSeed()
      persist(seed)
      db = seed
      return reply(undefined)
    },
  }
}
