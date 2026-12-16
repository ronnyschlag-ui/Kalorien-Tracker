import { useState } from 'react'
import { useData } from '../DataContext'
import { supabase } from '../lib/backend'
import { exportAll } from '../lib/excel'
import { fmt, num, uid } from '../lib/format'
import { addDays, formatShort, today } from '../lib/date'
import Modal from './Modal'
import { ACTIVITY_LEVELS, type ActivityLevel } from '../types'

export default function Settings({ email, onClose }: { email: string | null; onClose: () => void }) {
  const d = useData()
  const s = d.settingsData
  const [steps, setSteps] = useState(String(s.kcal_per_1000_steps))
  const [target, setTarget] = useState(String(s.target_deficit))
  const [mode, setMode] = useState<'tag' | 'woche'>(s.budget_mode ?? 'tag')
  const [protein, setProtein] = useState(s.protein_target?.toString() ?? '')
  const [reminder, setReminder] = useState(s.reminder_time ?? '')
  const [polarNet, setPolarNet] = useState(s.polar_net !== false)
  const [activity, setActivity] = useState<ActivityLevel>(s.activity_default ?? 'gemischt')

  function save() {
    d.saveSettings({
      kcal_per_1000_steps: num(steps) ?? 40,
      target_deficit: num(target) ?? 0,
      budget_mode: mode,
      protein_target: num(protein),
      reminder_time: reminder || null,
      polar_net: polarNet,
      activity_default: activity,
    })
    d.showToast('Gespeichert ✓')
    onClose()
  }

  function exportEverything() {
    const byDate = <T extends { date: string }>(a: T[]) => [...a].sort((x, y) => x.date.localeCompare(y.date))
    exportAll([
      { name: 'Essen', rows: [['Datum', 'Mahlzeit', 'Lebensmittel', 'Menge', 'Einheit', 'kcal', 'Eiweiss_g', 'Kohlenhydrate_g', 'Fett_g', 'Ballaststoffe_g'], ...byDate(d.food_entries).map((e) => [e.date, e.meal, e.name, e.amount, e.unit, e.kcal, e.protein ?? null, e.carbs ?? null, e.fat ?? null, e.fiber ?? null])] },
      { name: 'Sport', rows: [['Datum', 'Art', 'Dauer_min', 'Schritte', 'kcal', 'Notiz'], ...byDate(d.activities).map((a) => [a.date, a.type, a.duration_min, a.steps, a.kcal, a.note])] },
      { name: 'Schlaf', rows: [['Datum', 'Schlaf_min', 'Schlafindex'], ...Object.entries(d.settingsData.sleep ?? {}).sort(([a], [b]) => a.localeCompare(b)).map(([dt, x]) => [dt, x.min, x.score ?? null])] },
      { name: 'Schritte', rows: [['Datum', 'Gesamtschritte'], ...byDate(d.days).map((x) => [x.date, x.steps])] },
      { name: 'Körper', rows: [['Datum', 'Gewicht_kg', 'Körperfett_%', 'Bauch_cm', 'Notiz'], ...byDate(d.body_logs).map((l) => [l.date, l.weight, l.body_fat, l.waist, l.note])] },
    ])
  }

  return (
    <Modal title="Einstellungen" onClose={onClose}>
      <div className="stack">
        <div className="row">
          <label className="grow">kcal je 1.000 Alltagsschritte</label>
          <input inputMode="numeric" className="w120" value={steps} onChange={(e) => setSteps(e.target.value)} />
        </div>
        <div className="row">
          <label className="grow">Ziel-Defizit pro Tag (kcal)</label>
          <input inputMode="numeric" className="w120" value={target} onChange={(e) => setTarget(e.target.value)} />
        </div>
        <p className="muted small">
          {fmt(num(target) ?? 0)} kcal Defizit pro Tag ≈ {fmt(((num(target) ?? 0) * 7) / 7000, 2)} kg Fett pro Woche.
        </p>
        <div className="chips">
          <button className={'chip' + (mode === 'tag' ? ' on' : '')} onClick={() => setMode('tag')}>
            Tagesziel
          </button>
          <button className={'chip' + (mode === 'woche' ? ' on' : '')} onClick={() => setMode('woche')}>
            Wochenbudget ({fmt((num(target) ?? 0) * 7)} kcal Mo–So)
          </button>
        </div>
        <p className="muted small">Beim Wochenbudget kannst du einen Restaurantabend an anderen Tagen ausgleichen.</p>
        <div className="row">
          <label className="grow">Eiweiß-Ziel pro Tag (g, optional)</label>
          <input inputMode="numeric" className="w120" value={protein} onChange={(e) => setProtein(e.target.value)} placeholder="z. B. 150" />
        </div>
        <div className="row">
          <label className="grow">Erinnerung ab (Uhrzeit)</label>
          <input type="time" className="w120" value={reminder} onChange={(e) => setReminder(e.target.value)} />
        </div>
        <p className="muted small">Ist bis zu dieser Uhrzeit nichts eingetragen, zeigt die App einen Hinweis. Für eine Erinnerung auf dem Handy, auch wenn die App zu ist:</p>
        <button className="btn" onClick={() => downloadIcs(reminder || '19:00')}>
          ⏰ Tägliche Erinnerung in den Kalender
        </button>
        <p className="small">Grundaktivität (Voreinstellung für jeden Tag, im Tracker pro Tag änderbar):</p>
        <div className="chips">
          {(['sitzen', 'gemischt', 'stehen', 'keine'] as ActivityLevel[]).map((l) => (
            <button
              key={l}
              className={'chip' + (activity === l ? ' on' : '')}
              onClick={() => {
                setActivity(l)
                // sofort übernehmen, ohne extra „Speichern“
                d.saveSettings({ activity_default: l })
                d.showToast(`Grundaktivität: ${ACTIVITY_LEVELS[l].label} ✓`)
              }}
            >
              {ACTIVITY_LEVELS[l].label} {ACTIVITY_LEVELS[l].pct ? `+${ACTIVITY_LEVELS[l].pct} %` : ''}
            </button>
          ))}
        </div>
        <p className="muted small">Aufschlag auf den Grundumsatz für Verdauung und Bewegung ohne Schritte (Stehen, Hantieren). Schritte und Sport zählen extra.</p>
        <label className="check">
          <input
            type="checkbox"
            checked={polarNet}
            onChange={(e) => {
              setPolarNet(e.target.checked)
              d.saveSettings({ polar_net: e.target.checked })
            }}
          /> Bei Polar-Sportkalorien den Grundumsatz-Anteil abziehen (empfohlen, sonst zählt er doppelt)
        </label>
        <button className="btn primary" onClick={save}>
          Speichern
        </button>
        <hr />
        <PausesSection />
        <hr />
        <button className="btn" onClick={exportEverything}>
          ⬇️ Alle Daten als Excel sichern
        </button>
        <TemplatesList />
        <button
          className="btn"
          onClick={async () => {
            const n = await d.loadSeedFoods()
            d.showToast(n ? `${n} Start-Lebensmittel ergänzt` : 'Alle Start-Lebensmittel sind schon da')
          }}
        >
          Start-Lebensmittel wiederherstellen
        </button>
        <hr />
        {supabase && email ? (
          <>
            <p className="muted small center-text">Angemeldet als {email}</p>
            <button className="btn danger" onClick={() => supabase!.auth.signOut()}>
              Abmelden
            </button>
          </>
        ) : (
          <p className="muted small center-text">Lokaler Modus (noch keine Cloud verbunden)</p>
        )}
      </div>
    </Modal>
  )
}

