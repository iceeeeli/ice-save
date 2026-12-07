// 界面图标：Phosphor Light（只引入 Light 一种粗细的原始 SVG，体积很小），和物品图标同一套
import arrowLeft from '@phosphor-icons/core/assets/light/arrow-left-light.svg?raw'
import arrowsLeftRight from '@phosphor-icons/core/assets/light/arrows-left-right-light.svg?raw'
import bookOpen from '@phosphor-icons/core/assets/light/book-open-light.svg?raw'
import camera from '@phosphor-icons/core/assets/light/camera-light.svg?raw'
import caretRight from '@phosphor-icons/core/assets/light/caret-right-light.svg?raw'
import check from '@phosphor-icons/core/assets/light/check-light.svg?raw'
import cube from '@phosphor-icons/core/assets/light/cube-light.svg?raw'
import dotsThree from '@phosphor-icons/core/assets/light/dots-three-light.svg?raw'
import house from '@phosphor-icons/core/assets/light/house-light.svg?raw'
import image from '@phosphor-icons/core/assets/light/image-light.svg?raw'
import magnifyingGlass from '@phosphor-icons/core/assets/light/magnifying-glass-light.svg?raw'
import palette from '@phosphor-icons/core/assets/light/palette-light.svg?raw'
import pencilSimpleLine from '@phosphor-icons/core/assets/light/pencil-simple-line-light.svg?raw'
import plus from '@phosphor-icons/core/assets/light/plus-light.svg?raw'
import ruler from '@phosphor-icons/core/assets/light/ruler-light.svg?raw'
import slidersHorizontal from '@phosphor-icons/core/assets/light/sliders-horizontal-light.svg?raw'
import sparkle from '@phosphor-icons/core/assets/light/sparkle-light.svg?raw'
import trash from '@phosphor-icons/core/assets/light/trash-light.svg?raw'
import x from '@phosphor-icons/core/assets/light/x-light.svg?raw'
import { Svg } from './Svg'

const ICONS = {
  home: house,
  box: cube,
  plus,
  settings: slidersHorizontal,
  search: magnifyingGlass,
  chevron: caretRight,
  back: arrowLeft,
  camera,
  image,
  sparkle,
  move: arrowsLeftRight,
  edit: pencilSimpleLine,
  trash,
  check,
  close: x,
  more: dotsThree,
  palette,
  book: bookOpen,
  ruler,
}

export type IconName = keyof typeof ICONS

export function Icon({ name, size = 22, className }: { name: IconName; size?: number; className?: string }) {
  return <Svg svg={ICONS[name]} size={size} className={`icon ${className ?? ''}`} />
}
