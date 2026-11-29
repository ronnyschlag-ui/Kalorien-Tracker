import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Backend, TableName } from './lib/backend'
import type { Activity, BodyLog, Day, Food, FoodEntry, SettingsData, SettingsRow } from './types'
import { DEFAULT_SETTINGS } from './types'
import { uid } from './lib/format'
import seed from './data/seedFoods.json'

interface Tables {
  foods: Food[]
  food_entries: FoodEntry[]
  activities: Activity[]
  days: Day[]
  body_logs: BodyLog[]
  settings: SettingsRow[]
}

/** Erhöhen, wenn neue Start-Lebensmittel dazukommen: fehlende werden dann bei allen Nutzern ergänzt */
const SEED_VERSION = 2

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
  toast: string | null
  showToast(msg: string): void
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
  const [toast, setToast] = useState<string | null>(null)
  const toastTimer = useRef<number | undefined>(undefined)

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 3500)
  }, [])

  const reload = useCallback(async () => {
    const names: TableName[] = ['foods', 'food_entries', 'activities', 'days', 'body_logs', 'settings']
    const res = await Promise.all(names.map((n) => backend.loadAll(n)))
    const next = Object.fromEntries(names.map((n, i) => [n, res[i]])) as unknown as Tables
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
      const have = new Set(next.foods.map((f) => `${f.unit}|${f.name.toLowerCase()}`))
      const add = seedFoods().filter((f) => !have.has(`${f.unit}|${f.name.toLowerCase()}`))
      if (add.length) {
        await backend.upsert('foods', add as never)
        next.foods = [...next.foods, ...add]
      }
      const row = next.settings[0] ?? { id: uid(), data: DEFAULT_SETTINGS }
      const s: SettingsRow = { ...row, data: { ...DEFAULT_SETTINGS, ...row.data, seed_version: SEED_VERSION } }
      await backend.upsert('settings', [s] as never)
      next.settings = [s]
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
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
