import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { FIBER_COLUMNS, MACRO_COLUMNS, setMissingColumns, type Backend, type TableName } from './lib/backend'
import type { Activity, BodyLog, Day, Food, FoodEntry, SettingsData, SettingsRow, TemplateItem } from './types'
import { DEFAULT_SETTINGS } from './types'
import { uid } from './lib/format'
import { entryValues, saneMacros } from './lib/calc'

const pickMacros = (x: Food | FoodEntry) => ({ protein: x.protein, carbs: x.carbs, fat: x.fat, fiber: x.fiber })
import { estimateFiber, parseAiEntryName } from './lib/fiber'
import seed from './data/seedFoods.json'
import migrations from './data/seedMigrations.json'

interface Tables {
  foods: Food[]
  food_entries: FoodEntry[]
  activities: Activity[]
  days: Day[]
  body_logs: BodyLog[]
  settings: SettingsRow[]
}

/** Erhöhen, wenn neue Start-Lebensmittel dazukommen: fehlende werden dann bei allen Nutzern ergänzt */
const SEED_VERSION = 13

const EMPTY: Tables = { foods: [], food_entries: [], activities: [], days: [], body_logs: [], settings: [] }

interface DataApi extends Tables {
  loading: boolean
  backend: Backend
  settingsData: SettingsData
  save<T extends TableName>(table: T, rows: Tables[T]): Promise<void>
  remove(table: TableName, ids: string[]): Promise<void>
  saveSettings(patch: Partial<SettingsData>): Promise<void>
  setSteps(date: string, steps: number | null): Promise<void>
  loadSeedFoods(): Promise<number>
  toast: Toast | null
  showToast(msg: string, action?: ToastAction): void
  /** false, wenn die Cloud-Datenbank noch keine Makro-Spalten hat (update-2.sql fehlt) */
  hasMacros: boolean
  hasFiber: boolean
  addItems(date: string, meal: string, items: TemplateItem[]): Promise<void>
  removeWithUndo(table: 'food_entries' | 'activities', ids: string[], label: string): Promise<void>
  toggleFavorite(foodId: string): Promise<void>
}

export interface ToastAction {
  label: string
  fn: () => void
}
interface Toast {
  msg: string
  action?: ToastAction
}

const Ctx = createContext<DataApi | null>(null)

export function useData(): DataApi {
  const v = useContext(Ctx)
  if (!v) throw new Error('DataProvider fehlt')
  return v
}

export function seedFoods(): Food[] {
  return (seed as Omit<Food, 'id'>[]).map((f) => ({ ...f, id: uid() }))
}

