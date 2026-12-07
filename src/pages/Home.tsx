import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, IS_MOCK } from '../api'
import { Icon } from '../components/Icon'
import { ItemGrid, ItemTile, LocationPath, RoomTile } from '../components/ItemBits'
import { Empty, ErrorBox, Loading } from '../components/ui'
import { childrenOf, fillOf } from '../lib/tree'
import { useAsync } from '../lib/useAsync'

const WEEK = ['日', '一', '二', '三', '四', '五', '六']

export default function Home() {
  const [params, setParams] = useSearchParams()
  const keyword = params.get('q') ?? ''
  const [input, setInput] = useState(keyword)
  const [showCrowded, setShowCrowded] = useState(false)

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
  const dateLine = `${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')} · 周${WEEK[now.getDay()]}`

  return (
    <div className="page">
      <div className="home-top">
        <span className="eyebrow">
          {dateLine}
          {IS_MOCK && <em> · 示例</em>}
        </span>
        <span className="topbar-right">
          <Link to="/guide" className="round-btn press" aria-label="收纳心法">
            <Icon name="book" size={20} />
          </Link>
          <Link to="/settings" className="round-btn press" aria-label="设置">
            <Icon name="settings" size={20} />
          </Link>
        </span>
      </div>

      <h1 className="display rise">
        今天，
        <br />
        找什么？
      </h1>

      <label className="search rise" style={{ ['--i' as string]: 1 }}>
        <Icon name="search" size={20} />
        <input type="search" value={input} onChange={(e) => setInput(e.target.value)} placeholder="剪刀、充电线、玄关…" />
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
              没有「{keyword}」
              <br />
              <Link to="/capture" className="text-btn">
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
            <div className="rise" style={{ ['--i' as string]: 2 }}>
              <button className="pill warn press" onClick={() => setShowCrowded((v) => !v)}>
                <i className="dot-shu" /> {crowded.length} 处有点满了
              </button>
              {showCrowded && (
                <div className="crowded fold">
                  {crowded.map((l) => (
                    <Link key={l.id} to={`/locations/${l.id}`}>
                      <LocationPath locations={locations} id={l.id} last={2} />
                      <Icon name="chevron" size={14} />
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}

          <section>
            <h2 className="label">
              <span>最近收好的</span>
              <small>Recent</small>
            </h2>
            {recent.length ? (
              <div className="shelf">
                {recent.map((item, i) => (
                  <ItemTile key={item.id} item={item} locations={locations} i={i + 2} />
                ))}
              </div>
            ) : (
              <Empty>还空着。点下面的快门，收好第一件东西。</Empty>
            )}
          </section>

          <section>
            <h2 className="label">
              <span>房间</span>
              <small>Rooms</small>
            </h2>
            <div className="rooms">
              {rooms.map((r, i) => (
                <RoomTile key={r.id} room={r} locations={locations} items={items} i={i + 4} />
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  )
}
