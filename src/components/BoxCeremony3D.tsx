import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { haptic } from '../lib/motion'

/**
 * 「收好」仪式：牛皮纸盒打开 → 物品卡片落进去 → 四片盒盖依次合上 → 朱印盖在盒盖上。
 * three.js 单独分包，只在保存时按需加载。
 */

const W = 1.6 // 盒宽 x
const H = 0.85 // 盒高 y
const D = 1.2 // 盒深 z
const T = 0.035 // 纸板厚度
const OPEN = Math.PI * 0.72

const TIMELINE = {
  drop: [0, 700],
  sides: [650, 1050],
  fronts: [900, 1300],
  stamp: [1350, 1700],
  done: 2150,
} as const

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const progress = (t: number, [a, b]: readonly [number, number]) => clamp01((t - a) / (b - a))
const easeOutCubic = (x: number) => 1 - Math.pow(1 - x, 3)
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)
const easeOutBounce = (x: number) => {
  const n = 7.5625
  const d = 2.75
  if (x < 1 / d) return n * x * x
  if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75
  if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375
  return n * (x -= 2.625 / d) * x + 0.984375
}
const easeOutBack = (x: number) => 1 + 2.70158 * Math.pow(x - 1, 3) + 1.70158 * Math.pow(x - 1, 2)

function canvasTexture(draw: (ctx: CanvasRenderingContext2D, s: number) => void, size = 256) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')!
  draw(ctx, size)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })
}

async function cardTexture(photo?: string, iconSvg?: string) {
  const img = photo ? await loadImage(photo).catch(() => undefined) : undefined
  const glyph =
    !img && iconSvg
      ? await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(iconSvg)}`).catch(() => undefined)
      : undefined
  return canvasTexture((ctx, s) => {
    roundRect(ctx, 6, 6, s - 12, s - 12, 34)
    ctx.fillStyle = '#fbf9f4'
    ctx.fill()
    if (img) {
      ctx.save()
      roundRect(ctx, 18, 18, s - 36, s - 36, 26)
      ctx.clip()
      const k = Math.max((s - 36) / img.width, (s - 36) / img.height)
      const w = img.width * k
      const h = img.height * k
      ctx.drawImage(img, (s - w) / 2, (s - h) / 2, w, h)
      ctx.restore()
    } else if (glyph) {
      const g = s * 0.52
      ctx.drawImage(glyph, (s - g) / 2, (s - g) / 2, g, g)
    }
  })
}

function sealTexture() {
  return canvasTexture((ctx, s) => {
    ctx.strokeStyle = '#d0452b'
    ctx.lineWidth = s * 0.06
    roundRect(ctx, s * 0.08, s * 0.08, s * 0.84, s * 0.84, s * 0.14)
    ctx.stroke()
    ctx.fillStyle = '#d0452b'
    ctx.font = `900 ${s * 0.56}px "Songti SC","STSong","Noto Serif SC","Source Han Serif SC",serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('收', s / 2, s / 2 + s * 0.03)
    // 印泥不匀：随机擦掉一些像素
    ctx.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < 900; i++) {
      ctx.globalAlpha = Math.random() * 0.6
      ctx.fillRect(Math.random() * s, Math.random() * s, Math.random() * 3 + 1, Math.random() * 3 + 1)
    }
  })
}

