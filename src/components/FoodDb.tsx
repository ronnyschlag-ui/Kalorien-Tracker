import { useMemo, useRef, useState } from 'react'
import { useData } from '../DataContext'
import { exportFoods, readFoodsFromExcel, type ImportedFood } from '../lib/excel'
import { fmt, num, uid } from '../lib/format'
import { searchFoods } from '../lib/foodSearch'
import type { Food, Unit } from '../types'
import Modal from './Modal'
import LabelPhotoButton from './LabelPhotoButton'
import Recipes from './Recipes'

export default function FoodDb() {
  const d = useData()
  const [q, setQ] = useState('')
  const [unit, setUnit] = useState<'alle' | Unit>('alle')
  const [cat, setCat] = useState('')
  const [edit, setEdit] = useState<Food | null>(null)
  const [imp, setImp] = useState<ImportedFood[] | null>(null)
  const [recipes, setRecipes] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const cats = useMemo(() => [...new Set(d.foods.map((f) => f.category).filter(Boolean))].sort(), [d.foods])
  const [showAll, setShowAll] = useState(false)
  const list = useMemo(() => {
    const favs = d.settingsData.favorites ?? []
    const pool = d.foods.filter((f) => (unit === 'alle' || f.unit === unit) && (!cat || f.category === cat || (cat === '__fav' && favs.includes(f.id))))
    // Mit Suchbegriff: gleiche Suche wie beim Eintragen (Synonyme, Tippfehler), sonst alphabetisch
    return q.trim() ? searchFoods(pool, q, Infinity) : pool.sort((a, b) => a.name.localeCompare(b.name))
  }, [d.foods, q, unit, cat, d.settingsData.favorites])
  const LIMIT = 150
  const shown = showAll ? list : list.slice(0, LIMIT)

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    try {
      const rows = await readFoodsFromExcel(f)
      if (!rows.length) d.showToast('In der Datei wurden keine Lebensmittel gefunden.')
      else setImp(rows)
    } catch (err) {
      d.showToast('Datei konnte nicht gelesen werden: ' + (err as Error).message)
    }
  }

  return (
    <>
      <div className="card">
        <div className="row-between">
          <h3>📚 Lebensmittel ({d.foods.length})</h3>
          <button className="btn small" onClick={() => setRecipes(true)}>
            🍲 Rezepte
          </button>
          <button className="btn small primary" onClick={() => setEdit({ id: '', category: cat, name: '', unit: unit === 'stk' ? 'stk' : 'g', grams: unit === 'stk' ? null : 100, kcal: 0 })}>
            + Neu
          </button>
        </div>
        <input className="search" placeholder="🔍 Suchen …" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="chips">
          {(['alle', 'g', 'stk'] as const).map((u) => (
            <button key={u} className={'chip' + (unit === u ? ' on' : '')} onClick={() => setUnit(u)}>
              {u === 'alle' ? 'Alle' : u === 'g' ? 'pro 100 g' : 'pro Stück'}
            </button>
          ))}
        </div>
        <select value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">Alle Kategorien</option>
          <option value="__fav">⭐ Nur Favoriten</option>
          {cats.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <div className="foodlist">
          {shown.map((f) => (
            <button key={f.id} className="entry" onClick={() => setEdit(f)}>
              <span className="entry-name">
                {(d.settingsData.favorites ?? []).includes(f.id) ? '⭐ ' : ''}
                {f.name}
                <span className="muted small block">{f.category}</span>
              </span>
              <span className="entry-kcal">
                {fmt(f.kcal)}
                <span className="muted small block">{f.unit === 'g' ? '/100 g' : f.grams ? `/Stk. (${fmt(f.grams)} g)` : '/Stk.'}</span>
              </span>
            </button>
          ))}
          {!list.length && <p className="muted small">Nichts gefunden.</p>}
          {list.length > shown.length && (
            <button className="btn small" onClick={() => setShowAll(true)}>
              Alle {list.length} anzeigen (oder Suche/Kategorie eingrenzen)
            </button>
          )}
        </div>
      </div>

      <div className="card">
        <h3>📄 Excel</h3>
        <p className="muted small">Format wie deine Essensdatenbank: Blatt „pro 100 g“ und Blatt „Stück“ mit den Spalten Kategorie, Produkt, Menge_Gramm, Kalorien_pro_Einheit und optional Eiweiss_g, Kohlenhydrate_g, Fett_g.</p>
        <div className="row gap">
          <button className="btn grow" onClick={() => exportFoods(d.foods)}>
            ⬇️ Exportieren
          </button>
          <button className="btn grow" onClick={() => fileRef.current?.click()}>
            ⬆️ Importieren
          </button>
          <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" hidden onChange={onFile} />
        </div>
      </div>

      {edit && <FoodForm food={edit} cats={cats} onClose={() => setEdit(null)} />}
      {recipes && <Recipes onClose={() => setRecipes(false)} />}
      {imp && <ImportDialog rows={imp} onClose={() => setImp(null)} />}
    </>
  )
}

