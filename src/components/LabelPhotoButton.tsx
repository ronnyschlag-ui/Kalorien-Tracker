import { readLabel, type LabelValues } from '../lib/ai'
import PhotoReadButtons from './PhotoReadButtons'

/** Nährwerttabelle fotografieren (Kamera oder Galerie) und die Werte übernehmen */
export default function LabelPhotoButton({ onValues }: { onValues: (v: LabelValues) => void }) {
  return (
    <PhotoReadButtons
      label="Nährwerte von der Packung ablesen:"
      busyLabel="Nährwerte werden gelesen …"
      onPhoto={async (file) => {
        onValues(await readLabel(file))
        return 'Werte von der Packung abgelesen. Bitte kurz vergleichen.'
      }}
    />
  )
}
