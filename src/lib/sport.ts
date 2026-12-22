import { sportTypeFor } from './voice'

/**
 * MET-Werte (Compendium of Physical Activities, gerundet) bei normaler Intensität.
 * MET = Vielfaches des Ruheumsatzes (1 MET ≈ 1 kcal pro kg und Stunde).
 */
export const MET: Record<string, number> = {
  Joggen: 8.5,
  'Joggen Laufband': 8.5,
  'Incline Lauf Laufband': 7.5,
  Radfahren: 7,
  'Radfahren (Ergometer)': 6.8,
  'Cross-Trainer': 5.5,
  // Stair treadmill ergometer (Compendium 2024, Code 02065)
  Endlostreppe: 9.3,
  Krafttraining: 5,
  Rudergerät: 7,
  Schwimmen: 6,
  'Nordic Walking': 5,
  'Angeln (Boot, stehend)': 3.5,
  Walking: 3.8,
  Wandern: 6,
  Yoga: 2.5,
  // EMS mit eigenem Anzug (z. B. Eagle Fit) zu Hause, eher moderat
  'EMS-Training': 4,
}

/** übliche Dauer, wird beim Antippen der Sportart vorausgefüllt (wenn Dauer leer) */
export const DEFAULT_MINUTES: Record<string, number> = {
  'EMS-Training': 20,
}

export const INTENSITY = { locker: 0.8, normal: 1, intensiv: 1.25 } as const
export type Intensity = keyof typeof INTENSITY

export function metFor(type: string): number | null {
  return MET[sportTypeFor(type) ?? type] ?? null
}

/**
 * Netto-Verbrauch (ohne Grundumsatz, der schon extra gezählt wird):
 * (MET − 1) × Gewicht × Stunden
 */
export function estimateSportKcal(type: string, minutes: number, weightKg: number, intensity: Intensity = 'normal'): number | null {
  const met = metFor(type)
  if (!met || minutes <= 0 || weightKg <= 0) return null
  return Math.round(Math.max(0, met * INTENSITY[intensity] - 1) * weightKg * (minutes / 60))
}

/** Grundumsatz-Anteil während der Einheit (Polar zählt ihn mit) */
export function bmrShare(bmrPerDay: number, minutes: number): number {
  return Math.round((bmrPerDay / 1440) * minutes)
}

const POLAR_TAG = /\s*(?:·\s*)?Polar brutto (\d+) kcal/

/** liest den gespeicherten Polar-Bruttowert aus der Notiz */
export function splitPolarNote(note: string | null): { note: string; gross: number | null } {
  if (!note) return { note: '', gross: null }
  const m = POLAR_TAG.exec(note)
  return { note: note.replace(POLAR_TAG, '').trim(), gross: m ? Number(m[1]) : null }
}

export function joinPolarNote(note: string, gross: number | null): string | null {
  const parts = [note.trim(), gross !== null ? `Polar brutto ${gross} kcal` : ''].filter(Boolean)
  return parts.length ? parts.join(' · ') : null
}
