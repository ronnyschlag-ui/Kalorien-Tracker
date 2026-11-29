import { useMemo, useState } from 'react'
import { useData } from '../DataContext'
import { calcBmr, kcalFor, summarizeDay } from '../lib/calc'
import { fmt, num, uid } from '../lib/format'
import { MEALS, SPORT_TYPES, type Activity, type FoodEntry } from '../types'
import DateNav from './DateNav'
import Summary from './Summary'
import FoodPicker from './FoodPicker'
import Modal from './Modal'

export default function Tracker({ date, setDate }: { date: string; setDate: (d: string) => void }) {
  const d = useData()
  const s = useMemo(
    () => summarizeDay(date, d.food_entries, d.activities, d.days, d.settingsData, d.body_logs),
    [date, d.food_entries, d.activities, d.days, d.settingsData, d.body_logs],
  )
  const bmrMissing = calcBmr(d.settingsData, d.body_logs, date).value === null

  return (
    <>
      <DateNav date={date} setDate={setDate} />
      <Summary s={s} target={d.settingsData.target_deficit} bmrMissing={bmrMissing} />
      <FoodCard date={date} />
      <StepsCard key={'steps' + date} date={date} sportSteps={s.sportSteps} dailySteps={s.dailySteps} stepsKcal={s.stepsKcal} />
      <SportCard date={date} />
    </>
  )
}

function StepsCard({ date, sportSteps, dailySteps, stepsKcal }: { date: string; sportSteps: number; dailySteps: number; stepsKcal: number }) {
  const d = useData()
  const current = d.days.find((x) => x.date === date)?.steps ?? null
  const [val, setVal] = useState(current === null ? '' : String(current))
  const dirty = (num(val) ?? null) !== current

  return (
    <div className="card">
      <h3>👟 Schritte</h3>
      <div className="row">
        <label className="grow">Gesamtschritte des Tages (laut Uhr)</label>
        <input inputMode="numeric" className="w120" value={val} onChange={(e) => setVal(e.target.value)} placeholder="0" />
      </div>
      {dirty && (
        <button className="btn primary full" onClick={() => d.setSteps(date, num(val))}>
          Schritte speichern
        </button>
      )}
      <p className="muted small">
        davon Sport: {fmt(sportSteps)} · Alltag: {fmt(dailySteps)} → <b>{fmt(stepsKcal)} kcal</b> ({fmt(d.settingsData.kcal_per_1000_steps)} kcal je 1.000 Schritte)
      </p>
    </div>
  )
}

function FoodCard({ date }: { date: string }) {
  const d = useData()
  const [edit, setEdit] = useState<FoodEntry | null>(null)
  const entries = d.food_entries
    .filter((e) => e.date === date)
    .sort((a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? ''))

  return (
    <div className="card">
      <h3>🍽️ Essen &amp; Trinken</h3>
      <FoodPicker date={date} />
      {MEALS.map((meal) => {
        const list = entries.filter((e) => (e.meal || 'Snacks') === meal)
        if (!list.length) return null
        return (
          <div key={meal} className="meal">
            <div className="meal-head">
              <span>{meal}</span>
              <span>{fmt(list.reduce((s, e) => s + e.kcal, 0))} kcal</span>
            </div>
            {list.map((e) => (
              <button key={e.id} className="entry" onClick={() => setEdit(e)}>
                <span className="entry-name">{e.name}</span>
                <span className="muted small">{e.unit === 'g' ? `${fmt(e.amount)} g` : e.unit === 'stk' ? `${fmt(e.amount, e.amount % 1 ? 1 : 0)} Stk.` : ''}</span>
                <span className="entry-kcal">{fmt(e.kcal)}</span>
              </button>
            ))}
          </div>
        )
      })}
      {!entries.length && <p className="muted small">Noch nichts eingetragen.</p>}
      {edit && <EditEntry entry={edit} onClose={() => setEdit(null)} />}
    </div>
  )
}

