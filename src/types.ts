export type Unit = 'g' | 'stk'

export interface Food {
  id: string
  category: string
  name: string
  /** 'g' = Kalorien pro 100 g, 'stk' = Kalorien pro Stück/Portion */
  unit: Unit
  /** Bei 'g' immer 100, bei 'stk' das Gewicht eines Stücks (optional) */
  grams: number | null
  kcal: number
  /** Makros in Gramm, bezogen auf 100 g bzw. 1 Stück */
  protein?: number | null
  carbs?: number | null
  fat?: number | null
  /** Ballaststoffe in Gramm */
  fiber?: number | null
  barcode?: string | null
}

export interface FoodEntry {
  id: string
  date: string
  food_id: string | null
  name: string
  unit: Unit | 'frei'
  /** Gramm bei 'g', Anzahl bei 'stk', 1 bei 'frei' */
  amount: number
  kcal: number
  meal: string
  protein?: number | null
  carbs?: number | null
  fat?: number | null
  /** Ballaststoffe in Gramm */
  fiber?: number | null
  created_at?: string
}

export interface Activity {
  id: string
  date: string
  type: string
  duration_min: number | null
  steps: number | null
  kcal: number
  note: string | null
}

export interface Day {
  id: string
  date: string
  steps: number | null
}

export interface BodyLog {
  id: string
  date: string
  weight: number | null
  body_fat: number | null
  waist: number | null
  note: string | null
}

export interface SettingsData {
  sex: 'm' | 'w'
  birth_year: number | null
  height_cm: number | null
  bmr_mode: 'auto' | 'manual'
  bmr_manual: number | null
  kcal_per_1000_steps: number
  target_deficit: number
  /** Version der mitgelieferten Lebensmittel-Liste, die schon übernommen wurde */
  seed_version?: number
  favorites?: string[]
  templates?: MealTemplate[]
  /** 'tag' = Tagesziel, 'woche' = Wochenbudget (Ziel × 7, Mo–So) */
  budget_mode?: 'tag' | 'woche'
  protein_target?: number | null
  /** z. B. "19:00" – Hinweis, wenn bis dahin nichts eingetragen ist */
  reminder_time?: string | null
  /** manuell gesetzte Tageswerte (überschreiben die berechneten), Schlüssel = Datum */
  day_overrides?: Record<string, DayOverride>
  /** Polar-Sportkalorien: Grundumsatz-Anteil abziehen (Standard: an) */
  polar_net?: boolean
  /** Voreinstellung Grundaktivität */
  activity_default?: ActivityLevel
  /** Schlaf der Nacht vor diesem Tag, Schlüssel = Datum */
  sleep?: Record<string, SleepEntry>
  /** Pausen (Urlaub, Krankheit): Ziel = halten, Wochenbudget läuft weiter, Serie nur ohne Überschuss */
  pauses?: Pause[]
  recipes?: Recipe[]
}

export interface Recipe {
  id: string
  name: string
  items: TemplateItem[]
  /** Gesamtgewicht fertig gekocht (g), optional */
  total_g: number | null
  portions: number
  /** erzeugte Einträge in der Lebensmittel-Datenbank */
  food_g_id: string | null
  food_portion_id: string | null
}

export interface Pause {
  id: string
  from: string
  to: string
  label: string
}

export interface DayOverride {
  /** Gesamt gegessen (kcal) */
  intake?: number | null
  /** Defizit (kcal, negativ = Überschuss) */
  deficit?: number | null
  /** Grundaktivität an diesem Tag (sonst Voreinstellung) */
  activity?: ActivityLevel
}

export interface SleepEntry {
  /** Schlafdauer in Minuten */
  min: number | null
  /** Schlafindex 0–100 (z. B. Pixel Watch), optional */
  score?: number | null
}

export type ActivityLevel = 'sitzen' | 'gemischt' | 'stehen' | 'keine'

/** Aufschlag auf den Grundumsatz für Verdauung und Bewegung ohne Schritte */
export const ACTIVITY_LEVELS: Record<ActivityLevel, { label: string; pct: number }> = {
  sitzen: { label: '🪑 Sitzen', pct: 8 },
  gemischt: { label: '⚖️ Gemischt', pct: 13 },
  stehen: { label: '🧍 Stehen', pct: 18 },
  keine: { label: 'Aus', pct: 0 },
}

export interface TemplateItem {
  food_id: string | null
  name: string
  unit: Unit | 'frei'
  amount: number
  kcal: number
  protein?: number | null
  carbs?: number | null
  fat?: number | null
  /** Ballaststoffe in Gramm */
  fiber?: number | null
}

export interface MealTemplate {
  id: string
  name: string
  items: TemplateItem[]
}

export interface SettingsRow {
  id: string
  data: SettingsData
}

export const DEFAULT_SETTINGS: SettingsData = {
  sex: 'm',
  birth_year: null,
  height_cm: null,
  bmr_mode: 'auto',
  bmr_manual: null,
  kcal_per_1000_steps: 40,
  target_deficit: 500,
  favorites: [],
  templates: [],
  budget_mode: 'tag',
  protein_target: null,
  reminder_time: null,
}

export const MEALS = ['Frühstück', 'Mittag', 'Abend', 'Snacks'] as const

/** deine Hauptsportarten (werden als Schnellauswahl angezeigt) */
export const MAIN_SPORTS = [
  'Joggen',
  'Joggen Laufband',
  'Incline Lauf Laufband',
  'Radfahren',
  'Radfahren (Ergometer)',
  'Cross-Trainer',
  'Endlostreppe',
  'Krafttraining',
  'Rudergerät',
  'Schwimmen',
  'Nordic Walking',
  'Angeln (Boot, stehend)',
  'EMS-Training',
]

export const SPORT_TYPES = [...MAIN_SPORTS, 'Walking', 'Wandern', 'Yoga', 'Sonstiges']
