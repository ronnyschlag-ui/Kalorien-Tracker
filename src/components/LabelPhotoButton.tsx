import { useEffect, useState } from 'react'
import { useData } from '../DataContext'
import { readLabel, type LabelValues } from '../lib/ai'
import { supabase } from '../lib/backend'

/** Nährwerttabelle fotografieren (Kamera oder Galerie) und die Werte übernehmen */
export default function LabelPhotoButton({ onValues }: { onValues: (v: LabelValues) => void }) {
  const d = useData()
  const [busy, setBusy] = useState(false)
  /** Vorschau, damit ein versehentlich gewähltes Bild sofort auffällt */
  const [preview, setPreview] = useState<string | null>(null)
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview])
  if (!supabase) return null

  async function read(file: File) {
    setPreview(URL.createObjectURL(file))
    setBusy(true)
    try {
      onValues(await readLabel(file))
      d.showToast('Werte von der Packung abgelesen. Bitte kurz vergleichen.')
    } catch (e) {
      d.showToast((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const button = (label: string, camera: boolean) => (
    <label className="btn grow center-text">
      {label}
      <input
        type="file"
        accept="image/*"
        capture={camera ? 'environment' : undefined}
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

  return (
    <>
      <p className="muted small">{busy ? '⏳ Nährwerte werden gelesen …' : 'Nährwerte von der Packung ablesen:'}</p>
      <div className="row">
        {button('📸 Kamera', true)}
        {button('🖼️ Galerie', false)}
      </div>
      {preview && <img src={preview} alt="Gewähltes Foto" className="photo-preview" />}
    </>
  )
}
