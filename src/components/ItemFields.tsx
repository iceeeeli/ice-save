import { CATEGORIES, FREQUENCY_LABEL, options, SIZE_LABEL } from '../lib/labels'
import type { Frequency, ItemSize } from '../types'
import { Segmented } from './ui'

export interface ItemDraft {
  name: string
  category: string
  size: ItemSize
  frequency: Frequency
  quantity: number
  note: string
  tags: string[]
}

export function ItemFields({ value, onChange, withName = true }: { value: ItemDraft; onChange: (v: ItemDraft) => void; withName?: boolean }) {
  const set = <K extends keyof ItemDraft>(k: K, v: ItemDraft[K]) => onChange({ ...value, [k]: v })
  const categories = CATEGORIES.includes(value.category) ? CATEGORIES : [value.category, ...CATEGORIES]

  return (
    <div className="fields">
      {withName && (
        <input className="big-input" value={value.name} onChange={(e) => set('name', e.target.value)} placeholder="这是什么？" aria-label="名称" />
      )}

      <div className="chips">
        {categories.map((c) => (
          <button
            key={c}
            type="button"
            className={`chip press ${c === value.category ? 'active' : ''}`}
            onClick={() => set('category', c)}
          >
            {c}
          </button>
        ))}
      </div>

      <Segmented options={options(FREQUENCY_LABEL)} value={value.frequency} onChange={(v) => set('frequency', v)} />
      <Segmented options={options(SIZE_LABEL)} value={value.size} onChange={(v) => set('size', v)} />

      <div className="field-inline">
        <span className="field-label">数量</span>
        <div className="stepper">
          <button type="button" onClick={() => set('quantity', Math.max(1, value.quantity - 1))} aria-label="减少">
            −
          </button>
          <span>{value.quantity}</span>
          <button type="button" onClick={() => set('quantity', value.quantity + 1)} aria-label="增加">
            +
          </button>
        </div>
      </div>

      <input value={value.note} onChange={(e) => set('note', e.target.value)} placeholder="备注（可选）" aria-label="备注" />
    </div>
  )
}
