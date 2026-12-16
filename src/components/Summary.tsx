import type { DaySummary, WeekBudget } from '../lib/calc'
import { fmt } from '../lib/format'

export default function Summary({
  s,
  target,
  bmrMissing,
  week = null,
  streak = 0,
  proteinTarget = null,
  fiberTarget = 30,
  onEdit,
}: {
  s: DaySummary
  target: number
  bmrMissing: boolean
  week?: WeekBudget | null
  streak?: number
  proteinTarget?: number | null
  fiberTarget?: number | null
  onEdit?: () => void
}) {
  const good = s.deficit >= 0
  const dayTarget = s.paused ? 0 : target
  const remaining = s.expenditure - dayTarget - s.intake
  const pct = target > 0 ? Math.max(0, Math.min(100, (s.deficit / target) * 100)) : 0
  const wpct = week && week.budget > 0 ? Math.max(0, Math.min(100, (week.achieved / week.budget) * 100)) : 0
  const rest = week ? week.budget - week.achieved : 0
  return (
    <div className="card">
      <div className="summary-main">
        <div className={'big ' + (good ? 'green' : 'red')}>{fmt(Math.abs(s.deficit))}</div>
        <div className="muted">
          {good ? 'kcal Defizit' : 'kcal Überschuss'}
          {s.deficitManual && ' ✎ manuell'}
        </div>
        {streak > 1 && <div className="streak">🔥 {streak} Tage in Folge Ziel erreicht</div>}
      </div>
      {!s.deficitManual && s.bmr > 0 && (
        <div className={'remaining ' + (remaining >= 0 ? '' : 'over')}>
          {remaining >= 0 ? (
            <>
              🍽️ Noch <b>{fmt(remaining)} kcal</b> essbar{dayTarget > 0 ? ' bis zum Ziel' : ' zum Halten'}
            </>
          ) : (
            <>
              ⚠️ <b>{fmt(-remaining)} kcal</b> über {dayTarget > 0 ? 'dem Ziel' : 'Halten'}
            </>
          )}
          <span className="muted small"> · Stand jetzt, Schritte und Sport kommen dazu</span>
        </div>
      )}
      {s.paused && <p className="pause-note">🏖️ {s.paused}: Ziel ist heute Gewicht halten. Die Serie läuft weiter, solange du keinen Überschuss einträgst.</p>}
      {week ? (
        <>
          <div className="progress" title={`Wochenbudget: ${fmt(week.budget)} kcal Defizit`}>
            <div className="progress-fill" style={{ width: wpct + '%' }} />
            <span className="progress-label">
              Woche: {fmt(week.achieved)} von {fmt(week.budget)} kcal {week.achieved >= week.budget ? '✅' : ''}
            </span>
          </div>
          <p className="muted small center-text">
            {rest > 0
              ? week.daysLeft > 0
                ? `Noch ${fmt(rest)} kcal Defizit in ${week.daysLeft} Tagen (≈ ${fmt(rest / week.daysLeft)} pro Tag)`
                : `Noch ${fmt(rest)} kcal bis zum Wochenziel`
              : 'Wochenziel erreicht 🎉'}
          </p>
        </>
      ) : (
        !s.paused &&
        target > 0 && (
          <div className="progress" title={`Ziel: ${fmt(target)} kcal Defizit`}>
            <div className="progress-fill" style={{ width: pct + '%' }} />
            <span className="progress-label">
              Ziel {fmt(target)} kcal Defizit {s.deficit >= target ? '✅' : ''}
            </span>
          </div>
        )
      )}
      <div className="grid3">
        <div>
          <div className="label">Gegessen</div>
          <div className="val">
            {fmt(s.intake)}
            {s.intakeManual && <span className="muted small"> ✎</span>}
          </div>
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
      {s.hasFood && (s.protein > 0 || s.carbs > 0 || s.fat > 0 || (!s.intakeManual && !s.deficitManual)) && (
        <div className="macros">
          <span>
            Eiweiß <b>{fmt(s.protein)} g</b>
            {proteinTarget ? <span className="muted"> / {fmt(proteinTarget)}</span> : null}
          </span>
          <span>
            KH <b>{fmt(s.carbs)} g</b>
          </span>
          <span>
            Fett <b>{fmt(s.fat)} g</b>
          </span>
          <span>
            Ballaststoffe <b>{fmt(s.fiber)} g</b>
            {fiberTarget ? <span className="muted"> / {fmt(fiberTarget)}</span> : null}
          </span>
          {!s.macrosComplete && <span className="muted small block-full">ohne Einträge mit „nur kcal“</span>}
        </div>
      )}
      <div className="breakdown">
        <span>Grundumsatz {fmt(s.bmr)}</span>
        <span>Aktivität {fmt(s.activityKcal)}</span>
        <span>Schritte {fmt(s.stepsKcal)}</span>
        <span>Sport {fmt(s.sportKcal)}</span>
      </div>
      {onEdit && (
        <button className="btn small edit-day" onClick={onEdit}>
          ✏️ Tageswerte manuell anpassen{s.intakeManual || s.deficitManual ? ' (aktiv)' : ''}
        </button>
      )}
      {bmrMissing && <p className="warn small">Grundumsatz fehlt: Bitte im Tab „Körper“ Gewicht und Körperfett eintragen.</p>}
    </div>
  )
}
