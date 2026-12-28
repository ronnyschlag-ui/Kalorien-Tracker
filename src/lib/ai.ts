import { supabase } from './backend'

export interface AiFoodItem {
  name: string
  menge: number
  einheit: 'g' | 'ml' | 'Stück'
  /** Nur bei Stück: geschätztes Gesamtgewicht aller Stücke (erst ab neuer Version der KI-Funktion) */
  gewicht_g?: number | null
  kcal: number
  eiweiss_g: number
  kohlenhydrate_g: number
  fett_g: number
  /** erst ab neuer Version der KI-Funktion vorhanden */
  ballaststoffe_g?: number
  sicherheit: 'hoch' | 'mittel' | 'niedrig'
  /** Bestell-Screenshots (erst ab neuer Version der KI-Funktion): sichtbare Anzahl und Preis in Euro */
  anzahl?: number | null
  preis_eur?: number | null
}
export interface AiFoodResult {
  items: AiFoodItem[]
  hinweis: string
  /** Gewicht von einer sichtbaren Küchenwaage (erst ab neuer Version der KI-Funktion) */
  waage_g?: number | null
  /** Gewicht von Schale/Teller auf der Waage, 0 = keine bzw. tariert (erst ab neuer Version der KI-Funktion) */
  schale_g?: number | null
  /** gegessener Anteil, z. B. 0,667 bei „davon 2/3“ auf einer Zutatenliste (erst ab neuer Version der KI-Funktion) */
  anteil?: number | null
}
export interface AiSportResult {
  sportart: string
  datum: string | null
  dauer_min: number | null
  kcal: number | null
  distanz_km: number | null
  puls_durchschnitt: number | null
  schritte: number | null
  hinweis: string
}

/** Verkleinert ein Foto (spart Kosten und Upload-Zeit) */
export async function prepareImage(file: File, max = 1280): Promise<{ data: string; mediaType: string }> {
  const bmp = await createImageBitmap(file)
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * s)
  c.height = Math.round(bmp.height * s)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  const url = c.toDataURL('image/jpeg', 0.85)
  return { data: url.split(',')[1], mediaType: 'image/jpeg' }
}

async function call<T>(mode: 'essen' | 'sport' | 'naehrwerte' | 'koerper', file: File, maxPx?: number): Promise<T> {
  if (!supabase) throw new Error('Die KI-Funktion braucht die Cloud-Anmeldung.')
  const img = await prepareImage(file, maxPx)
  const { data, error } = await supabase.functions.invoke('ki-schaetzung', { body: { mode, image: img.data, mediaType: img.mediaType } })
  if (error) {
    // Fehlermeldung der Funktion auslesen
    let msg = error.message
    const ctx = (error as { context?: Response }).context
    if (ctx && typeof ctx.json === 'function') {
      try {
        const j = await ctx.json()
        if (j?.error) msg = j.error
      } catch {
        /* ignorieren */
      }
    }
    if (/Failed to send|not found|404/i.test(msg)) msg = 'Die KI-Funktion ist in Supabase noch nicht eingerichtet.'
    throw new Error(msg)
  }
  if (data?.error) throw new Error(data.error)
  return data.result as T
}

export const estimateFood = (file: File) => call<AiFoodResult>('essen', file)
interface AiLabelResult {
  gefunden: boolean
  name: string
  bezug: 'g' | 'ml' | 'Stück'
  bezug_menge: number
  kcal: number | null
  kj: number | null
  eiweiss_g: number | null
  kohlenhydrate_g: number | null
  fett_g: number | null
  ballaststoffe_g: number | null
  hinweis: string
}

/** Von der Packung abgelesene Nährwerte pro 100 g/ml bzw. 1 Stück; null = nicht lesbar */
export interface LabelValues {
  name: string
  unit: 'g' | 'stk'
  kcal: number | null
  protein: number | null
  carbs: number | null
  fat: number | null
  fiber: number | null
}

/** Liest die gedruckten Nährwerte einer Packung ab, ohne zu schätzen */
export async function readLabel(file: File): Promise<LabelValues> {
  let r: AiLabelResult
  try {
    r = await call<AiLabelResult>('naehrwerte', file, 2000)
  } catch (e) {
    // ältere KI-Funktion kennt den Modus noch nicht
    if ((e as Error).message === 'Ungültige Anfrage.') throw new Error('Zum Ablesen der Packung muss die KI-Funktion in Supabase einmal aktualisiert werden.')
    throw e
  }
  if (!r.gefunden || !(r.bezug_menge > 0)) throw new Error('Keine Nährwerttabelle lesbar. ' + r.hinweis)
  const unit = r.bezug === 'Stück' ? 'stk' : 'g'
  const f = (unit === 'g' ? 100 : 1) / r.bezug_menge
  // Bei „pro 100 g“ bleibt jede Zahl genau wie gedruckt
  const per = (v: number | null) => (v === null ? null : f === 1 ? v : Math.round(v * f * 10) / 10)
  return {
    name: r.name,
    unit,
    kcal: per(r.kcal ?? (r.kj === null ? null : Math.round(r.kj / 4.184))),
    protein: per(r.eiweiss_g),
    carbs: per(r.kohlenhydrate_g),
    fat: per(r.fett_g),
    fiber: per(r.ballaststoffe_g),
  }
}

export const readSport = (file: File) => call<AiSportResult>('sport', file)

interface AiBodyResult {
  messungen: {
    datum: string | null
    gewicht_kg: number | null
    koerperfett_prozent: number | null
    fettmasse_kg: number | null
  }[]
  hinweis: string
}

/** Eine von der Körperwaage abgelesene Messung; null = nicht lesbar */
export interface BodyValues {
  weight: number | null
  bodyFat: number | null
  /** Datum der Messung (JJJJ-MM-TT), falls auf dem Bild sichtbar */
  date: string | null
}

/** Liest Gewicht und Körperfett von einem Waagen-Screenshot oder Foto ab (mindestens eine Messung, älteste zuerst) */
export async function readBody(file: File): Promise<BodyValues[]> {
  const outdated = 'Zum Ablesen der Waage muss die KI-Funktion in Supabase einmal aktualisiert werden.'
  let r: AiBodyResult
  try {
    r = await call<AiBodyResult>('koerper', file, 2000)
  } catch (e) {
    // ältere KI-Funktion kennt den Modus noch nicht
    if ((e as Error).message === 'Ungültige Anfrage.') throw new Error(outdated)
    throw e
  }
  if (!Array.isArray(r.messungen)) throw new Error(outdated)
  const inRange = (v: number | null, min: number, max: number) => (v !== null && v >= min && v <= max ? v : null)
  const values = r.messungen
    .map((m) => {
      const weight = inRange(m.gewicht_kg, 20, 400)
      // Zeigt die Waage das Fett nur in kg, den Anteil daraus berechnen
      const percent = m.koerperfett_prozent ?? (weight && m.fettmasse_kg ? Math.round((m.fettmasse_kg / weight) * 1000) / 10 : null)
      const date = m.datum && /^\d{4}-\d{2}-\d{2}$/.test(m.datum) ? m.datum : null
      return { weight, bodyFat: inRange(percent, 2, 75), date }
    })
    .filter((v) => v.weight !== null || v.bodyFat !== null)
  if (!values.length) throw new Error('Kein Gewicht lesbar. ' + r.hinweis)
  return values
}