function shadowTexture() {
  return canvasTexture((ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
    g.addColorStop(0, 'rgba(30,30,28,0.28)')
    g.addColorStop(1, 'rgba(30,30,28,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, s, s)
  }, 128)
}

export default function BoxCeremony3D({
  photo,
  iconSvg,
  caption,
  onDone,
}: {
  photo?: string
  iconSvg?: string
  caption: string
  onDone: () => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const doneRef = useRef(onDone)
  doneRef.current = onDone

  useEffect(() => {
    const el = host.current
    if (!el) return
    let disposed = false
    let raf = 0
    const disposables: { dispose(): void }[] = []
    const track = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x)

    const size = Math.min(el.clientWidth, 340)
    const renderer = track(new THREE.WebGLRenderer({ antialias: true, alpha: true }))
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(size, size)
    el.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 50)
    camera.position.set(0, 3.1, 4.4)
    camera.lookAt(0, 0.35, 0)

    scene.add(new THREE.HemisphereLight('#fffaf0', '#b9a888', 1.6))
    const sun = new THREE.DirectionalLight('#ffffff', 1.5)
    sun.position.set(2.5, 5, 3)
    scene.add(sun)

    const kraft = track(new THREE.MeshStandardMaterial({ color: '#d9c19a', roughness: 0.95, side: THREE.DoubleSide }))
    const kraftInner = track(new THREE.MeshStandardMaterial({ color: '#c4a97e', roughness: 1, side: THREE.DoubleSide }))
    const ink = track(new THREE.LineBasicMaterial({ color: '#1e1e1c', transparent: true, opacity: 0.55 }))

    const box = new THREE.Group()
    scene.add(box)

    // 带墨线描边的纸板
    const board = (w: number, h: number, d: number, mat: THREE.Material) => {
      const geo = track(new THREE.BoxGeometry(w, h, d))
      const mesh = new THREE.Mesh(geo, mat)
      mesh.add(new THREE.LineSegments(track(new THREE.EdgesGeometry(geo)), ink))
      return mesh
    }

    const bottom = board(W, T, D, kraftInner)
    bottom.position.y = T / 2
    box.add(bottom)
    // 前后壁略高一点，正好托住前后盒盖，合上后不留缝
    const HF = H + T * 0.75
    const walls: [number, number, number, number, number, number][] = [
      [W, HF, T, 0, HF / 2, D / 2], // 前
      [W, HF, T, 0, HF / 2, -D / 2], // 后
      [T, H, D, -W / 2, H / 2, 0], // 左
      [T, H, D, W / 2, H / 2, 0], // 右
    ]
    for (const [w, h, d, x, y, z] of walls) {
      const m = board(w, h, d, kraft)
      m.position.set(x, y, z)
      box.add(m)
    }

    // 盒盖：铰链在上沿，绕边旋转
    const flap = (axis: 'x' | 'z', pos: THREE.Vector3, w: number, d: number, offset: THREE.Vector3) => {
      const hinge = new THREE.Group()
      hinge.position.copy(pos)
      const m = board(w, T, d, kraft)
      m.position.copy(offset)
      hinge.add(m)
      box.add(hinge)
      return { hinge, axis }
    }
    const sideLen = W * 0.32
    const left = flap('z', new THREE.Vector3(-W / 2, H, 0), sideLen, D, new THREE.Vector3(sideLen / 2, 0, 0))
    const right = flap('z', new THREE.Vector3(W / 2, H, 0), sideLen, D, new THREE.Vector3(-sideLen / 2, 0, 0))
    const front = flap('x', new THREE.Vector3(0, H + T * 1.2, D / 2), W, D / 2, new THREE.Vector3(0, 0, -D / 4))
    const back = flap('x', new THREE.Vector3(0, H + T * 1.2, -D / 2), W, D / 2, new THREE.Vector3(0, 0, D / 4))
    const setFlap = (f: typeof left, angle: number) => {
      if (f.axis === 'z') f.hinge.rotation.z = angle
      else f.hinge.rotation.x = angle
    }

    // 地面阴影
    const shadow = new THREE.Mesh(
      track(new THREE.PlaneGeometry(3.2, 2.6)),
      track(new THREE.MeshBasicMaterial({ map: track(shadowTexture()), transparent: true, depthWrite: false })),
    )
    shadow.rotation.x = -Math.PI / 2
    shadow.position.y = 0.001
    scene.add(shadow)

    // 朱印
    const sealMat = track(new THREE.MeshBasicMaterial({ map: track(sealTexture()), transparent: true, depthWrite: false }))
    const seal = new THREE.Mesh(track(new THREE.PlaneGeometry(0.62, 0.62)), sealMat)
    seal.rotation.set(-Math.PI / 2, 0, -0.16)
    seal.position.set(0.05, H + T * 2.6, 0.05)
    seal.visible = false
    box.add(seal)

    // 物品卡片（纹理异步生成）
    const cardMat = track(new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide }))
    const card = new THREE.Mesh(track(new THREE.PlaneGeometry(0.78, 0.78)), cardMat)
    card.visible = false
    box.add(card)

    let start = 0
    let stamped = false

    const frame = (now: number) => {
      if (disposed) return
      const t = now - start

      // 卡片：从空中带点转动落进盒里
      const pd = progress(t, TIMELINE.drop)
      card.position.set(0, 2.7 - (2.7 - 0.32) * easeOutBounce(pd), 0.05)
      card.rotation.set(-0.35 - 0.95 * easeOutCubic(pd), 0, 0.5 * (1 - pd))

      // 盒盖依次合上
      const ps = easeInOut(progress(t, TIMELINE.sides))
      setFlap(left, OPEN * (1 - ps))
      setFlap(right, -OPEN * (1 - ps))
      const pf = easeInOut(progress(t, TIMELINE.fronts))
      setFlap(front, OPEN * (1 - pf))
      setFlap(back, -OPEN * (1 - pf))

      // 朱印：从大到小砸下来
      const pst = progress(t, TIMELINE.stamp)
      seal.visible = t >= TIMELINE.stamp[0]
      seal.scale.setScalar(2.2 - 1.2 * easeOutBack(pst))
      sealMat.opacity = Math.min(1, pst * 2.5)
      if (!stamped && pst >= 0.55) {
        stamped = true
        haptic(18)
      }

      // 盖章瞬间整个盒子轻轻一沉
      const thud = stamped ? Math.max(0, 1 - (t - TIMELINE.stamp[0] - 190) / 260) : 0
      box.position.y = -0.05 * Math.sin(Math.min(1, thud) * Math.PI)
      box.rotation.y = -0.55 + 0.3 * easeOutCubic(clamp01(t / TIMELINE.done))

      renderer.render(scene, camera)
      if (t >= TIMELINE.done) {
        doneRef.current()
        return
      }
      raf = requestAnimationFrame(frame)
    }

    cardTexture(photo, iconSvg).then((tex) => {
      if (disposed) return tex.dispose()
      track(tex)
      cardMat.map = tex
      cardMat.needsUpdate = true
      card.visible = true
      start = performance.now()
      raf = requestAnimationFrame(frame)
    })

    return () => {
      disposed = true
      cancelAnimationFrame(raf)
      disposables.forEach((d) => d.dispose())
      renderer.domElement.remove()
    }
  }, [photo, iconSvg])

  return (
    <div className="ceremony">
      <div ref={host} className="ceremony-stage" />
      <p className="stamp-caption ceremony-caption">{caption}</p>
    </div>
  )
}
