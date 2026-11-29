import type { DaySummary } from '../lib/calc'
import { fmt } from '../lib/format'

export default function Summary({ s, target, bmrMissing }: { s: DaySummary; target: number; bmrMissing: boolean }) {
  const good = s.deficit >= 0
  const pct = target > 0 ? Math.max(0, Math.min(100, (s.deficit / target) * 100)) : 0
  return (
    <div className="card">
      <div className="summary-main">
        <div className={'big ' + (good ? 'green' : 'red')}>{fmt(Math.abs(s.deficit))}</div>
        <div className="muted">{good ? 'kcal Defizit' : 'kcal Überschuss'}</div>
      </div>
      {target > 0 && (
        <div className="progress" title={`Ziel: ${fmt(target)} kcal Defizit`}>
          <div className="progress-fill" style={{ width: pct + '%' }} />
          <span className="progress-label">
            Ziel {fmt(target)} kcal Defizit {s.deficit >= target ? '✅' : ''}
          </span>
        </div>
      )}
      <div className="grid3">
        <div>
          <div className="label">Gegessen</div>
          <div className="val">{fmt(s.intake)}</div>
        </div>
        <div>
          <div className="label">Verbrauch</div>
          <div className="val">{fmt(s.expenditure)}</div>
        </div>
        <div>
          <div className="label">Bilanz</div>
          <div className={'val ' + (good ? 'green' : 'red')}>
            {s.deficit > 0 ? '−' : '+'}
            {fmt(Math.abs(s.deficit))}
          </div>
        </div>
      </div>
      <div className="breakdown">
        <span>Grundumsatz {fmt(s.bmr)}</span>
        <span>Alltag {fmt(s.stepsKcal)}</span>
        <span>Sport {fmt(s.sportKcal)}</span>
      </div>
      {bmrMissing && <p className="warn small">Grundumsatz fehlt: Bitte im Tab „Körper“ Gewicht und Körperfett eintragen.</p>}
    </div>
  )
}
