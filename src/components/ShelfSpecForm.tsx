import { useState } from 'react'
import { deriveInner, plinth, type ShelfDesign } from '../lib/shelf'

const num = (s: string) => (s.trim() === '' ? NaN : Number(s))

/**
 * 货架规格：外宽 / 外高 / 外深、板厚、层数 → 自动算内宽 / 内深 / 均分层高。
 * 某一项手动改过，就不再自动覆盖它。
 */
export function ShelfSpecForm({ initial, onSubmit }: { initial: ShelfDesign; onSubmit: (d: ShelfDesign) => void }) {
  const [ow, setOw] = useState(String(initial.outer.w))
  const [oh, setOh] = useState(String(initial.outer.h))
  const [od, setOd] = useState(String(initial.outer.d))
  const [board, setBoard] = useState(String(initial.board))
  const [count, setCount] = useState(initial.layers.length)
  const [innerW, setInnerW] = useState<string | null>(null)
  const [innerD, setInnerD] = useState<string | null>(null)
  const [layers, setLayers] = useState<string[] | null>(null)

  const outer = { w: num(ow), h: num(oh), d: num(od) }
  const t = num(board)
  const valid = [outer.w, outer.h, outer.d, t].every((x) => x > 0) && count > 0
  const auto = valid ? deriveInner(outer, t, count) : { innerW: 0, innerD: 0, layers: [] as number[] }

  // 手动改过的用手动值，没改过的跟着外尺寸走
  const finalInnerW = innerW !== null ? num(innerW) : auto.innerW
  const finalInnerD = innerD !== null ? num(innerD) : auto.innerD
  const finalLayers = layers && layers.length === count ? layers.map(num) : auto.layers

  const draft: ShelfDesign = { ...initial, outer, board: t, innerW: finalInnerW, innerD: finalInnerD, layers: finalLayers }
  const rest = valid ? plinth(draft) : 0
  const ok = valid && finalInnerW > 0 && finalInnerD > 0 && finalLayers.every((h) => h > 0) && rest > -0.05

  function setLayerCount(n: number) {
    setCount(Math.max(1, Math.min(10, n)))
    setLayers(null)
  }

  function setLayer(i: number, v: string) {
    const base = layers && layers.length === count ? layers : auto.layers.map(String)
    setLayers(base.map((x, j) => (j === i ? v : x)))
  }

  return (
    <form
      noValidate
      className="fields spec-form"
      onSubmit={(e) => {
        e.preventDefault()
        if (!ok) return
        // 层数变少时，去掉多出来那几层上的箱子
        onSubmit({ ...draft, boxes: draft.boxes.filter((b) => b.layer < count) })
      }}
    >
      <fieldset>
        <legend>外尺寸</legend>
        <div className="spec-row">
          <Num label="宽" value={ow} onChange={setOw} />
          <Num label="高" value={oh} onChange={setOh} />
          <Num label="深" value={od} onChange={setOd} />
        </div>
      </fieldset>

      <fieldset>
        <legend>结构</legend>
        <div className="spec-row">
          <Num label="板厚" value={board} onChange={setBoard} />
          <div className="spec-num">
            <div className="stepper">
              <button type="button" onClick={() => setLayerCount(count - 1)} aria-label="少一层">
                −
              </button>
              <span>{count}</span>
              <button type="button" onClick={() => setLayerCount(count + 1)} aria-label="多一层">
                +
              </button>
            </div>
            <span>层数</span>
          </div>
        </div>
      </fieldset>

      <fieldset>
        <legend>
          内尺寸 <small>按外尺寸自动算，可改</small>
        </legend>
        <div className="spec-row">
          <Num label="内宽" value={innerW ?? String(auto.innerW)} onChange={setInnerW} auto={innerW === null} />
          <Num label="内深" value={innerD ?? String(auto.innerD)} onChange={setInnerD} auto={innerD === null} />
        </div>
      </fieldset>

      <fieldset>
        <legend>
          每层内高 <small>从上往下</small>
          {layers && (
            <button type="button" className="text-btn" onClick={() => setLayers(null)}>
              重新均分
            </button>
          )}
        </legend>
        <div className="spec-layers">
          {finalLayers.map((h, i) => (
            <label key={i} className="spec-layer">
              <span>第 {i + 1} 层</span>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                value={layers && layers.length === count ? layers[i] : String(h)}
                onChange={(e) => setLayer(i, e.target.value)}
              />
              <small>cm</small>
            </label>
          ))}
        </div>
        {valid && (
          <p className={`meta ${rest < -0.05 ? 'warn-text' : ''}`}>
            {rest < -0.05 ? `层高加起来超出外高 ${Math.abs(rest)} cm` : rest > 0.05 ? `底座高 ${rest} cm` : '层高刚好填满'}
          </p>
        )}
      </fieldset>

      <div className="form-actions">
        <button type="submit" className="btn-ink press" disabled={!ok}>
          画出来
        </button>
      </div>
    </form>
  )
}

function Num({
  label,
  value,
  onChange,
  step = 'any',
  auto,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  step?: string
  auto?: boolean
}) {
  return (
    <label className={`spec-num ${auto ? 'auto' : ''}`}>
      <input type="number" inputMode="decimal" min={0} step={step} value={value} onChange={(e) => onChange(e.target.value)} />
      <span>{label}</span>
    </label>
  )
}
