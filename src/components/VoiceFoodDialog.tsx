import { useMemo, useState } from 'react'
import { useData } from '../DataContext'
import { itemFromFood } from '../lib/calc'
import { fmt, num } from '../lib/format'
import { amountFor, matchFood, parseFoodText, type ParsedFood } from '../lib/voice'
import { newOwnFood, resolveOwnFood, type OwnFood } from '../lib/ownFood'
import { MEALS, type Food, type TemplateItem } from '../types'
import Modal from './Modal'
import OwnFoodFields from './OwnFoodFields'
import VoiceButton from './VoiceButton'

interface Row {
  key: number
  text: string
  foodId: string | null
  candidates: string[]
  amount: string
  /** Eingaben, falls nicht in der Datenbank */
  own: OwnFood
  on: boolean
}

/** Vorbelegung für ein unbekanntes Lebensmittel: Name ohne Mengenwörter, Menge wie gesprochen */
function ownFrom(p: ParsedFood): OwnFood {
  const name = p.query.charAt(0).toUpperCase() + p.query.slice(1)
  if (p.unit === 'g' || p.unit === 'ml') return newOwnFood(name, 'g', p.amount ?? 100)
  return p.amount !== null || p.unit ? newOwnFood(name, 'stk', p.amount ?? 1) : newOwnFood(name)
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
        own: ownFrom(p),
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

  const items: TemplateItem[] = []
  const newFoods: Food[] = []
  for (const r of rows) {
    if (!r.on) continue
    const f = r.foodId ? byId.get(r.foodId) : null
    if (f) {
      const it = itemFromFood(f, num(r.amount) ?? 0)
      if (it.amount > 0) items.push(it)
      continue
    }
    const o = resolveOwnFood(r.own, [...d.foods, ...newFoods])
    if (!o) continue
    items.push(o.item)
    if (o.newFood) newFoods.push(o.newFood)
  }
  const total = items.reduce((s, i) => s + i.kcal, 0)

  async function addAll() {
    if (!items.length) return
    if (newFoods.length) await d.save('foods', newFoods)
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
          const kcal = f ? itemFromFood(f, num(r.amount) ?? 0).kcal : resolveOwnFood(r.own, d.foods)?.item.kcal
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
                <option value="">– nicht in der Datenbank, selbst anlegen –</option>
              </select>
              {f ? (
                <div className="row">
                  <label className="grow small">Menge ({f.unit === 'g' ? 'Gramm' : 'Stück'})</label>
                  <input inputMode="decimal" className="w120" value={r.amount} onChange={(e) => update(r.key, { amount: e.target.value })} />
                </div>
              ) : (
                <OwnFoodFields compact value={r.own} onChange={(own) => update(r.key, { own })} />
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
