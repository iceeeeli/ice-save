import { useState } from 'react'
import { options, SIZE_LABEL, TYPE_LABEL, VISIBILITY_LABEL, ZONE_LABEL } from '../lib/labels'
import type { ItemSize, LocationType, StorageLocation, Visibility, Zone } from '../types'
import { Icon } from './Icon'
import { Segmented } from './ui'

export type LocationDraft = Pick<StorageLocation, 'name' | 'type' | 'spec' | 'visibility' | 'zone' | 'capacity' | 'maxSize' | 'note'>

export function LocationForm({
  initial,
  submitText,
  onSubmit,
  onDelete,
}: {
  initial: LocationDraft
  submitText: string
  onSubmit: (v: LocationDraft) => Promise<unknown>
  onDelete?: () => Promise<unknown>
}) {
  const [v, setV] = useState<LocationDraft>(initial)
  const [more, setMore] = useState(false)
  const [busy, setBusy] = useState(false)
  const set = <K extends keyof LocationDraft>(k: K, val: LocationDraft[K]) => setV((p) => ({ ...p, [k]: val }))
  const isRoom = v.type === 'room'

  async function run(fn: () => Promise<unknown>) {
    setBusy(true)
    try {
      await fn()
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      className="fields"
      onSubmit={(e) => {
        e.preventDefault()
        if (v.name.trim()) run(() => onSubmit({ ...v, name: v.name.trim(), spec: v.spec?.trim() || undefined }))
      }}
    >
      <input
        className="big-input"
        autoFocus
        value={v.name}
        onChange={(e) => set('name', e.target.value)}
        placeholder="叫它什么？"
        aria-label="名称"
      />

      <Segmented<LocationType> options={options(TYPE_LABEL)} value={v.type} onChange={(t) => set('type', t)} />

      {!isRoom && (
        <>
          <button type="button" className={`fold-toggle ${more ? 'open' : ''}`} onClick={() => setMore((m) => !m)}>
            规格 · 七五一 · 容量
            <Icon name="chevron" size={16} />
          </button>

          {more && (
            <div className="fold fields">
              <label className="field">
                <span className="field-label">规格</span>
                <input value={v.spec ?? ''} onChange={(e) => set('spec', e.target.value)} placeholder="PP 盒 15×22×8 cm" />
              </label>
              <div className="field">
                <span className="field-label">收纳方式</span>
                <Segmented<Visibility> options={options(VISIBILITY_LABEL)} value={v.visibility} onChange={(x) => set('visibility', x)} />
              </div>
              <div className="field">
                <span className="field-label">取用位置</span>
                <Segmented<Zone> options={options(ZONE_LABEL)} value={v.zone} onChange={(x) => set('zone', x)} />
              </div>
              <label className="field">
                <span className="field-label">大约能放几件</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={v.capacity ?? ''}
                  onChange={(e) => set('capacity', e.target.value ? Math.max(0, Number(e.target.value)) : undefined)}
                  placeholder="不填则不算占用"
                />
              </label>
              <div className="field">
                <span className="field-label">最大放得下</span>
                <Segmented<ItemSize> options={options(SIZE_LABEL)} value={v.maxSize} onChange={(x) => set('maxSize', x)} />
              </div>
            </div>
          )}
        </>
      )}

      <div className="form-actions">
        {onDelete && (
          <button type="button" className="text-btn danger" disabled={busy} onClick={() => run(onDelete)}>
            删除
          </button>
        )}
        <button type="submit" className="btn-ink press" disabled={busy || !v.name.trim()}>
          {submitText}
        </button>
      </div>
    </form>
  )
}
