import { useMemo } from 'react'
import * as THREE from 'three'
import { roomRect, WALL, type HomePlan } from '../lib/homePlan'
import type { RoomPlan } from '../lib/roomPlan'
import { buildRoom, type Designs } from './Room3D'
import Viewer3D, { S, type Built, type Pick, type SceneSpec, type View } from './Viewer3D'

/**
 * 全家 3D：所有房间摆在户型里，墙切到 1.1 米高（娃娃屋剖面），各房间摆的家具一起显示。
 */

const VIEWS: View[] = [
  { value: 'home', label: '斜视', dir: [0.45, 0.9, 1] },
  { value: 'top', label: '俯视', dir: [0, 1, 0.002] },
  { value: 'south', label: '阳台侧', dir: [0, 0.45, 1] },
  { value: 'north', label: '入户侧', dir: [0, 0.45, -1] },
  { value: 'west', label: '左侧', dir: [-1, 0.45, 0] },
  { value: 'east', label: '右侧', dir: [1, 0.45, 0] },
]

const WALL_H = 110

export default function House3D({
  home,
  plans,
  designs,
  selectedId,
  onSelect,
}: {
  home: HomePlan
  /** 房间位置 id → 房间布局 */
  plans: Record<string, RoomPlan | undefined>
  designs: Designs
  selectedId?: string | null
  onSelect?: (id: string | null) => void
}) {
  const spec = useMemo<SceneSpec>(
    () => ({
      build: (tools) => {
        const group = new THREE.Group()
        const disposables: { dispose(): void }[] = []
        const picks = new Map<string, Pick>()
        // 一整块地板
        const floorMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(tools.colors.paper2).lerp(new THREE.Color(tools.colors.ink), 0.06).getStyle(), roughness: 0.95 })
        const floorGeo = new THREE.BoxGeometry((home.w + WALL * 2) * S, 4 * S, (home.d + WALL * 2) * S)
        const floor = new THREE.Mesh(floorGeo, floorMat)
        floor.position.set((home.w / 2) * S, -2 * S, (home.d / 2) * S)
        floor.add(new THREE.LineSegments(new THREE.EdgesGeometry(floorGeo), tools.edgeMat))
        disposables.push(floorMat, floorGeo)
        group.add(floor)

        for (const room of home.rooms) {
          const plan = room.locationId ? plans[room.locationId] : undefined
          const r = roomRect(room, plan)
          const rp: RoomPlan = plan ?? { w: r.w, d: r.d, h: home.h, openings: [], items: [] }
          const built = buildRoom({ ...rp, w: r.w, d: r.d, h: home.h }, designs, tools, {
            offset: [r.x, r.y],
            wallT: WALL / 2,
            wallH: WALL_H,
            floor: false,
            roomPick: { id: room.id, name: room.name, lift: room.inside ? 0.8 : 0 },
          })
          group.add(built.group)
          disposables.push(...built.disposables)
          built.picks.forEach((p, id) => picks.set(id, p))
        }
        const built: Built = { group, disposables, picks, doors: [] }
        return built
      },
      center: [home.w / 2, 40, home.d / 2],
      radius: Math.hypot(home.w, home.d) / 2,
      fitKey: `${home.w}x${home.d}`,
      views: VIEWS,
    }),
    [home, plans, designs],
  )

  return <Viewer3D spec={spec} doorsClosed selectedId={selectedId} onSelect={onSelect} tip="一指转动 · 两指缩放、平移 · 点房间可选中 · 墙按 1.1 米剖开" />
}