function TemplatesList() {
  const d = useData()
  const t = d.settingsData.templates ?? []
  if (!t.length) return null
  return (
    <div>
      <h3>📋 Meine Vorlagen</h3>
      {t.map((x) => (
        <div key={x.id} className="entry">
          <span className="entry-main">
            <span className="entry-name">{x.name}</span>
            <span className="muted small">{x.items.length} Teile</span>
            <span className="entry-kcal">{fmt(x.items.reduce((s, i) => s + i.kcal, 0))}</span>
          </span>
          <button className="icon-btn del" onClick={() => d.saveSettings({ templates: t.filter((y) => y.id !== x.id) })} aria-label="Vorlage löschen">
            🗑
          </button>
        </div>
      ))}
    </div>
  )
}

/** Kalender-Datei mit täglicher Erinnerung (funktioniert ohne Server, auch wenn die App geschlossen ist) */
function downloadIcs(time: string) {
  const [h, m] = time.split(':')
  const d = new Date()
  const date = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
  const url = window.location.origin + window.location.pathname
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Kalorien-Tracker//DE',
    'BEGIN:VEVENT',
    `UID:kalorien-tracker-erinnerung@${window.location.host}`,
    `DTSTAMP:${date}T000000`,
    `DTSTART:${date}T${h}${m}00`,
    'DURATION:PT5M',
    'RRULE:FREQ=DAILY',
    'SUMMARY:🔥 Kalorien eintragen',
    `DESCRIPTION:${url}`,
    `URL:${url}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:Kalorien eintragen',
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }))
  a.download = 'Kalorien-Erinnerung.ics'
  a.click()
}

function PausesSection() {
  const d = useData()
  const pauses = [...(d.settingsData.pauses ?? [])].sort((a, b) => b.from.localeCompare(a.from))
  const t = today()
  const [from, setFrom] = useState(t)
  const [to, setTo] = useState(addDays(t, 6))
  const [label, setLabel] = useState('Urlaub')

  async function add() {
    if (!from || !to || to < from) return d.showToast('Bitte gültigen Zeitraum wählen')
    await d.saveSettings({ pauses: [...(d.settingsData.pauses ?? []), { id: uid(), from, to, label: label.trim() || 'Pause' }] })
    d.showToast('Pause gespeichert ✓')
  }
  async function remove(id: string) {
    await d.saveSettings({ pauses: (d.settingsData.pauses ?? []).filter((p) => p.id !== id) })
  }

  return (
    <div className="stack">
      <h3>🏖️ Pause / Urlaub</h3>
      <p className="muted small">In einer Pause ist dein Ziel „Gewicht halten“. Wochenbudget und Serie werden nicht unterbrochen, Eintragen ist freiwillig. Trägst du an einem Pausentag einen Überschuss ein, endet die Serie aber.</p>
      <div className="chips">
        {['Urlaub', 'Krank', 'Pause'].map((l) => (
          <button key={l} className={'chip' + (label === l ? ' on' : '')} onClick={() => setLabel(l)}>
            {l}
          </button>
        ))}
      </div>
      <div className="row">
        <label className="grow small">von</label>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
      </div>
      <div className="row">
        <label className="grow small">bis</label>
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
      </div>
      <button className="btn" onClick={add}>
        + Pause eintragen
      </button>
      {pauses.map((p) => (
        <div key={p.id} className="row-between">
          <span>
            {p.label}: {formatShort(p.from)} – {formatShort(p.to)}
            {p.to.slice(0, 4)}
            {p.from <= t && t <= p.to && <b> (aktiv)</b>}
          </span>
          <button className="icon-btn del" onClick={() => remove(p.id)} aria-label="Pause löschen">
            🗑
          </button>
        </div>
      ))}
    </div>
  )
}
