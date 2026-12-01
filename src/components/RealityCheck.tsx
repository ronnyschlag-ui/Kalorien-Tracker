import { useMemo } from 'react'
import { useData } from '../DataContext'
import { KCAL_PER_KG_FAT } from '../lib/calc'
import { addDays, today } from '../lib/date'
import { fmt } from '../lib/format'
import { useSummaries } from './Tracker'

const WINDOW = 28
const MIN_SPAN = 14

/** Steigung (kg pro Tag) per linearer Regression – glättet Wasserschwankungen */
function slope(points: { x: number; y: number }[]): number {
  const n = points.length
  const mx = points.reduce((s, p) => s + p.x, 0) / n
  const my = points.reduce((s, p) => s + p.y, 0) / n
  let num = 0
  let den = 0
  for (const p of points) {
    num += (p.x - mx) * (p.y - my)
    den += (p.x - mx) ** 2
  }
  return den ? num / den : 0
}

const dayNo = (s: string) => Math.round(new Date(s + 'T12:00').getTime() / 86400000)

export default function RealityCheck() {
  const d = useData()
  const summ = useSummaries()
  const res = useMemo(() => {
    const to = today()
    const from = addDays(to, -(WINDOW - 1))
    const w = d.body_logs.filter((l) => l.weight && l.date >= from && l.date <= to).sort((a, b) => a.date.localeCompare(b.date))
    const span = w.length >= 2 ? dayNo(w[w.length - 1].date) - dayNo(w[0].date) : 0
    if (w.length < 3 || span < MIN_SPAN) return { ready: false as const, logs: w.length, span }
    // nur Tage zwischen erster und letzter Messung betrachten
    let tracked = 0
    let sumDef = 0
    let days = 0
    for (let x = w[0].date; x <= w[w.length - 1].date; x = addDays(x, 1)) {
      days++
      const s = summ(x)
      if (s.hasFood && s.bmr > 0) {
        tracked++
        sumDef += s.deficit
      }
    }
    const avgDef = tracked ? sumDef / tracked : 0
    const kgPerDay = slope(w.map((l) => ({ x: dayNo(l.date), y: l.weight! })))
    const realDef = -kgPerDay * KCAL_PER_KG_FAT
    return { ready: true as const, tracked, days, avgDef, realDef, kgWeek: kgPerDay * 7, diff: avgDef - realDef }
  }, [d.body_logs, summ])

  return (
    <div className="card">
      <h3>🔎 Realitätscheck</h3>
      {!res.ready ? (
        <p className="muted small">
          Vergleicht dein rechnerisches Defizit mit deiner echten Gewichtsentwicklung. Dafür braucht es mindestens 3 Gewichtsmessungen über mindestens {MIN_SPAN} Tage (in den letzten {WINDOW} Tagen). Bisher:{' '}
          {res.logs} Messungen{res.span ? ` über ${res.span} Tage` : ''}. Tipp: 2–3× pro Woche morgens nüchtern wiegen.
        </p>
      ) : (
        <>
          <div className="grid3">
            <div>
              <div className="label">Ø Defizit laut App</div>
              <div className="val">{fmt(res.avgDef)}</div>
            </div>
            <div>
              <div className="label">Ø Defizit laut Waage</div>
              <div className="val">{fmt(res.realDef)}</div>
            </div>
            <div>
              <div className="label">Gewicht/Woche</div>
              <div className="val">
                {res.kgWeek > 0 ? '+' : ''}
                {fmt(res.kgWeek, 2)} kg
              </div>
            </div>
          </div>
          <p className="small">
            {Math.abs(res.diff) < 150
              ? '✅ Passt gut zusammen. Deine Schätzungen sind realistisch.'
              : res.diff > 0
                ? `⚠️ Die Waage zeigt ca. ${fmt(res.diff)} kcal pro Tag weniger Defizit als die App. Wahrscheinlich wird beim Essen etwas unterschätzt (Öl, Soßen, Snacks) oder der Verbrauch überschätzt.`
                : `👍 Die Waage zeigt ca. ${fmt(-res.diff)} kcal pro Tag mehr Defizit als die App. Du schätzt eher vorsichtig.`}
          </p>
          <p className="muted small">
            Grundlage: {res.tracked} von {res.days} Tagen erfasst. Wasser, Salz und Verdauung lassen das Gewicht schwanken, deshalb wird erst nach 3–4 Wochen wirklich aussagekräftig.
            {res.tracked < res.days * 0.7 && ' Es fehlen viele Tage, das Ergebnis ist daher ungenau.'}
          </p>
        </>
      )}
    </div>
  )
}
