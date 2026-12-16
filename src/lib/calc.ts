import { ACTIVITY_LEVELS, type Activity, type ActivityLevel, type BodyLog, type Day, type Food, type FoodEntry, type SettingsData, type TemplateItem } from '../types'
import { addDays, startOfWeek, today } from './date'

export interface BmrInfo {
  value: number | null
  method: string
  weight: number | null
  bodyFat: number | null
  lbm: number | null
}

/** Letzter Körper-Eintrag mit Gewicht an oder vor dem Datum (sonst der früheste) */
export function bodyAt(logs: BodyLog[], date: string): { weight: number | null; bodyFat: number | null } {
  const sorted = [...logs].sort((a, b) => a.date.localeCompare(b.date))
  let weight: number | null = null
  let bodyFat: number | null = null
  for (const l of sorted) {
    if (l.date > date) break
    if (l.weight) weight = l.weight
    if (l.body_fat) bodyFat = l.body_fat
  }
  if (weight === null) {
    const first = sorted.find((l) => l.weight)
    if (first) weight = first.weight
  }
  if (bodyFat === null) {
    const first = sorted.find((l) => l.body_fat)
    if (first) bodyFat = first.body_fat
  }
  return { weight, bodyFat }
}

export function calcBmr(s: SettingsData, logs: BodyLog[], date: string): BmrInfo {
  const { weight, bodyFat } = bodyAt(logs, date)
  const lbm = weight && bodyFat ? weight * (1 - bodyFat / 100) : null
  if (s.bmr_mode === 'manual' && s.bmr_manual) {
    return { value: s.bmr_manual, method: 'Eigener Wert', weight, bodyFat, lbm }
  }
  if (lbm) {
    return { value: Math.round(370 + 21.6 * lbm), method: 'Katch-McArdle (Gewicht + Körperfett)', weight, bodyFat, lbm }
  }
  if (weight && s.height_cm && s.birth_year) {
    const age = new Date().getFullYear() - s.birth_year
    const base = 10 * weight + 6.25 * s.height_cm - 5 * age
    const v = s.sex === 'm' ? base + 5 : base - 161
    return { value: Math.round(v), method: 'Mifflin-St Jeor (Gewicht, Größe, Alter)', weight, bodyFat, lbm }
  }
  return { value: null, method: 'Fehlt: bitte Gewicht und Körperfett eintragen', weight, bodyFat, lbm }
}

export interface DaySummary {
  date: string
  intake: number
  bmr: number
  totalSteps: number
  sportSteps: number
  dailySteps: number
  stepsKcal: number
  /** Aufschlag Grundaktivität (Verdauung, Stehen usw.) */
  activityKcal: number
  activityLevel: ActivityLevel
  sportKcal: number
  expenditure: number
  /** positiv = Defizit (weniger gegessen als verbraucht) */
  deficit: number
  hasFood: boolean
  protein: number
  carbs: number
  fat: number
  fiber: number
  /** true, wenn alle Einträge Makro-Werte haben */
  macrosComplete: boolean
  /** manuell überschrieben */
  intakeManual: boolean
  deficitManual: boolean
  /** Tag liegt in einer Pause (Urlaub/Krankheit) */
  paused: string | null
}

/** Name der Pause an diesem Tag oder null */
export function pauseAt(settings: SettingsData, date: string): string | null {
  const p = (settings.pauses ?? []).find((x) => x.from <= date && date <= x.to)
  return p ? p.label || 'Pause' : null
}

/** Ziel-Defizit an einem Tag (in einer Pause: 0 = Gewicht halten) */
export function targetAt(settings: SettingsData, date: string): number {
  return pauseAt(settings, date) ? 0 : settings.target_deficit
}

export function summarizeDay(
  date: string,
  entries: FoodEntry[],
  activities: Activity[],
  days: Day[],
  settings: SettingsData,
  logs: BodyLog[],
): DaySummary {
  const list = entries.filter((e) => e.date === date)
  const intake = list.reduce((s, e) => s + (toNum(e.kcal) ?? 0), 0)
  const acts = activities.filter((a) => a.date === date)
  const sportKcal = acts.reduce((s, a) => s + (a.kcal || 0), 0)
  const sportSteps = acts.reduce((s, a) => s + (a.steps || 0), 0)
  const totalSteps = days.find((d) => d.date === date)?.steps ?? 0
  const dailySteps = Math.max(0, totalSteps - sportSteps)
  const stepsKcal = (dailySteps / 1000) * (settings.kcal_per_1000_steps || 0)
  const bmr = calcBmr(settings, logs, date).value ?? 0
  const o = settings.day_overrides?.[date]
  const activityLevel: ActivityLevel = o?.activity ?? settings.activity_default ?? 'gemischt'
  const activityKcal = Math.round((bmr * ACTIVITY_LEVELS[activityLevel].pct) / 100)
  const calcExp = bmr + activityKcal + stepsKcal + sportKcal
  const oi = o?.intake ?? null
  const od = o?.deficit ?? null
  let eaten = oi ?? intake
  let expenditure = calcExp
  let deficit = expenditure - eaten
  if (od !== null) {
    deficit = od
    // Defizit vorgegeben, Aufnahme nicht: Aufnahme = Verbrauch − Defizit (Einzeleinträge evtl. unvollständig)
    if (oi === null) eaten = Math.max(0, calcExp - od)
    else expenditure = eaten + od
  }
  return {
    date,
    intake: Math.round(eaten),
    bmr,
    totalSteps,
    sportSteps,
    dailySteps,
    stepsKcal: Math.round(stepsKcal),
    activityKcal,
    activityLevel,
    sportKcal: Math.round(sportKcal),
    expenditure: Math.round(expenditure),
    deficit: Math.round(deficit),
    hasFood: list.length > 0 || oi !== null || od !== null,
    intakeManual: oi !== null,
    deficitManual: od !== null,
    paused: pauseAt(settings, date),
    ...sumMacros(list),
    macrosComplete: list.every((e) => e.protein != null),
  }
}

