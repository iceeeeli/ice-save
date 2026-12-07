import { useEffect, useState } from 'react'
import { childrenOf, pathOf } from '../lib/tree'
import type { StorageLocation } from '../types'
import { Icon } from './Icon'
import { Sheet } from './ui'

/** 逐级下钻选择位置 */
export function LocationPicker({
  open,
  locations,
  initialId,
  title = '放到哪里？',
  onClose,
  onPick,
}: {
  open: boolean
  locations: StorageLocation[]
  initialId?: string | null
  title?: string
  onClose: () => void
  onPick: (id: string) => void
}) {
  const [cur, setCur] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    const path = pathOf(locations, initialId)
    setCur(path.length >= 2 ? path[path.length - 2].id : null)
  }, [open, initialId, locations])

  const path = pathOf(locations, cur)
  const children = childrenOf(locations, cur)
  const curLoc = path.at(-1)

  return (
    <Sheet open={open} title={title} onClose={onClose}>
      <div className="crumbs">
        <button className={cur === null ? 'on' : ''} onClick={() => setCur(null)}>
          全部
        </button>
        {path.map((l) => (
          <button key={l.id} className={l.id === cur ? 'on' : ''} onClick={() => setCur(l.id)}>
            {l.name}
          </button>
        ))}
      </div>

      <div className="pick-list" key={cur ?? 'root'}>
        {children.map((l, i) => {
          const hasChildren = locations.some((c) => c.parentId === l.id)
          return (
            <div key={l.id} className="pick-row rise" style={{ ['--i' as string]: i }}>
              <button className="pick-name" onClick={() => (hasChildren ? setCur(l.id) : onPick(l.id))}>
                {l.name}
                {l.spec && <small>{l.spec}</small>}
              </button>
              {hasChildren ? (
                <button className="round-btn press" onClick={() => setCur(l.id)} aria-label={`进入${l.name}`}>
                  <Icon name="chevron" size={18} />
                </button>
              ) : (
                <button className="pill press" onClick={() => onPick(l.id)}>
                  放这里
                </button>
              )}
            </div>
          )
        })}
        {!children.length && <div className="empty">没有更细的位置了</div>}
      </div>

      {curLoc && curLoc.type !== 'room' && (
        <button className="btn-ink press" onClick={() => onPick(curLoc.id)}>
          就放在「{curLoc.name}」
        </button>
      )}
    </Sheet>
  )
}
