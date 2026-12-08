import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { BoxPlanner } from '../components/BoxPlanner'
import { Icon } from '../components/Icon'
import { ItemGrid, ItemTile, LocationPath, roomTone, stagger } from '../components/ItemBits'
import { Ink, vt } from '../components/motion'
import { ThemePicker } from '../components/ThemePicker'
import { Empty, ErrorBox, Loading, Sheet } from '../components/ui'
import { EntranceContext, greeting, haptic, solarTerm, useCycle, useFirstEntrance } from '../lib/motion'
import { normalizeDesign, type FurnitureKind } from '../lib/shelf'
import { childrenOf, descendantIds, fillOf } from '../lib/tree'
import { useAsync } from '../lib/useAsync'
import { errorText } from '../lib/util'
import type { Item, StorageLocation } from '../types'

const HINTS = ['剪刀', '充电线', '护照', '备用钥匙', '玄关', '体温计', '冬季围巾']

export default function Home() {
  const [params, setParams] = useSearchParams()
  const keyword = params.get('q') ?? ''
  const [input, setInput] = useState(keyword)
  const [focused, setFocused] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [tool, setTool] = useState<FurnitureKind | 'plan' | 'room' | null>(null)
  const hint = useCycle(HINTS.length, 2200, !input)
  const first = useFirstEntrance('home')

  useEffect(() => {
    const t = setTimeout(() => setParams(input.trim() ? { q: input.trim() } : {}, { replace: true }), 250)
    return () => clearTimeout(t)
  }, [input, setParams])

  const base = useAsync(() => Promise.all([api.listLocations(), api.listItems()]), [])
  const search = useAsync(() => (keyword ? api.listItems({ keyword }) : Promise.resolve([])), [keyword])

  const [locations, items] = base.data ?? [[], []]
  const rooms = childrenOf(locations, null)
  const recent = items.slice(0, 10)

  const now = new Date()
  const dateLine = `${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')}`

  return (
    <EntranceContext.Provider value={first}>
      <div className={`page home ${first ? '' : 'calm'}`}>
        <header className="masthead">
          <span className="masthead-date">
            {dateLine}
            <b>{solarTerm(now)}</b>
          </span>
          <button className="round-btn press" aria-label="主题与设置" onClick={() => setMenuOpen(true)}>
            <Icon name="more" size={20} />
          </button>
        </header>

        <h1 className="display hero-title">
          <Ink text={`${greeting(now)}，\n找什么？`} />
        </h1>

        <label className={`search rise ${focused ? 'focused' : ''}`} style={stagger(4)}>
          <Icon name="search" size={20} />
          <span className="search-field">
            <input
              type="search"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              aria-label="搜索物品"
            />
            {!input && (
              <span className="search-hint" aria-hidden="true">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={hint}
                    initial={{ y: 18, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: -18, opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 26 }}
                  >
                    {HINTS[hint]}…
                  </motion.span>
                </AnimatePresence>
              </span>
            )}
          </span>
          <i className="search-ink" />
        </label>

        {keyword ? (
          <section>
            <SectionHead title="找到" count={search.data?.length ?? 0} unit="件" />
            {search.loading ? (
              <Loading />
            ) : search.error ? (
              <ErrorBox message={search.error} onRetry={search.reload} />
            ) : search.data?.length ? (
              <ItemGrid items={search.data} locations={locations} />
            ) : (
              <Empty>
                <Icon name="search" size={40} className="shrug" />
                没有「{keyword}」
                <br />
                <Link to="/capture" viewTransition className="text-btn">
                  拍下来收好它 →
                </Link>
              </Empty>
            )}
          </section>
        ) : base.loading && !base.data ? (
          <Loading />
        ) : base.error ? (
          <ErrorBox message={base.error} onRetry={base.reload} />
        ) : (
          <>
            <section className="rise" style={stagger(5)}>
              <SectionHead title="最近" count={items.length} unit="件" />
              {recent.length ? (
                <div className="shelf">
                  {recent.map((item, i) => (
                    <ItemTile key={item.id} item={item} locations={locations} i={i + 6} />
                  ))}
                </div>
              ) : (
                <Empty>还空着。点下面的快门，收好第一件东西。</Empty>
              )}
            </section>

            <section className="rise" style={stagger(6)}>
              <SectionHead title="工具" count={5} unit="个" />
              <ol className="room-index">
                <li>
                  <Link to="/house" viewTransition>
                    <Icon name="home" size={18} className="ri-no" />
                    <span className="ri-name">全家视角</span>
                    <i className="ri-leader" />
                    <Icon name="chevron" size={16} className="ri-count" />
                  </Link>
                </li>
                <li>
                  <button onClick={() => setTool('room')}>
                    <Icon name="home" size={18} className="ri-no" />
                    <span className="ri-name">房间布局</span>
                    <i className="ri-leader" />
                    <Icon name="chevron" size={16} className="ri-count" />
                  </button>
                </li>
                <li>
                  <button onClick={() => setTool('shelf')}>
                    <Icon name="ruler" size={18} className="ri-no" />
                    <span className="ri-name">货架设计</span>
                    <i className="ri-leader" />
                    <Icon name="chevron" size={16} className="ri-count" />
                  </button>
                </li>
                <li>
                  <button onClick={() => setTool('cabinet')}>
                    <Icon name="box" size={18} className="ri-no" />
                    <span className="ri-name">柜子设计</span>
                    <i className="ri-leader" />
                    <Icon name="chevron" size={16} className="ri-count" />
                  </button>
                </li>
                <li>
                  <button onClick={() => setTool('plan')}>
                    <Icon name="plus" size={18} className="ri-no" />
                    <span className="ri-name">规划收纳箱</span>
                    <i className="ri-leader" />
                    <Icon name="chevron" size={16} className="ri-count" />
                  </button>
                </li>
              </ol>
            </section>

            <section className="rise" style={stagger(7)}>
              <SectionHead title="目次" count={rooms.length} unit="间" />
              <RoomIndex rooms={rooms} locations={locations} items={items} />
            </section>
          </>
        )}

        <Sheet open={tool === 'shelf' || tool === 'cabinet'} title={tool === 'cabinet' ? '柜子设计' : '货架设计'} onClose={() => setTool(null)}>
          <ShelfLauncher key={tool} kind={tool === 'cabinet' ? 'cabinet' : 'shelf'} locations={locations} />
        </Sheet>

        <Sheet open={tool === 'room'} title="房间布局" onClose={() => setTool(null)}>
          <p className="meta">选一个房间：量好尺寸、标上门窗，再把货架和柜子拖进去看看放哪合适。</p>
          <nav className="menu-links">
            {rooms.map((r) => (
              <Link key={r.id} to={`/room/${r.id}`} viewTransition>
                <span>
                  {r.name}
                  {r.plan && (
                    <small className="launcher-meta">
                      {' '}
                      · {r.plan.w}×{r.plan.d} · {r.plan.items.length} 件家具
                    </small>
                  )}
                </span>
                <Icon name="chevron" size={16} />
              </Link>
            ))}
          </nav>
        </Sheet>

        <Sheet open={tool === 'plan'} title="规划收纳箱" onClose={() => setTool(null)}>
          <BoxPlanner />
        </Sheet>

        <Sheet open={menuOpen} title="主题" onClose={() => setMenuOpen(false)}>
          <ThemePicker />
          <nav className="menu-links">
            <Link to="/guide" viewTransition onClick={() => setMenuOpen(false)}>
              收纳心法
              <Icon name="chevron" size={16} />
            </Link>
            <Link to="/settings" viewTransition onClick={() => setMenuOpen(false)}>
              设置
              <Icon name="chevron" size={16} />
            </Link>
          </nav>
        </Sheet>
      </div>
    </EntranceContext.Provider>
  )
}