export function DataProvider({ backend, children }: { backend: Backend; children: ReactNode }) {
  const [t, setT] = useState<Tables>(EMPTY)
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState<Toast | null>(null)
  const [hasMacros, setHasMacros] = useState(true)
  const [hasFiber, setHasFiber] = useState(true)
  const toastTimer = useRef<number | undefined>(undefined)

  const showToast = useCallback((msg: string, action?: ToastAction) => {
    setToast({ msg, action })
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), action ? 6000 : 3500)
  }, [])

  const reload = useCallback(async () => {
    const names: TableName[] = ['foods', 'food_entries', 'activities', 'days', 'body_logs', 'settings']
    const res = await Promise.all(names.map((n) => backend.loadAll(n)))
    const next = Object.fromEntries(names.map((n, i) => [n, res[i]])) as unknown as Tables
    // Alte Cloud-Datenbank ohne Makro-Spalten erkennen
    const legacy = backend.kind === 'cloud' && next.foods.length > 0 && !('protein' in next.foods[0])
    const noFiber = backend.kind === 'cloud' && next.foods.length > 0 && !('fiber' in next.foods[0])
    setMissingColumns([...(legacy ? MACRO_COLUMNS : []), ...(noFiber ? FIBER_COLUMNS : [])])
    setHasMacros(!legacy)
    setHasFiber(!noFiber)
    // Beim allerersten Start die Lebensmittel-Datenbank aus der Excel-Vorlage laden
    if (next.foods.length === 0 && next.settings.length === 0) {
      const foods = seedFoods()
      await backend.upsert('foods', foods as never)
      next.foods = foods
      const s: SettingsRow = { id: uid(), data: { ...DEFAULT_SETTINGS, seed_version: SEED_VERSION } }
      await backend.upsert('settings', [s] as never)
      next.settings = [s]
    } else if ((next.settings[0]?.data?.seed_version ?? 1) < SEED_VERSION) {
      // Neue Start-Lebensmittel ergänzen, ohne vorhandene zu verändern
      // Alte Start-Einträge umbenennen/aktualisieren bzw. entfernen, aber nur wenn der Nutzer sie nicht verändert hat
      const key = (u: string, n: string) => `${u}|${n.toLowerCase()}`
      const retire = new Map(migrations.retire.map((r) => [key(r.unit, r.name), r.kcal]))
      const delIds = next.foods.filter((f) => retire.get(key(f.unit, f.name)) === f.kcal).map((f) => f.id)
      if (delIds.length) {
        await backend.remove('foods', delIds)
        const del = new Set(delIds)
        next.foods = next.foods.filter((f) => !del.has(f.id))
      }
      const upd = new Map(migrations.update.map((u) => [key(u.unit, u.name), u]))
      const changed = next.foods
        .filter((f) => upd.get(key(f.unit, f.name))?.kcal === f.kcal)
        .map((f) => ({ ...f, ...(upd.get(key(f.unit, f.name))!.patch as Partial<Food>) }))
      if (changed.length) {
        await backend.upsert('foods', changed as never)
        const byId = new Map(changed.map((f) => [f.id, f]))
        next.foods = next.foods.map((f) => byId.get(f.id) ?? f)
        // Frühere Einträge dieser Lebensmittel mit den korrigierten Nährwerten neu berechnen
        const fixed = next.food_entries
          .filter((e) => e.food_id && byId.has(e.food_id) && e.unit !== 'frei')
          .map((e) => ({ ...e, ...entryValues(byId.get(e.food_id!)!, e.amount) }))
        if (fixed.length) {
          await backend.upsert('food_entries', fixed as never)
          const fixById = new Map(fixed.map((e) => [e.id, e]))
          next.food_entries = next.food_entries.map((e) => fixById.get(e.id) ?? e)
        }
      }
      const have = new Set(next.foods.map((f) => key(f.unit, f.name)))
      const seeds = seedFoods()
      const add = seeds.filter((f) => !have.has(`${f.unit}|${f.name.toLowerCase()}`))
      // Makros bei vorhandenen Start-Lebensmitteln ergänzen (nur wenn noch leer, kcal bleiben wie sie sind)
      if (!legacy) {
        const seedByKey = new Map(seeds.map((f) => [`${f.unit}|${f.name.toLowerCase()}`, f]))
        const fill = next.foods
          .filter((f) => (f.protein == null || (!noFiber && f.fiber == null)) && seedByKey.has(`${f.unit}|${f.name.toLowerCase()}`))
          .map((f) => {
            const sd = seedByKey.get(`${f.unit}|${f.name.toLowerCase()}`)!
            // Makros proportional anpassen, falls kcal geändert wurden
            const k = sd.kcal ? f.kcal / sd.kcal : 1
            const r = (v: number | null | undefined) => (v == null ? null : Math.round(v * k * 10) / 10)
            const macros = f.protein == null ? { protein: r(sd.protein), carbs: r(sd.carbs), fat: r(sd.fat) } : {}
            const fiber = !noFiber && f.fiber == null ? { fiber: r(sd.fiber) } : {}
            return { ...f, ...macros, ...fiber }
          })
        if (fill.length) {
          await backend.upsert('foods', fill as never)
          const byId = new Map(fill.map((f) => [f.id, f]))
          next.foods = next.foods.map((f) => byId.get(f.id) ?? f)
        }
      }
      if (add.length) {
        await backend.upsert('foods', add as never)
        next.foods = [...next.foods, ...add]
      }
      const row = next.settings[0] ?? { id: uid(), data: DEFAULT_SETTINGS }
      // Ohne Makro-Spalten nur Version 2 merken, damit die Makros nach dem Datenbank-Update nachgetragen werden
      // ohne Ballaststoff-Spalte eine Version zurück, damit sie nach dem Update nachgetragen werden
      const s: SettingsRow = { ...row, data: { ...DEFAULT_SETTINGS, ...row.data, seed_version: legacy ? 2 : noFiber ? SEED_VERSION - 1 : SEED_VERSION } }
      await backend.upsert('settings', [s] as never)
      next.settings = [s]
    }
    // Ballaststoffe bei älteren Einträgen nachtragen (aus dem verknüpften Lebensmittel)
    if (!noFiber) {
      const foodById = new Map(next.foods.map((f) => [f.id, f]))
      const fix = next.food_entries
        .flatMap((e): FoodEntry[] => {
          const f = e.food_id ? foodById.get(e.food_id) : undefined
          // fehlend, oder 0 aus einem früher falschen Datenbankwert (z. B. Weintrauben)
          if (f && f.fiber != null && (e.fiber == null || (e.fiber === 0 && f.fiber > 0))) {
            const factor = e.unit === 'g' ? e.amount / 100 : e.amount
            return [{ ...e, fiber: Math.round(f.fiber * factor * 10) / 10 }]
          }
          // KI-Einträge ohne Ballaststoffe (ältere KI-Funktion): grob über Name und Gramm schätzen
          const ai = !e.food_id && e.fiber == null ? parseAiEntryName(e.name) : null
          const est = ai ? estimateFiber(ai.name, ai.grams) : null
          return est != null ? [{ ...e, fiber: est }] : []
        })
      if (fix.length) {
        await backend.upsert('food_entries', fix as never)
        const byId = new Map(fix.map((e) => [e.id, e]))
        next.food_entries = next.food_entries.map((e) => byId.get(e.id) ?? e)
      }
    }
    // Unplausible Makros (z. B. 991 g Fett bei 300 kcal) in Lebensmitteln und Einträgen leeren
    if (!legacy) {
      const keys = ['protein', 'carbs', 'fat', 'fiber'] as const
      const changed = <T extends Food | FoodEntry>(a: T, b: T) => keys.some((k) => (a[k] ?? null) !== (b[k] ?? null))
      const badFoods = next.foods.map((f) => ({ ...f, ...saneMacros(f.kcal, pickMacros(f)) })).filter((f, i) => changed(f, next.foods[i]))
      if (badFoods.length) {
        await backend.upsert('foods', badFoods as never)
        const byId = new Map(badFoods.map((f) => [f.id, f]))
        next.foods = next.foods.map((f) => byId.get(f.id) ?? f)
      }
      const badEntries = next.food_entries.map((e) => ({ ...e, ...saneMacros(e.kcal, pickMacros(e)) })).filter((e, i) => changed(e, next.food_entries[i]))
      if (badEntries.length) {
        await backend.upsert('food_entries', badEntries as never)
        const byId = new Map(badEntries.map((e) => [e.id, e]))
        next.food_entries = next.food_entries.map((e) => byId.get(e.id) ?? e)
      }
    }
    setT(next)
  }, [backend])

  useEffect(() => {
    setLoading(true)
    reload()
      .catch((e: Error) => showToast('Laden fehlgeschlagen: ' + e.message))
      .finally(() => setLoading(false))
  }, [reload, showToast])

  const save = useCallback(
    async <K extends TableName>(table: K, rows: Tables[K]) => {
      setT((prev) => {
        const list = prev[table] as { id: string }[]
        const byId = new Map(list.map((r) => [r.id, r]))
        for (const r of rows as { id: string }[]) byId.set(r.id, r)
        return { ...prev, [table]: [...byId.values()] }
      })
      try {
        await backend.upsert(table, rows as never)
      } catch (e) {
        showToast('Speichern fehlgeschlagen: ' + (e as Error).message)
        reload().catch(() => {})
      }
    },
    [backend, reload, showToast],
  )

  const remove = useCallback(
    async (table: TableName, ids: string[]) => {
      const set = new Set(ids)
      setT((prev) => ({ ...prev, [table]: (prev[table] as { id: string }[]).filter((r) => !set.has(r.id)) }))
      try {
        await backend.remove(table, ids)
      } catch (e) {
        showToast('Löschen fehlgeschlagen: ' + (e as Error).message)
        reload().catch(() => {})
      }
    },
    [backend, reload, showToast],
  )

  const settingsData = useMemo<SettingsData>(
    () => ({ ...DEFAULT_SETTINGS, ...(t.settings[0]?.data ?? {}) }),
    [t.settings],
  )

  const saveSettings = useCallback(
    async (patch: Partial<SettingsData>) => {
      const row: SettingsRow = { id: t.settings[0]?.id ?? uid(), data: { ...settingsData, ...patch } }
      await save('settings', [row])
    },
    [t.settings, settingsData, save],
  )

  const setSteps = useCallback(
    async (date: string, steps: number | null) => {
      const existing = t.days.find((d) => d.date === date)
      await save('days', [{ id: existing?.id ?? uid(), date, steps }])
    },
    [t.days, save],
  )

  const loadSeedFoods = useCallback(async () => {
    const have = new Set(t.foods.map((f) => `${f.unit}|${f.name.toLowerCase()}`))
    const add = seedFoods().filter((f) => !have.has(`${f.unit}|${f.name.toLowerCase()}`))
    await save('foods', add)
    return add.length
  }, [t.foods, save])

  const addItems = useCallback(
    async (date: string, meal: string, items: TemplateItem[]) => {
      const base = Date.now()
      await save(
        'food_entries',
        items.map((it, i) => ({ ...it, id: uid(), date, meal, created_at: new Date(base + i).toISOString() })),
      )
    },
    [save],
  )

  const removeWithUndo = useCallback(
    async (table: 'food_entries' | 'activities', ids: string[], label: string) => {
      const set = new Set(ids)
      const backup = (t[table] as { id: string }[]).filter((r) => set.has(r.id))
      await remove(table, ids)
      showToast(label + ' gelöscht', {
        label: 'Rückgängig',
        fn: () => {
          save(table, backup as never)
          setToast(null)
        },
      })
    },
    [t, remove, save, showToast],
  )

  const toggleFavorite = useCallback(
    async (foodId: string) => {
      const fav = new Set(settingsData.favorites ?? [])
      if (fav.has(foodId)) fav.delete(foodId)
      else fav.add(foodId)
      await saveSettings({ favorites: [...fav] })
    },
    [settingsData.favorites, saveSettings],
  )

  const value: DataApi = {
    ...t,
    loading,
    backend,
    settingsData,
    save,
    remove,
    saveSettings,
    setSteps,
    loadSeedFoods,
    toast,
    showToast,
    hasMacros,
    hasFiber,
    addItems,
    removeWithUndo,
    toggleFavorite,
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
