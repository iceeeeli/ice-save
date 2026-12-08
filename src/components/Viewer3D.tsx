import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { haptic } from '../lib/motion'

/**
 * 通用 3D 查看器：一指转、两指缩放平移、快捷视角、点选、开关门缓动。
 * 具体画什么由 SceneSpec.build 决定（货架 / 柜子 / 房间）。
 */

export const S = 0.01 // cm → m

export interface View {
  value: string
  label: string
  /** 相机相对目标的方向（会归一化） */
  dir: [number, number, number]
}

export interface Pick {
  objects: THREE.Object3D[]
  highlight(on: boolean): void
}

export interface Door {
  update(t: number): void
}

export interface Built {
  group: THREE.Group
  disposables: { dispose(): void }[]
  picks: Map<string, Pick>
  doors: Door[]
  /** 每帧按相机位置调整（比如隐藏挡视线的墙）；返回 true 表示有变化要重画 */
  onFrame?(camera: THREE.Camera): boolean
}

export interface SceneTools {
  edgeMat: THREE.LineBasicMaterial
  edgeHot: THREE.LineBasicMaterial
  colors: ThemeColors
}

export interface SceneSpec {
  build(tools: SceneTools): Built
  /** 取景中心、半径（cm） */
  center: [number, number, number]
  radius: number
  /** 变了就重新取景 */
  fitKey: string
  /** 地面阴影（cm） */
  shadow?: { x: number; z: number; w: number; d: number }
  views: View[]
}

export interface ThemeColors {
  paper: string
  paper2: string
  card: string
  ink: string
  shu: string
}

/** 从当前主题取颜色，3D 里的板材 / 墨线跟着主题走 */
export function themeColors(): ThemeColors {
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

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
export const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)

/** 画布上的文字标签（名字） */
export function labelSprite(text: string, colors: ThemeColors, widthCm = 60) {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 64
  const ctx = c.getContext('2d')!
  ctx.font = '600 30px "Noto Serif SC","Songti SC","STSong",serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const w = Math.min(240, ctx.measureText(text).width + 28)
  ctx.fillStyle = colors.card
  ctx.beginPath()
  ctx.roundRect(128 - w / 2, 8, w, 48, 24)
  ctx.fill()
  ctx.strokeStyle = colors.ink
  ctx.globalAlpha = 0.35
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.globalAlpha = 1
  ctx.fillStyle = colors.ink
  ctx.fillText(text, 128, 33)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })
  const sprite = new THREE.Sprite(mat)
  sprite.scale.set(widthCm * S, (widthCm / 4) * S, 1)
  sprite.renderOrder = 10
  return { sprite, disposables: [tex, mat] }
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

interface Ctx {
  renderer: THREE.WebGLRenderer
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  controls: OrbitControls
  tools: SceneTools
  built: Built | null
  doorT: number
  dirty: boolean
  target: THREE.Vector3
  radius: number
  fitKey: string
  anim: { fromDir: THREE.Vector3; toDir: THREE.Vector3; fromDist: number; toDist: number; start: number; dur: number } | null
}

