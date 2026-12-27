import { useCallback, useMemo, useState } from 'react'
import { useData } from '../DataContext'
import { bodyAt, calcBmr, entryValues, streak, summarizeDay, weekBudget } from '../lib/calc'
import { addDays, formatLong, today } from '../lib/date'
import { fmt, num, numSteps, uid } from '../lib/format'
import { parseSportText, sportTypeFor } from '../lib/voice'
import { ownFoodFromEntry, resolveOwnFood, type OwnFood } from '../lib/ownFood'
import { useSwipe } from '../lib/swipe'
import { fmtSleep } from '../lib/sleep'
import { ACTIVITY_LEVELS, MAIN_SPORTS, MEALS, SPORT_TYPES, type ActivityLevel, type Activity, type DayOverride, type FoodEntry } from '../types'
import DateNav from './DateNav'
import Summary from './Summary'
import FoodPicker from './FoodPicker'
import Modal from './Modal'
import OwnFoodFields, { OwnFoodModes } from './OwnFoodFields'
import VoiceButton from './VoiceButton'
import VoiceFoodDialog from './VoiceFoodDialog'
import BarcodeDialog from './BarcodeDialog'
import PhotoFoodDialog from './PhotoFoodDialog'
import { readSport } from '../lib/ai'
import { bmrShare, DEFAULT_MINUTES, estimateSportKcal, INTENSITY, joinPolarNote, metFor, splitPolarNote, type Intensity } from '../lib/sport'
import { supabase } from '../lib/backend'

function defaultMeal(): string {
  const h = new Date().getHours()
  if (h < 11) return 'Frühstück'
  if (h < 15) return 'Mittag'
  if (h >= 17 && h < 22) return 'Abend'
  return 'Snacks'
}

export function useSummaries() {
  const d = useData()
  return useCallback(
    (date: string) => summarizeDay(date, d.food_entries, d.activities, d.days, d.settingsData, d.body_logs),
    [d.food_entries, d.activities, d.days, d.settingsData, d.body_logs],
  )
}

export default function Tracker({ date, setDate }: { date: string; setDate: (d: string) => void }) {
  const d = useData()
  const summ = useSummaries()
  const s = useMemo(() => summ(date), [summ, date])
  const bmrMissing = calcBmr(d.settingsData, d.body_logs, date).value === null
  const target = d.settingsData.target_deficit
  const [editDay, setEditDay] = useState(false)
  useSwipe(
    () => setDate(addDays(date, -1)),
    () => setDate(addDays(date, 1)),
  )
  const overrides = d.settingsData.day_overrides
  const firstDate = useMemo(
    () => [...d.food_entries.map((e) => e.date), ...Object.keys(overrides ?? {})].reduce<string | null>((m, x) => (!m || x < m ? x : m), null),
    [d.food_entries, overrides],
  )
  const st = useMemo(() => streak(summ, target, firstDate), [summ, target, firstDate])
  const wb = d.settingsData.budget_mode === 'woche' ? weekBudget(summ, date, target) : null

  return (
    <>
      <Reminder date={date} hasFood={s.hasFood} />
      <DateNav date={date} setDate={setDate} />
      <Summary s={s} target={target} bmrMissing={bmrMissing} week={wb} streak={st} proteinTarget={d.settingsData.protein_target ?? null} onEdit={() => setEditDay(true)} />
      {editDay && <DayOverrideDialog date={date} onClose={() => setEditDay(false)} />}
      <FoodCard date={date} />
      <StepsCard key={'steps' + date} date={date} sportSteps={s.sportSteps} dailySteps={s.dailySteps} stepsKcal={s.stepsKcal} level={s.activityLevel} activityKcal={s.activityKcal} />
      <SleepCard key={'sleep' + date} date={date} />
      <SportCard date={date} />
    </>
  )
}

function Reminder({ date, hasFood }: { date: string; hasFood: boolean }) {
  const d = useData()
  const t = d.settingsData.reminder_time
  if (!t || hasFood || date !== today()) return null
  const now = new Date()
  const [h, m] = t.split(':').map(Number)
  if (now.getHours() * 60 + now.getMinutes() < h * 60 + (m || 0)) return null
  return <div className="banner">⏰ Heute ist noch nichts eingetragen. Kurz nachtragen?</div>
}

