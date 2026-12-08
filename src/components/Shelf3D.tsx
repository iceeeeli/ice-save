import { useMemo } from 'react'
import * as THREE from 'three'
import { BOX_COLORS, columnRest, dividerXs, segmentRects, type BoxColor, type ShelfDesign } from '../lib/shelf'
import Viewer3D, { S, type Built, type Door, type Pick, type SceneSpec, type SceneTools, type View } from './Viewer3D'

/**
 * 货架 / 柜子的 3D 视图。和设计数据实时同步（改规格、摆箱子、关门都会跟着变）。
 */

const VIEWS: View[] = [
  { value: 'home', label: '斜视', dir: [0.62, 0.36, 1] },
  { value: 'front', label: '正面', dir: [0, 0.14, 1] },
  { value: 'back', label: '背面', dir: [0, 0.14, -1] },
  { value: 'left', label: '左侧', dir: [-1, 0.14, 0] },
  { value: 'right', label: '右侧', dir: [1, 0.14, 0] },
  { value: 'top', label: '俯视', dir: [0, 1, 0.002] },
  { value: 'bottom', label: '仰视', dir: [0, -1, 0.002] },
]

const BACK_T = 1 // 背板厚
const DOOR_T = 2 // 门厚
/** 对开门打开的角度：往两侧甩开，放大看正面时门不会挡住镜头 */
const OPEN_ANGLE = Math.PI * 0.74

const BOX_3D: Record<BoxColor, { color: string; opacity?: number }> = {
  white: { color: BOX_COLORS.white.fill },
  wood: { color: BOX_COLORS.wood.fill },
  rattan: { color: BOX_COLORS.rattan.fill },
  ink: { color: BOX_COLORS.ink.fill },
  clear: { color: '#d6dee2', opacity: 0.5 },
}

export default function Shelf3D({
  design,
  doorsClosed,
  selectedId,
  onSelect,
}: {
  design: ShelfDesign
  doorsClosed: boolean
  selectedId?: string | null
  onSelect?: (id: string | null) => void
}) {
  const spec = useMemo<SceneSpec>(() => {
    const { outer } = design
    return {
      build: (tools) => buildFurniture(design, tools),
      center: [outer.w / 2, outer.h / 2, 0],
      radius: Math.hypot(outer.w, outer.h, outer.d) / 2,
      fitKey: `${outer.w}x${outer.h}x${outer.d}`,
      shadow: { x: outer.w / 2, z: 0, w: outer.w * 2.4, d: outer.d * 3 },
      views: VIEWS,
    }
  }, [design])

  return <Viewer3D spec={spec} doorsClosed={doorsClosed} selectedId={selectedId} onSelect={onSelect} tip="一指转动 · 两指缩放、平移 · 点箱子可选中" />
}

// ---------------------------------------------------------------- 建模

/**
 * 用设计数据搭出家具。坐标：设计里 x 向右、y 向下、深度 0 = 背面；
 * 世界里 y 向上，地面在 y=0，家具前后以 z=0 居中（正面朝 +z）。
 */