function EditEntry({ entry, onClose }: { entry: FoodEntry; onClose: () => void }) {
  const d = useData()
  const food = d.foods.find((f) => f.id === entry.food_id)
  const [amount, setAmount] = useState(String(entry.amount).replace('.', ','))
  const [kcal, setKcal] = useState(String(entry.kcal))
  const [meal, setMeal] = useState(entry.meal || 'Snacks')
  const byFood = food && entry.unit !== 'frei'
  const a = num(amount) ?? 0
  const newKcal = byFood ? Math.round(kcalFor(food.unit, food.kcal, a)) : num(kcal) ?? 0

  return (
    <Modal title={entry.name} onClose={onClose}>
      <div className="stack">
        {byFood ? (
          <div className="row">
            <label className="grow">Menge ({entry.unit === 'g' ? 'Gramm' : 'Stück'})</label>
            <input inputMode="decimal" className="w120" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
        ) : (
          <div className="row">
            <label className="grow">Kalorien</label>
            <input inputMode="numeric" className="w120" value={kcal} onChange={(e) => setKcal(e.target.value)} />
          </div>
        )}
        <select value={meal} onChange={(e) => setMeal(e.target.value)}>
          {MEALS.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
        <p className="center-text">
          <b>{fmt(newKcal)} kcal</b>
        </p>
        <button
          className="btn primary"
          onClick={() => {
            d.save('food_entries', [{ ...entry, amount: byFood ? a : 1, kcal: newKcal, meal }])
            onClose()
          }}
        >
          Speichern
        </button>
        <button
          className="btn danger"
          onClick={() => {
            d.remove('food_entries', [entry.id])
            onClose()
          }}
        >
          Löschen
        </button>
      </div>
    </Modal>
  )
}

function SportCard({ date }: { date: string }) {
  const d = useData()
  const acts = d.activities.filter((a) => a.date === date)
  const [edit, setEdit] = useState<Activity | null>(null)

  return (
    <div className="card">
      <div className="row-between">
        <h3>🏃 Sport</h3>
        <button className="btn small primary" onClick={() => setEdit({ id: '', date, type: 'Laufen', duration_min: null, steps: null, kcal: 0, note: null })}>
          + Einheit
        </button>
      </div>
      {acts.map((a) => (
        <button key={a.id} className="entry" onClick={() => setEdit(a)}>
          <span className="entry-name">{a.type}</span>
          <span className="muted small">
            {a.duration_min ? `${fmt(a.duration_min)} min` : ''} {a.steps ? `· ${fmt(a.steps)} Schritte` : ''}
          </span>
          <span className="entry-kcal">{fmt(a.kcal)}</span>
        </button>
      ))}
      {!acts.length && <p className="muted small">Keine Sporteinheit eingetragen.</p>}
      {edit && <SportForm act={edit} onClose={() => setEdit(null)} />}
    </div>
  )
}

function SportForm({ act, onClose }: { act: Activity; onClose: () => void }) {
  const d = useData()
  const [type, setType] = useState(act.type)
  const [dur, setDur] = useState(act.duration_min?.toString() ?? '')
  const [steps, setSteps] = useState(act.steps?.toString() ?? '')
  const [kcal, setKcal] = useState(act.kcal ? String(act.kcal) : '')
  const [note, setNote] = useState(act.note ?? '')

  function submit() {
    d.save('activities', [
      { ...act, id: act.id || uid(), type: type.trim() || 'Sport', duration_min: num(dur), steps: num(steps), kcal: num(kcal) ?? 0, note: note.trim() || null },
    ])
    onClose()
  }

  return (
    <Modal title={act.id ? 'Sporteinheit bearbeiten' : 'Neue Sporteinheit'} onClose={onClose}>
      <div className="stack">
        <input list="sporttypes" value={type} onChange={(e) => setType(e.target.value)} placeholder="Art (z. B. Laufen)" />
        <datalist id="sporttypes">
          {SPORT_TYPES.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
        <div className="row">
          <label className="grow">Dauer (Minuten)</label>
          <input inputMode="numeric" className="w120" value={dur} onChange={(e) => setDur(e.target.value)} />
        </div>
        <div className="row">
          <label className="grow">Schritte (laut Polar)</label>
          <input inputMode="numeric" className="w120" value={steps} onChange={(e) => setSteps(e.target.value)} />
        </div>
        <div className="row">
          <label className="grow">Kalorien (laut Polar)</label>
          <input inputMode="numeric" className="w120" value={kcal} onChange={(e) => setKcal(e.target.value)} />
        </div>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Notiz (optional)" />
        <p className="muted small">Die Schritte der Sporteinheit werden von den Tagesschritten abgezogen, damit nichts doppelt zählt.</p>
        <button className="btn primary" onClick={submit}>
          Speichern
        </button>
        {act.id && (
          <button
            className="btn danger"
            onClick={() => {
              d.remove('activities', [act.id])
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
