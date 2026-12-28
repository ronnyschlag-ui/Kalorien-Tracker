import { useMemo, useState } from 'react'
import { useData } from '../DataContext'
import { entryValues, itemFromFood } from '../lib/calc'
import { fmt, num, uid } from '../lib/format'
import { productToFood, searchProducts, type OffProduct } from '../lib/openfoodfacts'
import { searchFoods } from '../lib/foodSearch'
import { newOwnFood, resolveOwnFood, type OwnFood } from '../lib/ownFood'
import type { Food, MealTemplate } from '../types'
import OwnFoodFields from './OwnFoodFields'

export default function FoodPicker({ date, meal }: { date: string; meal: string }) {
  const d = useData()
  const [q, setQ] = useState('')
  const [sel, setSel] = useState<Food | null>(null)
  const [amount, setAmount] = useState('')
  /** Lebensmittel, das nicht in der Datenbank ist */
  const [own, setOwn] = useState<OwnFood | null>(null)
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
  // Online-Suche (Open Food Facts) für Markenprodukte, die nicht in der eigenen Datenbank sind
  const [online, setOnline] = useState<{ q: string; items: OffProduct[] | null; error?: string } | null>(null)

  async function searchOnline() {
    const query = q.trim()
    setOnline({ q: query, items: null })
    try {
      setOnline({ q: query, items: await searchProducts(query) })
    } catch (err) {
      setOnline({ q: query, items: [], error: (err as Error).message })
    }
  }

  async function chooseOnline(p: OffProduct) {
    const existing = p.barcode ? d.foods.find((f) => f.barcode === p.barcode) : undefined
    const food = existing ?? productToFood(p, uid())
    if (!existing) await d.save('foods', [food])
    setOnline(null)
    choose(food)
  }

  function choose(f: Food) {
    setSel(f)
    setAmount(f.unit === 'g' ? '100' : '1')
    setQ('')
    setOwn(null)
  }

  function reset() {
    setSel(null)
    setAmount('')
    setQ('')
    setOwn(null)
  }

  async function add() {
    if (sel) {
      const a = num(amount) ?? 0
      if (a <= 0) return
      await d.addItems(date, meal, [itemFromFood(sel, a)])
    } else if (own) {
      const r = resolveOwnFood(own, d.foods)
      if (!r) {
        d.showToast('Bitte Name, Kalorien und Menge eintragen.')
        return
      }
      if (r.newFood) await d.save('foods', [r.newFood])
      await d.addItems(date, meal, [r.item])
    }
    d.showToast(`Eingetragen in ${meal} ✓`)
    reset()
  }

  async function useTemplate(t: MealTemplate) {
    await d.addItems(date, meal, t.items)
    d.showToast(`„${t.name}“ in ${meal} eingetragen ✓`)
  }

  const a = num(amount) ?? 0
  const preview = sel ? entryValues(sel, a) : own ? (resolveOwnFood(own, d.foods)?.item ?? null) : null
  const isFav = sel ? favIds.includes(sel.id) : false

  return (
    <div className="picker">
      {!sel && !own && (
        <>
          <input
            className="search"
            placeholder="🔍 Lebensmittel suchen …"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          {!q && (
            <>
              <button className="btn full" onClick={() => setOwn(newOwnFood(''))}>
                ➕ Neues Lebensmittel anlegen
              </button>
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
          {q && (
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
              {online?.q !== q.trim() ? (
                q.trim().length >= 3 && (
                  <button className="result free" onClick={searchOnline}>
                    🌐 {results.length ? 'Nicht dabei? ' : ''}Online nach „{q.trim()}“ suchen (Markenprodukte)
                  </button>
                )
              ) : online.items === null ? (
                <p className="muted small">🌐 Suche in Open Food Facts …</p>
              ) : (
                <>
                  <p className="muted small">
                    🌐 Online gefunden ({online.items.length}){online.error ? ` – Fehler: ${online.error}` : ''}. Antippen übernimmt das Produkt in deine Datenbank.
                  </p>
                  {online.items.map((p, i) => (
                    <button key={p.barcode + i} className="result" onClick={() => chooseOnline(p)}>
                      <span className="entry-name">
                        {p.name}
                        {p.brand && <span className="muted small"> · {p.brand}</span>}
                      </span>
                      <span className="muted small nowrap">{fmt(p.kcal100 ?? 0)} kcal / 100 g</span>
                    </button>
                  ))}
                </>
              )}
              <button className="result free" onClick={() => setOwn(newOwnFood(q.trim()))}>
                ➕ „{q}“ selbst anlegen (kcal pro 100 g oder pro Stück)
              </button>
            </div>
          )}
        </>
      )}

      {(sel || own) && (
        <div className="picked stack">
          <div className="row-between">
            <b>{sel ? sel.name : 'Eigenes Lebensmittel'}</b>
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
            own && <OwnFoodFields value={own} onChange={setOwn} />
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
