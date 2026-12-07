import type { Frequency, Item, ItemSize, Recognition, StorageLocation, Suggestion, Zone } from '../types'
import { FREQUENCY_LABEL, ZONE_LABEL } from './labels'
import { fillOf } from './tree'

/** 使用频率适合的分区：越常用越该放在伸手就拿的地方 */
const FREQ_ZONES: Record<Frequency, Zone[]> = {
  daily: ['golden'],
  weekly: ['golden', 'lower'],
  monthly: ['upper', 'lower'],
  rare: ['deep', 'upper'],
}

const SIZE_RANK: Record<ItemSize, number> = { S: 1, M: 2, L: 3 }

/**
 * 本地规则推荐（mock 阶段的「AI」，接入真实模型后也可作为兜底/预筛）。
 * 规则：同类聚集 + 频率匹配分区 + 尺寸放得下 + 遵守七五一不超量。
 */
export function suggestLocations(
  rec: Pick<Recognition, 'category' | 'size' | 'frequency'>,
  locations: StorageLocation[],
  items: Item[],
  limit = 3,
): Suggestion[] {
  const parentIds = new Set(locations.map((l) => l.parentId).filter(Boolean))
  const candidates = locations.filter((l) => l.type !== 'room' && !parentIds.has(l.id))

  const scored: Suggestion[] = []
  for (const loc of candidates) {
    if (loc.maxSize && SIZE_RANK[rec.size] > SIZE_RANK[loc.maxSize]) continue

    let score = 20
    const reasons: string[] = []

    const sameCategory = items.filter((i) => i.locationId === loc.id && i.category === rec.category).length
    if (sameCategory > 0) {
      score += 40 + Math.min(sameCategory - 1, 3) * 5
      reasons.push(`已有 ${sameCategory} 件同类「${rec.category}」，同类放一起好找`)
    }

    if (loc.zone) {
      if (FREQ_ZONES[rec.frequency].includes(loc.zone)) {
        score += 25
        reasons.push(`${FREQUENCY_LABEL[rec.frequency]}用的东西适合放${ZONE_LABEL[loc.zone]}`)
      } else if (rec.frequency === 'rare' && loc.zone === 'golden') {
        score -= 20
        reasons.push('很少用，别占黄金区')
      } else if (rec.frequency === 'daily' && (loc.zone === 'deep' || loc.zone === 'upper')) {
        score -= 20
        reasons.push(`每天要用，放${ZONE_LABEL[loc.zone]}拿取不便`)
      } else {
        score -= 5
      }
    }

    const fill = fillOf(loc, locations, items, 1)
    if (fill.ratio !== undefined && loc.capacity) {
      if (fill.ratio > fill.limit) {
        score -= 30
        reasons.push(`放入后占用 ${Math.round(fill.ratio * 100)}%，超过七五一的 ${Math.round(fill.limit * 100)}% 上限`)
      } else {
        score += Math.round(10 * (1 - fill.ratio))
        const room = Math.floor(loc.capacity * fill.limit) - fill.count
        reasons.push(room > 0 ? `放入后还剩约 ${room} 个余量` : '放入后正好到七五一上限')
      }
    }

    scored.push({ locationId: loc.id, score: Math.max(0, Math.min(100, score)), reasons })
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, limit)
}