function StepsCard({ date, sportSteps, dailySteps, stepsKcal, level, activityKcal }: { date: string; sportSteps: number; dailySteps: number; stepsKcal: number; level: ActivityLevel; activityKcal: number }) {
  const d = useData()
  async function setLevel(l: ActivityLevel) {
    const all = { ...(d.settingsData.day_overrides ?? {}) }
    const cur = { ...(all[date] ?? {}) }
    if (l === (d.settingsData.activity_default ?? 'gemischt')) delete cur.activity
    else cur.activity = l
    if (cur.intake == null && cur.deficit == null && !cur.activity) delete all[date]
    else all[date] = cur
    await d.saveSettings({ day_overrides: all })
  }
  const current = d.days.find((x) => x.date === date)?.steps ?? null
  const [val, setVal] = useState(current === null ? '' : String(current))
  const entered = numSteps(val)
  const dirty = entered !== current
  // Die Uhr zählt die Sportschritte mit, die Gesamtzahl kann also nie darunter liegen
  const tooLow = entered !== null && entered < sportSteps

  return (
    <div className="card">
      <h3>👟 Alltag</h3>
      <p className="small">Wie war dein Tag? (Verdauung, Stehen usw., ohne Schritte)</p>
      <div className="chips">
        {(['sitzen', 'gemischt', 'stehen'] as ActivityLevel[]).map((l) => (
          <button key={l} className={'chip' + (level === l ? ' on' : '')} onClick={() => setLevel(l)}>
            {ACTIVITY_LEVELS[l].label} +{ACTIVITY_LEVELS[l].pct} %
          </button>
        ))}
      </div>
      <p className="muted small">
        → <b>{fmt(activityKcal)} kcal</b> Grundaktivität{level === (d.settingsData.activity_default ?? 'gemischt') ? ' (Voreinstellung)' : ''}
      </p>
      <div className="row">
        <label className="grow">Gesamtschritte des Tages (laut Uhr)</label>
        <input inputMode="numeric" className="w120" value={val} onChange={(e) => setVal(e.target.value)} placeholder="0" />
      </div>
      {tooLow && (
        <p className="warn small" role="alert">
          ⚠️ Beim Sport hattest du schon {fmt(sportSteps)} Schritte. Die Gesamtschritte müssen mindestens so hoch sein.
        </p>
      )}
      {dirty && (
        <button className="btn primary full" disabled={tooLow} onClick={() => d.setSteps(date, entered)}>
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
  const [meal, setMeal] = useState(defaultMeal())
  const [edit, setEdit] = useState<FoodEntry | null>(null)
  const [voiceText, setVoiceText] = useState<string | null>(null)
  const [scan, setScan] = useState(false)
  const [photo, setPhoto] = useState<File | null>(null)
  const [quick, setQuick] = useState(false)
  const [mealMenu, setMealMenu] = useState<string | null>(null)
  const [copyDay, setCopyDay] = useState(false)
  const entries = d.food_entries
    .filter((e) => e.date === date)
    .sort((a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? ''))

  return (
    <div className="card">
      <h3>🍽️ Essen &amp; Trinken</h3>
      <div className="chips meal-chips">
        {MEALS.map((m) => (
          <button key={m} className={'chip' + (meal === m ? ' on' : '')} onClick={() => setMeal(m)}>
            {m}
          </button>
        ))}
      </div>
      <div className="toolbar">
        <button className="btn" onClick={() => setQuick(true)}>
          ⚡ Nur kcal
        </button>
        <VoiceButton onText={setVoiceText} />
        <button className="btn" onClick={() => setScan(true)}>
          ▥ Barcode
        </button>
        {supabase && (
          <PhotoButton className="btn" label="📸 Foto" onFile={setPhoto} />
        )}
      </div>
      <FoodPicker date={date} meal={meal} />
      {MEALS.map((m) => {
        const list = entries.filter((e) => (e.meal || 'Snacks') === m)
        if (!list.length) return null
        return (
          <div key={m} className="meal">
            <div className="meal-head">
              <span>{m}</span>
              <span>
                {fmt(list.reduce((s, e) => s + e.kcal, 0))} kcal
                <button className="icon-btn small-icon" onClick={() => setMealMenu(m)} aria-label={`${m} Optionen`}>
                  ⋯
                </button>
              </span>
            </div>
            {list.map((e) => (
              <div key={e.id} className="entry">
                <button className="entry-main" onClick={() => setEdit(e)}>
                  <span className="entry-name">{e.name}</span>
                  <span className="muted small nowrap">{e.unit === 'g' ? `${fmt(e.amount)} g` : e.unit === 'stk' ? `${fmt(e.amount, e.amount % 1 ? 1 : 0)} Stk.` : ''}</span>
                  <span className="entry-kcal">{fmt(e.kcal)}</span>
                </button>
                <button className="icon-btn del" onClick={() => d.removeWithUndo('food_entries', [e.id], e.name)} aria-label="Löschen">
                  🗑
                </button>
              </div>
            ))}
          </div>
        )
      })}
      {!entries.length && (
        <div className="stack" style={{ marginTop: 10 }}>
          <p className="muted small">Noch nichts eingetragen.</p>
          {d.food_entries.some((e) => e.date === addDays(date, -1)) && (
            <button className="btn" onClick={() => copyEntries(d, d.food_entries.filter((e) => e.date === addDays(date, -1)), date)}>
              📋 Alles von gestern übernehmen
            </button>
          )}
        </div>
      )}
      <button className="link small" style={{ marginTop: 10 }} onClick={() => setCopyDay(true)}>
        📋 Von anderem Tag kopieren …
      </button>
      {edit && <EditEntry entry={edit} onClose={() => setEdit(null)} />}
      {voiceText !== null && <VoiceFoodDialog text={voiceText} date={date} meal={meal} onClose={() => setVoiceText(null)} />}
      {photo && <PhotoFoodDialog file={photo} date={date} meal={meal} onClose={() => setPhoto(null)} />}
      {scan && <BarcodeDialog date={date} meal={meal} onClose={() => setScan(false)} />}
      {quick && <QuickKcal date={date} meal={meal} onClose={() => setQuick(false)} />}
      {mealMenu && <MealMenu date={date} meal={mealMenu} entries={entries.filter((e) => (e.meal || 'Snacks') === mealMenu)} onClose={() => setMealMenu(null)} />}
      {copyDay && <CopyDayDialog date={date} onClose={() => setCopyDay(false)} />}
    </div>
  )
}

function copyEntries(d: ReturnType<typeof useData>, list: FoodEntry[], toDate: string, meal?: string) {
  const base = Date.now()
  d.save(
    'food_entries',
    list.map((e, i) => ({ ...e, id: uid(), date: toDate, meal: meal ?? e.meal, created_at: new Date(base + i).toISOString() })),
  )
  d.showToast(`${list.length} Einträge kopiert ✓`)
}

function QuickKcal({ date, meal: m0, onClose }: { date: string; meal: string; onClose: () => void }) {
  const d = useData()
  const [meal, setMeal] = useState(m0)
  const [kcal, setKcal] = useState('')
  const [label, setLabel] = useState('')
  async function submit() {
    const k = num(kcal)
    if (k === null || k <= 0) return
    await d.addItems(date, meal, [{ food_id: null, name: label.trim() || `${meal} (nur kcal)`, unit: 'frei', amount: 1, kcal: Math.round(k) }])
    d.showToast(`${fmt(k)} kcal in ${meal} ✓`)
    onClose()
  }
  return (
    <Modal title="⚡ Nur Kalorien eintragen" onClose={onClose}>
      <div className="stack">
        <div className="chips">
          {MEALS.map((x) => (
            <button key={x} className={'chip' + (meal === x ? ' on' : '')} onClick={() => setMeal(x)}>
              {x}
            </button>
          ))}
        </div>
        <input inputMode="numeric" className="big-input" placeholder="kcal" value={kcal} onChange={(e) => setKcal(e.target.value)} autoFocus onKeyDown={(e) => e.key === 'Enter' && submit()} />
        <input placeholder="Beschreibung (optional, z. B. Kantine)" value={label} onChange={(e) => setLabel(e.target.value)} />
        <button className="btn primary" onClick={submit}>
          Eintragen
        </button>
      </div>
    </Modal>
  )
}

function MealMenu({ date, meal, entries, onClose }: { date: string; meal: string; entries: FoodEntry[]; onClose: () => void }) {
  const d = useData()
  const [name, setName] = useState(meal === 'Frühstück' ? 'Mein Frühstück' : `Mein ${meal}`)
  const [to, setTo] = useState(date === today() ? addDays(date, 1) : today())
  const [toMeal, setToMeal] = useState(meal)

  function saveTemplate() {
    const t = {
      id: uid(),
      name: name.trim() || meal,
      items: entries.map((e) => ({ food_id: e.food_id, name: e.name, unit: e.unit, amount: e.amount, kcal: e.kcal, protein: e.protein ?? null, carbs: e.carbs ?? null, fat: e.fat ?? null, fiber: e.fiber ?? null })),
    }
    d.saveSettings({ templates: [...(d.settingsData.templates ?? []), t] })
    d.showToast(`Vorlage „${t.name}“ gespeichert ✓`)
    onClose()
  }

  return (
    <Modal title={`${meal} · ${formatLong(date)}`} onClose={onClose}>
      <div className="stack">
        <h3>📋 Als Vorlage speichern</h3>
        <div className="row">
          <input value={name} onChange={(e) => setName(e.target.value)} />
          <button className="btn primary" onClick={saveTemplate}>
            Speichern
          </button>
        </div>
        <hr />
        <h3>📅 Kopieren auf anderen Tag</h3>
        <div className="row">
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          <select value={toMeal} onChange={(e) => setToMeal(e.target.value)} style={{ marginBottom: 0 }}>
            {MEALS.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </div>
        <button
          className="btn"
          onClick={() => {
            copyEntries(d, entries, to, toMeal)
            onClose()
          }}
        >
          Kopieren
        </button>
        <hr />
        <button
          className="btn danger"
          onClick={() => {
            d.removeWithUndo('food_entries', entries.map((e) => e.id), meal)
            onClose()
          }}
        >
          🗑 Ganze Mahlzeit löschen
        </button>
      </div>
    </Modal>
  )
}

function CopyDayDialog({ date, onClose }: { date: string; onClose: () => void }) {
  const d = useData()
  const [from, setFrom] = useState(addDays(date, -1))
  const list = d.food_entries.filter((e) => e.date === from)
  const [sel, setSel] = useState<Set<string>>(new Set(MEALS))
  const chosen = list.filter((e) => sel.has(e.meal || 'Snacks'))
  return (
    <Modal title="📋 Von anderem Tag kopieren" onClose={onClose}>
      <div className="stack">
        <div className="row">
          <label className="grow">Von Tag</label>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div className="chips">
          {MEALS.map((m) => {
            const n = list.filter((e) => (e.meal || 'Snacks') === m).length
            return (
              <button
                key={m}
                className={'chip' + (sel.has(m) ? ' on' : '')}
                onClick={() => {
                  const s = new Set(sel)
                  if (s.has(m)) s.delete(m)
                  else s.add(m)
                  setSel(s)
                }}
              >
                {m} ({n})
              </button>
            )
          })}
        </div>
        <p className="muted small">
          {chosen.length} Einträge, {fmt(chosen.reduce((s, e) => s + e.kcal, 0))} kcal → nach {formatLong(date)}
        </p>
        <button
          className="btn primary"
          disabled={!chosen.length}
          onClick={() => {
            copyEntries(d, chosen, date)
            onClose()
          }}
        >
          Kopieren
        </button>
      </div>
    </Modal>
  )
}

/** Freier Eintrag mit neuen kcal: Makros im gleichen Verhältnis mitändern */
function freeVals(e: FoodEntry, kcal: number) {
  const k = e.kcal > 0 ? kcal / e.kcal : 1
  const sc = (v: number | null | undefined) => (v == null ? (v ?? null) : Math.round(v * k * 10) / 10)
  return { kcal, protein: sc(e.protein), carbs: sc(e.carbs), fat: sc(e.fat), fiber: sc(e.fiber) }
}

function EditEntry({ entry, onClose }: { entry: FoodEntry; onClose: () => void }) {
  const d = useData()
  const food = d.foods.find((f) => f.id === entry.food_id)
  const [amount, setAmount] = useState(String(entry.amount).replace('.', ','))
  const [kcal, setKcal] = useState(String(entry.kcal))
  const [meal, setMeal] = useState(entry.meal || 'Snacks')
  const [date, setDate] = useState(entry.date)
  const byFood = food && entry.unit !== 'frei'
  // Menge ohne Lebensmittel in der Datenbank (nicht gespeichert oder gelöscht): Werte anteilig umrechnen
  const byAmount = !byFood && entry.unit !== 'frei' && entry.amount > 0
  /** freier Eintrag, der auf kcal pro 100 g / Stück umgestellt wird */
  const [own, setOwn] = useState<OwnFood | null>(null)
  const a = num(amount) ?? 0
  const ownRes = own ? resolveOwnFood(own, d.foods) : null
  const vals = byFood ? entryValues(food, a) : byAmount ? freeVals(entry, Math.round((entry.kcal * a) / entry.amount)) : freeVals(entry, num(kcal) ?? 0)
  const setMode = (mode: OwnFood['mode']) => setOwn(mode === 'frei' ? null : ownFoodFromEntry(entry, mode))

  async function submit() {
    if (own) {
      if (!ownRes) {
        d.showToast('Bitte Name, Kalorien und Menge eintragen.')
        return
      }
      if (ownRes.newFood) await d.save('foods', [ownRes.newFood])
      d.save('food_entries', [{ ...entry, ...ownRes.item, meal, date }])
    } else {
      d.save('food_entries', [{ ...entry, amount: byFood || byAmount ? a : 1, ...vals, meal, date }])
    }
    onClose()
  }

  return (
    <Modal title={entry.name} onClose={onClose}>
      <div className="stack">
        {byFood || byAmount ? (
          <div className="row">
            <label className="grow">Menge ({entry.unit === 'g' ? 'Gramm' : 'Stück'})</label>
            <input inputMode="decimal" className="w120" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
        ) : own ? (
          <OwnFoodFields value={own} onChange={setOwn} onMode={setMode} />
        ) : (
          <>
            <OwnFoodModes mode="frei" onMode={setMode} />
            <div className="row">
              <label className="grow">Kalorien gesamt</label>
              <input inputMode="numeric" className="w120" value={kcal} onChange={(e) => setKcal(e.target.value)} />
            </div>
          </>
        )}
        <div className="chips">
          {MEALS.map((m) => (
            <button key={m} className={'chip' + (meal === m ? ' on' : '')} onClick={() => setMeal(m)}>
              {m}
            </button>
          ))}
        </div>
        <div className="row">
          <label className="grow">Datum</label>
          <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </div>
        <p className="center-text">
          <b>{own ? (ownRes ? fmt(ownRes.item.kcal) : '–') : fmt(vals.kcal)} kcal</b>
        </p>
        <button
          className="btn primary"
          onClick={submit}
        >
          Speichern
        </button>
        <button
          className="btn danger"
          onClick={() => {
            d.removeWithUndo('food_entries', [entry.id], entry.name)
            onClose()
          }}
        >
          🗑 Löschen
        </button>
      </div>
    </Modal>
  )
}

function SportCard({ date }: { date: string }) {
  const d = useData()
  const acts = d.activities.filter((a) => a.date === date)
  const [edit, setEdit] = useState<Activity | null>(null)
  const empty = (): Activity => ({ id: '', date, type: 'Joggen', duration_min: null, steps: null, kcal: 0, note: null })
  const [busy, setBusy] = useState(false)

  async function fromScreenshot(f: File) {
    setBusy(true)
    try {
      const r = await readSport(f)
      const extra = [r.distanz_km ? `${fmt(r.distanz_km, 2)} km` : '', r.puls_durchschnitt ? `Ø Puls ${fmt(r.puls_durchschnitt)}` : ''].filter(Boolean).join(' · ')
      setEdit({ ...empty(), date: r.datum && /^\d{4}-\d{2}-\d{2}$/.test(r.datum) ? r.datum : date, type: sportTypeFor(r.sportart) ?? (r.sportart || 'Sonstiges'), duration_min: r.dauer_min, steps: r.schritte, kcal: r.kcal ?? 0, note: extra || null })
      if (r.datum && r.datum !== date) d.showToast(`Datum aus dem Screenshot: ${r.datum}. Bitte prüfen.`)
    } catch (e) {
      d.showToast((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="card">
      <div className="row-between">
        <h3>🏃 Sport</h3>
        <span className="row" style={{ marginBottom: 0 }}>
          {supabase && <PhotoButton className="btn small" label={busy ? '⏳' : '📸'} onFile={fromScreenshot} />}
          <VoiceButton
            className="btn small"
            label="🎤"
            onText={(t) => {
              const p = parseSportText(t)
              setEdit({ ...empty(), type: p.type ?? 'Sonstiges', duration_min: p.duration_min, steps: p.steps, kcal: p.kcal ?? 0, note: null })
            }}
          />
          <button className="btn small primary" onClick={() => setEdit(empty())}>
            + Einheit
          </button>
        </span>
      </div>
      {acts.map((a) => (
        <div key={a.id} className="entry">
          <button className="entry-main" onClick={() => setEdit(a)}>
            <span className="entry-name">{a.type}</span>
            <span className="muted small">
              {a.duration_min ? `${fmt(a.duration_min)} min` : ''} {a.steps ? `· ${fmt(a.steps)} Schritte` : ''}
              {(() => {
                const g = splitPolarNote(a.note).gross
                return g !== null ? <span className="block">⌚ Polar {fmt(g)} − Grundumsatz {fmt(g - a.kcal)}</span> : null
              })()}
            </span>
            <span className="entry-kcal">{fmt(a.kcal)}</span>
          </button>
          <button className="icon-btn del" onClick={() => d.removeWithUndo('activities', [a.id], a.type)} aria-label="Löschen">
            🗑
          </button>
        </div>
      ))}
      {!acts.length && <p className="muted small">Keine Sporteinheit eingetragen. Tipp: 📸 Polar-Screenshot wählen oder 🎤 „Laufen 30 Minuten 312 Kalorien“ sagen.</p>}
      {edit && <SportForm act={edit} onClose={() => setEdit(null)} />}
    </div>
  )
}

function SportForm({ act, onClose }: { act: Activity; onClose: () => void }) {
  const d = useData()
  const parsed = splitPolarNote(act.note)
  const isNew = !act.id
  const [type, setType] = useState(act.type)
  const [dur, setDur] = useState(act.duration_min?.toString() ?? '')
  const [steps, setSteps] = useState(act.steps?.toString() ?? '')
  // gespeichert wird netto; bei Polar-Einträgen den Bruttowert wieder anzeigen
  const [kcal, setKcal] = useState(parsed.gross !== null ? String(parsed.gross) : act.kcal ? String(act.kcal) : '')
  const [note, setNote] = useState(parsed.note)
  /** 'polar' = Wert von Polar (Grundumsatz wird abgezogen), 'fix' = Wert zählt so */
  const [source, setSource] = useState<'polar' | 'fix'>(isNew || parsed.gross !== null ? 'polar' : 'fix')
  const [intensity, setIntensity] = useState<Intensity>('normal')

  const minutes = num(dur) ?? 0
  const weight = bodyAt(d.body_logs, act.date).weight
  const bmr = calcBmr(d.settingsData, d.body_logs, act.date).value ?? 0
  const polarNet = d.settingsData.polar_net !== false
  const suggestion = weight ? estimateSportKcal(type, minutes, weight, intensity) : null
  const share = source === 'polar' && polarNet ? bmrShare(bmr, minutes) : 0
  const entered = num(kcal) ?? 0
  const counted = Math.max(0, Math.round(entered - share))

  function submit() {
    d.save('activities', [
      {
        ...act,
        id: act.id || uid(),
        type: type.trim() || 'Sport',
        duration_min: num(dur),
        steps: numSteps(steps),
        kcal: counted,
        note: joinPolarNote(note, share > 0 ? Math.round(entered) : null),
      },
    ])
    onClose()
  }

  return (
    <Modal title={act.id ? 'Sporteinheit bearbeiten' : 'Neue Sporteinheit'} onClose={onClose}>
      <div className="stack">
        <div className="chips">
          {MAIN_SPORTS.map((t) => (
            <button
              key={t}
              className={'chip' + (type === t ? ' on' : '')}
              onClick={() => {
                setType(t)
                if (!dur.trim() && DEFAULT_MINUTES[t]) setDur(String(DEFAULT_MINUTES[t]))
              }}
            >
              {t}
            </button>
          ))}
        </div>
        <input list="sporttypes" value={type} onChange={(e) => setType(e.target.value)} placeholder="Andere Sportart eintippen …" />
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
        <div className="chips">
          <button className={'chip' + (source === 'polar' ? ' on' : '')} onClick={() => setSource('polar')}>
            ⌚ Wert von Polar
          </button>
          <button className={'chip' + (source === 'fix' ? ' on' : '')} onClick={() => setSource('fix')}>
            ✍️ Eigener Wert / Schätzung
          </button>
        </div>
        <div className="row">
          <label className="grow">{source === 'polar' ? 'Kalorien (laut Polar)' : 'Kalorien'}</label>
          <input inputMode="numeric" className="w120" value={kcal} onChange={(e) => setKcal(e.target.value)} />
        </div>
        {share > 0 && entered > 0 && (
          <p className="muted small">
            Polar zählt deinen Grundumsatz mit. Davon werden {fmt(share)} kcal abgezogen, weil er schon extra zählt. Es zählen <b>{fmt(counted)} kcal</b>.
          </p>
        )}
        {minutes > 0 && metFor(type) !== null && (
          <div className="suggest">
            <div className="chips">
              {(Object.keys(INTENSITY) as Intensity[]).map((i) => (
                <button key={i} className={'chip' + (intensity === i ? ' on' : '')} onClick={() => setIntensity(i)}>
                  {i}
                </button>
              ))}
            </div>
            {suggestion !== null ? (
              <button
                className="btn small"
                onClick={() => {
                  setKcal(String(suggestion))
                  setSource('fix')
                }}
              >
                💡 Vorschlag übernehmen: {fmt(suggestion)} kcal
              </button>
            ) : (
              <p className="muted small">Für einen Vorschlag bitte im Tab „Körper“ dein Gewicht eintragen.</p>
            )}
            <p className="muted small">Geschätzt aus Sportart, Dauer, Intensität und Gewicht, ohne Grundumsatz.</p>
          </div>
        )}
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Notiz (optional)" />
        <p className="muted small">Die Schritte der Sporteinheit werden von den Tagesschritten abgezogen, damit nichts doppelt zählt.</p>
        <button className="btn primary" onClick={submit}>
          Speichern
        </button>
        {act.id && (
          <button
            className="btn danger"
            onClick={() => {
              d.removeWithUndo('activities', [act.id], act.type)
              onClose()
            }}
          >
            🗑 Löschen
          </button>
        )}
      </div>
    </Modal>
  )
}

function PhotoButton({ label, className, onFile }: { label: string; className: string; onFile: (f: File) => void }) {
  return (
    <label className={className + ' file-btn'}>
      {label}
      <input
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) onFile(f)
        }}
      />
    </label>
  )
}

function DayOverrideDialog({ date, onClose }: { date: string; onClose: () => void }) {
  const d = useData()
  const all = d.settingsData.day_overrides ?? {}
  const o = all[date] ?? {}
  // berechnete Werte ohne manuelle Anpassung als Orientierung
  const calc = summarizeDay(date, d.food_entries, d.activities, d.days, { ...d.settingsData, day_overrides: {} }, d.body_logs)
  const str = (v: number | null | undefined) => (v == null ? '' : String(v))
  const [intake, setIntake] = useState(str(o.intake))
  const [deficit, setDeficit] = useState(o.deficit == null ? '' : String(Math.abs(o.deficit)))
  const [surplus, setSurplus] = useState(o.deficit != null && o.deficit < 0)
  const hasEntries = d.food_entries.some((e) => e.date === date)

  async function store(next: DayOverride | null) {
    const copy = { ...all }
    // Grundaktivität des Tages behalten
    const keep = all[date]?.activity ? { activity: all[date].activity } : {}
    if (next && (next.intake != null || next.deficit != null)) copy[date] = { ...next, ...keep }
    else if (keep.activity) copy[date] = keep
    else delete copy[date]
    await d.saveSettings({ day_overrides: copy })
    d.showToast(next ? 'Tageswerte gespeichert ✓' : 'Wieder automatisch berechnet ✓')
    onClose()
  }
  const parse = (v: string) => {
    const t = v.trim().replace(/\s/g, '').replace('−', '-')
    if (!t) return null
    const n = num(t)
    return n === null ? null : Math.round(n)
  }

  return (
    <Modal title="✏️ Tageswerte anpassen" onClose={onClose}>
      <div className="stack">
        <p className="muted small">
          Für {date === today() ? 'heute' : formatLong(date)}. Leere Felder werden automatisch berechnet.
        </p>
        <label>
          Gesamt gegessen (kcal)
          <input inputMode="decimal" placeholder={`berechnet: ${fmt(calc.intake)}`} value={intake} onChange={(e) => setIntake(e.target.value)} />
        </label>
        <div className="chips">
          <button className={'chip' + (!surplus ? ' on' : '')} onClick={() => setSurplus(false)}>
            ✅ Defizit
          </button>
          <button className={'chip' + (surplus ? ' on' : '')} onClick={() => setSurplus(true)}>
            ⚠️ Überschuss
          </button>
        </div>
        <label>
          {surplus ? 'Überschuss' : 'Defizit'} (kcal)
          <input
            inputMode="decimal"
            placeholder={`berechnet: ${fmt(Math.abs(calc.deficit))} ${calc.deficit >= 0 ? 'Defizit' : 'Überschuss'}`}
            value={deficit}
            onChange={(e) => setDeficit(e.target.value)}
          />
        </label>
        <p className="muted small">
          {hasEntries
            ? 'Die einzelnen Einträge bleiben erhalten. Für Statistik und Ziel zählen die Werte hier. Trägst du nur Defizit oder Überschuss ein, wird „Gegessen“ daraus berechnet.'
            : 'Tipp: Für vergangene Tage reicht es, nur das Defizit einzutragen. Die Aufnahme wird dann aus deinem Verbrauch abgeleitet.'}
        </p>
        <button
          className="btn primary"
          onClick={() => {
            const v = parse(deficit)
            // Minus eingetippt = immer Überschuss, sonst gilt die Auswahl oben
            const def = v === null ? null : v < 0 ? v : surplus ? -v : v
            store({ intake: parse(intake), deficit: def })
          }}
        >
          Speichern
        </button>
        {(o.intake != null || o.deficit != null) && (
          <button className="btn" onClick={() => store(null)}>
            Zurücksetzen (wieder berechnen)
          </button>
        )}
      </div>
    </Modal>
  )
}

function SleepCard({ date }: { date: string }) {
  const d = useData()
  const cur = d.settingsData.sleep?.[date]
  const [h, setH] = useState(cur?.min != null ? String(Math.floor(cur.min / 60)) : '')
  const [m, setM] = useState(cur?.min != null ? String(Math.round(cur.min % 60)) : '')
  const [score, setScore] = useState(cur?.score != null ? String(cur.score) : '')
  const hh = num(h)
  const mm = num(m)
  const min = hh === null && mm === null ? null : Math.round((hh ?? 0) * 60 + (mm ?? 0))
  const sc = num(score)
  const dirty = (min ?? null) !== (cur?.min ?? null) || (sc ?? null) !== (cur?.score ?? null)
  const invalid = (mm !== null && (mm < 0 || mm >= 60)) || (hh !== null && (hh < 0 || hh > 24))

  async function save() {
    const all = { ...(d.settingsData.sleep ?? {}) }
    if (min === null && sc === null) delete all[date]
    else all[date] = { min, score: sc }
    await d.saveSettings({ sleep: all })
    d.showToast('Schlaf gespeichert ✓')
  }

  return (
    <div className="card">
      <h3>😴 Schlaf (letzte Nacht)</h3>
      <div className="row">
        <label className="grow">Schlafdauer</label>
        <input inputMode="numeric" className="w60" value={h} onChange={(e) => setH(e.target.value)} placeholder="6" aria-label="Stunden" />
        <span className="small">Std.</span>
        <input inputMode="numeric" className="w60" value={m} onChange={(e) => setM(e.target.value)} placeholder="57" aria-label="Minuten" />
        <span className="small">Min.</span>
      </div>
      <div className="row">
        <label className="grow">Schlafindex (optional)</label>
        <input inputMode="numeric" className="w120" value={score} onChange={(e) => setScore(e.target.value)} placeholder="0–100" />
      </div>
      {invalid && <p className="warn small">Bitte Stunden (0–24) und Minuten (0–59) eingeben.</p>}
      {dirty && !invalid && (
        <button className="btn primary full" onClick={save}>
          Schlaf speichern ({fmtSleep(min)})
        </button>
      )}
    </div>
  )
}
