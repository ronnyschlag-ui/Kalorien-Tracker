import { useMemo, useState } from 'react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useData } from '../DataContext'
import { readBody, type BodyValues } from '../lib/ai'
import { calcBmr } from '../lib/calc'
import { formatShort, today } from '../lib/date'
import { fmt, num, uid } from '../lib/format'
import type { BodyLog } from '../types'
import Modal from './Modal'
import PhotoReadButtons from './PhotoReadButtons'
import RealityCheck from './RealityCheck'

export default function Body() {
  const d = useData()
  /** null = geschlossen, 'neu' = neue Messung, sonst die angetippte Messung */
  const [edit, setEdit] = useState<BodyLog | 'neu' | null>(null)
  const bmr = calcBmr(d.settingsData, d.body_logs, today())
  const logs = useMemo(() => [...d.body_logs].sort((a, b) => b.date.localeCompare(a.date)), [d.body_logs])
  const chart = useMemo(
    () => [...logs].reverse().map((l) => ({ date: formatShort(l.date), Gewicht: l.weight, Körperfett: l.body_fat })),
    [logs],
  )

  return (
    <>
      <div className="card">
        <div className="row-between">
          <h3>⚖️ Aktuell</h3>
          <button className="btn small primary" onClick={() => setEdit('neu')}>
            + Messung
          </button>
        </div>
        <div className="grid3">
          <div>
            <div className="label">Gewicht</div>
            <div className="val">{bmr.weight ? fmt(bmr.weight, 1) + ' kg' : '–'}</div>
          </div>
          <div>
            <div className="label">Körperfett</div>
            <div className="val">{bmr.bodyFat ? fmt(bmr.bodyFat, 1) + ' %' : '–'}</div>
          </div>
          <div>
            <div className="label">Magermasse</div>
            <div className="val">{bmr.lbm ? fmt(bmr.lbm, 1) + ' kg' : '–'}</div>
          </div>
        </div>
      </div>

      <BmrCard />

      {chart.filter((c) => c.Gewicht).length > 1 && (
        <div className="card">
          <h3>📉 Gewicht (kg)</h3>
          <MiniLine data={chart} dataKey="Gewicht" unit=" kg" />
        </div>
      )}
      {chart.filter((c) => c.Körperfett).length > 1 && (
        <div className="card">
          <h3>📉 Körperfett (%)</h3>
          <MiniLine data={chart} dataKey="Körperfett" unit=" %" />
        </div>
      )}

      <RealityCheck />

      <div className="card">
        <h3>📋 Messungen</h3>
        {logs.map((l) => (
          <button key={l.id} className="entry" onClick={() => setEdit(l)}>
            <span className="entry-name">{formatShort(l.date) + l.date.slice(0, 4)}</span>
            <span className="muted small">{l.body_fat ? fmt(l.body_fat, 1) + ' % KFA' : ''}{l.waist ? ` · ${fmt(l.waist)} cm Bauch` : ''}</span>
            <span className="entry-kcal">{l.weight ? fmt(l.weight, 1) + ' kg' : ''}</span>
          </button>
        ))}
        {!logs.length && <p className="muted small">Noch keine Messung. Tippe auf „+ Messung“.</p>}
      </div>
      {edit && <BodyForm log={edit === 'neu' ? null : edit} onClose={() => setEdit(null)} />}
    </>
  )
}

function BmrCard() {
  const d = useData()
  const s = d.settingsData
  const auto = calcBmr({ ...s, bmr_mode: 'auto' }, d.body_logs, today())
  const [manual, setManual] = useState(s.bmr_manual?.toString() ?? '')
  const [height, setHeight] = useState(s.height_cm?.toString() ?? '')
  const [year, setYear] = useState(s.birth_year?.toString() ?? '')

  return (
    <div className="card">
      <h3>🔥 Grundumsatz</h3>
      <div className="summary-main">
        <div className="big">{fmt(calcBmr(s, d.body_logs, today()).value)}</div>
        <div className="muted">kcal pro Tag</div>
      </div>
      <p className="muted small center-text">
        Berechnet: <b>{fmt(auto.value)} kcal</b> nach {auto.method}
      </p>
      <div className="chips center">
        <button className={'chip' + (s.bmr_mode === 'auto' ? ' on' : '')} onClick={() => d.saveSettings({ bmr_mode: 'auto' })}>
          Automatisch berechnen
        </button>
        <button className={'chip' + (s.bmr_mode === 'manual' ? ' on' : '')} onClick={() => d.saveSettings({ bmr_mode: 'manual', bmr_manual: s.bmr_manual ?? auto.value })}>
          Eigenen Wert nutzen
        </button>
      </div>
      {s.bmr_mode === 'manual' && (
        <div className="row">
          <label className="grow">Eigener Grundumsatz (kcal)</label>
          <input inputMode="numeric" className="w120" value={manual} onChange={(e) => setManual(e.target.value)} onBlur={() => d.saveSettings({ bmr_manual: num(manual) })} />
        </div>
      )}
      <details>
        <summary className="muted small">Profil (nur nötig, wenn kein Körperfett bekannt ist)</summary>
        <div className="stack" style={{ marginTop: 8 }}>
          <div className="chips">
            <button className={'chip' + (s.sex === 'm' ? ' on' : '')} onClick={() => d.saveSettings({ sex: 'm' })}>
              Mann
            </button>
            <button className={'chip' + (s.sex === 'w' ? ' on' : '')} onClick={() => d.saveSettings({ sex: 'w' })}>
              Frau
            </button>
          </div>
          <div className="row">
            <label className="grow">Größe (cm)</label>
            <input inputMode="numeric" className="w120" value={height} onChange={(e) => setHeight(e.target.value)} onBlur={() => d.saveSettings({ height_cm: num(height) })} />
          </div>
          <div className="row">
            <label className="grow">Geburtsjahr</label>
            <input inputMode="numeric" className="w120" value={year} onChange={(e) => setYear(e.target.value)} onBlur={() => d.saveSettings({ birth_year: num(year) })} />
          </div>
        </div>
      </details>
    </div>
  )
}

