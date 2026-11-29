import type { Activity, BodyLog, Day, FoodEntry, SettingsData } from '../types'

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
  sportKcal: number
  expenditure: number
  /** positiv = Defizit (weniger gegessen als verbraucht) */
  deficit: number
  hasFood: boolean
}

export function summarizeDay(
  date: string,
  entries: FoodEntry[],
  activities: Activity[],
  days: Day[],
  settings: SettingsData,
  logs: BodyLog[],
): DaySummary {
  const intake = entries.filter((e) => e.date === date).reduce((s, e) => s + (e.kcal || 0), 0)
  const acts = activities.filter((a) => a.date === date)
  const sportKcal = acts.reduce((s, a) => s + (a.kcal || 0), 0)
  const sportSteps = acts.reduce((s, a) => s + (a.steps || 0), 0)
  const totalSteps = days.find((d) => d.date === date)?.steps ?? 0
  const dailySteps = Math.max(0, totalSteps - sportSteps)
  const stepsKcal = (dailySteps / 1000) * (settings.kcal_per_1000_steps || 0)
  const bmr = calcBmr(settings, logs, date).value ?? 0
  const expenditure = bmr + stepsKcal + sportKcal
  return {
    date,
    intake: Math.round(intake),
    bmr,
    totalSteps,
    sportSteps,
    dailySteps,
    stepsKcal: Math.round(stepsKcal),
    sportKcal: Math.round(sportKcal),
    expenditure: Math.round(expenditure),
    deficit: Math.round(expenditure - intake),
    hasFood: entries.some((e) => e.date === date),
  }
}

/** kcal einer Mahlzeit aus Lebensmittel und Menge */
export function kcalFor(unit: 'g' | 'stk', foodKcal: number, amount: number): number {
  return unit === 'g' ? (foodKcal * amount) / 100 : foodKcal * amount
}

/** ca. 7.000 kcal entsprechen 1 kg Körperfett */
export const KCAL_PER_KG_FAT = 7000
