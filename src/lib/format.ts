export function fmt(n: number | null | undefined, digits = 0): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '–'
  return n.toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

/** Liest eine Zahl aus einem Eingabefeld (Komma oder Punkt erlaubt) */
export function num(v: string): number | null {
  if (v === undefined || v === null) return null
  const t = String(v).trim().replace(/\s/g, '').replace(',', '.')
  if (t === '') return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

/** Liest eine Schrittzahl; Punkt oder Komma vor drei Ziffern ist ein Tausenderzeichen („17.000“) */
export function numSteps(v: string): number | null {
  const t = v.trim()
  return num(/^\d{1,3}([.,]\d{3})+$/.test(t) ? t.replace(/[.,]/g, '') : t)
}

export function uid(): string {
  return crypto.randomUUID()
}
