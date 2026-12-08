import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { haptic } from '../lib/motion'
import { BOX_COLORS, columnRest, dividerXs, segmentRects, type BoxColor, type ShelfDesign } from '../lib/shelf'

/**
 * 货架 / 柜子的 3D 视图：一指转、两指缩放平移、点箱子选中。
 * 和设计数据实时同步（改规格、摆箱子、关门都会跟着变）。three.js 单独分包，切到 3D 时才加载。
 */

export type ViewName = 'home' | 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom'

const VIEWS: { value: ViewName; label: string; dir: [number, number, number] }[] = [
  { value: 'home', label: '斜视', dir: [0.62, 0.36, 1] },
  { value: 'front', label: '正面', dir: [0, 0.14, 1] },
  { value: 'back', label: '背面', dir: [0, 0.14, -1] },
  { value: 'left', label: '左侧', dir: [-1, 0.14, 0] },
  { value: 'right', label: '右侧', dir: [1, 0.14, 0] },
  { value: 'top', label: '俯视', dir: [0, 1, 0.002] },
  { value: 'bottom', label: '仰视', dir: [0, -1, 0.002] },
]

const S = 0.01 // cm → m
const BACK_T = 1 // 背板厚
const DOOR_T = 2 // 门厚
/** 对开门打开的角度：往两侧甩开，放大看正面时门不会挡住镜头 */
const OPEN_ANGLE = Math.PI * 0.74

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)

/** 从当前主题取颜色，3D 里的板材 / 墨线跟着主题走 */
function themeColors() {
  const css = getComputedStyle(document.documentElement)
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback
  return {
    paper: v('--paper', '#f3efe6'),
    paper2: v('--paper-2', '#e9e3d6'),
    card: v('--card', '#fbf9f4'),
    ink: v('--ink', '#1e1e1c'),
    shu: v('--shu', '#d0452b'),
  }
}

const BOX_3D: Record<BoxColor, { color: string; opacity?: number }> = {
  white: { color: BOX_COLORS.white.fill },
  wood: { color: BOX_COLORS.wood.fill },
  rattan: { color: BOX_COLORS.rattan.fill },
  ink: { color: BOX_COLORS.ink.fill },
  clear: { color: '#d6dee2', opacity: 0.5 },
}

interface Door {
  update(t: number): void
}

interface BoxRef {
  mesh: THREE.Mesh
  edge: THREE.LineSegments
  mat: THREE.MeshStandardMaterial
}

interface Ctx {
  renderer: THREE.WebGLRenderer
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  controls: OrbitControls
  edgeMat: THREE.LineBasicMaterial
  edgeHot: THREE.LineBasicMaterial
  group: THREE.Group | null
  groupDisposables: { dispose(): void }[]
  boxes: Map<string, BoxRef>
  doors: Door[]
  doorT: number
  dirty: boolean
  target: THREE.Vector3
  radius: number
  fitKey: string
  anim: { fromDir: THREE.Vector3; toDir: THREE.Vector3; fromDist: number; toDist: number; start: number; dur: number } | null
}

function shadowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, 'rgba(30,30,28,0.22)')
  g.addColorStop(1, 'rgba(30,30,28,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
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
  const host = useRef<HTMLDivElement>(null)
  const ctxRef = useRef<Ctx | null>(null)
  const doorsRef = useRef(doorsClosed)
  doorsRef.current = doorsClosed
  const selectRef = useRef(onSelect)
  selectRef.current = onSelect
  const [view, setView] = useState<ViewName>('home')

  // 场景、相机、控制器：挂载一次
  useEffect(() => {
    const el = host.current
    if (!el) return
    const colors = themeColors()
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    el.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 60)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.1
    controls.rotateSpeed = 0.75
    controls.maxPolarAngle = Math.PI
    controls.screenSpacePanning = true

    scene.add(new THREE.HemisphereLight('#ffffff', '#b8b1a3', 1.35))
    const key = new THREE.DirectionalLight('#ffffff', 1.25)
    key.position.set(2, 4, 3)
    scene.add(key)
    const fill = new THREE.DirectionalLight('#ffffff', 0.55)
    fill.position.set(-2.5, 2, -3)
    scene.add(fill)

    const shadowTex = shadowTexture()
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
    )
    shadow.rotation.x = -Math.PI / 2
    shadow.position.y = -0.002
    shadow.name = 'shadow'
    scene.add(shadow)

    const ctx: Ctx = {
      renderer,
      scene,
      camera,
      controls,
      edgeMat: new THREE.LineBasicMaterial({ color: colors.ink, transparent: true, opacity: 0.5 }),
      edgeHot: new THREE.LineBasicMaterial({ color: colors.shu, transparent: true, opacity: 0.95 }),
      group: null,
      groupDisposables: [],
      boxes: new Map(),
      doors: [],
      doorT: doorsRef.current ? 1 : 0,
      dirty: true,
      target: new THREE.Vector3(),
      radius: 1,
      fitKey: '',
      anim: null,
    }
    ctxRef.current = ctx

    const ro = new ResizeObserver(() => {
      const w = el.clientWidth
      const h = el.clientHeight
      if (!w || !h) return
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      ctx.dirty = true
    })
    ro.observe(el)
    controls.addEventListener('change', () => (ctx.dirty = true))

    // 点一下（没拖动）选中箱子
    const raycaster = new THREE.Raycaster()
    let down: { x: number; y: number } | null = null
    const onDown = (e: PointerEvent) => (down = { x: e.clientX, y: e.clientY })
    const onUp = (e: PointerEvent) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return (down = null)
      down = null
      const r = renderer.domElement.getBoundingClientRect()
      const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
      raycaster.setFromCamera(ndc, camera)
      const hit = raycaster.intersectObjects([...ctx.boxes.values()].map((b) => b.mesh), false)[0]
      const id = hit ? (hit.object.userData.id as string) : null
      if (id) haptic(6)
      selectRef.current?.(id)
    }
    renderer.domElement.addEventListener('pointerdown', onDown)
    renderer.domElement.addEventListener('pointerup', onUp)

    let raf = 0
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)

      // 切视角：绕着目标转过去，距离平滑过渡
      const a = ctx.anim
      if (a) {
        const p = easeInOut(clamp01((now - a.start) / a.dur))
        const q = new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(a.fromDir, a.toDir), p)
        const dir = a.fromDir.clone().applyQuaternion(q).normalize()
        camera.position.copy(ctx.target).addScaledVector(dir, a.fromDist + (a.toDist - a.fromDist) * p)
        camera.lookAt(ctx.target)
        if (p >= 1) ctx.anim = null
        ctx.dirty = true
      }

      // 门：开 / 关之间缓动
      const goal = doorsRef.current ? 1 : 0
      if (Math.abs(ctx.doorT - goal) > 0.0005) {
        ctx.doorT += (goal - ctx.doorT) * 0.11
        if (Math.abs(ctx.doorT - goal) < 0.002) ctx.doorT = goal
        const t = easeInOut(ctx.doorT)
        ctx.doors.forEach((d) => d.update(t))
        ctx.dirty = true
      }

      const moved = controls.update()
      if (ctx.dirty || moved) {
        renderer.render(scene, camera)
        ctx.dirty = false
      }
    }
    raf = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      renderer.domElement.removeEventListener('pointerdown', onDown)
      renderer.domElement.removeEventListener('pointerup', onUp)
      controls.dispose()
      ctx.groupDisposables.forEach((d) => d.dispose())
      ctx.edgeMat.dispose()
      ctx.edgeHot.dispose()
      shadowTex.dispose()
      shadow.geometry.dispose()
      ;(shadow.material as THREE.Material).dispose()
      renderer.dispose()
      renderer.domElement.remove()
      ctxRef.current = null
    }
  }, [])

  // 家具本体：设计一变就重建
  useEffect(() => {
    const ctx = ctxRef.current
    if (!ctx) return
    if (ctx.group) {
      ctx.scene.remove(ctx.group)
      ctx.groupDisposables.forEach((d) => d.dispose())
    }
    const built = buildFurniture(design, ctx.edgeMat, themeColors())
    ctx.group = built.group
    ctx.groupDisposables = built.disposables
    ctx.boxes = built.boxes
    ctx.doors = built.doors
    ctx.doors.forEach((d) => d.update(easeInOut(ctx.doorT)))
    ctx.scene.add(built.group)

    const { outer } = design
    const shadow = ctx.scene.getObjectByName('shadow')
    if (shadow) {
      shadow.position.set((outer.w / 2) * S, -0.002, 0)
      shadow.scale.set(outer.w * S * 2.4, outer.d * S * 3, 1)
    }

    // 第一次、或者外形尺寸变了：重新取景
    const key = `${outer.w}x${outer.h}x${outer.d}`
    if (ctx.fitKey !== key) {
      ctx.fitKey = key
      ctx.target.set((outer.w / 2) * S, (outer.h / 2) * S, 0)
      ctx.radius = (Math.hypot(outer.w, outer.h, outer.d) / 2) * S
      const dist = (ctx.radius / Math.sin((ctx.camera.fov * Math.PI) / 360)) * 1.08
      ctx.controls.target.copy(ctx.target)
      ctx.controls.minDistance = ctx.radius * 0.35
      ctx.controls.maxDistance = ctx.radius * 7
      ctx.camera.position.copy(ctx.target).addScaledVector(new THREE.Vector3(...VIEWS[0].dir).normalize(), dist)
      ctx.camera.lookAt(ctx.target)
      ctx.anim = null
      setView('home')
    }
    ctx.dirty = true
  }, [design])

  // 选中的箱子：朱色描边
  useEffect(() => {
    const ctx = ctxRef.current
    if (!ctx) return
    ctx.boxes.forEach((b, id) => {
      const on = id === selectedId
      b.edge.material = on ? ctx.edgeHot : ctx.edgeMat
      b.mat.emissive.set(on ? themeColors().shu : '#000000')
      b.mat.emissiveIntensity = on ? 0.12 : 0
    })
    ctx.dirty = true
  }, [selectedId, design])

  function goView(name: ViewName) {
    const ctx = ctxRef.current
    const v = VIEWS.find((x) => x.value === name)
    if (!ctx || !v) return
    haptic(5)
    setView(name)
    const fromDir = ctx.camera.position.clone().sub(ctx.target)
    const fromDist = fromDir.length()
    const fitDist = (ctx.radius / Math.sin((ctx.camera.fov * Math.PI) / 360)) * 1.08
    ctx.anim = {
      fromDir: fromDir.normalize(),
      toDir: new THREE.Vector3(...v.dir).normalize(),
      fromDist,
      toDist: name === 'home' ? fitDist : fromDist,
      start: performance.now(),
      dur: 560,
    }
  }

  function zoom(factor: number) {
    const ctx = ctxRef.current
    if (!ctx) return
    haptic(4)
    const dir = ctx.camera.position.clone().sub(ctx.target)
    const dist = dir.length()
    const next = Math.min(ctx.controls.maxDistance, Math.max(ctx.controls.minDistance, dist * factor))
    ctx.anim = { fromDir: dir.clone().normalize(), toDir: dir.normalize(), fromDist: dist, toDist: next, start: performance.now(), dur: 220 }
  }

  return (
    <div className="v3">
      <div ref={host} className="v3-canvas" />
      <div className="v3-zoom">
        <button type="button" aria-label="放大" onClick={() => zoom(1 / 1.35)}>
          +
        </button>
        <button type="button" aria-label="缩小" onClick={() => zoom(1.35)}>
          −
        </button>
      </div>
      <div className="v3-views">
        {VIEWS.map((v) => (
          <button key={v.value} type="button" className={`pill press ${view === v.value ? 'on' : ''}`} onClick={() => goView(v.value)}>
            {v.label}
          </button>
        ))}
      </div>
      <p className="v3-tip">一指转动 · 两指缩放、平移 · 点箱子可选中</p>
    </div>
  )
}

// ---------------------------------------------------------------- 建模

/**
 * 用设计数据搭出家具。坐标：设计里 x 向右、y 向下、深度 0 = 背面；
 * 世界里 y 向上，地面在 y=0，家具前后以 z=0 居中。
 */
function buildFurniture(design: ShelfDesign, edgeMat: THREE.LineBasicMaterial, colors: ReturnType<typeof themeColors>) {
  const { outer, board, innerD, doors } = design
  const group = new THREE.Group()
  const disposables: { dispose(): void }[] = []
  const track = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x)
  const boxes = new Map<string, BoxRef>()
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
    mesh.userData.id = b.id
    // 正面的提手槽
    const sw = Math.min(8, b.w * 0.36)
    const slot = new THREE.Mesh(track(new THREE.PlaneGeometry(sw * S, 1.2 * S)), slotMat)
    slot.position.set((r.x + b.x + b.w / 2) * S, (outer.h - (r.y + r.h - b.h) - Math.min(3, b.h * 0.15) - 0.6) * S, (zFront - outer.d / 2 + 0.05) * S)
    group.add(slot)
    boxes.set(b.id, { mesh, edge: edge!, mat: m })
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

  return { group, disposables, boxes, doors: doorList }
}
