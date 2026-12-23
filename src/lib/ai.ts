import { supabase } from './backend'

export interface AiFoodItem {
  name: string
  menge: number
  einheit: 'g' | 'ml' | 'Stück'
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

/** Verkleinert ein Foto auf max. 1280 px (spart Kosten und Upload-Zeit) */
export async function prepareImage(file: File): Promise<{ data: string; mediaType: string }> {
  const bmp = await createImageBitmap(file)
  const max = 1280
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * s)
  c.height = Math.round(bmp.height * s)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  const url = c.toDataURL('image/jpeg', 0.85)
  return { data: url.split(',')[1], mediaType: 'image/jpeg' }
}

async function call<T>(mode: 'essen' | 'sport', file: File): Promise<T> {
  if (!supabase) throw new Error('Die KI-Funktion braucht die Cloud-Anmeldung.')
  const img = await prepareImage(file)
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
export const readSport = (file: File) => call<AiSportResult>('sport', file)
