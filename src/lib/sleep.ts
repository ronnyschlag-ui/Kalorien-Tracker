/** "6:57", "6h57", "6 h 57 min", "6,9", "417" (Minuten) → Minuten */
export function parseSleep(v: string): number | null {
  const t = v.trim().toLowerCase().replace(/\s+/g, '')
  if (!t) return null
  let m = /^(\d{1,2})[:h.](\d{1,2})(min|m)?$/.exec(t)
  if (m && (t.includes(':') || t.includes('h') || m[2].length === 2)) return Number(m[1]) * 60 + Number(m[2])
  m = /^(\d{1,2})(?:,(\d+))?h?$/.exec(t)
  if (m) return Math.round((Number(m[1]) + (m[2] ? Number('0.' + m[2]) : 0)) * 60)
  m = /^(\d{2,3})(min|m)$/.exec(t)
  if (m) return Number(m[1])
  return null
}

export function fmtSleep(min: number | null | undefined): string {
  if (min == null) return '–'
  return `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, '0')} h`
}
