import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useData } from '../DataContext'
import { KCAL_PER_KG_FAT, summarizeDay, type DaySummary } from '../lib/calc'
import { addDays, addMonths, daysInRange, formatShort, monthName, startOfMonth, startOfWeek, today, weekday } from '../lib/date'
import { fmt } from '../lib/format'
import Summary from './Summary'
import DateNav from './DateNav'
import { MiniLine } from './Body'

type Mode = 'tag' | 'woche' | 'monat'
const C_IN = '#d97706'
const C_OUT = '#0ea5e9'
const C_GOOD = '#22c55e'
const C_BAD = '#ef4444'
const tip = { background: '#1e293b', border: '1px solid #334155', color: '#f8fafc' }

export default function Dashboard({ date }: { date: string }) {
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
  const hit = tracked.filter((x) => x.deficit >= target).length

  const chart = days.map((x) => ({
    label: mode === 'woche' ? weekday(x.date) : formatShort(x.date),
    Gegessen: x.hasFood ? x.intake : null,
    Verbrauch: x.hasFood ? x.expenditure : null,
    Defizit: x.hasFood ? x.deficit : null,
  }))

  const weights = d.body_logs
    .filter((l) => l.weight && l.date >= from && l.date <= to)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((l) => ({ date: formatShort(l.date), Gewicht: l.weight }))

  function shift(n: number) {
    if (mode === 'tag') setAnchor(addDays(anchor, n))
    else if (mode === 'woche') setAnchor(addDays(anchor, 7 * n))
    else setAnchor(addMonths(anchor, n))
  }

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
          <Summary s={days[0]} target={target} bmrMissing={false} />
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
            <div className="breakdown">
              <span>Ziel erreicht: {hit} Tage</span>
              <span>Ø Schritte {fmt(avg((x) => x.totalSteps))}</span>
              <span>Sport {fmt(tracked.reduce((s, x) => s + x.sportKcal, 0))} kcal</span>
            </div>
          </div>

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
