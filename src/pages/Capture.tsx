import { motion, type PanInfo } from 'motion/react'
import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, IS_MOCK } from '../api'
import { ItemFields, type ItemDraft } from '../components/ItemFields'
import { ItemThumb, roomTone } from '../components/ItemBits'
import { LocationPicker } from '../components/LocationPicker'
import { CountUp, Ink, vt } from '../components/motion'
import { SaveCeremony } from '../components/SaveCeremony'
import { ErrorBox, Overlay, TopBar } from '../components/ui'
import { Svg } from '../components/Svg'
import { compressImage } from '../lib/image'
import { ITEM_ICONS, itemIconSvg } from '../lib/itemIcons'
import { FREQUENCY_LABEL } from '../lib/labels'
import { haptic, useCycle } from '../lib/motion'
import { pathOf } from '../lib/tree'
import { errorText } from '../lib/util'
import type { StorageLocation, Suggestion } from '../types'

type Step = 'pick' | 'recognizing' | 'confirm'

const THINKING = ['看看这是什么…', '对一对形状…', '想想放哪儿…']

export default function Capture() {
  const nav = useNavigate()
  const [step, setStep] = useState<Step>('pick')
  const [photo, setPhoto] = useState<string>()
  const [icon, setIcon] = useState<string>()
  const [iconSvg, setIconSvg] = useState<string>()
  const [draft, setDraft] = useState<ItemDraft>()
  const [confidence, setConfidence] = useState(0)
  const [editing, setEditing] = useState(false)
  const [locations, setLocations] = useState<StorageLocation[]>([])
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [chosen, setChosen] = useState<string | null>(null)
  const [swipeDir, setSwipeDir] = useState(0)
  const customRef = useRef<string | null>(null)
  const draggedRef = useRef(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [savedId, setSavedId] = useState<string>()
  const [flash, setFlash] = useState(0)
  const [error, setError] = useState<string>()
  const cameraInput = useRef<HTMLInputElement>(null)
  const albumInput = useRef<HTMLInputElement>(null)
  const thinking = useCycle(THINKING.length, 600, step === 'recognizing')

  useEffect(() => {
    api.listLocations().then(setLocations, (e) => setError(errorText(e)))
  }, [])

  // 进入确认步骤就预取 3D 分包，点「收好」时动画能立刻开始
  useEffect(() => {
    if (step === 'confirm') import('../components/BoxCeremony3D').catch(() => {})
  }, [step])

  async function recognize(photoData?: string) {
    setFlash((f) => f + 1)
    haptic(12)
    setPhoto(photoData)
    setStep('recognizing')
    setError(undefined)
    try {
      const rec = await api.recognize(photoData)
      setIcon(photoData ? undefined : rec.icon)
      setConfidence(rec.confidence)
      setDraft({ name: rec.name, category: rec.category, size: rec.size, frequency: rec.frequency, quantity: 1, note: '', tags: rec.tags })
      setStep('confirm')
      haptic(8)
    } catch (e) {
      setError(`识别失败：${errorText(e)}`)
      setStep('pick')
    }
  }

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      await recognize(await compressImage(file))
    } catch (err) {
      setError(errorText(err))
    }
  }

  const suggestKey = draft ? `${draft.category}|${draft.size}|${draft.frequency}` : ''
  useEffect(() => {
    if (!draft) return
    let alive = true
    api
      .suggest({ ...draft, confidence })
      .then((s) => {
        if (!alive) return
        setSuggestions(s)
        setChosen((c) => (c && c === customRef.current ? c : (s[0]?.locationId ?? null)))
      })
      .catch((e) => alive && setError(errorText(e)))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [suggestKey])

  function restart() {
    setStep('pick')
    setDraft(undefined)
    setEditing(false)
    setSuggestions([])
    setChosen(null)
    customRef.current = null
  }

  /** 左右滑动推荐卡片，切换到下一个 / 上一个推荐 */
  function onSwipe(_: unknown, info: PanInfo) {
    if (suggestions.length < 2) return
    const dir = info.offset.x < -70 || info.velocity.x < -500 ? 1 : info.offset.x > 70 || info.velocity.x > 500 ? -1 : 0
    if (!dir) return
    const idx = Math.max(0, suggestions.findIndex((s) => s.locationId === chosen))
    const next = suggestions[(idx + dir + suggestions.length) % suggestions.length]
    customRef.current = null
    setSwipeDir(dir)
    setChosen(next.locationId)
    haptic(8)
  }

  async function save() {
    if (!draft || !draft.name.trim()) return
    setSaving(true)
    setError(undefined)
    try {
      const item = await api.createItem({
        ...draft,
        name: draft.name.trim(),
        note: draft.note.trim() || undefined,
        locationId: chosen,
        photo,
        icon,
      })
      if (!photo) setIconSvg(itemIconSvg({ icon, name: draft.name, category: draft.category }))
      setSavedId(item.id)
    } catch (e) {
      setError(`保存失败：${errorText(e)}`)
      setSaving(false)
    }
  }

  const chosenIdx = suggestions.findIndex((s) => s.locationId === chosen)
  const reason = suggestions[chosenIdx]?.reasons[0] ?? (chosen ? '你自己挑的位置' : '还没有合适的位置')
  const path = pathOf(locations, chosen)

  return (
    <div className="page capture">
      {flash > 0 && (
        <Overlay>
          <div key={flash} className="flash" />
        </Overlay>
      )}

      <TopBar
        back
        right={
          step === 'confirm' ? (
            <button className="text-btn" onClick={restart}>
              重拍
            </button>
          ) : (
            <Link to="/guide" viewTransition className="text-btn">
              心法
            </Link>
          )
        }
      />

      {error && <ErrorBox message={error} />}

      {step !== 'confirm' && (
        <>
          <h1 className="display small" key={step === 'pick' ? 'pick' : thinking}>
            <Ink text={step === 'pick' ? '拍下它。' : THINKING[thinking]} />
          </h1>
          <div className={`viewfinder ${step === 'recognizing' ? 'scanning' : ''}`}>
            <i className="corner tl" />
            <i className="corner tr" />
            <i className="corner bl" />
            <i className="corner br" />
            {step === 'recognizing' ? (
              <>
                {photo ? <img src={photo} alt="待识别" /> : <Svg svg={ITEM_ICONS.package} className="vf-icon" />}
                <div className="scan-line" />
                <div className="scan-dots">
                  {Array.from({ length: 12 }, (_, i) => (
                    <i key={i} style={{ ['--i' as string]: i }} />
                  ))}
                </div>
              </>
            ) : (
              <span className="vf-hint">把东西放在框里</span>
            )}
          </div>

          {step === 'pick' && (
            <div className="shutter-row rise" style={{ ['--i' as string]: 3 }}>
              <button className="text-btn" onClick={() => albumInput.current?.click()}>
                相册
              </button>
              <button className="shutter-big press" style={vt('shutter')} onClick={() => cameraInput.current?.click()} aria-label="拍照">
                <i />
              </button>
              {IS_MOCK ? (
                <button className="text-btn" onClick={() => recognize(undefined)}>
                  试一下
                </button>
              ) : (
                <span />
              )}
            </div>
          )}
          <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={onFile} />
          <input ref={albumInput} type="file" accept="image/*" hidden onChange={onFile} />
        </>
      )}

      {step === 'confirm' && draft && (
        <>
          <div className="found">
            <motion.div
              initial={{ scale: 0.6, rotate: -8, opacity: 0 }}
              animate={{ scale: 1, rotate: 0, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 260, damping: 16 }}
            >
              <ItemThumb item={{ photo, icon, name: draft.name, category: draft.category }} size={88} />
            </motion.div>
            <div>
              <span className="eyebrow">
                AI{IS_MOCK && '（模拟）'} · <CountUp value={Math.round(confidence * 100)} />%
              </span>
              <h1 className="display small">
                <Ink text={draft.name || '未命名'} delay={150} />
              </h1>
              <button className="meta-line" onClick={() => setEditing((v) => !v)}>
                {draft.category} · {FREQUENCY_LABEL[draft.frequency]}用 · <u>{editing ? '收起' : '改一下'}</u>
              </button>
            </div>
          </div>

          {editing && (
            <div className="fold">
              <ItemFields value={draft} onChange={setDraft} />
            </div>
          )}

          <section className="rise" style={{ ['--i' as string]: 3 }}>
            <h2 className="label">
              <span>放进</span>
              {suggestions.length > 1 && <small>← 滑动换一个 →</small>}
            </h2>
            {chosen ? (
              <motion.button
                key={chosen}
                className="drawer"
                style={{ background: roomTone(locations, chosen) }}
                initial={swipeDir ? { x: swipeDir * 120, opacity: 0, rotate: swipeDir * 4 } : { y: -26, opacity: 0, scale: 0.96 }}
                animate={{ x: 0, y: 0, opacity: 1, rotate: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 320, damping: 22 }}
                drag={suggestions.length > 1 ? 'x' : false}
                dragSnapToOrigin
                dragElastic={0.5}
                whileDrag={{ scale: 0.98, rotate: 0 }}
                whileTap={{ scale: 0.98 }}
                onPointerDown={() => (draggedRef.current = false)}
                onDragStart={() => (draggedRef.current = true)}
                onDragEnd={onSwipe}
                onTap={() => {
                  // 刚滑动过就不算点击，避免滑完顺手弹出位置选择
                  if (!draggedRef.current) setPickerOpen(true)
                }}
              >
                <span className="eyebrow">
                  {path
                    .slice(0, -2)
                    .map((l) => l.name)
                    .join(' · ')}
                </span>
                <span className="drawer-name">
                  {path
                    .slice(-2)
                    .map((l) => l.name)
                    .join(' · ')}
                </span>
                <span className="drawer-reason">{reason}</span>
                <span className="drawer-handle" />
              </motion.button>
            ) : (
              <button className="drawer empty-drawer press" onClick={() => setPickerOpen(true)}>
                <span className="drawer-name">选一个位置</span>
              </button>
            )}

            <div className="drawer-foot">
              <div className="dots">
                {suggestions.map((s) => (
                  <motion.i
                    key={s.locationId}
                    animate={{ width: s.locationId === chosen ? 18 : 6, opacity: s.locationId === chosen ? 1 : 0.35 }}
                    transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                  />
                ))}
              </div>
              <button className="pill ghost press" onClick={() => setPickerOpen(true)}>
                其他位置…
              </button>
            </div>
          </section>

          <div className="bottom-action">
            <button className="btn-ink big press" disabled={saving || !draft.name.trim()} onClick={save}>
              {chosen ? '收好' : '先存着'}
            </button>
          </div>

          <LocationPicker
            open={pickerOpen}
            locations={locations}
            initialId={chosen}
            onClose={() => setPickerOpen(false)}
            onPick={(id) => {
              customRef.current = id
              setSwipeDir(0)
              setChosen(id)
              setPickerOpen(false)
            }}
          />
        </>
      )}

      {savedId && (
        <SaveCeremony
          photo={photo}
          iconSvg={iconSvg}
          caption={`${draft?.name ?? ''} 收好了`}
          onDone={() => nav(`/items/${savedId}`, { replace: true, viewTransition: true })}
        />
      )}
    </div>
  )
}
