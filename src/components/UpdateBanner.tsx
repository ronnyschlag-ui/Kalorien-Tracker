import { useEffect, useState } from 'react'

const loaded = () => document.querySelector<HTMLScriptElement>('script[type="module"][src*="assets/index"]')?.getAttribute('src')

/** Vom Startbildschirm geöffnet bleibt die App oft tagelang geladen: beim Zurückkehren prüfen, ob eine neue Version veröffentlicht ist */
export default function UpdateBanner() {
  const [stale, setStale] = useState(false)
  useEffect(() => {
    const mine = loaded()
    if (!mine) return
    const check = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        const res = await fetch('./index.html?t=' + Date.now(), { cache: 'no-store' })
        if (!res.ok) return
        const live = /src="([^"]*assets\/index[^"]*\.js)"/.exec(await res.text())?.[1]
        if (live && live !== mine) setStale(true)
      } catch {
        /* offline: beim nächsten Mal */
      }
    }
    void check()
    document.addEventListener('visibilitychange', check)
    const timer = setInterval(check, 5 * 60 * 1000)
    return () => {
      document.removeEventListener('visibilitychange', check)
      clearInterval(timer)
    }
  }, [])
  if (!stale) return null
  return (
    <button className="update-banner" onClick={() => location.reload()}>
      🔄 Neue Version verfügbar. Hier tippen zum Aktualisieren.
    </button>
  )
}