export function buildFurniture(design: ShelfDesign, { edgeMat, edgeHot, colors }: SceneTools, options: { pickBoxes?: boolean } = { pickBoxes: true }): Built {
  const { outer, board, innerD, doors } = design
  const group = new THREE.Group()
  const disposables: { dispose(): void }[] = []
  const track = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x)
  const picks = new Map<string, Pick>()
  const doorList: Door[] = []

  const doorZone = doors === 'none' ? 0 : doors === 'hinged' ? DOOR_T : 3
  const bodyD = outer.d - doorZone
  const rects = segmentRects(design)

  const mat = (color: string, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
    track(new THREE.MeshStandardMaterial({ color, roughness: 0.92, metalness: 0, ...extra }))
  const panel = mat(colors.paper2)
  const back = mat(colors.paper)
  const plinthMat = mat(new THREE.Color(colors.paper2).lerp(new THREE.Color(colors.ink), 0.08).getStyle())
  const doorMat = mat(colors.card, { roughness: 0.7, transparent: true })
  const handleMat = mat(colors.ink, { roughness: 0.5, metalness: 0.2 })
  const rodMat = mat('#8d8a84', { roughness: 0.35, metalness: 0.6 })
  const slotMat = track(new THREE.MeshBasicMaterial({ color: colors.ink, transparent: true, opacity: 0.55 }))

  /** 设计坐标（cm）里的一块板 */
  const slab = (x0: number, w: number, yTop: number, h: number, z0: number, d: number, material: THREE.Material, edges = true) => {
    const geo = track(new THREE.BoxGeometry(Math.max(0.01, w) * S, Math.max(0.01, h) * S, Math.max(0.01, d) * S))
    const mesh = new THREE.Mesh(geo, material)
    mesh.position.set((x0 + w / 2) * S, (outer.h - yTop - h / 2) * S, (z0 + d / 2 - outer.d / 2) * S)
    let edge: THREE.LineSegments | undefined
    if (edges) {
      edge = new THREE.LineSegments(track(new THREE.EdgesGeometry(geo)), edgeMat)
      mesh.add(edge)
    }
    group.add(mesh)
    return { mesh, edge }
  }

  // 背板、两侧板、顶板
  slab(0, outer.w, 0, outer.h, 0, BACK_T, back)
  slab(0, board, 0, outer.h, 0, bodyD, panel)
  slab(outer.w - board, board, 0, outer.h, 0, bodyD, panel)
  slab(board, outer.w - board * 2, 0, board, BACK_T, bodyD - BACK_T, panel)
  // 列之间的竖隔板
  for (const x of dividerXs(design)) slab(x, board, board, outer.h - board, BACK_T, bodyD - BACK_T, panel)

  // 每一格
  for (const r of rects) {
    if (r.seg > 0) slab(r.x, r.w, r.y - board, board, BACK_T, bodyD - BACK_T, panel)
    if (r.kind === 'hang') {
      const rodY = r.y + 5
      const rodLen = Math.max(1, r.w - 2)
      const rod = new THREE.Mesh(track(new THREE.CylinderGeometry(0.6 * S, 0.6 * S, rodLen * S, 12)), rodMat)
      rod.rotation.z = Math.PI / 2
      rod.position.set((r.x + r.w / 2) * S, (outer.h - rodY) * S, (BACK_T + innerD / 2 - outer.d / 2) * S)
      group.add(rod)
      // 几个衣架：挂在杆上，肩宽沿着进深方向
      const half = Math.min(21, innerD * 0.42)
      const pts: number[] = []
      for (const f of [0.25, 0.45, 0.65]) {
        const x = (r.x + r.w * f) * S
        const zc = (BACK_T + innerD / 2 - outer.d / 2) * S
        const top = (outer.h - rodY) * S
        const shoulder = (outer.h - rodY - 9) * S
        pts.push(x, top, zc, x, top - 2 * S, zc)
        pts.push(x, top - 2 * S, zc, x, shoulder, zc - half * S)
        pts.push(x, top - 2 * S, zc, x, shoulder, zc + half * S)
        pts.push(x, shoulder, zc - half * S, x, shoulder, zc + half * S)
      }
      const geo = track(new THREE.BufferGeometry())
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
      group.add(new THREE.LineSegments(geo, edgeMat))
    }
    if (r.kind === 'drawer') {
      // 抽屉：一个略内缩的屉体 + 齐平的面板 + 拉手
      slab(r.x + 1, r.w - 2, r.y + 1, r.h - 2, BACK_T + 2, Math.max(2, innerD - 4), panel)
      slab(r.x + 0.4, r.w - 0.8, r.y + 0.4, r.h - 0.8, bodyD - DOOR_T, DOOR_T, doorMat)
      const hw = Math.min(14, r.w * 0.3)
      slab(r.x + r.w / 2 - hw / 2, hw, r.y + Math.min(4, r.h * 0.25), 1.2, bodyD, 1, handleMat, false)
    }
  }

  // 每列底板 + 底座（底座往里缩 3 cm）
  design.columns.forEach((c, col) => {
    const segs = rects.filter((r) => r.col === col)
    const last = segs[segs.length - 1]
    const y = last ? last.y + last.h : board
    const x = segs[0]?.x ?? board
    slab(x, c.w, y, board, BACK_T, bodyD - BACK_T, panel)
    const rest = columnRest(design, col)
    if (rest > 0.05) slab(x, c.w, y + board, rest, BACK_T, Math.max(1, bodyD - 3 - BACK_T), plinthMat)
  })

  // 箱子：靠前沿齐平摆，比进深深的会凸出来
  const zFront = BACK_T + innerD
  for (const b of design.boxes) {
    const r = rects.find((r) => r.col === b.col && r.seg === b.seg)
    if (!r) continue
    const spec = BOX_3D[b.color]
    const m = mat(spec.color, spec.opacity ? { transparent: true, opacity: spec.opacity, roughness: 0.6 } : {})
    const { mesh, edge } = slab(r.x + b.x, b.w, r.y + r.h - b.h, b.h, zFront - b.d, b.d, m)
    // 正面的提手槽
    const sw = Math.min(8, b.w * 0.36)
    const slot = new THREE.Mesh(track(new THREE.PlaneGeometry(sw * S, 1.2 * S)), slotMat)
    slot.position.set((r.x + b.x + b.w / 2) * S, (outer.h - (r.y + r.h - b.h) - Math.min(3, b.h * 0.15) - 0.6) * S, (zFront - outer.d / 2 + 0.05) * S)
    group.add(slot)
    if (options.pickBoxes) {
      picks.set(b.id, {
        objects: [mesh],
        highlight: (on) => {
          edge!.material = on ? edgeHot : edgeMat
          m.emissive.set(on ? colors.shu : '#000000')
          m.emissiveIntensity = on ? 0.12 : 0
        },
      })
    }
  }

  // 门
  if (doors !== 'none') {
    const plinth = Math.min(...design.columns.map((_, i) => Math.max(0, columnRest(design, i))))
    const h = outer.h - plinth
    const zBodyFront = bodyD - outer.d / 2

    if (doors === 'hinged') {
      const n = design.columns.length
      let x = 0
      design.columns.forEach((c, i) => {
        const left = x
        const w = c.w + board * ((i === 0 ? 1 : 0.5) + (i === n - 1 ? 1 : 0.5))
        x += w
        const hingeLeft = n === 1 || i < n / 2
        const hinge = new THREE.Group()
        hinge.position.set((hingeLeft ? left : left + w) * S, 0, zBodyFront * S)
        const geo = track(new THREE.BoxGeometry(w * S, h * S, DOOR_T * S))
        const leaf = new THREE.Mesh(geo, doorMat)
        leaf.position.set((hingeLeft ? w / 2 : -w / 2) * S, (outer.h - h / 2) * S, (DOOR_T / 2) * S)
        leaf.add(new THREE.LineSegments(track(new THREE.EdgesGeometry(geo)), edgeMat))
        const handle = new THREE.Mesh(track(new THREE.BoxGeometry(1 * S, 14 * S, 1.2 * S)), handleMat)
        handle.position.set((hingeLeft ? w - 4 : -(w - 4)) * S, (outer.h - h * 0.42 - 7) * S, (DOOR_T + 0.6) * S)
        hinge.add(leaf, handle)
        group.add(hinge)
        doorList.push({ update: (t) => (hinge.rotation.y = (hingeLeft ? -1 : 1) * OPEN_ANGLE * (1 - t)) })
      })
    } else {
      // 推拉门：左扇在前轨，打开时滑到右扇前面；开着时半透明，好看里面
      const w = outer.w / 2 + board
      const slideMat = mat(colors.card, { roughness: 0.7, transparent: true })
      const leaves = [0, 1].map((i) => {
        const geo = track(new THREE.BoxGeometry(w * S, h * S, 1.4 * S))
        const leaf = new THREE.Mesh(geo, slideMat)
        leaf.add(new THREE.LineSegments(track(new THREE.EdgesGeometry(geo)), edgeMat))
        const trackZ = i === 0 ? zBodyFront + 1.5 + 0.7 : zBodyFront + 0.7
        leaf.position.set((i === 0 ? w / 2 : outer.w - w / 2) * S, (outer.h - h / 2) * S, trackZ * S)
        const handle = new THREE.Mesh(track(new THREE.BoxGeometry(1 * S, 14 * S, 1 * S)), handleMat)
        handle.position.set((i === 0 ? w / 2 - 4 : -(w / 2 - 4)) * S, (-h * 0.1) * S, 1.2 * S)
        leaf.add(handle)
        group.add(leaf)
        return leaf
      })
      doorList.push({
        update: (t) => {
          leaves[0].position.x = (outer.w - w / 2 + (w / 2 - (outer.w - w / 2)) * t) * S
          slideMat.opacity = 0.28 + 0.72 * t
        },
      })
    }
  }

  return { group, disposables, picks, doors: doorList }
}
