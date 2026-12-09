import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useData } from '../DataContext'
import { KCAL_PER_KG_FAT, streak, summarizeDay, type DaySummary } from '../lib/calc'
import { addDays, addMonths, daysInRange, formatShort, monthName, startOfMonth, startOfWeek, today, weekday } from '../lib/date'
import { fmt } from '../lib/format'
import { useSwipe } from '../lib/swipe'
import { fmtSleep } from '../lib/sleep'
import { useSummaries } from './Tracker'
import Summary from './Summary'
import DateNav from './DateNav'
import { MiniLine } from './Body'
import SportOverview from './SportOverview'

type Mode = 'tag' | 'woche' | 'monat'
const C_IN = '#d97706'
const C_OUT = '#0ea5e9'
const C_GOOD = '#22c55e'
const C_BAD = '#ef4444'
const C_SLEEP = '#818cf8'
const C_SLEEP_SHORT = '#f87171'
const C_SCORE = '#facc15'
const SLEEP_GOAL = 7 * 60
const tip = { background: '#1e293b', border: '1px solid #334155', color: '#f8fafc' }

export default function Dashboard({ date, onOpenDay }: { date: string; onOpenDay: (date: string) => void }) {
  const d = useData()
  const [mode, setMode] = useState<Mode>('woche')
  const [anchor, setAnchor] = useState(date)

  const [from, to] = useMemo(() => {
    if (mode === 'tag') return [anchor, anchor]
    if (mode === 'woche') {
      const s = startOfWeek(anchor)
      return [s, addDays(s, 6)]
    }
    const s = startOfMonth(anchor)
    return [s, addDays(addMonths(s, 1), -1)]
  }, [mode, anchor])

  const days: DaySummary[] = useMemo(
    () => daysInRange(from, to).map((x) => summarizeDay(x, d.food_entries, d.activities, d.days, d.settingsData, d.body_logs)),
    [from, to, d.food_entries, d.activities, d.days, d.settingsData, d.body_logs],
  )
  const tracked = days.filter((x) => x.hasFood)
  const sumDef = tracked.reduce((s, x) => s + x.deficit, 0)
  const avg = (f: (x: DaySummary) => number) => (tracked.length ? tracked.reduce((s, x) => s + f(x), 0) / tracked.length : null)
  const target = d.settingsData.target_deficit
  const weekMode = d.settingsData.budget_mode === 'woche'
  const hit = tracked.filter((x) => !x.paused && x.deficit >= target).length
  const pausedDays = days.filter((x) => x.paused).length
  const budget = target * (days.length - pausedDays)
  const best = tracked.length ? tracked.reduce((a, b) => (b.deficit > a.deficit ? b : a)) : null
  const worst = tracked.length ? tracked.reduce((a, b) => (b.deficit < a.deficit ? b : a)) : null
  const summ = useSummaries()
  const firstDate = useMemo(
    () => [...d.food_entries.map((e) => e.date), ...Object.keys(d.settingsData.day_overrides ?? {})].reduce<string | null>((m, x) => (!m || x < m ? x : m), null),
    [d.food_entries, d.settingsData.day_overrides],
  )
  const st = useMemo(() => streak(summ, target, firstDate), [summ, target, firstDate])
  const sleepAll = d.settingsData.sleep ?? {}
  const sleeps = days.map((x) => sleepAll[x.date]).filter((x) => x?.min != null)
  const avgSleep = sleeps.length ? sleeps.reduce((s, x) => s + x!.min!, 0) / sleeps.length : null
  const scores = sleeps.filter((x) => x!.score != null)
  const avgScore = scores.length ? scores.reduce((s, x) => s + x!.score!, 0) / scores.length : null
  // Essen nach kurzen vs. normalen Nächten (ab je 3 Tagen)
  const SHORT = 6 * 60 + 30
  const withSleep = tracked.filter((x) => sleepAll[x.date]?.min != null && !x.intakeManual && !x.deficitManual)
  const shortN = withSleep.filter((x) => sleepAll[x.date]!.min! < SHORT)
  const longN = withSleep.filter((x) => sleepAll[x.date]!.min! >= SHORT)
  const avgIn = (a: DaySummary[]) => a.reduce((s, x) => s + x.intake, 0) / a.length
  const sleepEffect = shortN.length >= 3 && longN.length >= 3 ? avgIn(shortN) - avgIn(longN) : null
  const label = (x: DaySummary) => `${weekday(x.date)} ${formatShort(x.date)}`

  const chart = days.map((x) => ({
    label: mode === 'woche' ? weekday(x.date) : formatShort(x.date),
    Gegessen: x.hasFood ? x.intake : null,
    Verbrauch: x.hasFood ? x.expenditure : null,
    Defizit: x.hasFood ? x.deficit : null,
  }))

  const sleepChart = days.map((x) => {
    const e = sleepAll[x.date]
    return {
      label: mode === 'woche' ? weekday(x.date) : formatShort(x.date),
      min: e?.min ?? null,
      Schlaf: e?.min != null ? Math.round((e.min / 60) * 100) / 100 : null,
      Index: e?.score ?? null,
    }
  })
  const hasScore = sleepChart.some((x) => x.Index != null)
  const sleepMax = Math.max(10, ...sleepChart.map((x) => Math.ceil(x.Schlaf ?? 0)))
  const goalNights = sleeps.filter((x) => x!.min! >= SLEEP_GOAL).length

  const weights = d.body_logs
    .filter((l) => l.weight && l.date >= from && l.date <= to)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((l) => ({ date: formatShort(l.date), Gewicht: l.weight }))

  function shift(n: number) {
    if (mode === 'tag') setAnchor(addDays(anchor, n))
    else if (mode === 'woche') setAnchor(addDays(anchor, 7 * n))
    else setAnchor(addMonths(anchor, n))
  }
  useSwipe(
    () => shift(-1),
    () => shift(1),
  )

  return (
    <>
      <div className="chips center">
        {(['tag', 'woche', 'monat'] as Mode[]).map((m) => (
          <button key={m} className={'chip' + (mode === m ? ' on' : '')} onClick={() => setMode(m)}>
            {m === 'tag' ? 'Tag' : m === 'woche' ? 'Woche' : 'Monat'}
          </button>
        ))}
      </div>

      {mode === 'tag' ? (
        <>
          <DateNav date={anchor} setDate={setAnchor} />
          <Summary s={days[0]} target={target} bmrMissing={false} proteinTarget={d.settingsData.protein_target ?? null} />
          <button className="btn edit-day" onClick={() => onOpenDay(anchor)}>
            ✏️ Diesen Tag bearbeiten (Essen, Sport, Werte)
          </button>
          <SportOverview from={from} to={to} />
        </>
      ) : (
        <>
          <div className="datenav">
            <button className="icon-btn" onClick={() => shift(-1)} aria-label="Zurück">
              ◀
            </button>
            <span className="datelabel">{mode === 'woche' ? `${formatShort(from)} – ${formatShort(to)}${to.slice(0, 4)}` : monthName(from)}</span>
            <button className="icon-btn" onClick={() => shift(1)} aria-label="Weiter">
              ▶
            </button>
            {(today() < from || today() > to) && (
              <button className="btn small" onClick={() => setAnchor(today())}>
                Heute
              </button>
            )}
          </div>

          <div className="card">
            <div className="summary-main">
              <div className={'big ' + (sumDef >= 0 ? 'green' : 'red')}>{fmt(Math.abs(sumDef))}</div>
              <div className="muted">kcal {sumDef >= 0 ? 'Defizit' : 'Überschuss'} gesamt</div>
              <div className="muted small">
                ≈ {fmt(sumDef / KCAL_PER_KG_FAT, 2)} kg Fett · {tracked.length} von {days.length} Tagen erfasst
                {pausedDays > 0 && ` · 🏖️ ${pausedDays} Pausentage`}
              </div>
            </div>
            <div className="grid3">
              <div>
                <div className="label">Ø Gegessen</div>
                <div className="val">{fmt(avg((x) => x.intake))}</div>
              </div>
              <div>
                <div className="label">Ø Verbrauch</div>
                <div className="val">{fmt(avg((x) => x.expenditure))}</div>
              </div>
              <div>
                <div className="label">Ø Defizit</div>
                <div className="val">{fmt(avg((x) => x.deficit))}</div>
              </div>
            </div>
            {weekMode && target > 0 && (
              <div className="progress" style={{ marginTop: 10 }}>
                <div className="progress-fill" style={{ width: Math.max(0, Math.min(100, (sumDef / budget) * 100)) + '%' }} />
                <span className="progress-label">
                  Budget {fmt(sumDef)} von {fmt(budget)} kcal {sumDef >= budget ? '✅' : ''}
                </span>
              </div>
            )}
            <div className="macros">
              <span>
                Ø Eiweiß <b>{fmt(avg((x) => x.protein))} g</b>
              </span>
              <span>
                Ø KH <b>{fmt(avg((x) => x.carbs))} g</b>
              </span>
              <span>
                Ø Fett <b>{fmt(avg((x) => x.fat))} g</b>
              </span>
              <span>
                Ø Ballaststoffe <b>{fmt(avg((x) => x.fiber))} g</b>
              </span>
            </div>
            <div className="breakdown">
              <span>Ziel erreicht: {hit} Tage</span>
              <span>Ø Schritte {fmt(avg((x) => x.totalSteps))}</span>
              {avgSleep !== null && (
                <span>
                  😴 Ø {fmtSleep(avgSleep)}
                  {avgScore !== null ? ` · Index ${fmt(avgScore)}` : ''}
                </span>
              )}
              <span>Sport {fmt(tracked.reduce((s, x) => s + x.sportKcal, 0))} kcal</span>
            </div>
          </div>

          {tracked.length > 0 && (
            <div className="card">
              <h3>🏆 Rückblick</h3>
              <div className="review">
                <div>
                  <div className="label">Bester Tag</div>
                  <div className="val green">{best ? fmt(best.deficit) : '–'}</div>
                  <div className="muted small">{best ? label(best) : ''}</div>
                </div>
                <div>
                  <div className="label">Schwächster Tag</div>
                  <div className={'val ' + (worst && worst.deficit < 0 ? 'red' : '')}>{worst ? fmt(worst.deficit) : '–'}</div>
                  <div className="muted small">{worst ? label(worst) : ''}</div>
                </div>
                <div>
                  <div className="label">Serie aktuell</div>
                  <div className="val">🔥 {st}</div>
                  <div className="muted small">Tage Ziel erreicht</div>
                </div>
              </div>
              <p className="muted small center-text">
                {hit} von {tracked.length} erfassten Tagen mit Ziel ({fmt(target)} kcal) · Sport {tracked.filter((x) => x.sportKcal > 0).length}× ·{' '}
                {fmt(tracked.reduce((s2, x) => s2 + x.sportKcal, 0))} kcal
              </p>
              {sleepEffect !== null && (
                <p className="small center-text">
                  😴 Nach Nächten unter 6:30 h hast du im Schnitt <b>{fmt(Math.abs(sleepEffect))} kcal {sleepEffect >= 0 ? 'mehr' : 'weniger'}</b> gegessen.
                </p>
              )}
            </div>
          )}

          <SportOverview from={from} to={to} />

          <div className="card">
            <h3>Gegessen und Verbrauch (kcal)</h3>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={chart} margin={{ top: 5, right: 4, left: -16, bottom: 0 }} barGap={2}>
                <CartesianGrid stroke="#334155" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" stroke="#94a3b8" fontSize={11} interval={mode === 'monat' ? 3 : 0} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip contentStyle={tip} cursor={{ fill: '#33415555' }} formatter={(v) => fmt(Number(v)) + ' kcal'} />
                <Legend wrapperStyle={{ fontSize: 12 }} formatter={(v) => <span style={{ color: '#cbd5e1' }}>{v}</span>} />
                <Bar dataKey="Gegessen" fill={C_IN} radius={[4, 4, 0, 0]} />
                <Bar dataKey="Verbrauch" fill={C_OUT} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="card">
            <h3>Defizit pro Tag (kcal)</h3>
            <p className="muted small">Grün = Defizit, Rot = Überschuss. Gestrichelt = dein Ziel.</p>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={chart} margin={{ top: 5, right: 4, left: -16, bottom: 0 }}>
                <CartesianGrid stroke="#334155" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" stroke="#94a3b8" fontSize={11} interval={mode === 'monat' ? 3 : 0} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip
                  contentStyle={tip}
                  cursor={{ fill: '#33415555' }}
                  formatter={(v) => {
                    const n = Number(v)
                    return [fmt(Math.abs(n)) + ' kcal', n >= 0 ? 'Defizit' : 'Überschuss']
                  }}
                />
                <ReferenceLine y={0} stroke="#64748b" />
                {target > 0 && <ReferenceLine y={target} stroke="#94a3b8" strokeDasharray="4 4" />}
                <Bar dataKey="Defizit" radius={[4, 4, 0, 0]}>
                  {chart.map((c, i) => (
                    <Cell key={i} fill={(c.Defizit ?? 0) >= 0 ? C_GOOD : C_BAD} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {sleeps.length > 0 && (
            <div className="card">
              <h3>😴 Schlaf: Dauer und Index</h3>
              <p className="muted small">
                Balken = Schlafdauer (Rot unter 6:30 h){hasScore ? ', gelbe Linie = Schlafindex (rechte Achse)' : ''}. Gestrichelt = 7 h.
              </p>
              <ResponsiveContainer width="100%" height={220}>
                <ComposedChart data={sleepChart} margin={{ top: 5, right: hasScore ? -16 : 4, left: -24, bottom: 0 }}>
                  <CartesianGrid stroke="#334155" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" stroke="#94a3b8" fontSize={11} interval={mode === 'monat' ? 3 : 0} />
                  <YAxis yAxisId="h" stroke="#94a3b8" fontSize={11} domain={[0, sleepMax]} allowDecimals={false} tickFormatter={(v) => v + 'h'} />
                  {hasScore && <YAxis yAxisId="i" orientation="right" stroke={C_SCORE} fontSize={11} domain={[0, 100]} />}
                  <Tooltip
                    contentStyle={tip}
                    cursor={{ fill: '#33415555' }}
                    formatter={(v, name, item) => {
                      if (name === 'Schlaf') return [fmtSleep((item?.payload as { min: number | null })?.min), 'Schlafdauer']
                      return [fmt(Number(v)), 'Schlafindex']
                    }}
                  />
                  <ReferenceLine yAxisId="h" y={SLEEP_GOAL / 60} stroke="#94a3b8" strokeDasharray="4 4" />
                  <Bar yAxisId="h" dataKey="Schlaf" radius={[4, 4, 0, 0]}>
                    {sleepChart.map((c, i) => (
                      <Cell key={i} fill={c.min != null && c.min < SHORT ? C_SLEEP_SHORT : C_SLEEP} />
                    ))}
                  </Bar>
                  {hasScore && (
                    <Line yAxisId="i" dataKey="Index" stroke={C_SCORE} strokeWidth={2} dot={{ r: 3, fill: C_SCORE }} connectNulls />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
              <div className="breakdown">
                <span>Ø {fmtSleep(avgSleep)}</span>
                {avgScore !== null && <span>Ø Index {fmt(avgScore)}</span>}
                <span>
                  {goalNights} von {sleeps.length} Nächten ≥ 7 h
                </span>
              </div>
            </div>
          )}

          {weights.length > 1 && (
            <div className="card">
              <h3>Gewicht (kg)</h3>
              <MiniLine data={weights} dataKey="Gewicht" unit=" kg" />
            </div>
          )}
        </>
      )}
    </>
  )
}
