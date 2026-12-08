import type { HomePlan } from '../../lib/homePlan'
import type { Item, ItemLog, Recognition, StorageLocation } from '../../types'

export interface MockDB {
  items: Item[]
  locations: StorageLocation[]
  logs: ItemLog[]
  home?: HomePlan
}

const DAY = 24 * 60 * 60 * 1000

type Loc = Omit<StorageLocation, 'createdAt'>

const LOCATIONS: Loc[] = [
  { id: 'r-entry', parentId: null, name: '玄关', type: 'room' },
  { id: 'f-shoe', parentId: 'r-entry', name: '鞋柜', type: 'furniture' },
  { id: 's-shoe-top', parentId: 'f-shoe', name: '台面托盘', type: 'slot', visibility: 'display', zone: 'golden', capacity: 10, spec: '木托盘 30×15 cm' },
  { id: 's-shoe-drawer', parentId: 'f-shoe', name: '顶部抽屉', type: 'slot', visibility: 'hidden', zone: 'golden', capacity: 8, spec: '宽 40 深 30 高 8 cm' },
  { id: 's-shoe-low', parentId: 'f-shoe', name: '下层', type: 'slot', visibility: 'hidden', zone: 'lower', capacity: 10 },

  { id: 'r-living', parentId: null, name: '客厅', type: 'room' },
  { id: 'f-tv', parentId: 'r-living', name: '电视柜', type: 'furniture' },
  { id: 's-tv-left', parentId: 'f-tv', name: '左抽屉', type: 'slot', visibility: 'hidden', zone: 'lower', capacity: 10, spec: '宽 60 深 35 高 12 cm' },
  { id: 'b-tv-cable', parentId: 's-tv-left', name: '线材收纳盒', type: 'box', visibility: 'hidden', zone: 'lower', capacity: 8, maxSize: 'S', spec: 'PP 盒 半宽 15×22×8 cm' },
  { id: 's-tv-right', parentId: 'f-tv', name: '右抽屉', type: 'slot', visibility: 'hidden', zone: 'lower', capacity: 10, spec: '宽 60 深 35 高 12 cm' },
  { id: 'f-shelf', parentId: 'r-living', name: '开放书架', type: 'furniture' },
  { id: 's-shelf-2', parentId: 'f-shelf', name: '第 2 层', type: 'slot', visibility: 'open', zone: 'golden', capacity: 6, inner: { w: 78, h: 32, d: 30 } },
  { id: 's-shelf-4', parentId: 'f-shelf', name: '第 4 层（顶）', type: 'slot', visibility: 'open', zone: 'upper', capacity: 6 },

  { id: 'r-bed', parentId: null, name: '卧室', type: 'room' },
  { id: 'f-wardrobe', parentId: 'r-bed', name: '衣柜', type: 'furniture' },
  { id: 's-wd-top', parentId: 'f-wardrobe', name: '顶柜', type: 'slot', visibility: 'hidden', zone: 'upper', capacity: 6, maxSize: 'L', spec: '换季收纳', inner: { w: 92, h: 40, d: 55 } },
  { id: 's-wd-hang', parentId: 'f-wardrobe', name: '挂衣区', type: 'slot', visibility: 'hidden', zone: 'golden', capacity: 20 },
  { id: 's-wd-drawer1', parentId: 'f-wardrobe', name: '抽屉 1', type: 'slot', visibility: 'hidden', zone: 'golden', capacity: 12 },

  { id: 'r-kitchen', parentId: null, name: '厨房', type: 'room' },
  { id: 'f-kit-upper', parentId: 'r-kitchen', name: '吊柜', type: 'furniture' },
  { id: 's-kit-upper-1', parentId: 'f-kit-upper', name: '左格', type: 'slot', visibility: 'hidden', zone: 'upper', capacity: 8 },
  { id: 'f-kit-sink', parentId: 'r-kitchen', name: '水槽下柜', type: 'furniture' },
  { id: 's-kit-sink', parentId: 'f-kit-sink', name: '整格', type: 'slot', visibility: 'hidden', zone: 'lower', capacity: 10 },
  { id: 'f-kit-drawer', parentId: 'r-kitchen', name: '操作台抽屉', type: 'furniture' },
  { id: 's-kit-drawer-1', parentId: 'f-kit-drawer', name: '第 1 格', type: 'slot', visibility: 'hidden', zone: 'golden', capacity: 8 },

  { id: 'r-study', parentId: null, name: '书房', type: 'room' },
  { id: 'f-desk', parentId: 'r-study', name: '书桌', type: 'furniture' },
  { id: 's-desk-d1', parentId: 'f-desk', name: '抽屉 1', type: 'slot', visibility: 'hidden', zone: 'golden', capacity: 10 },
  { id: 'b-desk-tray', parentId: 's-desk-d1', name: '文具分隔盒', type: 'box', visibility: 'hidden', zone: 'golden', capacity: 6, maxSize: 'S', spec: '15×20×5 cm' },
  { id: 's-desk-d2', parentId: 'f-desk', name: '抽屉 2', type: 'slot', visibility: 'hidden', zone: 'lower', capacity: 8 },
  { id: 'f-cabinet', parentId: 'r-study', name: '文件柜', type: 'furniture' },
  { id: 's-cab-1', parentId: 'f-cabinet', name: '档案层', type: 'slot', visibility: 'hidden', zone: 'deep', capacity: 10, spec: 'A4 文件盒 ×3' },
]

