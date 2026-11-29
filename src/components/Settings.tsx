import { useState } from 'react'
import { useData } from '../DataContext'
import { supabase } from '../lib/backend'
import { exportAll } from '../lib/excel'
import { fmt, num } from '../lib/format'
import Modal from './Modal'

export default function Settings({ email, onClose }: { email: string | null; onClose: () => void }) {
  const d = useData()
  const s = d.settingsData
  const [steps, setSteps] = useState(String(s.kcal_per_1000_steps))
  const [target, setTarget] = useState(String(s.target_deficit))

  function save() {
    d.saveSettings({ kcal_per_1000_steps: num(steps) ?? 40, target_deficit: num(target) ?? 0 })
    d.showToast('Gespeichert ✓')
    onClose()
  }

  function exportEverything() {
    const byDate = <T extends { date: string }>(a: T[]) => [...a].sort((x, y) => x.date.localeCompare(y.date))
    exportAll([
      { name: 'Essen', rows: [['Datum', 'Mahlzeit', 'Lebensmittel', 'Menge', 'Einheit', 'kcal'], ...byDate(d.food_entries).map((e) => [e.date, e.meal, e.name, e.amount, e.unit, e.kcal])] },
      { name: 'Sport', rows: [['Datum', 'Art', 'Dauer_min', 'Schritte', 'kcal', 'Notiz'], ...byDate(d.activities).map((a) => [a.date, a.type, a.duration_min, a.steps, a.kcal, a.note])] },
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
        <button className="btn primary" onClick={save}>
          Speichern
        </button>
        <hr />
        <button className="btn" onClick={exportEverything}>
          ⬇️ Alle Daten als Excel sichern
        </button>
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
