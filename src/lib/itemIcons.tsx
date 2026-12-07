// 物品图标：Phosphor Light 原始 SVG（fill=currentColor，统一墨色）
import bandaids from '@phosphor-icons/core/assets/light/bandaids-light.svg?raw'
import batteryCharging from '@phosphor-icons/core/assets/light/battery-charging-light.svg?raw'
import batteryFull from '@phosphor-icons/core/assets/light/battery-full-light.svg?raw'
import bowlFood from '@phosphor-icons/core/assets/light/bowl-food-light.svg?raw'
import camera from '@phosphor-icons/core/assets/light/camera-light.svg?raw'
import coffee from '@phosphor-icons/core/assets/light/coffee-light.svg?raw'
import cookingPot from '@phosphor-icons/core/assets/light/cooking-pot-light.svg?raw'
import cpu from '@phosphor-icons/core/assets/light/cpu-light.svg?raw'
import cube from '@phosphor-icons/core/assets/light/cube-light.svg?raw'
import drop from '@phosphor-icons/core/assets/light/drop-light.svg?raw'
import envelopeSimple from '@phosphor-icons/core/assets/light/envelope-simple-light.svg?raw'
import files from '@phosphor-icons/core/assets/light/files-light.svg?raw'
import firstAidKit from '@phosphor-icons/core/assets/light/first-aid-kit-light.svg?raw'
import folderSimple from '@phosphor-icons/core/assets/light/folder-simple-light.svg?raw'
import handPalm from '@phosphor-icons/core/assets/light/hand-palm-light.svg?raw'
import hoodie from '@phosphor-icons/core/assets/light/hoodie-light.svg?raw'
import identificationCard from '@phosphor-icons/core/assets/light/identification-card-light.svg?raw'
import key from '@phosphor-icons/core/assets/light/key-light.svg?raw'
import knife from '@phosphor-icons/core/assets/light/knife-light.svg?raw'
import note from '@phosphor-icons/core/assets/light/note-light.svg?raw'
import pkg from '@phosphor-icons/core/assets/light/package-light.svg?raw'
import paperclip from '@phosphor-icons/core/assets/light/paperclip-light.svg?raw'
import penNib from '@phosphor-icons/core/assets/light/pen-nib-light.svg?raw'
import pencilSimple from '@phosphor-icons/core/assets/light/pencil-simple-light.svg?raw'
import plug from '@phosphor-icons/core/assets/light/plug-light.svg?raw'
import plugs from '@phosphor-icons/core/assets/light/plugs-light.svg?raw'
import ruler from '@phosphor-icons/core/assets/light/ruler-light.svg?raw'
import scissors from '@phosphor-icons/core/assets/light/scissors-light.svg?raw'
import screwdriver from '@phosphor-icons/core/assets/light/screwdriver-light.svg?raw'
import sprayBottle from '@phosphor-icons/core/assets/light/spray-bottle-light.svg?raw'
import star from '@phosphor-icons/core/assets/light/star-light.svg?raw'
import thermometer from '@phosphor-icons/core/assets/light/thermometer-light.svg?raw'
import toolbox from '@phosphor-icons/core/assets/light/toolbox-light.svg?raw'
import tShirt from '@phosphor-icons/core/assets/light/t-shirt-light.svg?raw'
import umbrella from '@phosphor-icons/core/assets/light/umbrella-light.svg?raw'
import wrench from '@phosphor-icons/core/assets/light/wrench-light.svg?raw'

/** 图标 key → SVG 字符串 */
export const ITEM_ICONS: Record<string, string> = {
  scissors,
  pen: penNib,
  pencil: pencilSimple,
  note,
  paperclip,
  key,
  plug,
  plugs,
  'id-card': identificationCard,
  folder: folderSimple,
  files,
  battery: batteryFull,
  'battery-charging': batteryCharging,
  screwdriver,
  wrench,
  toolbox,
  ruler,
  thermometer,
  'first-aid': firstAidKit,
  bandaids,
  camera,
  cpu,
  hoodie,
  shirt: tShirt,
  glove: handPalm,
  bowl: bowlFood,
  'cooking-pot': cookingPot,
  coffee,
  knife,
  spray: sprayBottle,
  drop,
  umbrella,
  envelope: envelopeSimple,
  star,
  package: pkg,
  cube,
}

/** 名称关键词 → 图标（顺序有意义：更具体的写前面） */
const KEYWORDS: [string, string][] = [
  ['剪刀', 'scissors'],
  ['美工刀', 'knife'],
  ['刀', 'knife'],
  ['铅笔', 'pencil'],
  ['笔', 'pen'],
  ['便利贴', 'note'],
  ['本', 'note'],
  ['回形针', 'paperclip'],
  ['钥匙', 'key'],
  ['充电宝', 'battery-charging'],
  ['电池', 'battery'],
  ['HDMI', 'plugs'],
  ['线', 'plug'],
  ['护照', 'id-card'],
  ['证', 'id-card'],
  ['卡', 'id-card'],
  ['文件', 'folder'],
  ['说明书', 'folder'],
  ['螺丝刀', 'screwdriver'],
  ['扳手', 'wrench'],
  ['卷尺', 'ruler'],
  ['尺', 'ruler'],
  ['体温计', 'thermometer'],
  ['创可贴', 'bandaids'],
  ['药', 'first-aid'],
  ['相机', 'camera'],
  ['围巾', 'hoodie'],
  ['手套', 'glove'],
  ['衣', 'shirt'],
  ['便当', 'bowl'],
  ['碗', 'bowl'],
  ['锅', 'cooking-pot'],
  ['杯', 'coffee'],
  ['清洁', 'spray'],
  ['霜', 'drop'],
  ['乳', 'drop'],
  ['伞', 'umbrella'],
  ['明信片', 'envelope'],
  ['信', 'envelope'],
]

const CATEGORY_ICON: Record<string, string> = {
  工具: 'toolbox',
  文具: 'pencil',
  数码配件: 'cpu',
  证件文件: 'files',
  药品医护: 'first-aid',
  厨房用品: 'cooking-pot',
  衣物配饰: 'shirt',
  日用消耗品: 'package',
  纪念收藏: 'star',
}

type IconSource = { icon?: string; name: string; category?: string }

/** 选图标：指定的 key → 名称关键词 → 分类 → 方块 */
export function resolveItemIcon(item: IconSource): string {
  if (item.icon && ITEM_ICONS[item.icon]) return ITEM_ICONS[item.icon]
  const hit = KEYWORDS.find(([kw]) => item.name.includes(kw))
  if (hit) return ITEM_ICONS[hit[1]]
  const byCategory = item.category && CATEGORY_ICON[item.category]
  return ITEM_ICONS[byCategory || 'cube']
}

/** 指定颜色的 SVG（给 3D 纸盒里的卡片当贴图：canvas 里没有 currentColor） */
export function itemIconSvg(item: IconSource, color = '#1e1e1c') {
  return resolveItemIcon(item).replace('fill="currentColor"', `fill="${color}"`)
}
