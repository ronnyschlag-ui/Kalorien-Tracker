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
}

export const MEALS = ['Frühstück', 'Mittag', 'Abend', 'Snacks'] as const

export const SPORT_TYPES = [
  'Laufen',
  'Walking',
  'Wandern',
  'Radfahren',
  'Krafttraining',
  'Schwimmen',
  'Fitnessstudio',
  'Sonstiges',
]