/** 栏目头：中文小标题 + 右侧数量，下方一道墨线 */
function SectionHead({ title, count, unit }: { title: string; count: number; unit: string }) {
  return (
    <h2 className="section-head">
      <span>{title}</span>
      <span className="section-count">
        {count}
        <small>{unit}</small>
      </span>
    </h2>
  )
}

/** 房间「目次」：编号 · 房间名 · 点线 · 件数；按下时房间色从左侧铺入 */
function RoomIndex({ rooms, locations, items }: { rooms: StorageLocation[]; locations: StorageLocation[]; items: Item[] }) {
  return (
    <ol className="room-index">
      {rooms.map((room, i) => {
        const ids = descendantIds(locations, room.id)
        const count = items.filter((it) => it.locationId && ids.has(it.locationId)).length
        const crowded = locations.some((l) => ids.has(l.id) && fillOf(l, locations, items).over)
        return (
          <li key={room.id} className="rise" style={stagger(i + 8)}>
            <Link
              to={`/locations/${room.id}`}
              viewTransition
              style={{ ...vt(`loc-${room.id}`), ['--tone' as string]: roomTone(locations, room.id) }}
              onClick={() => haptic(8)}
            >
              <span className="ri-no">{String(i + 1).padStart(2, '0')}</span>
              <span className="ri-name">
                {room.name}
                {crowded && <i className="dot-shu" title="有位置超过七五一上限" />}
              </span>
              <i className="ri-leader" />
              <span className="ri-count">{count}</span>
            </Link>
          </li>
        )
      })}
    </ol>
  )
}