const toText = (v: number | null | undefined) => v?.toString().replace('.', ',') ?? ''

/** log = vorhandene Messung bearbeiten, null = neue Messung eintragen */
function BodyForm({ log, onClose }: { log: BodyLog | null; onClose: () => void }) {
  const d = useData()
  const logOn = (day: string) => d.body_logs.find((l) => l.date === day && l.id !== log?.id)
  const [date, setDate] = useState(log?.date ?? today())
  const [start] = useState(() => {
    if (log) return log
    const last = calcBmr(d.settingsData, d.body_logs, today())
    return logOn(today()) ?? { weight: last.weight, body_fat: last.bodyFat, waist: null, note: null }
  })
  const [weight, setWeight] = useState(toText(start.weight))
  const [bf, setBf] = useState(toText(start.body_fat))
  const [waist, setWaist] = useState(toText(start.waist))
  const [note, setNote] = useState(start.note ?? '')
  /** mehrere Messungen auf einem Bild */
  const [several, setSeveral] = useState<BodyValues[] | null>(null)
  const sameDay = logOn(date)

  /** Neue Messung: beim Tageswechsel die dort schon gespeicherten Werte zeigen, selbst Eingetipptes bleibt stehen */
  function changeDate(day: string) {
    setDate(day)
    if (log) return
    const next = logOn(day)
    if (next && weight === toText(sameDay?.weight ?? start.weight)) setWeight(toText(next.weight))
    if (next && bf === toText(sameDay?.body_fat ?? start.body_fat)) setBf(toText(next.body_fat))
    if (waist === toText(sameDay?.waist)) setWaist(toText(next?.waist))
    if (note === (sameDay?.note ?? '')) setNote(next?.note ?? '')
  }

  async function readScale(file: File) {
    const found = await readBody(file)
    if (found.length > 1) {
      setSeveral(found)
      return `${found.length} Messungen abgelesen. Bitte kurz vergleichen.`
    }
    const v = found[0]
    const otherDay = v.date && v.date !== date ? v.date : null
    // Beim Bearbeiten das Datum nicht selbst umstellen, sonst würde die Messung verschoben
    if (otherDay && !log) changeDate(otherDay)
    if (v.weight !== null) setWeight(toText(v.weight))
    if (v.bodyFat !== null) setBf(toText(v.bodyFat))
    if (v.weight === null) return 'Nur Körperfett gefunden. Bitte das Gewicht prüfen.'
    if (v.bodyFat === null) return 'Nur Gewicht gefunden. Bitte das Körperfett prüfen.'
    if (otherDay) return log ? `Werte abgelesen. Auf dem Bild steht der ${formatShort(otherDay)} Bitte das Datum prüfen.` : `Werte vom ${formatShort(otherDay)} abgelesen. Bitte kurz vergleichen.`
    return 'Werte von der Waage abgelesen. Bitte kurz vergleichen.'
  }

  function submit() {
    // Neue Messung: nur die Messung desselben Tages ersetzen, nie die eines anderen Tages
    const id = log?.id ?? sameDay?.id ?? uid()
    d.save('body_logs', [{ id, date, weight: num(weight), body_fat: num(bf), waist: num(waist), note: note.trim() || null }])
    if (log && sameDay) d.remove('body_logs', [sameDay.id])
    onClose()
  }

  if (several) return <SeveralForm values={several} onClose={onClose} />

  return (
    <Modal title={log ? 'Messung bearbeiten' : 'Neue Messung'} onClose={onClose}>
      <div className="stack">
        <PhotoReadButtons label="Werte von der Waage ablesen (Foto oder Screenshot):" busyLabel="Waage wird gelesen …" onPhoto={readScale} />
        <div className="row">
          <label className="grow">Datum</label>
          <input type="date" value={date} onChange={(e) => changeDate(e.target.value)} />
        </div>
        {sameDay && <p className="muted small">Für diesen Tag gibt es schon eine Messung. Sie wird beim Speichern ersetzt.</p>}
        <div className="row">
          <label className="grow">Gewicht (kg)</label>
          <input inputMode="decimal" className="w120" value={weight} onChange={(e) => setWeight(e.target.value)} autoFocus />
        </div>
        <div className="row">
          <label className="grow">Körperfett (%)</label>
          <input inputMode="decimal" className="w120" value={bf} onChange={(e) => setBf(e.target.value)} />
        </div>
        <div className="row">
          <label className="grow">Bauchumfang (cm, optional)</label>
          <input inputMode="decimal" className="w120" value={waist} onChange={(e) => setWaist(e.target.value)} />
        </div>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Notiz (optional)" />
        <button className="btn primary" onClick={submit} disabled={!date}>
          Speichern
        </button>
        {log && (
          <button
            className="btn danger"
            onClick={() => {
              d.remove('body_logs', [log.id])
              onClose()
            }}
          >
            Löschen
          </button>
        )}
      </div>
    </Modal>
  )
}

