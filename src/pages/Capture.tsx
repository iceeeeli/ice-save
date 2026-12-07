import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, IS_MOCK } from '../api'
import { ItemFields, type ItemDraft } from '../components/ItemFields'
import { ItemThumb, roomTone } from '../components/ItemBits'
import { LocationPicker } from '../components/LocationPicker'
import { ErrorBox, Stamp, TopBar } from '../components/ui'
import { compressImage } from '../lib/image'
import { FREQUENCY_LABEL } from '../lib/labels'
import { pathOf } from '../lib/tree'
import { errorText } from '../lib/util'
import type { StorageLocation, Suggestion } from '../types'

type Step = 'pick' | 'recognizing' | 'confirm'

export default function Capture() {
  const nav = useNavigate()
  const [step, setStep] = useState<Step>('pick')
  const [photo, setPhoto] = useState<string>()
  const [emoji, setEmoji] = useState<string>()
  const [draft, setDraft] = useState<ItemDraft>()
  const [confidence, setConfidence] = useState(0)
  const [editing, setEditing] = useState(false)
  const [locations, setLocations] = useState<StorageLocation[]>([])
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [chosen, setChosen] = useState<string | null>(null)
  const customRef = useRef<string | null>(null)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [stamped, setStamped] = useState(false)
  const [error, setError] = useState<string>()
  const cameraInput = useRef<HTMLInputElement>(null)
  const albumInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    api.listLocations().then(setLocations, (e) => setError(errorText(e)))
  }, [])

  async function recognize(photoData?: string) {
    setPhoto(photoData)
    setStep('recognizing')
    setError(undefined)
    try {
      const rec = await api.recognize(photoData)
      setEmoji(photoData ? undefined : rec.emoji)
      setConfidence(rec.confidence)
      setDraft({ name: rec.name, category: rec.category, size: rec.size, frequency: rec.frequency, quantity: 1, note: '', tags: rec.tags })
      setStep('confirm')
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
        emoji,
      })
      setStamped(true)
      setTimeout(() => nav(`/items/${item.id}`, { replace: true }), 1100)
    } catch (e) {
      setError(`保存失败：${errorText(e)}`)
      setSaving(false)
    }
  }

  const chosenSuggestion = suggestions.find((s) => s.locationId === chosen)
  const reason = chosenSuggestion?.reasons[0] ?? (chosen ? '你自己挑的位置' : '还没有合适的位置')
  const alternatives = suggestions.filter((s) => s.locationId !== chosen)
  const path = pathOf(locations, chosen)

  return (
    <div className="page capture">
      <TopBar
        back
        right={
          step === 'confirm' ? (
            <button className="text-btn" onClick={restart}>
              重拍
            </button>
          ) : (
            <Link to="/guide" className="text-btn">
              心法
            </Link>
          )
        }
      />

      {error && <ErrorBox message={error} />}

      {step !== 'confirm' && (
        <>
          <h1 className="display small rise">{step === 'pick' ? '拍下它。' : '看看这是什么…'}</h1>
          <div className={`viewfinder ${step === 'recognizing' ? 'scanning' : ''}`}>
            <i className="corner tl" />
            <i className="corner tr" />
            <i className="corner bl" />
            <i className="corner br" />
            {step === 'recognizing' ? (
              <>
                {photo ? <img src={photo} alt="待识别" /> : <span className="vf-emoji">📦</span>}
                <div className="scan-line" />
              </>
            ) : (
              <span className="vf-hint">把东西放在框里</span>
            )}
          </div>

          {step === 'pick' && (
            <div className="shutter-row">
              <button className="text-btn" onClick={() => albumInput.current?.click()}>
                相册
              </button>
              <button className="shutter-big press" onClick={() => cameraInput.current?.click()} aria-label="拍照">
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
          <div className="found rise">
            <ItemThumb item={{ photo, emoji, name: draft.name }} size={88} />
            <div>
              <span className="eyebrow">
                AI{IS_MOCK && '（模拟）'} · {Math.round(confidence * 100)}%
              </span>
              <h1 className="display small">{draft.name || '未命名'}</h1>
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

          <section className="rise" style={{ ['--i' as string]: 1 }}>
            <h2 className="label">
              <span>放进</span>
            </h2>
            {chosen ? (
              <button
                key={chosen}
                className="drawer drop press"
                style={{ background: roomTone(locations, chosen) }}
                onClick={() => setPickerOpen(true)}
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
              </button>
            ) : (
              <button className="drawer empty-drawer press" onClick={() => setPickerOpen(true)}>
                <span className="drawer-name">选一个位置</span>
              </button>
            )}

            <div className="alts">
              {alternatives.map((s) => (
                <button key={s.locationId} className="pill press" onClick={() => setChosen(s.locationId)}>
                  {pathOf(locations, s.locationId)
                    .slice(-2)
                    .map((l) => l.name)
                    .join(' · ')}
                </button>
              ))}
              <button className="pill ghost press" onClick={() => setPickerOpen(true)}>
                其他…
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
              setChosen(id)
              setPickerOpen(false)
            }}
          />
        </>
      )}

      {stamped && <Stamp caption={`${draft?.name ?? ''} 收好了`} />}
    </div>
  )
}