type Macros = { protein?: number | null; carbs?: number | null; fat?: number | null; fiber?: number | null }
type MacroKey = 'protein' | 'carbs' | 'fat' | 'fiber'
const MACRO_KCAL: Record<MacroKey, number> = { protein: 4, carbs: 4, fat: 9, fiber: 2 }

/** Zahl aus Datenbank/JSON (auch als Text gespeichert), sonst null */
function toNum(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = typeof v === 'number' ? v : Number(String(v).replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

/**
 * Makros, die zu den kcal nicht passen können, auf null setzen
 * (z. B. Tippfehler in Open Food Facts: 991 g Fett bei ein paar hundert kcal).
 * Ein Nährstoff allein darf nicht deutlich mehr Energie liefern als das ganze Lebensmittel.
 */
export function saneMacros<T extends Macros>(kcal: number, m: T): T {
  const out = { ...m }
  const k = toNum(kcal) ?? 0
  for (const key of Object.keys(MACRO_KCAL) as MacroKey[]) {
    if (!(key in m)) continue
    const v = toNum(m[key])
    out[key] = (v === null || v < 0 || v * MACRO_KCAL[key] > k * 1.3 + 15 ? null : v) as T[MacroKey]
  }
  return out
}

/** Makro-Summen eines Tages (unplausible Einzelwerte zählen nicht mit) */
export function sumMacros(list: FoodEntry[]): Record<MacroKey, number> {
  const t = { protein: 0, carbs: 0, fat: 0, fiber: 0 }
  for (const e of list) {
    const m = saneMacros(e.kcal, { protein: e.protein, carbs: e.carbs, fat: e.fat, fiber: e.fiber })
    for (const key of Object.keys(t) as MacroKey[]) t[key] += m[key] ?? 0
  }
  return { protein: Math.round(t.protein), carbs: Math.round(t.carbs), fat: Math.round(t.fat), fiber: Math.round(t.fiber) }
}

/** kcal einer Mahlzeit aus Lebensmittel und Menge */
export function kcalFor(unit: 'g' | 'stk', foodKcal: number, amount: number): number {
  return unit === 'g' ? (foodKcal * amount) / 100 : foodKcal * amount
}

const r1 = (n: number) => Math.round(n * 10) / 10

/** Werte eines Eintrags (kcal + Makros) aus Lebensmittel und Menge */
export function entryValues(f: Food, amount: number): Pick<FoodEntry, 'kcal' | 'protein' | 'carbs' | 'fat' | 'fiber'> {
  const factor = f.unit === 'g' ? amount / 100 : amount
  const m = (v: number | null | undefined) => (v == null ? null : r1(v * factor))
  return { kcal: Math.round(f.kcal * factor), protein: m(f.protein), carbs: m(f.carbs), fat: m(f.fat), fiber: m(f.fiber) }
}

export function itemFromFood(f: Food, amount: number): TemplateItem {
  return { food_id: f.id, name: f.name, unit: f.unit, amount, ...entryValues(f, amount) }
}

/** ca. 7.000 kcal entsprechen 1 kg Körperfett */
export const KCAL_PER_KG_FAT = 7000

type Summ = (date: string) => DaySummary

/**
 * Anzahl Tage in Folge (bis gestern bzw. heute, falls heute schon erreicht) mit Ziel erreicht.
 * Pausentage zählen nicht mit und unterbrechen nur, wenn ein Überschuss eingetragen ist
 * (in der Pause ist das Ziel „halten“, also Defizit ≥ 0).
 */
export function streak(summ: Summ, target: number, firstDate: string | null): number {
  if (!firstDate) return 0
  let n = 0
  let d = today()
  const t = summ(d)
  if (!(t.hasFood && t.deficit >= target) || t.paused) {
    if (t.paused && t.hasFood && t.deficit < 0) return 0
    d = addDays(d, -1)
  }
  while (d >= firstDate) {
    const s = summ(d)
    if (s.paused) {
      if (s.hasFood && s.deficit < 0) break
      d = addDays(d, -1)
      continue
    }
    if (!s.hasFood || s.deficit < target) break
    n++
    d = addDays(d, -1)
  }
  return n
}

export interface WeekBudget {
  from: string
  budget: number
  achieved: number
  /** erfasste Tage bis einschließlich date */
  trackedDays: number
  daysLeft: number
}

/** Wochenbudget Mo–So: Summe der Defizite der Woche bis einschließlich date */
export function weekBudget(summ: Summ, date: string, target: number): WeekBudget {
  const from = startOfWeek(date)
  let achieved = 0
  let tracked = 0
  let activeDays = 0
  let daysLeft = 0
  for (let d = from; d <= addDays(from, 6); d = addDays(d, 1)) {
    const s = summ(d)
    if (s.paused) continue
    activeDays++
    if (d > date) {
      daysLeft++
      continue
    }
    if (s.hasFood) {
      achieved += s.deficit
      tracked++
    }
  }
  return { from, budget: target * activeDays, achieved, trackedDays: tracked, daysLeft }
}
