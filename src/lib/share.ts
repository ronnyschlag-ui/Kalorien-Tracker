/** Gegessener Anteil eines Rezepts, z. B. „2/3“, „66 %“ oder „0,5“ */

export const SHARE_PRESETS = [
  { label: '1', value: 1 },
  { label: '3/4', value: 3 / 4 },
  { label: '2/3', value: 2 / 3 },
  { label: '1/2', value: 1 / 2 },
  { label: '1/3', value: 1 / 3 },
  { label: '1/4', value: 1 / 4 },
]

/** Text in einen Faktor umwandeln (0 < Faktor ≤ 10); null = nicht lesbar */
export function parseShare(text: string): number | null {
  const t = text.trim().replace(/\s/g, '').replace(/,/g, '.').toLowerCase()
  if (!t || t === 'alles' || t === 'ganz') return t ? 1 : null
  let v: number
  const frac = t.match(/^(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/)
  if (frac) v = Number(frac[1]) / Number(frac[2])
  else if (t.endsWith('%')) v = Number(t.slice(0, -1)) / 100
  else v = Number(t)
  return Number.isFinite(v) && v > 0 && v <= 10 ? v : null
}

/**
 * Ältere KI-Funktion ohne Feld „anteil“: steht im Hinweis z. B. „davon 2/3 rechnen“,
 * den Bruch daraus lesen. Nur mit Stichwort, damit „1/2 Zwiebel“ nicht greift.
 */
export function shareFromText(text: string): number | null {
  const t = (text ?? '').toLowerCase()
  if (!/davon|anteil|gegessen|rechnen|portion/.test(t)) return null
  const frac = t.match(/(\d)\s*\/\s*(\d)/)
  const pct = t.match(/(\d{1,2})\s*%/)
  const v = frac ? Number(frac[1]) / Number(frac[2]) : pct ? Number(pct[1]) / 100 : null
  return v != null && v > 0 && v < 1 ? v : null
}
