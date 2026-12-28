import { useEffect, useState } from 'react'
import { useData } from '../DataContext'
import { supabase } from '../lib/backend'

interface Props {
  label: string
  busyLabel: string
  /** Liest das Bild aus und gibt die Meldung für den Nutzer zurück */
  onPhoto: (file: File) => Promise<string>
}

/** Foto wählen (Kamera oder Galerie), Vorschau zeigen und auslesen lassen */
export default function PhotoReadButtons({ label, busyLabel, onPhoto }: Props) {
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
      d.showToast(await onPhoto(file))
    } catch (e) {
      d.showToast((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const button = (text: string, camera: boolean) => (
    <label className="btn grow center-text">
      {text}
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
      <p className="muted small">{busy ? '⏳ ' + busyLabel : label}</p>
      <div className="row">
        {button('📸 Kamera', true)}
        {button('🖼️ Galerie', false)}
      </div>
      {preview && <img src={preview} alt="Gewähltes Foto" className="photo-preview" />}
    </>
  )
}
