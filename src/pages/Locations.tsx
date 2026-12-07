import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../api'
import { Icon } from '../components/Icon'
import { FillBar, FillRing, ItemGrid, roomTone, RoomTile, stagger } from '../components/ItemBits'
import { LocationForm, type LocationDraft } from '../components/LocationForm'
import { vt } from '../components/motion'
import { Empty, ErrorBox, Loading, Sheet, TopBar } from '../components/ui'
import { CHILD_TYPE, TYPE_LABEL, VISIBILITY_LABEL, ZONE_LABEL } from '../lib/labels'
import { childrenOf, descendantIds, fillOf, pathOf } from '../lib/tree'
import { EntranceContext, useFirstEntrance } from '../lib/motion'
import { useAsync } from '../lib/useAsync'
import { errorText } from '../lib/util'

export default function Locations() {
  const { id } = useParams()
  const nav = useNavigate()
  const { data, error, loading, reload } = useAsync(() => Promise.all([api.listLocations(), api.listItems()]), [])
  const [sheet, setSheet] = useState<'add' | 'edit' | null>(null)
  const [formError, setFormError] = useState<string>()
  const first = useFirstEntrance(`loc:${id ?? 'root'}`)

  if (loading && !data) return <Loading />
  if (error || !data) return <ErrorBox message={error ?? '加载失败'} onRetry={reload} />

  const [locations, items] = data
  const current = id ? locations.find((l) => l.id === id) : undefined
  if (id && !current)
    return (
      <div className="page">
        <TopBar back />
        <Empty>这个位置不在了。</Empty>
      </div>
    )

  const path = pathOf(locations, id)
  const children = childrenOf(locations, id ?? null)
  const insideIds = id ? descendantIds(locations, id) : new Set<string>()
  const inside = items.filter((i) => i.locationId && insideIds.has(i.locationId))
  const fill = current ? fillOf(current, locations, items) : undefined
  const countIn = (locId: string) => {
    const ids = descendantIds(locations, locId)
    return items.filter((i) => i.locationId && ids.has(i.locationId)).length
  }

  async function submit(fn: () => Promise<unknown>) {
    setFormError(undefined)
    try {
      await fn()
      setSheet(null)
      reload()
      return true
    } catch (e) {
      setFormError(errorText(e))
      return false
    }
  }

  const newDraft: LocationDraft = current
    ? { name: '', type: CHILD_TYPE[current.type], visibility: current.visibility ?? 'hidden', zone: current.zone }
    : { name: '', type: 'room' }

  const addTile = (
    <button className="add-tile press" onClick={() => setSheet('add')}>
      <Icon name="plus" size={20} />
      {current ? '加一格' : '新房间'}
    </button>
  )

  const sheetEl = (
    <Sheet
      open={sheet !== null}
      title={sheet === 'edit' ? '编辑' : current ? `在「${current.name}」里加` : '新房间'}
      onClose={() => {
        setSheet(null)
        setFormError(undefined)
      }}
    >
      {formError && <ErrorBox message={formError} />}
      {sheet === 'add' && (
        <LocationForm
          initial={newDraft}
          submitText="加上"
          onSubmit={(v) => submit(() => api.createLocation({ ...v, parentId: id ?? null }))}
        />
      )}
      {sheet === 'edit' && current && (
        <LocationForm
          initial={current}
          submitText="保存"
          onSubmit={(v) => submit(() => api.updateLocation(current.id, v))}
          onDelete={async () => {
            if (await submit(() => api.deleteLocation(current.id))) {
              nav(current.parentId ? `/locations/${current.parentId}` : '/locations', { replace: true })
            }
          }}
        />
      )}
    </Sheet>
  )

  // ---------- 根：房间一览 ----------
  if (!current) {
    return (
      <EntranceContext.Provider value={first}>
      <div className={`page ${first ? '' : 'calm'}`}>
        <div className="home-top">
          <span className="eyebrow">
            {children.length} 个房间 · {items.length} 件
          </span>
        </div>
        <h1 className="display rise">房间</h1>
        <div className="rooms">
          {children.map((r, i) => (
            <RoomTile key={r.id} room={r} locations={locations} items={items} i={i + 1} />
          ))}
          {addTile}
        </div>
        {sheetEl}
      </div>
      </EntranceContext.Provider>
    )
  }

  // ---------- 某个位置 ----------
  const tags = [current.spec, current.visibility && VISIBILITY_LABEL[current.visibility], current.zone && ZONE_LABEL[current.zone]].filter(
    Boolean,
  )

  return (
    <EntranceContext.Provider value={first}>
    <div className={`page ${first ? '' : 'calm'}`}>
      <TopBar
        back
        right={
          <button className="round-btn press" aria-label="编辑位置" onClick={() => setSheet('edit')}>
            <Icon name="edit" size={18} />
          </button>
        }
      />

      <div className="loc-head" style={{ ...vt(`loc-${current.id}`), background: roomTone(locations, current.id) }}>
        <div>
          <span className="eyebrow">
            {path
              .slice(0, -1)
              .map((l) => l.name)
              .join(' · ') || TYPE_LABEL[current.type]}
          </span>
          <h1 className="display small">{current.name}</h1>
          {tags.length > 0 && <p className="meta">{tags.join(' · ')}</p>}
        </div>
        {fill && <FillRing fill={fill} />}
      </div>
      {fill?.over && (
        <p className="hint-shu">
          超过七五一的 {Math.round(fill.limit * 100)}%，该减一减了 · <Link to="/guide" viewTransition>为什么？</Link>
        </p>
      )}

      {(children.length > 0 || current.type !== 'box') && (
        <section>
          <h2 className="label">
            <span>里面</span>
          </h2>
          <div className="drawers">
            {children.map((l, i) => {
              const f = fillOf(l, locations, items)
              return (
                <Link
                  key={l.id}
                  to={`/locations/${l.id}`}
                  viewTransition
                  className="drawer-row rise press"
                  style={{ ...stagger(i + 1), ...vt(`loc-${l.id}`) }}
                >
                  <span className="drawer-row-name">
                    {l.name}
                    {f.over && <i className="dot-shu" />}
                  </span>
                  <span className="drawer-row-count">{countIn(l.id)}</span>
                  <FillBar fill={f} />
                </Link>
              )
            })}
            {addTile}
          </div>
        </section>
      )}

      <section>
        <h2 className="label">
          <span>东西</span>
          <small>{inside.length}</small>
        </h2>
        {inside.length ? <ItemGrid items={inside} locations={locations} /> : <Empty>还没放东西</Empty>}
      </section>

      {sheetEl}
    </div>
    </EntranceContext.Provider>
  )
}
