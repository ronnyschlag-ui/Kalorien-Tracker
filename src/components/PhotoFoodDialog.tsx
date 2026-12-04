import { useEffect, useMemo, useState } from 'react'
import { useData } from '../DataContext'
import { estimateFood, type AiFoodItem } from '../lib/ai'
import { itemFromFood } from '../lib/calc'
import { estimateFiber } from '../lib/fiber'
import { fmt, num } from '../lib/format'
import { amountFor, matchFood, parseFoodText } from '../lib/voice'
import { MEALS, type TemplateItem } from '../types'
import Modal from './Modal'
import { searchFoods } from '../lib/foodSearch'

interface Row {
  key: number
  ai: AiFoodItem
  /** 'ai' = KI-Werte übernehmen, sonst id aus der Datenbank */
  choice: string
  candidates: string[]
  amount: string
  on: boolean
  q: string
}

export default function PhotoFoodDialog({ file, date, meal: m0, onClose }: { file: File; date: string; meal: string; onClose: () => void }) {
  const d = useData()
  const [meal, setMeal] = useState(m0)
  const [rows, setRows] = useState<Row[] | null>(null)
  const [hint, setHint] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const preview = useMemo(() => URL.createObjectURL(file), [file])
  const byId = useMemo(() => new Map(d.foods.map((f) => [f.id, f])), [d.foods])

  useEffect(() => {
    let alive = true
    estimateFood(file)
      .then((r) => {
        if (!alive) return
        setHint(r.hinweis)
        setRows(
          r.items.map((ai, i) => {
            const m = matchFood({ text: ai.name, amount: ai.menge, unit: ai.einheit === 'Stück' ? 'stk' : ai.einheit, unitWord: null, query: parseFoodText(ai.name)[0]?.query ?? ai.name.toLowerCase(), size: null }, d.foods)
            return { key: i, ai, choice: 'ai', candidates: m.candidates.slice(0, 5).map((c) => c.id), amount: String(ai.menge).replace('.', ','), on: true, q: '' }
          }),
        )
      })
      .catch((e: Error) => alive && setErr(e.message))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file])

  const update = (key: number, patch: Partial<Row>) => setRows((rs) => rs!.map((r) => (r.key === key ? { ...r, ...patch } : r)))

  function itemOf(r: Row): TemplateItem | null {
    const a = num(r.amount) ?? 0
    if (a <= 0) return null
    if (r.choice === 'ai') {
      const f = r.ai.menge > 0 ? a / r.ai.menge : 1
      const k = (v: number) => Math.round(v * f * 10) / 10
      const unitLabel = r.ai.einheit === 'Stück' ? `${fmt(a, a % 1 ? 1 : 0)} Stk.` : `${fmt(a)} ${r.ai.einheit}`
      return { food_id: null, name: `${r.ai.name} (${unitLabel}, KI)`, unit: 'frei', amount: 1, kcal: Math.round(r.ai.kcal * f), protein: k(r.ai.eiweiss_g), carbs: k(r.ai.kohlenhydrate_g), fat: k(r.ai.fett_g), fiber: r.ai.ballaststoffe_g != null ? k(r.ai.ballaststoffe_g) : r.ai.einheit !== 'Stück' ? estimateFiber(r.ai.name, a) : null }
    }
    const food = byId.get(r.choice)
    return food ? itemFromFood(food, a) : null
  }

  function choose(r: Row, choice: string) {
    if (choice === 'ai') return update(r.key, { choice, amount: String(r.ai.menge).replace('.', ',') })
    const f = byId.get(choice)!
    const amt = amountFor({ text: '', amount: r.ai.menge, unit: r.ai.einheit === 'Stück' ? 'stk' : r.ai.einheit, unitWord: null, query: '', size: null }, f)
    update(r.key, { choice, amount: String(amt).replace('.', ',') })
  }

  function pickFromSearch(r: Row, id: string) {
    const rest = r.candidates.filter((c) => c !== id)
    setRows((rs) => rs!.map((x) => (x.key === r.key ? { ...x, candidates: [id, ...rest], q: '' } : x)))
    choose({ ...r, candidates: [id, ...rest] }, id)
  }

  /** kcal der KI-Schätzung direkt überschreiben (bezogen auf die aktuelle Menge) */
  function setAiKcal(r: Row, v: string) {
    const k = num(v)
    const a = num(r.amount) ?? 0
    if (k === null || k < 0 || a <= 0) return
    const f = r.ai.menge / a
    update(r.key, { ai: { ...r.ai, kcal: k * f } })
  }

  const items = (rows ?? []).filter((r) => r.on).map(itemOf).filter((x): x is TemplateItem => !!x)
  const total = items.reduce((s, i) => s + i.kcal, 0)

  async function addAll() {
    await d.addItems(date, meal, items)
    d.showToast(`${items.length} Einträge in ${meal} ✓`)
    onClose()
  }

  return (
    <Modal title="📸 Foto-Schätzung" onClose={onClose}>
      <div className="stack">
        <img src={preview} alt="" className="photo-preview" />
        {!rows && !err && <p className="center muted">KI schätzt … (ca. 5–15 Sekunden)</p>}
        {err && <p className="warn">{err}</p>}
        {rows && rows.length === 0 && <p>Keine Lebensmittel erkannt. {hint}</p>}
        {rows?.map((r) => {
          const it = itemOf(r)
          const f = r.choice !== 'ai' ? byId.get(r.choice) : null
          return (
            <div key={r.key} className={'voice-row' + (r.on ? '' : ' off')}>
              <div className="row-between">
                <label className="small">
                  <input type="checkbox" checked={r.on} onChange={(e) => update(r.key, { on: e.target.checked })} /> <b>{r.ai.name}</b>{' '}
                  <span className={'conf ' + r.ai.sicherheit}>{r.ai.sicherheit === 'hoch' ? 'sicher' : r.ai.sicherheit === 'mittel' ? 'ungefähr' : 'unsicher'}</span>
                </label>
                <b className="nowrap">{it ? fmt(it.kcal) + ' kcal' : ''}</b>
              </div>
              <select value={r.choice} onChange={(e) => choose(r, e.target.value)}>
                <option value="ai">
                  KI-Schätzung ({fmt(r.ai.kcal)} kcal für {fmt(r.ai.menge)} {r.ai.einheit})
                </option>
                {r.candidates.map((id) => (
                  <option key={id} value={id}>
                    Aus Datenbank: {byId.get(id)?.name}
                  </option>
                ))}
              </select>
              <input
                placeholder="🔍 Andere Auswahl aus deiner Datenbank suchen …"
                value={r.q}
                onChange={(e) => update(r.key, { q: e.target.value })}
              />
              {r.q.trim() && (
                <div className="results">
                  {searchFoods(d.foods, r.q, 8).map((sf) => (
                    <button key={sf.id} className="result" onClick={() => pickFromSearch(r, sf.id)}>
                      <span>{sf.name}</span> <span className="muted small nowrap">{fmt(sf.kcal)} kcal / {sf.unit === "g" ? "100 g" : "Stk."}</span>
                    </button>
                  ))}
                  {searchFoods(d.foods, r.q, 1).length === 0 && <p className="muted small">Nichts gefunden.</p>}
                </div>
              )}
              <div className="row">
                <label className="grow small">Menge ({f ? (f.unit === 'g' ? 'Gramm' : 'Stück') : r.ai.einheit === 'Stück' ? 'Stück' : r.ai.einheit})</label>
                <input inputMode="decimal" className="w120" value={r.amount} onChange={(e) => update(r.key, { amount: e.target.value })} />
              </div>
              {r.choice === 'ai' && it && (
                <div className="row">
                  <label className="grow small">kcal gesamt (änderbar)</label>
                  <input key={r.amount} inputMode="decimal" className="w120" defaultValue={String(it.kcal)} onBlur={(e) => setAiKcal(r, e.target.value)} />
                </div>
              )}
            </div>
          )
        })}
        {hint && rows && rows.length > 0 && <p className="muted small">💡 {hint}</p>}
        {rows && rows.length > 0 && (
          <>
            <div className="chips">
              {MEALS.map((m) => (
                <button key={m} className={'chip' + (meal === m ? ' on' : '')} onClick={() => setMeal(m)}>
                  {m}
                </button>
              ))}
            </div>
            <button className="btn primary" onClick={addAll} disabled={!items.length}>
              {items.length} Einträge hinzufügen ({fmt(total)} kcal)
            </button>
            <p className="muted small">Die Mengen sind Schätzungen. Bitte kurz prüfen und bei Bedarf anpassen.</p>
          </>
        )}
      </div>
    </Modal>
  )
}