/** Mehrere von einem Bild abgelesene Messungen prüfen und unter ihrem jeweiligen Datum speichern */
function SeveralForm({ values, onClose }: { values: BodyValues[]; onClose: () => void }) {
  const d = useData()
  const [rows, setRows] = useState(() => values.map((v) => ({ date: v.date ?? '', weight: toText(v.weight), bf: toText(v.bodyFat) })))
  const change = (i: number, patch: Partial<(typeof rows)[number]>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  const dates = rows.map((r) => r.date)
  const missingDate = dates.includes('')
  const sameDate = !missingDate && new Set(dates).size < dates.length

  function submit() {
    d.save(
      'body_logs',
      rows.map((r) => {
        const old = d.body_logs.find((l) => l.date === r.date)
        return {
          id: old?.id ?? uid(),
          date: r.date,
          weight: num(r.weight) ?? old?.weight ?? null,
          body_fat: num(r.bf) ?? old?.body_fat ?? null,
          waist: old?.waist ?? null,
          note: old?.note ?? null,
        }
      }),
    )
    onClose()
  }

  return (
    <Modal title={`${rows.length} Messungen gefunden`} onClose={onClose}>
      <div className="stack">
        {rows.map((r, i) => (
          <div key={i} className="card stack">
            <div className="row">
              <label className="grow">Datum</label>
              <input type="date" value={r.date} onChange={(e) => change(i, { date: e.target.value })} />
            </div>
            <div className="row">
              <label className="grow">Gewicht (kg)</label>
              <input inputMode="decimal" className="w120" value={r.weight} onChange={(e) => change(i, { weight: e.target.value })} />
            </div>
            <div className="row">
              <label className="grow">Körperfett (%)</label>
              <input inputMode="decimal" className="w120" value={r.bf} onChange={(e) => change(i, { bf: e.target.value })} />
            </div>
            {d.body_logs.some((l) => l.date === r.date) && <p className="muted small">Für diesen Tag gibt es schon eine Messung. Gewicht und Körperfett werden ersetzt.</p>}
            <button className="btn small" onClick={() => setRows(rows.filter((_, j) => j !== i))}>
              Nicht übernehmen
            </button>
          </div>
        ))}
        {missingDate && <p className="muted small">Bitte bei jeder Messung das Datum eintragen.</p>}
        {sameDate && <p className="muted small">Pro Tag ist nur eine Messung möglich. Bitte ein Datum ändern oder eine Messung weglassen.</p>}
        <button className="btn primary" onClick={submit} disabled={!rows.length || missingDate || sameDate}>
          {rows.length === 1 ? 'Speichern' : 'Alle speichern'}
        </button>
      </div>
    </Modal>
  )
}

export function MiniLine({ data, dataKey, unit }: { data: Record<string, unknown>[]; dataKey: string; unit: string }) {
  return (
    <ResponsiveContainer width="100%" height={180}>
      <LineChart data={data} margin={{ top: 5, right: 8, left: -20, bottom: 0 }}>
        <CartesianGrid stroke="#334155" strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="date" stroke="#94a3b8" fontSize={11} />
        <YAxis stroke="#94a3b8" fontSize={11} domain={['dataMin - 1', 'dataMax + 1']} tickFormatter={(v: number) => fmt(v, 0)} />
        <Tooltip contentStyle={{ background: '#1e293b', border: '1px solid #334155', color: '#f8fafc' }} formatter={(v) => fmt(Number(v), 1) + unit} />
        <Line type="monotone" dataKey={dataKey} stroke="#0ea5e9" strokeWidth={2} dot={{ r: 4 }} activeDot={{ r: 6 }} connectNulls />
      </LineChart>
    </ResponsiveContainer>
  )
}
