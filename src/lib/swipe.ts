import { useEffect, useRef } from 'react'

/**
 * Wischen nach links/rechts auf der ganzen Seite.
 * Ignoriert Eingabefelder, Dialoge, Diagramme und waagrecht scrollbare Bereiche.
 */
export function useSwipe(onPrev: () => void, onNext: () => void) {
  const cb = useRef({ onPrev, onNext })
  cb.current = { onPrev, onNext }

  useEffect(() => {
    let start: { x: number; y: number; t: number } | null = null
    const skip = (el: EventTarget | null) =>
      el instanceof Element && !!el.closest('input, textarea, select, .modal-bg, .recharts-wrapper, .chips, .tabbar')

    function down(e: TouchEvent) {
      if (e.touches.length !== 1 || skip(e.target)) {
        start = null
        return
      }
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() }
    }
    function up(e: TouchEvent) {
      if (!start) return
      const dx = e.changedTouches[0].clientX - start.x
      const dy = e.changedTouches[0].clientY - start.y
      const fast = Date.now() - start.t < 800
      start = null
      if (!fast || Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 2) return
      if (dx > 0) cb.current.onPrev()
      else cb.current.onNext()
    }
    window.addEventListener('touchstart', down, { passive: true })
    window.addEventListener('touchend', up, { passive: true })
    return () => {
      window.removeEventListener('touchstart', down)
      window.removeEventListener('touchend', up)
    }
  }, [])
}
