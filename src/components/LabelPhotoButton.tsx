import { useState } from 'react'
import { useData } from '../DataContext'
import { readLabel, type LabelValues } from '../lib/ai'
import { supabase } from '../lib/backend'

/** Nährwerttabelle fotografieren und die Werte übernehmen */
export default function LabelPhotoButton({ onValues }: { onValues: (v: LabelValues) => void }) {
  const d = useData()
  const [busy, setBusy] = useState(false)
  if (!supabase) return null

  async function read(file: File) {
    setBusy(true)
    try {
      onValues(await readLabel(file))
      d.showToast('Werte übernommen. Bitte kurz mit der Packung vergleichen.')
    } catch (e) {
      d.showToast((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <label className="btn center-text">
      {busy ? '⏳ Nährwerte werden gelesen …' : '📸 Nährwerttabelle fotografieren'}
      <input
        type="file"
        accept="image/*"
        hidden
        disabled={busy}
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) read(f)
        }}
      />
    </label>
  )
}
