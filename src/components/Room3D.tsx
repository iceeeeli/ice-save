import { useMemo } from 'react'
import * as THREE from 'three'
import { doorSwing, footprint, frontZone, itemIssues, type Opening, type RoomPlan } from '../lib/roomPlan'
import { normalizeDesign, type ShelfDesign } from '../lib/shelf'
import { buildFurniture } from './Shelf3D'
import Viewer3D, { labelSprite, S, type Built, type Pick, type SceneSpec, type SceneTools, type View } from './Viewer3D'

/**
 * 房间的 3D 视图（娃娃屋）：相机在哪一侧，那一侧的墙就隐藏，方便看里面。
 * 平面图 x → 世界 x，平面图 y（向下）→ 世界 z；下墙在 +z 这边。
 * 设计过的货架 / 柜子用它们自己的模型，其余家具是方块。
 */

const VIEWS: View[] = [
  { value: 'home', label: '斜视', dir: [0.55, 0.78, 1] },
  { value: 'top', label: '俯视', dir: [0, 1, 0.002] },
  { value: 'front', label: '下墙侧', dir: [0, 0.3, 1] },
  { value: 'back', label: '上墙侧', dir: [0, 0.3, -1] },
  { value: 'left', label: '左墙侧', dir: [-1, 0.3, 0] },
  { value: 'right', label: '右墙侧', dir: [1, 0.3, 0] },
]

export const DOOR_H = 200
export const SILL = 90
export const WIN_H = 120

export type Designs = Record<string, ShelfDesign | undefined>

export default function Room3D({
  plan,
  designs,
  selectedId,
  onSelect,
}: {
  plan: RoomPlan
  /** 家具位置 id → 设计 */
  designs: Designs
  selectedId?: string | null
  onSelect?: (id: string | null) => void
}) {
  const spec = useMemo<SceneSpec>(
    () => ({
      build: (tools) => buildRoom(plan, designs, tools, { hideByCamera: true, pickFurniture: true, labels: true }),
      center: [plan.w / 2, plan.h * 0.3, plan.d / 2],
      radius: Math.hypot(plan.w, plan.d, plan.h * 0.8) / 2,
      fitKey: `${plan.w}x${plan.d}x${plan.h}`,
      views: VIEWS,
    }),
    [plan, designs],
  )

  return <Viewer3D spec={spec} doorsClosed selectedId={selectedId} onSelect={onSelect} tip="一指转动 · 两指缩放、平移 · 点家具可选中 · 靠近镜头的墙会自动隐藏" />
}

// ---------------------------------------------------------------- 建模

export interface RoomBuildOptions {
  /** 房间在世界里的偏移（cm，平面图坐标） */
  offset?: [number, number]
  /** 墙厚 */
  wallT?: number
  /** 墙高（娃娃屋切矮用）；默认层高 */
  wallH?: number
  /** 画自己的地板 */
  floor?: boolean
  /** 相机在墙外侧时隐藏那面墙 */
  hideByCamera?: boolean
  /** 家具可点选 */
  pickFurniture?: boolean
  /** 家具名字牌 */
  labels?: boolean
  /** 整个房间作为一个可点选对象（全家图用），给出 id 和名字 */
  roomPick?: { id: string; name: string; /** 嵌在别的房间里时抬高一点，点选时先碰到它 */ lift?: number }
}