type SeedItem = Pick<Item, 'name' | 'icon' | 'category' | 'size' | 'frequency' | 'locationId'> &
  Partial<Pick<Item, 'quantity' | 'tags' | 'note'>> & { daysAgo: number }

const ITEMS: SeedItem[] = [
  { name: '剪刀', icon: 'scissors', category: '文具', size: 'S', frequency: 'daily', locationId: 'b-desk-tray', daysAgo: 30 },
  { name: '签字笔', icon: 'pen', category: '文具', size: 'S', frequency: 'daily', locationId: 'b-desk-tray', quantity: 3, daysAgo: 28 },
  { name: '便利贴', icon: 'note', category: '文具', size: 'S', frequency: 'weekly', locationId: 'b-desk-tray', daysAgo: 28 },
  { name: '回形针', icon: 'paperclip', category: '文具', size: 'S', frequency: 'monthly', locationId: 'b-desk-tray', daysAgo: 20 },
  { name: '铅笔', icon: 'pencil', category: '文具', size: 'S', frequency: 'rare', locationId: 'b-desk-tray', quantity: 2, daysAgo: 3 },
  { name: '备用钥匙', icon: 'key', category: '其它', size: 'S', frequency: 'rare', locationId: 's-shoe-drawer', daysAgo: 40, note: '家门 + 信箱' },
  { name: 'Type-C 充电线', icon: 'plug', category: '数码配件', size: 'S', frequency: 'weekly', locationId: 'b-tv-cable', quantity: 2, daysAgo: 25 },
  { name: 'HDMI 线', icon: 'plugs', category: '数码配件', size: 'S', frequency: 'rare', locationId: 'b-tv-cable', daysAgo: 25, tags: ['线材'] },
  { name: '护照', icon: 'id-card', category: '证件文件', size: 'S', frequency: 'rare', locationId: 's-cab-1', daysAgo: 60, tags: ['重要'] },
  { name: '说明书文件袋', icon: 'folder', category: '证件文件', size: 'M', frequency: 'rare', locationId: 's-cab-1', daysAgo: 60 },
  { name: '5 号电池', icon: 'battery', category: '日用消耗品', size: 'S', frequency: 'monthly', locationId: 's-tv-right', quantity: 8, daysAgo: 15 },
  { name: '螺丝刀套装', icon: 'screwdriver', category: '工具', size: 'M', frequency: 'monthly', locationId: 's-tv-right', daysAgo: 15 },
  { name: '卷尺', icon: 'ruler', category: '工具', size: 'S', frequency: 'monthly', locationId: 's-desk-d2', daysAgo: 12 },
  { name: '体温计', icon: 'thermometer', category: '药品医护', size: 'S', frequency: 'monthly', locationId: 's-desk-d2', daysAgo: 10 },
  { name: '家庭药箱', icon: 'first-aid', category: '药品医护', size: 'L', frequency: 'monthly', locationId: 's-shelf-4', daysAgo: 10 },
  { name: '相机', icon: 'camera', category: '数码配件', size: 'M', frequency: 'monthly', locationId: 's-shelf-2', daysAgo: 9 },
  { name: '冬季围巾', icon: 'hoodie', category: '衣物配饰', size: 'M', frequency: 'rare', locationId: 's-wd-top', daysAgo: 7, tags: ['换季'] },
  { name: '便当盒', icon: 'bowl', category: '厨房用品', size: 'M', frequency: 'daily', locationId: 's-kit-drawer-1', daysAgo: 5 },
  { name: '厨房清洁剂', icon: 'spray', category: '日用消耗品', size: 'M', frequency: 'weekly', locationId: 's-kit-sink', daysAgo: 4 },
  { name: '折叠伞', icon: 'umbrella', category: '其它', size: 'M', frequency: 'weekly', locationId: 's-shoe-low', daysAgo: 35 },
]

