import { useEffect, useRef, useState } from 'react'
import { useData } from '../DataContext'
import { itemFromFood } from '../lib/calc'
import { fmt, num, uid } from '../lib/format'
import { lookupBarcode, productToFood } from '../lib/openfoodfacts'
import { MEALS, type Food } from '../types'
import Modal from './Modal'

type Phase = { kind: 'scan' } | { kind: 'loading'; code: string } | { kind: 'found'; food: Food; isNew: boolean; serving: number | null; servingLabel: string | null } | { kind: 'notfound'; code: string }

export default function BarcodeDialog({ date, meal: initialMeal, onClose }: { date: string; meal: string; onClose: () => void }) {
  const d = useData()
  const [phase, setPhase] = useState<Phase>({ kind: 'scan' })
  const [manual, setManual] = useState('')
  const [err, setErr] = useState<string | null>(null)

  async function handleCode(code: string) {
    code = code.trim()
    if (!code) return
    const local = d.foods.find((f) => f.barcode === code)
    if (local) {
      setPhase({ kind: 'found', food: local, isNew: false, serving: null, servingLabel: null })
      return
    }
    setPhase({ kind: 'loading', code })
    try {
      const p = await lookupBarcode(code)
      if (!p || p.kcal100 === null) setPhase({ kind: 'notfound', code })
      else setPhase({ kind: 'found', food: productToFood(p, uid()), isNew: true, serving: p.serving, servingLabel: p.servingLabel })
    } catch (e) {
      setErr((e as Error).message)
      setPhase({ kind: 'scan' })
    }
  }

  return (
    <Modal title="📷 Barcode scannen" onClose={onClose}>
      {phase.kind === 'scan' && (
        <div className="stack">
          <Scanner onCode={handleCode} onError={setErr} />
          {err && <p className="warn small">{err}</p>}
          <p className="muted small">Halte den Strichcode der Packung in den Rahmen. Oder gib die Nummer ein:</p>
          <div className="row">
            <input inputMode="numeric" value={manual} onChange={(e) => setManual(e.target.value)} placeholder="z. B. 4000417025005" />
            <button className="btn" onClick={() => handleCode(manual)}>
              Suchen
            </button>
          </div>
        </div>
      )}
      {phase.kind === 'loading' && <p className="center muted">Suche {phase.code} bei Open Food Facts …</p>}
      {phase.kind === 'notfound' && (
        <div className="stack">
          <p>
            Zum Code <b>{phase.code}</b> wurde in Open Food Facts nichts (oder ohne Kalorien) gefunden. Du kannst das Produkt im Tab „Lebensmittel“ selbst anlegen.
          </p>
          <button className="btn" onClick={() => setPhase({ kind: 'scan' })}>
            Nochmal scannen
          </button>
        </div>
      )}
      {phase.kind === 'found' && <FoundProduct {...phase} date={date} initialMeal={initialMeal} onDone={onClose} />}
    </Modal>
  )
}

function FoundProduct({ food: f0, isNew, serving, servingLabel, date, initialMeal, onDone }: { food: Food; isNew: boolean; serving: number | null; servingLabel: string | null; date: string; initialMeal: string; onDone: () => void }) {
  const d = useData()
  const [name, setName] = useState(f0.name)
  const [kcal, setKcal] = useState(String(f0.kcal))
  const [amount, setAmount] = useState(String(serving ?? 100))
  const [meal, setMeal] = useState(initialMeal)
  const [store, setStore] = useState(true)
  const food: Food = { ...f0, name: name.trim() || f0.name, kcal: num(kcal) ?? f0.kcal }
  const it = itemFromFood(food, num(amount) ?? 0)

  async function add() {
    if (isNew && store) await d.save('foods', [food])
    await d.addItems(date, meal, [{ ...it, food_id: isNew && !store ? null : food.id }])
    d.showToast(`${food.name} eingetragen ✓`)
    onDone()
  }

  return (
    <div className="stack">
      {!isNew && <p className="muted small">Aus deiner Datenbank.</p>}
      <input value={name} onChange={(e) => setName(e.target.value)} />
      <div className="row">
        <label className="grow">Kalorien pro 100 g</label>
        <input inputMode="decimal" className="w120" value={kcal} onChange={(e) => setKcal(e.target.value)} />
      </div>
      {food.protein != null && (
        <p className="muted small">
          Pro 100 g: Eiweiß {fmt(food.protein, 1)} g · Kohlenhydrate {fmt(food.carbs, 1)} g · Fett {fmt(food.fat, 1)} g · Ballaststoffe {fmt(food.fiber, 1)} g
        </p>
      )}
      <div className="row">
        <label className="grow">Menge (Gramm)</label>
        <input inputMode="decimal" className="w120" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </div>
      {serving && (
        <div className="chips">
          <button className="chip" onClick={() => setAmount(String(serving))}>
            1 Portion ({servingLabel ?? fmt(serving) + ' g'})
          </button>
          <button className="chip" onClick={() => setAmount('100')}>
            100 g
          </button>
        </div>
      )}
      <div className="chips">
        {MEALS.map((m) => (
          <button key={m} className={'chip' + (meal === m ? ' on' : '')} onClick={() => setMeal(m)}>
            {m}
          </button>
        ))}
      </div>
      {isNew && (
        <label className="small">
          <input type="checkbox" checked={store} onChange={(e) => setStore(e.target.checked)} /> In meiner Lebensmittel-Datenbank speichern
        </label>
      )}
      <button className="btn primary" onClick={add}>
        Hinzufügen ({fmt(it.kcal)} kcal)
      </button>
      <p className="muted small">Daten: Open Food Facts (freie Datenbank, Angaben ohne Gewähr)</p>
    </div>
  )
}

function Scanner({ onCode, onError }: { onCode: (c: string) => void; onError: (m: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const cb = useRef({ onCode, onError })
  cb.current = { onCode, onError }
  useEffect(() => {
    let stopped = false
    let controls: { stop: () => void } | null = null
    ;(async () => {
      try {
        const { BrowserMultiFormatReader } = await import('@zxing/browser')
        const reader = new BrowserMultiFormatReader()
        if (stopped || !video.current) return
        controls = await reader.decodeFromConstraints({ video: { facingMode: 'environment' } }, video.current, (res) => {
          if (res && !stopped) {
            stopped = true
            controls?.stop()
            navigator.vibrate?.(80)
            cb.current.onCode(res.getText())
          }
        })
        if (stopped) controls.stop()
      } catch (e) {
        const m = (e as Error).name === 'NotAllowedError' ? 'Bitte den Kamera-Zugriff erlauben.' : 'Kamera nicht verfügbar: ' + (e as Error).message
        cb.current.onError(m)
      }
    })()
    return () => {
      stopped = true
      controls?.stop()
    }
  }, [])
  return (
    <div className="scanner">
      <video ref={video} muted playsInline />
      <div className="scan-frame" />
    </div>
  )
}
