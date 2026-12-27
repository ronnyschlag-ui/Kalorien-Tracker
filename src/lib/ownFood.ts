import type { Food, FoodEntry, TemplateItem, Unit } from '../types'
import { itemFromFood } from './calc'
import { parseAiEntryName } from './fiber'
import { num, uid } from './format'

export const OWN_CATEGORY = 'Eigene'

/** Eingaben für ein Lebensmittel, das nicht in der Datenbank ist */
export interface OwnFood {
  name: string
  /** 'g' = Werte pro 100 g, 'stk' = pro Stück, 'frei' = nur Gesamt-Kalorien */
  mode: Unit | 'frei'
  kcal: string
  protein: string
  carbs: string
  fat: string
  fiber: string
  amount: string
  /** dauerhaft in der Lebensmittel-Datenbank speichern */
  store: boolean
}

export const numStr = (v: number | null | undefined) => (v == null ? '' : String(v).replace('.', ','))

export function newOwnFood(name: string, mode: OwnFood['mode'] = 'g', amount = mode === 'g' ? 100 : 1): OwnFood {
  return { name, mode, kcal: '', protein: '', carbs: '', fat: '', fiber: '', amount: numStr(amount), store: true }
}

/** Freien Tageseintrag auf Menge umstellen: Vorschlag so, dass die Summe zunächst gleich bleibt */
export function ownFoodFromEntry(e: FoodEntry, mode: OwnFood['mode']): OwnFood {
  const ai = parseAiEntryName(e.name)
  const grams = mode === 'g' && ai && ai.grams > 0 ? ai.grams : 100
  const per = (v: number | null | undefined) => numStr(v == null ? null : Math.round(v * (mode === 'g' ? 100 / grams : 1) * 10) / 10)
  return {
    name: mode === 'frei' ? e.name : (ai?.name ?? e.name),
    mode,
    kcal: per(e.kcal),
    protein: per(e.protein),
    carbs: per(e.carbs),
    fat: per(e.fat),
    fiber: per(e.fiber),
    amount: numStr(mode === 'g' ? grams : 1),
    store: true,
  }
}

/**
 * Macht aus den Eingaben einen Tageseintrag und, falls gewünscht, ein neues Lebensmittel.
 * Gibt es genau dasselbe schon, wird es wiederverwendet statt doppelt angelegt.
 * null = Eingaben unvollständig.
 */
export function resolveOwnFood(o: OwnFood, foods: Food[]): { item: TemplateItem; newFood: Food | null } | null {
  const name = o.name.trim()
  const kcal = num(o.kcal)
  if (!name || kcal === null || kcal < 0) return null
  if (o.mode === 'frei') return { item: { food_id: null, name, unit: 'frei', amount: 1, kcal: Math.round(kcal) }, newFood: null }
  const amount = num(o.amount) ?? 0
  if (amount <= 0) return null
  const food: Food = {
    id: uid(),
    category: OWN_CATEGORY,
    name,
    unit: o.mode,
    grams: o.mode === 'g' ? 100 : null,
    kcal,
    protein: num(o.protein),
    carbs: num(o.carbs),
    fat: num(o.fat),
    fiber: num(o.fiber),
  }
  const macros = ['protein', 'carbs', 'fat', 'fiber'] as const
  const existing = foods.find((f) => f.unit === food.unit && f.kcal === kcal && f.name.toLowerCase() === name.toLowerCase() && macros.every((k) => food[k] == null || food[k] === f[k]))
  if (existing) return { item: itemFromFood(existing, amount), newFood: null }
  const item = itemFromFood(food, amount)
  return o.store ? { item, newFood: food } : { item: { ...item, food_id: null }, newFood: null }
}