/** 额外的移动记录，让「收纳记录」有内容 */
const MOVES: { name: string; from: string; to: string; daysAgo: number; note?: string }[] = [
  { name: '折叠伞', from: 's-shoe-top', to: 's-shoe-low', daysAgo: 2, note: '台面只留常用小物' },
  { name: '相机', from: 's-desk-d2', to: 's-shelf-2', daysAgo: 1 },
]

export function createSeed(now = Date.now()): MockDB {
  const locations: StorageLocation[] = LOCATIONS.map((l) => ({ ...l, createdAt: now - 90 * DAY }))
  const logs: ItemLog[] = []
  const items: Item[] = ITEMS.map(({ daysAgo, ...rest }, idx) => {
    const id = `i-${idx + 1}`
    const at = now - daysAgo * DAY
    const item: Item = { quantity: 1, tags: [], ...rest, id, createdAt: at, updatedAt: at }
    // 后来被移动过的物品，最初是放在移动前的位置
    const firstLocation = MOVES.find((m) => m.name === item.name)?.from ?? item.locationId
    logs.push({ id: `log-c-${idx + 1}`, itemId: id, itemName: item.name, type: 'create', toLocationId: firstLocation, at })
    return item
  })
  MOVES.forEach((m, idx) => {
    const item = items.find((i) => i.name === m.name)
    if (!item) return
    const at = now - m.daysAgo * DAY
    item.updatedAt = at
    logs.push({ id: `log-m-${idx + 1}`, itemId: item.id, itemName: item.name, type: 'move', fromLocationId: m.from, toLocationId: m.to, note: m.note, at })
  })
  return { items, locations, logs }
}

/** mock 识别结果池 */
export const RECOGNITION_POOL: Recognition[] = [
  { name: '美工刀', icon: 'knife', category: '文具', size: 'S', frequency: 'weekly', tags: ['刀具'], confidence: 0.91 },
  { name: '充电宝', icon: 'battery-charging', category: '数码配件', size: 'S', frequency: 'weekly', tags: ['出门'], confidence: 0.88 },
  { name: '创可贴', icon: 'bandaids', category: '药品医护', size: 'S', frequency: 'monthly', tags: [], confidence: 0.93 },
  { name: '护手霜', icon: 'drop', category: '日用消耗品', size: 'S', frequency: 'daily', tags: [], confidence: 0.84 },
  { name: '扳手', icon: 'wrench', category: '工具', size: 'M', frequency: 'rare', tags: [], confidence: 0.9 },
  { name: '保温杯', icon: 'coffee', category: '厨房用品', size: 'M', frequency: 'daily', tags: ['出门'], confidence: 0.86 },
  { name: '毛线手套', icon: 'glove', category: '衣物配饰', size: 'S', frequency: 'rare', tags: ['换季'], confidence: 0.82 },
  { name: '旧明信片', icon: 'envelope', category: '纪念收藏', size: 'S', frequency: 'rare', tags: [], confidence: 0.77 },
]
