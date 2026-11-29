import { useMemo, useState } from 'react'
import { useData } from '../DataContext'
import { kcalFor } from '../lib/calc'
import { fmt, num, uid } from '../lib/format'
import { MEALS, type Food } from '../types'

function defaultMeal(): string {
  const h = new Date().getHours()
  if (h < 11) return 'Frühstück'
  if (h < 15) return 'Mittag'
  if (h >= 17 && h < 22) return 'Abend'
  return 'Snacks'
}

function norm(s: string) {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
}

export default function FoodPicker({ date }: { date: string }) {
  const d = useData()
  const [q, setQ] = useState('')
  const [sel, setSel] = useState<Food | null>(null)
  const [amount, setAmount] = useState('')
  const [meal, setMeal] = useState(defaultMeal())
  const [free, setFree] = useState(false)
  const [freeKcal, setFreeKcal] = useState('')

  // zuletzt benutzte Lebensmittel (für schnelle Auswahl)
  const recent = useMemo(() => {
    const seen = new Set<string>()
    const out: Food[] = []
    const sorted = [...d.food_entries].sort((a, b) => (b.created_at ?? b.date).localeCompare(a.created_at ?? a.date))
    for (const e of sorted) {
      if (!e.food_id || seen.has(e.food_id)) continue
      const f = d.foods.find((x) => x.id === e.food_id)
      if (f) {
        seen.add(f.id)
        out.push(f)
      }
      if (out.length >= 8) break
    }
    return out
  }, [d.food_entries, d.foods])

  const results = useMemo(() => {
    const words = norm(q).split(/\s+/).filter(Boolean)
    if (!words.length) return []
    return d.foods
      .filter((f) => {
        const n = norm(f.name + ' ' + f.category)
        return words.every((w) => n.includes(w))
      })
      .sort((a, b) => {
        const as = norm(a.name).startsWith(words[0]) ? 0 : 1
        const bs = norm(b.name).startsWith(words[0]) ? 0 : 1
        return as - bs || a.name.localeCompare(b.name)
      })
      .slice(0, 12)
  }, [q, d.foods])

  function choose(f: Food) {
    setSel(f)
    setAmount(f.unit === 'g' ? '100' : '1')
    setQ('')
    setFree(false)
  }

  function reset() {
    setSel(null)
    setAmount('')
    setQ('')
    setFree(false)
    setFreeKcal('')
  }

  function add() {
    const created_at = new Date().toISOString()
    if (sel) {
      const a = num(amount) ?? 0
      if (a <= 0) return
      d.save('food_entries', [
        { id: uid(), date, food_id: sel.id, name: sel.name, unit: sel.unit, amount: a, kcal: Math.round(kcalFor(sel.unit, sel.kcal, a)), meal, created_at },
      ])
    } else if (free) {
      const k = num(freeKcal)
      if (!q.trim() || k === null) return
      d.save('food_entries', [{ id: uid(), date, food_id: null, name: q.trim(), unit: 'frei', amount: 1, kcal: Math.round(k), meal, created_at }])
    }
    d.showToast('Eingetragen ✓')
    reset()
  }

  const a = num(amount) ?? 0
  const preview = sel ? Math.round(kcalFor(sel.unit, sel.kcal, a)) : null

  return (
    <div className="picker">
      {!sel && (
        <>
          <input
            className="search"
            placeholder="🔍 Lebensmittel suchen …"
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setFree(false)
            }}
          />
          {!q && recent.length > 0 && (
            <div className="chips">
              {recent.map((f) => (
                <button key={f.id} className="chip" onClick={() => choose(f)}>
                  {f.name}
                </button>
              ))}
            </div>
          )}
          {q && !free && (
            <div className="results">
              {results.map((f) => (
                <button key={f.id} className="result" onClick={() => choose(f)}>
                  <span className="entry-name">{f.name}</span>
                  <span className="muted small">
                    {fmt(f.kcal)} kcal / {f.unit === 'g' ? '100 g' : 'Stück'}
                  </span>
                </button>
              ))}
              <button className="result free" onClick={() => setFree(true)}>
                ➕ „{q}“ ohne Datenbank mit eigenen Kalorien eintragen
              </button>
            </div>
          )}
        </>
      )}

      {(sel || free) && (
        <div className="picked stack">
          <div className="row-between">
            <b>{sel ? sel.name : q}</b>
            <button className="icon-btn" onClick={reset} aria-label="Abbrechen">
              ✕
            </button>
          </div>
          {sel ? (
            <>
              <div className="row">
                <label className="grow">
                  Menge in {sel.unit === 'g' ? 'Gramm' : 'Stück'}
                  {sel.unit === 'stk' && sel.grams ? <span className="muted small"> (1 Stk. ≈ {fmt(sel.grams)} g)</span> : null}
                </label>
                <input inputMode="decimal" className="w120" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
              </div>
              {sel.unit === 'stk' && (
                <div className="chips">
                  {['0,5', '1', '2', '3'].map((v) => (
                    <button key={v} className={'chip' + (amount === v ? ' on' : '')} onClick={() => setAmount(v)}>
                      {v}
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="row">
              <label className="grow">Kalorien</label>
              <input inputMode="numeric" className="w120" value={freeKcal} onChange={(e) => setFreeKcal(e.target.value)} autoFocus />
            </div>
          )}
          <div className="chips">
            {MEALS.map((m) => (
              <button key={m} className={'chip' + (meal === m ? ' on' : '')} onClick={() => setMeal(m)}>
                {m}
              </button>
            ))}
          </div>
          <button className="btn primary" onClick={add}>
            Hinzufügen{preview !== null ? ` (${fmt(preview)} kcal)` : ''}
          </button>
        </div>
      )}
    </div>
  )
}
