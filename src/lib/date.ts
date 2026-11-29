export function toISO(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function today(): string {
  return toISO(new Date())
}

export function parseISO(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(s: string, n: number): string {
  const d = parseISO(s)
  d.setDate(d.getDate() + n)
  return toISO(d)
}

/** Montag der Woche */
export function startOfWeek(s: string): string {
  const d = parseISO(s)
  const wd = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - wd)
  return toISO(d)
}

export function startOfMonth(s: string): string {
  const d = parseISO(s)
  return toISO(new Date(d.getFullYear(), d.getMonth(), 1))
}

export function addMonths(s: string, n: number): string {
  const d = parseISO(s)
  return toISO(new Date(d.getFullYear(), d.getMonth() + n, 1))
}

export function daysInRange(from: string, to: string): string[] {
  const out: string[] = []
  let cur = from
  while (cur <= to) {
    out.push(cur)
    cur = addDays(cur, 1)
  }
  return out
}

const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']
const MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']

export function formatLong(s: string): string {
  const d = parseISO(s)
  const t = today()
  const prefix = s === t ? 'Heute, ' : s === addDays(t, -1) ? 'Gestern, ' : `${WD[d.getDay()]}, `
  return `${prefix}${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`
}

export function formatShort(s: string): string {
  const d = parseISO(s)
  return `${d.getDate()}.${d.getMonth() + 1}.`
}

export function weekday(s: string): string {
  return WD[parseISO(s).getDay()]
}

export function monthName(s: string): string {
  const d = parseISO(s)
  return `${MON[d.getMonth()]} ${d.getFullYear()}`
}
