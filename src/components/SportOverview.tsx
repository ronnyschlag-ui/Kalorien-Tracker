import { useMemo } from 'react'
import { useData } from '../DataContext'
import { fmt } from '../lib/format'
import { sportTypeFor } from '../lib/voice'
import { MAIN_SPORTS } from '../types'

const ICONS: Record<string, string> = {
  Joggen: '🏃',
  'Joggen Laufband': '🏃',
  'Incline Lauf Laufband': '⛰️',
  Radfahren: '🚴',
  'Radfahren (Ergometer)': '🚲',
  'Cross-Trainer': '🦿',
  Endlostreppe: '🪜',
  Krafttraining: '🏋️',
  Rudergerät: '🚣',
  Walking: '🚶',
  Wandern: '🥾',
  Schwimmen: '🏊',
  Yoga: '🧘',
}

/** Minuten als „1:05 h“ bzw. „45 min“ */
export function fmtDuration(min: number): string {
  if (min < 60) return `${fmt(min)} min`
  const h = Math.floor(min / 60)
  const m = Math.round(min % 60)
  return `${h}:${String(m).padStart(2, '0')} h`
}

interface Row {
  type: string
  count: number
  minutes: number
  kcal: number
  steps: number
}

export default function SportOverview({ from, to }: { from: string; to: string }) {
  const d = useData()
  const rows = useMemo(() => {
    const map = new Map<string, Row>()
    for (const a of d.activities) {
      if (a.date < from || a.date > to) continue
      const type = sportTypeFor(a.type) ?? a.type ?? 'Sonstiges'
      const r = map.get(type) ?? { type, count: 0, minutes: 0, kcal: 0, steps: 0 }
      r.count++
      r.minutes += a.duration_min ?? 0
      r.kcal += a.kcal ?? 0
      r.steps += a.steps ?? 0
      map.set(type, r)
    }
    return [...map.values()].sort((a, b) => b.kcal - a.kcal || MAIN_SPORTS.indexOf(a.type) - MAIN_SPORTS.indexOf(b.type))
  }, [d.activities, from, to])

  const total = rows.reduce((t, r) => ({ count: t.count + r.count, minutes: t.minutes + r.minutes, kcal: t.kcal + r.kcal }), { count: 0, minutes: 0, kcal: 0 })
  const maxKcal = Math.max(1, ...rows.map((r) => r.kcal))

  return (
    <div className="card">
      <h3>🏅 Sportübersicht</h3>
      {rows.length === 0 ? (
        <p className="muted small">In diesem Zeitraum keine Sporteinheiten eingetragen.</p>
      ) : (
        <>
          <div className="grid3">
            <div>
              <div className="label">Einheiten</div>
              <div className="val">{total.count}</div>
            </div>
            <div>
              <div className="label">Zeit</div>
              <div className="val">{fmtDuration(total.minutes)}</div>
            </div>
            <div>
              <div className="label">Kalorien</div>
              <div className="val">{fmt(total.kcal)}</div>
            </div>
          </div>
          <div className="sport-list">
            {rows.map((r) => (
              <div key={r.type} className="sport-row">
                <div className="row-between">
                  <span>
                    {ICONS[r.type] ?? '💪'} <b>{r.type}</b> <span className="muted small">{r.count}×</span>
                  </span>
                  <b className="nowrap">{fmt(r.kcal)} kcal</b>
                </div>
                <div className="sport-bar">
                  <div style={{ width: (r.kcal / maxKcal) * 100 + '%' }} />
                </div>
                <div className="muted small">
                  {r.minutes > 0 ? fmtDuration(r.minutes) : 'ohne Zeit'}
                  {r.minutes > 0 && ` · Ø ${fmt(r.minutes / r.count)} min`} · Ø {fmt(r.kcal / r.count)} kcal pro Einheit
                  {r.minutes > 0 && ` · ${fmt((r.kcal / r.minutes) * 60)} kcal/h`}
                  {r.steps > 0 && ` · ${fmt(r.steps)} Schritte`}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