export default function Viewer3D({
  spec,
  doorsClosed = false,
  selectedId,
  onSelect,
  tip,
}: {
  spec: SceneSpec
  doorsClosed?: boolean
  selectedId?: string | null
  onSelect?: (id: string | null) => void
  tip: string
}) {
  const host = useRef<HTMLDivElement>(null)
  const ctxRef = useRef<Ctx | null>(null)
  const doorsRef = useRef(doorsClosed)
  doorsRef.current = doorsClosed
  const selectRef = useRef(onSelect)
  selectRef.current = onSelect
  const viewsRef = useRef(spec.views)
  viewsRef.current = spec.views
  const [view, setView] = useState(spec.views[0]?.value)

  const fitDist = (ctx: Ctx) => (ctx.radius / Math.sin((ctx.camera.fov * Math.PI) / 360)) * 1.08

  // 场景、相机、控制器：挂载一次
  useEffect(() => {
    const el = host.current
    if (!el) return
    const colors = themeColors()
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    el.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 80)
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
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }))
    shadow.rotation.x = -Math.PI / 2
    shadow.position.y = -0.002
    shadow.name = 'shadow'
    scene.add(shadow)

    const ctx: Ctx = {
      renderer,
      scene,
      camera,
      controls,
      tools: {
        edgeMat: new THREE.LineBasicMaterial({ color: colors.ink, transparent: true, opacity: 0.5 }),
        edgeHot: new THREE.LineBasicMaterial({ color: colors.shu, transparent: true, opacity: 0.95 }),
        colors,
      },
      built: null,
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

    // 点一下（没拖动）选中
    const raycaster = new THREE.Raycaster()
    let down: { x: number; y: number } | null = null
    const onDown = (e: PointerEvent) => (down = { x: e.clientX, y: e.clientY })
    const onUp = (e: PointerEvent) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return (down = null)
      down = null
      if (!ctx.built) return
      const r = renderer.domElement.getBoundingClientRect()
      const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
      raycaster.setFromCamera(ndc, camera)
      const owners = new Map<THREE.Object3D, string>()
      ctx.built.picks.forEach((p, id) => p.objects.forEach((o) => owners.set(o, id)))
      const hits = raycaster.intersectObjects([...owners.keys()], true)
      let id: string | null = null
      for (const h of hits) {
        let o: THREE.Object3D | null = h.object
        while (o && !owners.has(o)) o = o.parent
        if (o) {
          id = owners.get(o)!
          break
        }
      }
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
      if (Math.abs(ctx.doorT - goal) > 0.0005 && ctx.built) {
        ctx.doorT += (goal - ctx.doorT) * 0.11
        if (Math.abs(ctx.doorT - goal) < 0.002) ctx.doorT = goal
        const t = easeInOut(ctx.doorT)
        ctx.built.doors.forEach((d) => d.update(t))
        ctx.dirty = true
      }

      const moved = controls.update()
      if (ctx.built?.onFrame?.(camera)) ctx.dirty = true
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
      ctx.built?.disposables.forEach((d) => d.dispose())
      ctx.tools.edgeMat.dispose()
      ctx.tools.edgeHot.dispose()
      shadowTex.dispose()
      shadow.geometry.dispose()
      ;(shadow.material as THREE.Material).dispose()
      renderer.dispose()
      renderer.domElement.remove()
      ctxRef.current = null
    }
  }, [])

  // 内容：spec 一变就重建
  useEffect(() => {
    const ctx = ctxRef.current
    if (!ctx) return
    if (ctx.built) {
      ctx.scene.remove(ctx.built.group)
      ctx.built.disposables.forEach((d) => d.dispose())
    }
    const built = spec.build(ctx.tools)
    ctx.built = built
    built.doors.forEach((d) => d.update(easeInOut(ctx.doorT)))
    ctx.scene.add(built.group)

    const shadow = ctx.scene.getObjectByName('shadow')
    if (shadow) {
      shadow.visible = !!spec.shadow
      if (spec.shadow) {
        shadow.position.set(spec.shadow.x * S, -0.002, spec.shadow.z * S)
        shadow.scale.set(spec.shadow.w * S, spec.shadow.d * S, 1)
      }
    }

    // 第一次、或者外形尺寸变了：重新取景
    if (ctx.fitKey !== spec.fitKey) {
      ctx.fitKey = spec.fitKey
      ctx.target.set(spec.center[0] * S, spec.center[1] * S, spec.center[2] * S)
      ctx.radius = spec.radius * S
      ctx.controls.target.copy(ctx.target)
      ctx.controls.minDistance = ctx.radius * 0.3
      ctx.controls.maxDistance = ctx.radius * 7
      ctx.camera.position.copy(ctx.target).addScaledVector(new THREE.Vector3(...spec.views[0].dir).normalize(), fitDist(ctx))
      ctx.camera.lookAt(ctx.target)
      ctx.anim = null
      setView(spec.views[0].value)
    }
    ctx.dirty = true
  }, [spec])

  // 选中高亮
  useEffect(() => {
    const ctx = ctxRef.current
    if (!ctx?.built) return
    ctx.built.picks.forEach((p, id) => p.highlight(id === selectedId))
    ctx.dirty = true
  }, [selectedId, spec])

  function goView(name: string) {
    const ctx = ctxRef.current
    const v = viewsRef.current.find((x) => x.value === name)
    if (!ctx || !v) return
    haptic(5)
    setView(name)
    const fromDir = ctx.camera.position.clone().sub(ctx.target)
    const fromDist = fromDir.length()
    ctx.anim = {
      fromDir: fromDir.normalize(),
      toDir: new THREE.Vector3(...v.dir).normalize(),
      fromDist,
      toDist: name === viewsRef.current[0].value ? fitDist(ctx) : fromDist,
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
        {spec.views.map((v) => (
          <button key={v.value} type="button" className={`pill press ${view === v.value ? 'on' : ''}`} onClick={() => goView(v.value)}>
            {v.label}
          </button>
        ))}
      </div>
      <p className="v3-tip">{tip}</p>
    </div>
  )
}
