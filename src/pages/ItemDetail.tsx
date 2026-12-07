import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../api'
import { Icon } from '../components/Icon'
import { ItemFields, type ItemDraft } from '../components/ItemFields'
import { ItemThumb, LocationPath, roomTone } from '../components/ItemBits'
import { LocationPicker } from '../components/LocationPicker'
import { ErrorBox, Loading, Stamp, TopBar } from '../components/ui'
import { FREQUENCY_LABEL, SIZE_LABEL } from '../lib/labels'
import { pathOf } from '../lib/tree'
import { useAsync } from '../lib/useAsync'
import { errorText, timeAgo } from '../lib/util'
import type { ItemLog, StorageLocation } from '../types'

export default function ItemDetail() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const { data, error, loading, reload } = useAsync(
    () => Promise.all([api.getItem(id), api.listLocations(), api.listLogs({ itemId: id })]),
    [id],
  )
  const [editing, setEditing] = useState<ItemDraft>()
  const [moving, setMoving] = useState(false)
  const [busy, setBusy] = useState(false)
  const [stamp, setStamp] = useState<string>()
  const [actionError, setActionError] = useState<string>()

  if (loading && !data) return <Loading />
  if (error || !data)
    return (
      <div className="page">
        <TopBar back />
        <ErrorBox message={error ?? '加载失败'} onRetry={reload} />
      </div>
    )

  const [item, locations, logs] = data
  const path = pathOf(locations, item.locationId)

  async function act(fn: () => Promise<unknown>) {
    setBusy(true)
    setActionError(undefined)
    try {
      await fn()
      reload()
      return true
    } catch (e) {
      setActionError(errorText(e))
      return false
    } finally {
      setBusy(false)
    }
  }

  async function saveEdit() {
    if (!editing || !editing.name.trim()) return
    const ok = await act(() => api.updateItem(id, { ...editing, name: editing.name.trim(), note: editing.note.trim() || undefined }))
    if (ok) setEditing(undefined)
  }

  async function remove() {
    if (!confirm(`不要「${item.name}」了？记录会一起删掉。`)) return
    if (await act(() => api.deleteItem(id))) nav('/', { replace: true })
  }

  async function move(to: string) {
    setMoving(false)
    if (await act(() => api.moveItem(id, to))) {
      setStamp('换好了')
      setTimeout(() => setStamp(undefined), 1000)
    }
  }

  return (
    <div className="page detail">
      <div className="hero" style={{ background: roomTone(locations, item.locationId) }}>
        <TopBar
          back
          right={
            !editing && (
              <button
                className="round-btn press"
                aria-label="编辑"
                onClick={() =>
                  setEditing({
                    name: item.name,
                    category: item.category,
                    size: item.size,
                    frequency: item.frequency,
                    quantity: item.quantity,
                    note: item.note ?? '',
                    tags: item.tags,
                  })
                }
              >
                <Icon name="edit" size={18} />
              </button>
            )
          }
        />
        <div className="hero-thumb rise">
          <ItemThumb item={item} size={168} />
        </div>
      </div>

      {actionError && <ErrorBox message={actionError} />}

      {editing ? (
        <section className="fold">
          <ItemFields value={editing} onChange={setEditing} />
          <div className="form-actions">
            <button className="text-btn danger" onClick={remove} disabled={busy}>
              删除
            </button>
            <button className="text-btn" onClick={() => setEditing(undefined)} disabled={busy}>
              取消
            </button>
            <button className="btn-ink press" onClick={saveEdit} disabled={busy || !editing.name.trim()}>
              保存
            </button>
          </div>
        </section>
      ) : (
        <>
          <div className="rise" style={{ ['--i' as string]: 1 }}>
            <h1 className="display small">
              {item.name}
              {item.quantity > 1 && <small> ×{item.quantity}</small>}
            </h1>
            <p className="meta">
              {item.category} · {FREQUENCY_LABEL[item.frequency]}用 · {SIZE_LABEL[item.size]}
              {item.tags.map((t) => ` · #${t}`).join('')}
            </p>
            {item.note && <p className="note">{item.note}</p>}
          </div>

          <section className="rise" style={{ ['--i' as string]: 2 }}>
            <h2 className="label">
              <span>在</span>
            </h2>
            {path.length ? (
              <ol className="address">
                {path.map((l, i) => (
                  <li key={l.id} className={i === path.length - 1 ? 'last' : ''}>
                    <Link to={`/locations/${l.id}`}>{l.name}</Link>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="muted">还没放好</p>
            )}
            <button className="pill press" onClick={() => setMoving(true)} disabled={busy}>
              <Icon name="move" size={16} /> 换个地方
            </button>
          </section>

          <section className="rise" style={{ ['--i' as string]: 3 }}>
            <h2 className="label">
              <span>足迹</span>
              <small>History</small>
            </h2>
            <ul className="trail">
              {logs.map((log) => (
                <TrailEntry key={log.id} log={log} locations={locations} />
              ))}
            </ul>
          </section>
        </>
      )}

      <LocationPicker
        open={moving}
        title={`「${item.name}」换到`}
        locations={locations}
        initialId={item.locationId}
        onClose={() => setMoving(false)}
        onPick={move}
      />

      {stamp && <Stamp caption={stamp} />}
    </div>
  )
}

function TrailEntry({ log, locations }: { log: ItemLog; locations: StorageLocation[] }) {
  return (
    <li>
      <time>{timeAgo(log.at)}</time>
      <span>
        {log.type === 'create' && (
          <>
            放进 <LocationPath locations={locations} id={log.toLocationId} last={2} />
          </>
        )}
        {log.type === 'move' && (
          <>
            → <LocationPath locations={locations} id={log.toLocationId} last={2} />
          </>
        )}
        {log.type === 'edit' && log.note}
      </span>
    </li>
  )
}
