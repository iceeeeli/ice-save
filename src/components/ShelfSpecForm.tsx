import { useEffect, useState } from 'react'
import {
  columnRest,
  defaultInnerD,
  SEGMENT_LABEL,
  splitColumns,
  splitSegments,
  widthRest,
  type Column,
  type DoorKind,
  type SegmentKind,
  type ShelfDesign,
} from '../lib/shelf'
import { Segmented } from './ui'

const DOOR_OPTIONS: { value: DoorKind; label: string }[] = [
  { value: 'none', label: '无门' },
  { value: 'hinged', label: '对开门' },
  { value: 'sliding', label: '推拉门' },
]

/**
 * 家具规格（货架 / 柜子共用）。
 * - 外宽、板厚、列数变化 → 列宽重新平分
 * - 外深、门变化 → 内深跟着算（手动改过就不覆盖）
 * - 层高不自动改，每列有「均分」，并实时显示底座 / 超出
 */
export function ShelfSpecForm({ initial, onSubmit }: { initial: ShelfDesign; onSubmit: (d: ShelfDesign) => void }) {
  const [d, setD] = useState<ShelfDesign>(initial)
  const [innerDEdited, setInnerDEdited] = useState(false)
  const isCabinet = d.kind === 'cabinet'

  function patch(p: Partial<ShelfDesign>) {
    setD((cur) => ({ ...cur, ...p }))
  }

  function setOuter(key: 'w' | 'h' | 'd', v: number) {
    setD((cur) => {
      const outer = { ...cur.outer, [key]: v }
      const next = { ...cur, outer }
      if (key === 'w') next.columns = rewidth(cur.columns, outer.w, cur.board)
      if (key === 'd' && !innerDEdited) next.innerD = defaultInnerD(v, cur.doors)
      return next
    })
  }

  function setColumnCount(count: number) {
    count = Math.max(1, Math.min(4, count))
    setD((cur) => {
      let columns = cur.columns.slice(0, count)
      while (columns.length < count) columns.push({ w: 0, segments: splitSegments(cur.outer.h, cur.board, Array(4).fill('space')) })
      columns = rewidth(columns, cur.outer.w, cur.board)
      return { ...cur, columns }
    })
  }

  function setColumn(col: number, c: Column) {
    setD((cur) => ({ ...cur, columns: cur.columns.map((x, i) => (i === col ? c : x)) }))
  }

  function even(col: number, kinds?: SegmentKind[]) {
    const c = d.columns[col]
    setColumn(col, { ...c, segments: splitSegments(d.outer.h, d.board, kinds ?? c.segments.map((s) => s.kind)) })
  }

  const valid =
    [d.outer.w, d.outer.h, d.outer.d, d.board, d.innerD].every((x) => x > 0) &&
    d.columns.every((c) => c.w > 0 && c.segments.length > 0 && c.segments.every((s) => s.h > 0))
  const wr = valid ? widthRest(d) : 0
  const ok = valid && wr > -0.05 && d.columns.every((_, i) => columnRest(d, i) > -0.05)

  return (
    <form
      noValidate
      className="fields spec-form"
      onSubmit={(e) => {
        e.preventDefault()
        if (!ok) return
        // 删掉已经不存在的格、或变成抽屉的格里的箱子
        const boxes = d.boxes.filter((b) => {
          const s = d.columns[b.col]?.segments[b.seg]
          return s && s.kind !== 'drawer'
        })
        onSubmit({ ...d, boxes })
      }}
    >
      <fieldset>
        <legend>外尺寸</legend>
        <div className="spec-row">
          <Num label="宽" value={d.outer.w} onChange={(v) => setOuter('w', v)} />
          <Num label="高" value={d.outer.h} onChange={(v) => setOuter('h', v)} />
          <Num label="深" value={d.outer.d} onChange={(v) => setOuter('d', v)} />
        </div>
      </fieldset>

      <fieldset>
        <legend>结构</legend>
        <div className="spec-row">
          <Num
            label="板厚"
            value={d.board}
            onChange={(v) => setD((cur) => ({ ...cur, board: v, columns: rewidth(cur.columns, cur.outer.w, v) }))}
          />
          <Num label="内深" value={d.innerD} auto={!innerDEdited} onChange={(v) => (setInnerDEdited(true), patch({ innerD: v }))} />
          {isCabinet && (
            <div className="spec-num">
              <div className="stepper">
                <button type="button" onClick={() => setColumnCount(d.columns.length - 1)} aria-label="少一列">
                  −
                </button>
                <span>{d.columns.length}</span>
                <button type="button" onClick={() => setColumnCount(d.columns.length + 1)} aria-label="多一列">
                  +
                </button>
              </div>
              <span>列数</span>
            </div>
          )}
        </div>
        {isCabinet && (
          <Segmented
            options={DOOR_OPTIONS}
            value={d.doors}
            onChange={(doors) => setD((cur) => ({ ...cur, doors, innerD: innerDEdited ? cur.innerD : defaultInnerD(cur.outer.d, doors) }))}
          />
        )}
      </fieldset>

      {d.columns.length > 1 && (
        <fieldset>
          <legend>
            列宽 <small>按外宽自动平分，可改</small>
          </legend>
          <div className="spec-row">
            {d.columns.map((c, i) => (
              <Num key={i} label={`第 ${i + 1} 列`} value={c.w} onChange={(w) => setColumn(i, { ...c, w })} />
            ))}
          </div>
          {valid && Math.abs(wr) > 0.05 && <p className={`meta ${wr < 0 ? 'warn-text' : ''}`}>{wr < 0 ? `超出外宽 ${-wr} cm` : `还余 ${wr} cm`}</p>}
        </fieldset>
      )}

      {d.columns.map((c, col) => {
        const rest = valid ? columnRest(d, col) : 0
        return (
          <fieldset key={col}>
            <legend>
              {d.columns.length > 1 ? `第 ${col + 1} 列` : '每层内高'} <small>从上往下</small>
              <button type="button" className="text-btn" onClick={() => even(col)}>
                均分
              </button>
            </legend>
            <div className="seg-list">
              {c.segments.map((s, seg) => (
                <div key={seg} className="seg-row">
                  {isCabinet ? (
                    <div className="seg-kinds">
                      {(Object.keys(SEGMENT_LABEL) as SegmentKind[]).map((k) => (
                        <button
                          key={k}
                          type="button"
                          className={k === s.kind ? 'on' : ''}
                          onClick={() => setColumn(col, { ...c, segments: c.segments.map((x, j) => (j === seg ? { ...x, kind: k } : x)) })}
                        >
                          {SEGMENT_LABEL[k]}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <span className="seg-name">第 {seg + 1} 层</span>
                  )}
                  <Num
                    inline
                    value={s.h}
                    onChange={(h) => setColumn(col, { ...c, segments: c.segments.map((x, j) => (j === seg ? { ...x, h } : x)) })}
                  />
                  <small className="seg-unit">cm</small>
                  <button
                    type="button"
                    className="seg-del"
                    aria-label="删掉这一格"
                    disabled={c.segments.length <= 1}
                    onClick={() => even(col, c.segments.filter((_, j) => j !== seg).map((x) => x.kind))}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
            <div className="seg-foot">
              <button type="button" className="text-btn" onClick={() => even(col, [...c.segments.map((x) => x.kind), 'space'])}>
                + 加一{isCabinet ? '格' : '层'}
              </button>
              {valid && (
                <span className={`meta ${rest < -0.05 ? 'warn-text' : ''}`}>
                  {rest < -0.05 ? `超出外高 ${-rest} cm` : rest > 0.05 ? `底座 ${rest} cm` : '刚好填满'}
                </span>
              )}
            </div>
          </fieldset>
        )
      })}

      <div className="form-actions">
        <button type="submit" className="btn-ink press" disabled={!ok}>
          画出来
        </button>
      </div>
    </form>
  )
}

function rewidth(columns: Column[], outerW: number, board: number): Column[] {
  const widths = splitColumns(outerW, board, columns.length)
  return columns.map((c, i) => ({ ...c, w: widths[i] }))
}

/** 数字输入：自己保管输入中的文字（如「33.」），数值变了再同步 */
function Num({
  label,
  value,
  onChange,
  auto,
  inline,
}: {
  label?: string
  value: number
  onChange: (v: number) => void
  auto?: boolean
  inline?: boolean
}) {
  const [text, setText] = useState(fmt(value))
  useEffect(() => {
    if (Number(text) !== value || text.trim() === '') setText(fmt(value))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  const input = (
    <input
      type="number"
      inputMode="decimal"
      min={0}
      step="any"
      value={text}
      onChange={(e) => {
        setText(e.target.value)
        onChange(e.target.value.trim() === '' ? NaN : Number(e.target.value))
      }}
    />
  )
  if (inline) return <span className="seg-input">{input}</span>
  return (
    <label className={`spec-num ${auto ? 'auto' : ''}`}>
      {input}
      <span>{label}</span>
    </label>
  )
}

const fmt = (v: number) => (Number.isFinite(v) ? String(v) : '')
