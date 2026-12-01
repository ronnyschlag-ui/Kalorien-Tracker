import { useMemo, useState } from 'react'
import { useData } from '../DataContext'
import { entryValues, itemFromFood } from '../lib/calc'
import { fmt, num } from '../lib/format'
import { norm } from '../lib/voice'
import type { Food, MealTemplate } from '../types'

export function searchFoods(foods: Food[], q: string, limit = 12): Food[] {
  const words = norm(q).split(/\s+/).filter(Boolean)
  if (!words.length) return []
  return foods
    .filter((f) => {
      const n = norm(f.name + ' ' + f.category)
      return words.every((w) => n.includes(w))
    })
    .sort((a, b) => {
      const as = norm(a.name).startsWith(words[0]) ? 0 : 1
      const bs = norm(b.name).startsWith(words[0]) ? 0 : 1
      return as - bs || a.name.length - b.name.length
    })
    .slice(0, limit)
}

export default function FoodPicker({ date, meal }: { date: string; meal: string }) {
  const d = useData()
  const [q, setQ] = useState('')
  const [sel, setSel] = useState<Food | null>(null)
  const [amount, setAmount] = useState('')
  const [free, setFree] = useState(false)
  const [freeKcal, setFreeKcal] = useState('')
  const [tab, setTab] = useState<'fav' | 'vorlagen' | 'zuletzt'>('fav')
  const favIds = d.settingsData.favorites ?? []
  const templates = d.settingsData.templates ?? []

  const favorites = useMemo(() => d.foods.filter((f) => favIds.includes(f.id)).sort((a, b) => a.name.localeCompare(b.name)), [d.foods, favIds])

  // zuletzt benutzte Lebensmittel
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
      if (out.length >= 10) break
    }
    return out
  }, [d.food_entries, d.foods])

  const results = useMemo(() => searchFoods(d.foods, q), [q, d.foods])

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

  async function add() {
    if (sel) {
      const a = num(amount) ?? 0
      if (a <= 0) return
      await d.addItems(date, meal, [itemFromFood(sel, a)])
    } else if (free) {
      const k = num(freeKcal)
      if (!q.trim() || k === null) return
      await d.addItems(date, meal, [{ food_id: null, name: q.trim(), unit: 'frei', amount: 1, kcal: Math.round(k) }])
    }
    d.showToast(`Eingetragen in ${meal} ✓`)
    reset()
  }

  async function useTemplate(t: MealTemplate) {
    await d.addItems(date, meal, t.items)
    d.showToast(`„${t.name}“ in ${meal} eingetragen ✓`)
  }

  const a = num(amount) ?? 0
  const preview = sel ? entryValues(sel, a) : null
  const isFav = sel ? favIds.includes(sel.id) : false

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
          {!q && (
            <>
              <div className="subtabs">
                <button className={tab === 'fav' ? 'on' : ''} onClick={() => setTab('fav')}>
                  ⭐ Favoriten
                </button>
                <button className={tab === 'vorlagen' ? 'on' : ''} onClick={() => setTab('vorlagen')}>
                  📋 Vorlagen
                </button>
                <button className={tab === 'zuletzt' ? 'on' : ''} onClick={() => setTab('zuletzt')}>
                  🕘 Zuletzt
                </button>
              </div>
              <div className="chips">
                {tab === 'fav' &&
                  (favorites.length ? (
                    favorites.map((f) => (
                      <button key={f.id} className="chip" onClick={() => choose(f)}>
                        {f.name}
                      </button>
                    ))
                  ) : (
                    <span className="muted small">Noch keine Favoriten. Wähle ein Lebensmittel und tippe auf ☆.</span>
                  ))}
                {tab === 'vorlagen' &&
                  (templates.length ? (
                    templates.map((t) => (
                      <button key={t.id} className="chip" onClick={() => useTemplate(t)}>
                        {t.name} · {fmt(t.items.reduce((s, i) => s + i.kcal, 0))} kcal
                      </button>
                    ))
                  ) : (
                    <span className="muted small">Noch keine Vorlagen. Über „⋯“ bei einer Mahlzeit kannst du sie als Vorlage speichern.</span>
                  ))}
                {tab === 'zuletzt' &&
                  (recent.length ? (
                    recent.map((f) => (
                      <button key={f.id} className="chip" onClick={() => choose(f)}>
                        {f.name}
                      </button>
                    ))
                  ) : (
                    <span className="muted small">Noch nichts eingetragen.</span>
                  ))}
              </div>
            </>
          )}
          {q && !free && (
            <div className="results">
              {results.map((f) => (
                <button key={f.id} className="result" onClick={() => choose(f)}>
                  <span className="entry-name">
                    {favIds.includes(f.id) ? '⭐ ' : ''}
                    {f.name}
                  </span>
                  <span className="muted small nowrap">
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
            <span>
              {sel && (
                <button className="icon-btn" onClick={() => d.toggleFavorite(sel.id)} aria-label="Favorit" title="Favorit">
                  {isFav ? '⭐' : '☆'}
                </button>
              )}
              <button className="icon-btn" onClick={reset} aria-label="Abbrechen">
                ✕
              </button>
            </span>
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
              <div className="chips">
                {(sel.unit === 'stk' ? ['0,5', '1', '2', '3'] : ['50', '100', '150', '200', '250']).map((v) => (
                  <button key={v} className={'chip' + (amount === v ? ' on' : '')} onClick={() => setAmount(v)}>
                    {v}
                    {sel.unit === 'g' ? ' g' : ''}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="row">
              <label className="grow">Kalorien</label>
              <input inputMode="numeric" className="w120" value={freeKcal} onChange={(e) => setFreeKcal(e.target.value)} autoFocus />
            </div>
          )}
          {preview && preview.protein != null && (
            <p className="muted small center-text">
              Eiweiß {fmt(preview.protein)} g · Kohlenhydrate {fmt(preview.carbs)} g · Fett {fmt(preview.fat)} g · Ballaststoffe {fmt(preview.fiber)} g
            </p>
          )}
          <button className="btn primary" onClick={add}>
            Zu {meal} hinzufügen{preview ? ` (${fmt(preview.kcal)} kcal)` : ''}
          </button>
        </div>
      )}
    </div>
  )
}
