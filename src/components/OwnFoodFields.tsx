import { useRef } from 'react'
import { useData } from '../DataContext'
import { numStr, type OwnFood } from '../lib/ownFood'
import LabelPhotoButton from './LabelPhotoButton'

const MODES: [OwnFood['mode'], string][] = [
  ['g', 'pro 100 g / ml'],
  ['stk', 'pro Stück / Portion'],
  ['frei', 'nur Gesamt-kcal'],
]

export function OwnFoodModes({ mode, onMode }: { mode: OwnFood['mode']; onMode: (m: OwnFood['mode']) => void }) {
  return (
    <div className="chips">
      {MODES.map(([m, label]) => (
        <button key={m} className={'chip' + (mode === m ? ' on' : '')} onClick={() => m !== mode && onMode(m)}>
          {label}
        </button>
      ))}
    </div>
  )
}

/** Eingabefelder für ein eigenes Lebensmittel: Nährwerte pro 100 g / Stück und gegessene Menge */
export default function OwnFoodFields({
  value: o,
  onChange,
  onMode,
  compact,
}: {
  value: OwnFood
  onChange: (o: OwnFood) => void
  onMode?: (mode: OwnFood['mode']) => void
  /** ohne Makros und Foto (für Listen mit mehreren Zeilen) */
  compact?: boolean
}) {
  const d = useData()
  // Das Foto braucht einige Sekunden: danach auf den dann aktuellen Eingaben aufsetzen
  const latest = useRef(o)
  latest.current = o
  const set = (patch: Partial<OwnFood>) => onChange({ ...latest.current, ...patch })
  const per = o.mode === 'g' ? 'pro 100 g / ml' : o.mode === 'stk' ? 'pro Stück' : 'gesamt'
  const defaultAmount = (mode: OwnFood['mode']) => (mode === 'g' ? '100' : '1')
  return (
    <>
      <input value={o.name} onChange={(e) => set({ name: e.target.value })} placeholder="Name" aria-label="Name" />
      <OwnFoodModes mode={o.mode} onMode={onMode ?? ((mode) => set({ mode, amount: defaultAmount(mode) }))} />
      {!compact && o.mode !== 'frei' && (
        <LabelPhotoButton
          onValues={(v) => {
            const cur = latest.current
            set({
              name: cur.name.trim() || v.name,
              mode: v.unit,
              amount: v.unit === cur.mode ? cur.amount : defaultAmount(v.unit),
              kcal: numStr(v.kcal),
              protein: numStr(v.protein),
              carbs: numStr(v.carbs),
              fat: numStr(v.fat),
              fiber: numStr(v.fiber),
            })
          }}
        />
      )}
      <div className="row">
        <label className="grow">Kalorien {per}</label>
        <input inputMode="decimal" className="w120" aria-label="Kalorien" value={o.kcal} onChange={(e) => set({ kcal: e.target.value })} />
      </div>
      {!compact && o.mode !== 'frei' && d.hasMacros && (
        <>
          <p className="muted small">Nährwerte {per} (optional):</p>
          <div className="grid3 inputs">
            <label>
              Eiweiß g
              <input inputMode="decimal" value={o.protein} onChange={(e) => set({ protein: e.target.value })} />
            </label>
            <label>
              Kohlenh. g
              <input inputMode="decimal" value={o.carbs} onChange={(e) => set({ carbs: e.target.value })} />
            </label>
            <label>
              Fett g
              <input inputMode="decimal" value={o.fat} onChange={(e) => set({ fat: e.target.value })} />
            </label>
          </div>
          {d.hasFiber && (
            <div className="row">
              <label className="grow small">Ballaststoffe g</label>
              <input inputMode="decimal" className="w120" aria-label="Ballaststoffe" value={o.fiber} onChange={(e) => set({ fiber: e.target.value })} />
            </div>
          )}
        </>
      )}
      {o.mode !== 'frei' && (
        <>
          <div className="row">
            <label className="grow">{o.mode === 'g' ? 'Gegessen (g / ml)' : 'Gegessen (Anzahl)'}</label>
            <input inputMode="decimal" className="w120" aria-label="Menge" value={o.amount} onChange={(e) => set({ amount: e.target.value })} />
          </div>
          <label className="small">
            <input type="checkbox" checked={o.store} onChange={(e) => set({ store: e.target.checked })} /> In meiner Lebensmittel-Datenbank speichern
          </label>
        </>
      )}
    </>
  )
}