export function buildRoom(plan: RoomPlan, designs: Designs, tools: SceneTools, opts: RoomBuildOptions = {}): Built {
  const { edgeMat, edgeHot, colors } = tools
  const WALL_T = opts.wallT ?? 8
  const wallH = Math.min(plan.h, opts.wallH ?? plan.h)
  const [ox, oz] = opts.offset ?? [0, 0]
  const group = new THREE.Group()
  group.position.set(ox * S, 0, oz * S)
  const disposables: { dispose(): void }[] = []
  const track = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x)
  const picks = new Map<string, Pick>()

  const mat = (color: string, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
    track(new THREE.MeshStandardMaterial({ color, roughness: 0.95, metalness: 0, ...extra }))
  const wallMat = mat(colors.card)
  const floorMat = mat(new THREE.Color(colors.paper2).lerp(new THREE.Color(colors.ink), 0.06).getStyle())
  const bodyMat = mat(colors.paper2)
  const glassMat = mat('#cfe0e8', { transparent: true, opacity: 0.35, roughness: 0.2 })
  const leafMat = mat(colors.card, { roughness: 0.7 })
  const zoneMat = track(new THREE.MeshBasicMaterial({ color: colors.ink, transparent: true, opacity: 0.08, depthWrite: false }))
  const clearMat = track(new THREE.MeshBasicMaterial({ color: colors.shu, transparent: true, opacity: 0.14, depthWrite: false }))
  const ringMat = track(new THREE.MeshBasicMaterial({ color: colors.shu, transparent: true, opacity: 0.35, depthWrite: false }))
  const frontMat = track(new THREE.MeshBasicMaterial({ color: colors.ink, transparent: true, opacity: 0.16 }))

  /** 房间坐标里的一块（cm）：x0..x0+w，y0..y0+h（向上），z0..z0+d */
  const block = (x0: number, w: number, y0: number, h: number, z0: number, d: number, material: THREE.Material, edges = true) => {
    const geo = track(new THREE.BoxGeometry(Math.max(0.01, w) * S, Math.max(0.01, h) * S, Math.max(0.01, d) * S))
    const mesh = new THREE.Mesh(geo, material)
    mesh.position.set((x0 + w / 2) * S, (y0 + h / 2) * S, (z0 + d / 2) * S)
    let edge: THREE.LineSegments | undefined
    if (edges) {
      edge = new THREE.LineSegments(track(new THREE.EdgesGeometry(geo)), edgeMat)
      mesh.add(edge)
    }
    group.add(mesh)
    return { mesh, edge }
  }
  /** 贴地的一片（平面图矩形） */
  const floorPatch = (x: number, y: number, w: number, h: number, material: THREE.Material, lift = 0.3) => {
    const m = new THREE.Mesh(track(new THREE.PlaneGeometry(w * S, h * S)), material)
    m.rotation.x = -Math.PI / 2
    m.position.set((x + w / 2) * S, lift * S, (y + h / 2) * S)
    group.add(m)
    return m
  }

  // 地板
  if (opts.floor !== false) block(-WALL_T, plan.w + WALL_T * 2, -4, 4, -WALL_T, plan.d + WALL_T * 2, floorMat)

  // 墙：沿着墙把门窗所在的区间挖掉，分成几段
  const walls: Record<Opening['wall'], THREE.Group> = { top: new THREE.Group(), bottom: new THREE.Group(), left: new THREE.Group(), right: new THREE.Group() }
  for (const wall of ['top', 'bottom', 'left', 'right'] as const) {
    const horizontal = wall === 'top' || wall === 'bottom'
    const len = horizontal ? plan.w : plan.d
    const g = walls[wall]
    group.add(g)
    const put = (from: number, to: number, y0: number, h: number, material = wallMat) => {
      if (to - from < 0.5 || h < 0.5) return
      const { mesh } = horizontal
        ? block(from, to - from, y0, h, wall === 'top' ? -WALL_T : plan.d, WALL_T, material)
        : block(wall === 'left' ? -WALL_T : plan.w, WALL_T, y0, h, from, to - from, material)
      group.remove(mesh)
      g.add(mesh)
    }
    const spans = plan.openings
      .filter((o) => o.wall === wall)
      .map((o) => ({ ...o, from: Math.max(0, o.offset), to: Math.min(len, o.offset + o.width) }))
      .sort((a, b) => a.from - b.from)
    let cursor = 0
    for (const o of spans) {
      put(cursor, o.from, 0, wallH)
      if (o.kind === 'door') {
        put(o.from, o.to, DOOR_H, wallH - DOOR_H)
      } else if (o.kind === 'window') {
        const top = Math.min(plan.h - 10, SILL + WIN_H)
        put(o.from, o.to, 0, Math.min(SILL, wallH))
        put(o.from, o.to, top, wallH - top)
        // 玻璃
        const gh = Math.min(top, wallH) - SILL
        if (gh > 0.5) {
          const glass = horizontal
            ? block(o.from, o.to - o.from, SILL, gh, (wall === 'top' ? -WALL_T : plan.d) + WALL_T / 2 - 0.5, 1, glassMat)
            : block((wall === 'left' ? -WALL_T : plan.w) + WALL_T / 2 - 0.5, 1, SILL, gh, o.from, o.to - o.from, glassMat)
          group.remove(glass.mesh)
          g.add(glass.mesh)
        }
      }
      cursor = Math.max(cursor, o.to)
    }
    put(cursor, len, 0, wallH)
    // 墙角的柱子，让四面墙接上（跟着上 / 下墙一起显示隐藏）
    if (horizontal) {
      const z = wall === 'top' ? -WALL_T : plan.d
      for (const x of [-WALL_T, plan.w]) {
        const { mesh } = block(x, WALL_T, 0, wallH, z, WALL_T, wallMat)
        group.remove(mesh)
        g.add(mesh)
      }
    }
  }

  // 门：门扇开进屋里 + 地上的开合区域
  for (const o of plan.openings) {
    if (o.kind !== 'door') continue
    const s = doorSwing(plan, o)
    floorPatch(s.x, s.y, s.w, s.h, zoneMat, 0.2)
    const r = o.width
    const hinge = new THREE.Group()
    // 铰链在开口的起点，门扇向屋内转 80°
    const leaf = block(0, r, 0, Math.min(DOOR_H, wallH), 0, 4, leafMat)
    group.remove(leaf.mesh)
    hinge.add(leaf.mesh)
    switch (o.wall) {
      case 'bottom':
        hinge.position.set(s.x * S, 0, (plan.d - 2) * S)
        hinge.rotation.y = Math.PI * 0.44
        break
      case 'top':
        hinge.position.set(s.x * S, 0, -2 * S)
        hinge.rotation.y = -Math.PI * 0.44
        break
      case 'left':
        hinge.position.set(-2 * S, 0, s.y * S)
        hinge.rotation.y = -Math.PI * 0.06
        break
      case 'right':
        hinge.position.set((plan.w + 2) * S, 0, s.y * S)
        hinge.rotation.y = Math.PI * 1.06
        break
    }
    group.add(hinge)
  }

  // 家具
  for (const it of plan.items) {
    const f = footprint(it)
    const pivot = new THREE.Group()
    pivot.position.set((f.x + f.w / 2) * S, 0, (f.y + f.h / 2) * S)
    pivot.rotation.y = (-it.rot * Math.PI) / 180
    group.add(pivot)

    const design = it.locationId ? designs[it.locationId] : undefined
    const objects: THREE.Object3D[] = []
    if (design) {
      const d = normalizeDesign(design)
      const built = buildFurniture(d, tools, { pickBoxes: false })
      disposables.push(...built.disposables)
      built.doors.forEach((door) => door.update(1))
      built.group.position.x = (-d.outer.w / 2) * S
      pivot.add(built.group)
      objects.push(built.group)
    } else {
      // 方块 + 正面一道深色
      const geo = track(new THREE.BoxGeometry(it.w * S, it.h * S, it.d * S))
      const mesh = new THREE.Mesh(geo, bodyMat)
      mesh.position.y = (it.h / 2) * S
      mesh.add(new THREE.LineSegments(track(new THREE.EdgesGeometry(geo)), edgeMat))
      const front = new THREE.Mesh(track(new THREE.PlaneGeometry(it.w * S, it.h * S)), frontMat)
      front.position.set(0, (it.h / 2) * S, (it.d / 2 + 0.2) * S)
      mesh.add(front)
      pivot.add(mesh)
      objects.push(mesh)
    }

    if (opts.labels) {
      // 名字牌：浮在家具上方
      const label = labelSprite(it.name, colors, Math.max(50, Math.min(90, it.w * 0.9)))
      disposables.push(...label.disposables)
      label.sprite.position.set((f.x + f.w / 2) * S, (it.h + 16) * S, (f.y + f.h / 2) * S)
      group.add(label.sprite)
    }

    if (!opts.pickFurniture) continue
    // 选中：地上一圈朱色 + 正面要留的空地
    const ring = floorPatch(f.x - 3, f.y - 3, f.w + 6, f.h + 6, ringMat, 0.5)
    ring.visible = false
    const zone = it.clear > 0 ? frontZone(it) : null
    const zoneMesh = zone ? floorPatch(zone.x, zone.y, zone.w, zone.h, clearMat, 0.4) : null
    const frontBad = itemIssues(plan, it).some((i) => i.kind === 'front')
    if (zoneMesh) zoneMesh.visible = frontBad
    picks.set(it.id, {
      objects,
      highlight: (on) => {
        ring.visible = on
        if (zoneMesh) zoneMesh.visible = on || frontBad
        objects.forEach((o) =>
          o.traverse((c) => {
            if (c instanceof THREE.LineSegments && !design) c.material = on ? edgeHot : edgeMat
          }),
        )
      },
    })
  }

  // 整个房间可点选：地上一层看不见的片 + 名字牌
  if (opts.roomPick) {
    const lift = opts.roomPick.lift ?? 0
    const hit = floorPatch(0, 0, plan.w, plan.d, track(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })), 0.1 + lift)
    const ring = floorPatch(0, 0, plan.w, plan.d, track(new THREE.MeshBasicMaterial({ color: colors.shu, transparent: true, opacity: 0.16, depthWrite: false })), 0.6 + lift)
    ring.visible = false
    const label = labelSprite(opts.roomPick.name, colors, Math.max(120, Math.min(200, plan.w * 0.6)))
    disposables.push(...label.disposables)
    label.sprite.position.set((plan.w / 2) * S, (wallH + 25) * S, (plan.d / 2) * S)
    group.add(label.sprite)
    picks.set(opts.roomPick.id, { objects: [hit], highlight: (on) => (ring.visible = on) })
  }

  // 相机在墙外的那一侧：把那面墙藏起来
  let onFrame: Built['onFrame']
  if (opts.hideByCamera) {
    const visible: Record<Opening['wall'], boolean> = { top: true, bottom: true, left: true, right: true }
    onFrame = (camera: THREE.Camera) => {
      const p = camera.position
      const next: typeof visible = {
        top: p.z >= (oz - WALL_T) * S,
        bottom: p.z <= (oz + plan.d + WALL_T) * S,
        left: p.x >= (ox - WALL_T) * S,
        right: p.x <= (ox + plan.w + WALL_T) * S,
      }
      let changed = false
      for (const k of ['top', 'bottom', 'left', 'right'] as const) {
        if (next[k] !== visible[k]) {
          visible[k] = next[k]
          walls[k].visible = next[k]
          changed = true
        }
      }
      return changed
    }
  }

  return { group, disposables, picks, doors: [], onFrame }
}
