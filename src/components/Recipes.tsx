import { useState } from 'react'
import { useData } from '../DataContext'
import { itemFromFood } from '../lib/calc'
import { fmt, num, uid } from '../lib/format'
import type { Food, Recipe, TemplateItem } from '../types'
import { searchFoods } from '../lib/foodSearch'
import Modal from './Modal'

export const RECIPE_CATEGORY = 'Eigene Rezepte'

const r1 = (v: number) => Math.round(v * 10) / 10
type Key = 'kcal' | 'protein' | 'carbs' | 'fat' | 'fiber'
const KEYS: Key[] = ['kcal', 'protein', 'carbs', 'fat', 'fiber']

function totals(items: TemplateItem[]): Record<Key, number> {
  const t = { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }
  for (const it of items) for (const k of KEYS) t[k] += (it[k] as number | null | undefined) ?? 0
  return t
}

export default function Recipes({ onClose }: { onClose: () => void }) {
  const d = useData()
  const [edit, setEdit] = useState<Recipe | null>(null)
  const recipes = d.settingsData.recipes ?? []

  if (edit) return <RecipeEditor recipe={edit} onClose={() => setEdit(null)} />
  return (
    <Modal title="🍲 Eigene Rezepte" onClose={onClose}>
      <div className="stack">
        <p className="muted small">
          Zutaten einmal eingeben, die App rechnet die Werte pro 100 g und pro Portion aus. Das Rezept landet in deiner Lebensmittel-Datenbank (Kategorie „{RECIPE_CATEGORY}“) und du kannst
          beliebige Mengen davon eintragen.
        </p>
        <button className="btn primary" onClick={() => setEdit({ id: '', name: '', items: [], total_g: null, portions: 1, food_g_id: null, food_portion_id: null })}>
          + Neues Rezept
        </button>
        {recipes.map((r) => {
          const t = totals(r.items)
          return (
            <button key={r.id} className="entry" onClick={() => setEdit(r)}>
              <span className="entry-name">
                {r.name}
                <span className="muted small block">
                  {r.items.length} Zutaten · {r.portions} Portion{r.portions === 1 ? '' : 'en'}
                </span>
              </span>
              <span className="entry-kcal">
                {fmt(t.kcal / (r.portions || 1))}
                <span className="muted small block">/Portion</span>
              </span>
            </button>
          )
        })}
      </div>
    </Modal>
  )
}

