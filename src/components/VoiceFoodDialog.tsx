import { useMemo, useState } from 'react'
import { useData } from '../DataContext'
import { itemFromFood } from '../lib/calc'
import { fmt, num } from '../lib/format'
import { amountFor, matchFood, parseFoodText } from '../lib/voice'
import { MEALS } from '../types'
import Modal from './Modal'
import VoiceButton from './VoiceButton'

interface Row {
  key: number
  text: string
  foodId: string | null
  candidates: string[]
  amount: string
  freeKcal: string
  on: boolean
}

export default function VoiceFoodDialog({ text, date, meal: initialMeal, onClose }: { text: string; date: string; meal: string; onClose: () => void }) {
  const d = useData()
  const [heard, setHeard] = useState(text)
  const [meal, setMeal] = useState(initialMeal)
  const build = (t: string): Row[] =>
    parseFoodText(t).map((p, i) => {
      const m = matchFood(p, d.foods)
      return {
        key: Date.now() + i,
        text: p.text,
        foodId: m.food?.id ?? null,
        candidates: m.candidates.map((c) => c.id),
        amount: String(m.amount).replace('.', ','),
        freeKcal: '',
        on: true,
      }
    })
  const [rows, setRows] = useState<Row[]>(() => build(text))
  const byId = useMemo(() => new Map(d.foods.map((f) => [f.id, f])), [d.foods])

  const update = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)))

  function changeFood(r: Row, id: string) {
    const f = byId.get(id)
    const p = parseFoodText(r.text)[0]
    update(r.key, { foodId: id || null, amount: f && p ? String(amountFor(p, f)).replace('.', ',') : r.amount })
  }

  const items = rows
    .filter((r) => r.on)
    .map((r) => {
      const f = r.foodId ? byId.get(r.foodId) : null
      if (f) return itemFromFood(f, num(r.amount) ?? 0)
      const k = num(r.freeKcal)
      return k === null ? null : { food_id: null, name: r.text, unit: 'frei' as const, amount: 1, kcal: Math.round(k) }
    })
    .filter((x): x is NonNullable<typeof x> => !!x && x.amount > 0)
  const total = items.reduce((s, i) => s + i.kcal, 0)

  async function addAll() {
    if (!items.length) return
    await d.addItems(date, meal, items)
    d.showToast(`${items.length} Einträge in ${meal} ✓`)
    onClose()
  }

  return (
    <Modal title="🎤 Spracheingabe" onClose={onClose}>
      <div className="stack">
        <p className="muted small">
          Erkannt: „{heard}“
        </p>
        {rows.length === 0 && <p>Ich konnte nichts zuordnen. Versuch es z. B. mit „200 Gramm Hähnchenbrust und ein Apfel“.</p>}
        {rows.map((r) => {
          const f = r.foodId ? byId.get(r.foodId) : null
          const kcal = f ? itemFromFood(f, num(r.amount) ?? 0).kcal : num(r.freeKcal)
          return (
            <div key={r.key} className={'voice-row' + (r.on ? '' : ' off')}>
              <div className="row-between">
                <label className="small">
                  <input type="checkbox" checked={r.on} onChange={(e) => update(r.key, { on: e.target.checked })} /> „{r.text}“
                </label>
                <b className="nowrap">{kcal != null ? fmt(kcal) + ' kcal' : ''}</b>
              </div>
              <select value={r.foodId ?? ''} onChange={(e) => changeFood(r, e.target.value)}>
                {r.candidates.map((id) => (
                  <option key={id} value={id}>
                    {byId.get(id)?.name} ({fmt(byId.get(id)?.kcal)} kcal/{byId.get(id)?.unit === 'g' ? '100 g' : 'Stk.'})
                  </option>
                ))}
                <option value="">– nicht in der Datenbank, Kalorien selbst eingeben –</option>
              </select>
              {f ? (
                <div className="row">
                  <label className="grow small">Menge ({f.unit === 'g' ? 'Gramm' : 'Stück'})</label>
                  <input inputMode="decimal" className="w120" value={r.amount} onChange={(e) => update(r.key, { amount: e.target.value })} />
                </div>
              ) : (
                <div className="row">
                  <label className="grow small">Kalorien</label>
                  <input inputMode="numeric" className="w120" value={r.freeKcal} onChange={(e) => update(r.key, { freeKcal: e.target.value })} />
                </div>
              )}
            </div>
          )
        })}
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
        <VoiceButton
          label="🎤 Nochmal sprechen"
          onText={(t) => {
            setHeard(t)
            setRows(build(t))
          }}
        />
      </div>
    </Modal>
  )
}
