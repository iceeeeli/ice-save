import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../api'
import { Icon } from '../components/Icon'
import { BoxPlanner } from '../components/BoxPlanner'
import { FillBar, FillRing, ItemGrid, roomTone, RoomTile, stagger } from '../components/ItemBits'
import { LocationForm, type LocationDraft } from '../components/LocationForm'
import { vt } from '../components/motion'
import { Empty, ErrorBox, Loading, Sheet, TopBar } from '../components/ui'
import { boxCapacity, type BoxPlan, type InnerSize } from '../lib/boxPlan'
import { normalizeDesign } from '../lib/shelf'
import { CHILD_TYPE, TYPE_LABEL, VISIBILITY_LABEL, ZONE_LABEL } from '../lib/labels'
import { childrenOf, descendantIds, fillOf, pathOf } from '../lib/tree'
import { EntranceContext, useFirstEntrance } from '../lib/motion'
import { useAsync } from '../lib/useAsync'
import { errorText } from '../lib/util'

export default function Locations() {
  const { id } = useParams()
  const nav = useNavigate()
  const { data, error, loading, reload } = useAsync(() => Promise.all([api.listLocations(), api.listItems()]), [])
  const [sheet, setSheet] = useState<'add' | 'edit' | 'plan' | null>(null)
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

  // 同一家具里其它层已经放了几个收纳盒（取最常见的个数），规划时优先保持一致
  const siblingBoxCount = (() => {
    if (!current) return undefined
    const counts = childrenOf(locations, current.parentId)
      .filter((s) => s.id !== current.id)
      .map((s) => childrenOf(locations, s.id).filter((c) => c.type === 'box').length)
      .filter((n) => n > 0)
    if (!counts.length) return undefined
    const freq = new Map<number, number>()
    counts.forEach((n) => freq.set(n, (freq.get(n) ?? 0) + 1))
    return [...freq.entries()].sort((a, b) => b[1] - a[1])[0][0]
  })()

  /** 保存尺寸；选了方案就按方案建出收纳盒 */
  async function savePlan(inner: InnerSize, plan: BoxPlan | null) {
    if (!current) return
    await api.updateLocation(current.id, { inner })
    if (!plan) return
    const bw = plan.width.max
    const bh = plan.height.max
    const bd = plan.depth.max
    const { maxSize, capacity } = boxCapacity(bw, bh, bd)
    const start = children.filter((c) => c.type === 'box').length
    for (let i = 1; i <= plan.count; i++) {
      await api.createLocation({
        parentId: current.id,
        name: `收纳盒 ${start + i}`,
        type: 'box',
        spec: `约 ${bw}×${bh}×${bd} cm`,
        visibility: current.visibility,
        zone: current.zone,
        capacity,
        maxSize,
      })
    }
  }

  const newDraft: LocationDraft = current
    ? { name: '', type: CHILD_TYPE[current.type], visibility: current.visibility ?? 'hidden', zone: current.zone }
    : { name: '', type: 'room' }

  const addTile = (
    <>
      <button className="add-tile press" onClick={() => setSheet('add')}>
        <Icon name="plus" size={20} />
        {current ? '加一格' : '新房间'}
      </button>
      {current?.type === 'room' && (
        <button className="add-tile press" onClick={newShelf}>
          <Icon name="ruler" size={20} />
          设计一个货架
        </button>
      )}
    </>
  )

  /** 在当前房间新建一个货架，直接进设计页 */
  async function newShelf() {
    if (!current) return
    try {
      const shelf = await api.createLocation({ parentId: current.id, name: '新货架', type: 'furniture', visibility: 'open' })
      nav(`/shelf/${shelf.id}`, { viewTransition: true })
    } catch (e) {
      setFormError(errorText(e))
    }
  }

  const sheetEl = (
    <Sheet
      open={sheet !== null}
      title={sheet === 'edit' ? '编辑' : sheet === 'plan' ? '规划收纳箱' : current ? `在「${current.name}」里加` : '新房间'}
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
      {sheet === 'plan' && current && (
        <BoxPlanner
          location={current}
          preferCount={siblingBoxCount}
          existingChildren={children.length}
          onSave={(inner, plan) => submit(() => savePlan(inner, plan))}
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

      {current.type === 'room' && (
        <Link to={`/room/${current.id}`} viewTransition className="plan-entry press">
          <Icon name="home" size={20} />
          <span>
            {current.plan ? (
              <>
                {current.plan.w}×{current.plan.d} cm · {current.plan.items.length} 件家具
                <small>房间布局</small>
              </>
            ) : (
              '画出房间，看看货架放哪合适'
            )}
          </span>
          <Icon name="chevron" size={16} />
        </Link>
      )}

      {current.type === 'furniture' && (
        <Link to={`/shelf/${current.id}`} viewTransition className="plan-entry press">
          <Icon name="ruler" size={20} />
          <span>
            {current.shelf ? (
              (() => {
                const s = normalizeDesign(current.shelf)
                return (
                  <>
                    外 {s.outer.w}×{s.outer.h}×{s.outer.d} ·{' '}
                    {s.columns.length > 1 ? `${s.columns.length} 列` : `${s.columns[0].segments.length} 层`} · {s.boxes.length} 个箱子
                    <small>{s.kind === 'cabinet' ? '柜子设计' : '货架设计'}</small>
                  </>
                )
              })()
            ) : (
              '画出这件家具，摆摆收纳箱'
            )}
          </span>
          <Icon name="chevron" size={16} />
        </Link>
      )}

      {current.type === 'slot' && (
        <button className="plan-entry press" onClick={() => setSheet('plan')}>
          <Icon name="ruler" size={20} />
          <span>
            {current.inner ? (
              <>
                内宽 {current.inner.w} · 高 {current.inner.h} · 深 {current.inner.d} cm
                <small>规划收纳箱</small>
              </>
            ) : (
              '量一量，规划收纳箱'
            )}
          </span>
          <Icon name="chevron" size={16} />
        </button>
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