/** 货架设计入口：打开已有货架，或在某个房间新建一个 */
function ShelfLauncher({ kind, locations }: { kind: FurnitureKind; locations: StorageLocation[] }) {
  const nav = useNavigate()
  const rooms = childrenOf(locations, null)
  const shelves = locations.filter((l) => l.type === 'furniture')
  const [room, setRoom] = useState(rooms[0]?.id)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  async function create() {
    if (!room) return
    setBusy(true)
    setError(undefined)
    try {
      const created = await api.createLocation({
        parentId: room,
        name: kind === 'cabinet' ? '新柜子' : '新货架',
        type: 'furniture',
        visibility: kind === 'cabinet' ? 'hidden' : 'open',
      })
      nav(`/shelf/${created.id}?kind=${kind}`, { viewTransition: true })
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }

  return (
    <div className="fields">
      <div>
        <p className="field-label">新建一个，建在</p>
        <div className="chips launcher-rooms">
          {rooms.map((r) => (
            <button key={r.id} type="button" className={`chip press ${r.id === room ? 'active' : ''}`} onClick={() => setRoom(r.id)}>
              {r.name}
            </button>
          ))}
        </div>
      </div>
      {error && <ErrorBox message={error} />}
      <button className="btn-ink press" disabled={busy || !room} onClick={create}>
        {busy ? '正在建…' : kind === 'cabinet' ? '新建柜子，开始设计' : '新建货架，开始设计'}
      </button>

      {shelves.length > 0 && (
        <div>
          <p className="field-label">或者打开已有的</p>
          <nav className="menu-links">
            {shelves.map((s) => (
              <Link key={s.id} to={`/shelf/${s.id}`} viewTransition>
                <span>
                  <LocationPath locations={locations} id={s.id} last={2} />
                  {s.shelf && (
                    <small className="launcher-meta">
                      {' '}
                      · {normalizeDesign(s.shelf).kind === 'cabinet' ? '柜子' : '货架'} · {normalizeDesign(s.shelf).boxes.length} 个箱子
                    </small>
                  )}
                </span>
                <Icon name="chevron" size={16} />
              </Link>
            ))}
          </nav>
        </div>
      )}
    </div>
  )
}