function FoodForm({ food, cats, onClose }: { food: Food; cats: string[]; onClose: () => void }) {
  const d = useData()
  const [name, setName] = useState(food.name)
  const [category, setCategory] = useState(food.category)
  const [unit, setUnit] = useState<Unit>(food.unit)
  const [grams, setGrams] = useState(food.grams?.toString() ?? '')
  const [kcal, setKcal] = useState(food.kcal ? String(food.kcal).replace('.', ',') : '')
  const str = (v: number | null | undefined) => (v == null ? '' : String(v).replace('.', ','))
  const [protein, setProtein] = useState(str(food.protein))
  const [carbs, setCarbs] = useState(str(food.carbs))
  const [fat, setFat] = useState(str(food.fat))
  const [fiber, setFiber] = useState(str(food.fiber))
  const isFav = (d.settingsData.favorites ?? []).includes(food.id)
  const used = food.id ? d.food_entries.filter((e) => e.food_id === food.id).length : 0

  function submit() {
    const k = num(kcal)
    if (!name.trim() || k === null) {
      d.showToast('Bitte Name und Kalorien eintragen.')
      return
    }
    d.save('foods', [
      { ...food, id: food.id || uid(), name: name.trim(), category: category.trim(), unit, grams: unit === 'g' ? 100 : num(grams), kcal: k, protein: num(protein), carbs: num(carbs), fat: num(fat), fiber: num(fiber) },
    ])
    onClose()
  }

  return (
    <Modal title={food.id ? 'Lebensmittel bearbeiten' : 'Neues Lebensmittel'} onClose={onClose}>
      <div className="stack">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" autoFocus={!food.id} />
        <input list="cats" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Kategorie" />
        <datalist id="cats">
          {cats.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        <div className="chips">
          <button className={'chip' + (unit === 'g' ? ' on' : '')} onClick={() => setUnit('g')}>
            pro 100 g
          </button>
          <button className={'chip' + (unit === 'stk' ? ' on' : '')} onClick={() => setUnit('stk')}>
            pro Stück / Portion
          </button>
        </div>
        {unit === 'stk' && (
          <div className="row">
            <label className="grow">Gewicht pro Stück (g, optional)</label>
            <input inputMode="decimal" className="w120" value={grams} onChange={(e) => setGrams(e.target.value)} />
          </div>
        )}
        <div className="row">
          <label className="grow">Kalorien {unit === 'g' ? 'pro 100 g' : 'pro Stück'}</label>
          <input inputMode="decimal" className="w120" value={kcal} onChange={(e) => setKcal(e.target.value)} />
        </div>
        <LabelPhotoButton
          onValues={(v) => {
            setName((n) => n.trim() || v.name)
            setUnit(v.unit)
            setKcal(str(v.kcal))
            setProtein(str(v.protein))
            setCarbs(str(v.carbs))
            setFat(str(v.fat))
            setFiber(str(v.fiber))
          }}
        />
        {d.hasMacros && (
          <>
            <p className="muted small">Makros {unit === 'g' ? 'pro 100 g' : 'pro Stück'} (optional):</p>
            <div className="grid3 inputs">
              <label>
                Eiweiß g
                <input inputMode="decimal" value={protein} onChange={(e) => setProtein(e.target.value)} />
              </label>
              <label>
                Kohlenh. g
                <input inputMode="decimal" value={carbs} onChange={(e) => setCarbs(e.target.value)} />
              </label>
              <label>
                Fett g
                <input inputMode="decimal" value={fat} onChange={(e) => setFat(e.target.value)} />
              </label>
            </div>
            {d.hasFiber && (
              <div className="row">
                <label className="grow small">Ballaststoffe g</label>
                <input inputMode="decimal" className="w120" value={fiber} onChange={(e) => setFiber(e.target.value)} />
              </div>
            )}
          </>
        )}
        {food.barcode && <p className="muted small">Barcode: {food.barcode}</p>}
        <button className="btn primary" onClick={submit}>
          Speichern
        </button>
        {food.id && (
          <button className="btn" onClick={() => d.toggleFavorite(food.id)}>
            {isFav ? '⭐ Favorit (entfernen)' : '☆ Als Favorit markieren'}
          </button>
        )}
        {food.id && (
          <button
            className="btn danger"
            onClick={() => {
              d.remove('foods', [food.id])
              onClose()
            }}
          >
            Löschen{used ? ` (bleibt in ${used} Einträgen erhalten)` : ''}
          </button>
        )}
      </div>
    </Modal>
  )
}

function ImportDialog({ rows, onClose }: { rows: ImportedFood[]; onClose: () => void }) {
  const d = useData()
  const keyOf = (f: { unit: string; name: string }) => `${f.unit}|${f.name.toLowerCase()}`
  const existing = new Map(d.foods.map((f) => [keyOf(f), f]))
  const updates = rows.filter((r) => existing.has(keyOf(r)))
  const news = rows.filter((r) => !existing.has(keyOf(r)))

  async function merge() {
    const out: Food[] = rows.map((r) => ({ ...r, id: existing.get(keyOf(r))?.id ?? uid() }))
    await d.save('foods', out)
    d.showToast(`${news.length} neu, ${updates.length} aktualisiert`)
    onClose()
  }

  async function replace() {
    if (!window.confirm('Wirklich die komplette Datenbank durch die Datei ersetzen? Lebensmittel, die nicht in der Datei sind, werden gelöscht.')) return
    const keep = new Set(rows.map(keyOf))
    const del = d.foods.filter((f) => !keep.has(keyOf(f))).map((f) => f.id)
    await d.remove('foods', del)
    await merge()
  }

  return (
    <Modal title="Excel importieren" onClose={onClose}>
      <div className="stack">
        <p>
          In der Datei: <b>{rows.length}</b> Lebensmittel.
          <br />
          Davon <b>{news.length}</b> neu und <b>{updates.length}</b> schon vorhanden (werden aktualisiert).
        </p>
        <button className="btn primary" onClick={merge}>
          Zusammenführen (empfohlen)
        </button>
        <button className="btn danger" onClick={replace}>
          Datenbank komplett ersetzen
        </button>
      </div>
    </Modal>
  )
}
