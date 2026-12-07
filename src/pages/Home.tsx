import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, IS_MOCK } from '../api'
import { Icon } from '../components/Icon'
import { ItemGrid, ItemTile, LocationPath, RoomTile } from '../components/ItemBits'
import { Ink, Reveal } from '../components/motion'
import { ThemePicker } from '../components/ThemePicker'
import { Empty, ErrorBox, Loading, Sheet } from '../components/ui'
import { greeting, solarTerm, useCycle } from '../lib/motion'
import { childrenOf, fillOf } from '../lib/tree'
import { useAsync } from '../lib/useAsync'

const WEEK = ['日', '一', '二', '三', '四', '五', '六']
const HINTS = ['剪刀', '充电线', '护照', '备用钥匙', '玄关', '体温计', '冬季围巾']

export default function Home() {
  const [params, setParams] = useSearchParams()
  const keyword = params.get('q') ?? ''
  const [input, setInput] = useState(keyword)
  const [focused, setFocused] = useState(false)
  const [showCrowded, setShowCrowded] = useState(false)
  const [themeOpen, setThemeOpen] = useState(false)
  const hint = useCycle(HINTS.length, 2200, !input)

  useEffect(() => {
    const t = setTimeout(() => setParams(input.trim() ? { q: input.trim() } : {}, { replace: true }), 250)
    return () => clearTimeout(t)
  }, [input, setParams])

  const base = useAsync(() => Promise.all([api.listLocations(), api.listItems()]), [])
  const search = useAsync(() => (keyword ? api.listItems({ keyword }) : Promise.resolve([])), [keyword])

  const [locations, items] = base.data ?? [[], []]
  const rooms = childrenOf(locations, null)
  const recent = items.slice(0, 10)
  const crowded = locations.filter((l) => l.type !== 'room' && fillOf(l, locations, items).over)

  const now = new Date()
  const dateLine = `${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')} · 周${WEEK[now.getDay()]} · ${solarTerm(now)}`

  return (
    <div className="page">
      <div className="home-top">
        <span className="eyebrow">
          {dateLine}
          {IS_MOCK && <em> · 示例</em>}
        </span>
        <span className="topbar-right">
          <button className="round-btn press" aria-label="切换主题" onClick={() => setThemeOpen(true)}>
            <Icon name="palette" size={20} />
          </button>
          <Link to="/guide" viewTransition className="round-btn press" aria-label="收纳心法">
            <Icon name="book" size={20} />
          </Link>
          <Link to="/settings" viewTransition className="round-btn press" aria-label="设置">
            <Icon name="settings" size={20} />
          </Link>
        </span>
      </div>

      <h1 className="display">
        <Ink text={`${greeting(now)}，\n找什么？`} />
      </h1>

      <label className={`search rise ${focused ? 'focused' : ''}`} style={{ ['--i' as string]: 4 }}>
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
          {/* 轮换的示例提示：每个词从下往上换 */}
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
          <h2 className="label">
            <span>找到 {search.data?.length ?? 0} 件</span>
          </h2>
          {search.loading ? (
            <Loading />
          ) : search.error ? (
            <ErrorBox message={search.error} onRetry={search.reload} />
          ) : search.data?.length ? (
            <ItemGrid items={search.data} locations={locations} />
          ) : (
            <Empty>
              <span className="shrug">🫥</span>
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
          {crowded.length > 0 && (
            <div className="rise" style={{ ['--i' as string]: 5 }}>
              <button className="pill warn press" onClick={() => setShowCrowded((v) => !v)}>
                <i className="dot-shu" /> {crowded.length} 处有点满了
              </button>
              <AnimatePresence>
                {showCrowded && (
                  <motion.div
                    className="crowded"
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                  >
                    {crowded.map((l) => (
                      <Link key={l.id} to={`/locations/${l.id}`} viewTransition>
                        <LocationPath locations={locations} id={l.id} last={2} />
                        <Icon name="chevron" size={14} />
                      </Link>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          <section>
            <h2 className="label rise" style={{ ['--i' as string]: 5 }}>
              <span>最近收好的</span>
              <small>Recent</small>
            </h2>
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

          <Reveal>
            <h2 className="label">
              <span>房间</span>
              <small>Rooms</small>
            </h2>
            <div className="rooms">
              {rooms.map((r, i) => (
                <RoomTile key={r.id} room={r} locations={locations} items={items} i={i} />
              ))}
            </div>
          </Reveal>
        </>
      )}
      <Sheet open={themeOpen} title="换个心情" onClose={() => setThemeOpen(false)}>
        <ThemePicker />
      </Sheet>
    </div>
  )
}
