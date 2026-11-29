import { useRef, useState } from 'react'
import { listen, voiceSupported } from '../lib/voice'
import { useData } from '../DataContext'

/** Mikrofon-Knopf: nimmt Sprache auf und gibt den erkannten Text zurück */
export default function VoiceButton({ onText, label = '🎤 Sprache', className = 'btn' }: { onText: (t: string) => void; label?: string; className?: string }) {
  const d = useData()
  const [active, setActive] = useState(false)
  const stopRef = useRef<() => void>(() => {})

  async function start() {
    if (!voiceSupported()) {
      d.showToast('Spracheingabe geht in diesem Browser nicht. Bitte Chrome (Android/PC) oder Safari (iPhone) nutzen.')
      return
    }
    if (active) {
      stopRef.current()
      return
    }
    setActive(true)
    const { result, stop } = listen()
    stopRef.current = stop
    try {
      onText(await result)
    } catch (e) {
      d.showToast((e as Error).message)
    } finally {
      setActive(false)
    }
  }

  return (
    <button className={className + (active ? ' recording' : '')} onClick={start}>
      {active ? '⏺ Ich höre zu … (tippen = fertig)' : label}
    </button>
  )
}