function RecipeEditor({ recipe, onClose }: { recipe: Recipe; onClose: () => void }) {
  const d = useData()
  const [name, setName] = useState(recipe.name)
  const [items, setItems] = useState<TemplateItem[]>(recipe.items)
  const [totalG, setTotalG] = useState(recipe.total_g ? String(recipe.total_g) : '')
  const [portions, setPortions] = useState(String(recipe.portions || 1))
  const [q, setQ] = useState('')
  const [sel, setSel] = useState<Food | null>(null)
  const [amount, setAmount] = useState('')

  const t = totals(items)
  const rawG = items.reduce((s, it) => s + (it.unit === 'g' ? it.amount : 0), 0)
  const p = Math.max(1, num(portions) ?? 1)
  const tg = num(totalG)

  function addItem() {
    const a = num(amount)
    if (!sel || !a || a <= 0) return
    setItems([...items, itemFromFood(sel, a)])
    setSel(null)
    setQ('')
    setAmount('')
  }

  async function save() {
    if (!name.trim() || !items.length) return d.showToast('Bitte Name und mindestens eine Zutat eintragen.')
    const per = (div: number) => Object.fromEntries(KEYS.map((k) => [k, r1(t[k] / div)])) as Record<Key, number>
    const foods: Food[] = []
    const gId = tg && tg > 0 ? recipe.food_g_id || uid() : null
    if (gId && tg) foods.push({ id: gId, category: RECIPE_CATEGORY, name: name.trim(), unit: 'g', grams: 100, ...per(tg / 100) })
    const pId = recipe.food_portion_id || uid()
    foods.push({ id: pId, category: RECIPE_CATEGORY, name: `${name.trim()} (1 Portion)`, unit: 'stk', grams: tg ? Math.round(tg / p) : null, ...per(p) })
    await d.save('foods', foods)
    if (recipe.food_g_id && !gId) await d.remove('foods', [recipe.food_g_id])
    const next: Recipe = { id: recipe.id || uid(), name: name.trim(), items, total_g: tg, portions: p, food_g_id: gId, food_portion_id: pId }
    const all = (d.settingsData.recipes ?? []).filter((r) => r.id !== next.id)
    await d.saveSettings({ recipes: [...all, next] })
    d.showToast('Rezept gespeichert ✓')
    onClose()
  }

  async function del() {
    await d.remove('foods', [recipe.food_g_id, recipe.food_portion_id].filter((x): x is string => !!x))
    await d.saveSettings({ recipes: (d.settingsData.recipes ?? []).filter((r) => r.id !== recipe.id) })
    d.showToast('Rezept gelöscht')
    onClose()
  }

  const results = q.trim() && !sel ? searchFoods(d.foods.filter((f) => f.category !== RECIPE_CATEGORY), q, 8) : []

  return (
    <Modal title={recipe.id ? 'Rezept bearbeiten' : 'Neues Rezept'} onClose={onClose}>
      <div className="stack">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name, z. B. Chili con Carne (eigenes)" />
        <h3>Zutaten</h3>
        {items.map((it, i) => (
          <div key={i} className="entry">
            <span className="entry-main">
              <span className="entry-name">{it.name}</span>
              <span className="muted small">
                {fmt(it.amount)} {it.unit === 'g' ? 'g' : 'Stk.'}
              </span>
              <span className="entry-kcal">{fmt(it.kcal)}</span>
            </span>
            <button className="icon-btn del" onClick={() => setItems(items.filter((_, j) => j !== i))} aria-label="Zutat entfernen">
              🗑
            </button>
          </div>
        ))}
        {sel ? (
          <div className="row">
            <label className="grow small">
              {sel.name} ({sel.unit === 'g' ? 'Gramm' : 'Stück'})
            </label>
            <input inputMode="decimal" className="w120" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus onKeyDown={(e) => e.key === 'Enter' && addItem()} />
            <button className="btn small primary" onClick={addItem}>
              +
            </button>
          </div>
        ) : (
          <input placeholder="🔍 Zutat suchen …" value={q} onChange={(e) => setQ(e.target.value)} />
        )}
        {results.length > 0 && (
          <div className="results">
            {results.map((f) => (
              <button key={f.id} className="result" onClick={() => setSel(f)}>
                <span>{f.name}</span>
                <span className="muted small nowrap">
                  {fmt(f.kcal)} kcal / {f.unit === 'g' ? '100 g' : 'Stk.'}
                </span>
              </button>
            ))}
          </div>
        )}
        <div className="row">
          <label className="grow">Gewicht fertig gekocht (g, optional)</label>
          <input inputMode="decimal" className="w120" value={totalG} onChange={(e) => setTotalG(e.target.value)} placeholder={rawG ? `roh ${fmt(rawG)}` : ''} />
        </div>
        <div className="row">
          <label className="grow">Anzahl Portionen</label>
          <input inputMode="decimal" className="w120" value={portions} onChange={(e) => setPortions(e.target.value)} />
        </div>
        <p className="muted small">
          Gesamt: <b>{fmt(t.kcal)} kcal</b> · Eiweiß {fmt(t.protein)} g · KH {fmt(t.carbs)} g · Fett {fmt(t.fat)} g · Ballaststoffe {fmt(t.fiber)} g
          <br />
          Pro Portion: <b>{fmt(t.kcal / p)} kcal</b>
          {tg ? (
            <>
              {' '}
              · pro 100 g: <b>{fmt((t.kcal / tg) * 100)} kcal</b>
            </>
          ) : null}
        </p>
        <p className="muted small">Tipp: Topf vorher leer wiegen, dann mit dem fertigen Essen. So bekommst du das Gewicht fertig gekocht und kannst später jede Menge abwiegen.</p>
        <button className="btn primary" onClick={save}>
          Speichern
        </button>
        {recipe.id && (
          <button className="btn danger" onClick={del}>
            🗑 Rezept löschen
          </button>
        )}
      </div>
    </Modal>
  )
}
