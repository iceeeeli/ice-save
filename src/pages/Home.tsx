import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { Icon } from '../components/Icon'
import { ItemGrid, ItemTile, roomTone, stagger } from '../components/ItemBits'
import { Ink, vt } from '../components/motion'
import { ThemePicker } from '../components/ThemePicker'
import { Empty, ErrorBox, Loading, Sheet } from '../components/ui'
import { EntranceContext, greeting, haptic, solarTerm, useCycle, useFirstEntrance } from '../lib/motion'
import { childrenOf, descendantIds, fillOf } from '../lib/tree'
import { useAsync } from '../lib/useAsync'
import type { Item, StorageLocation } from '../types'

const HINTS = ['剪刀', '充电线', '护照', '备用钥匙', '玄关', '体温计', '冬季围巾']

export default function Home() {
  const [params, setParams] = useSearchParams()
  const keyword = params.get('q') ?? ''
  const [input, setInput] = useState(keyword)
  const [focused, setFocused] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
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

            <section className="rise" style={stagger(7)}>
              <SectionHead title="目次" count={rooms.length} unit="间" />
              <RoomIndex rooms={rooms} locations={locations} items={items} />
            </section>
          </>
        )}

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
