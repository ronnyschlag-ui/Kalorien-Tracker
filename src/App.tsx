import { useEffect, useMemo, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { cloudBackend, localBackend, supabase } from './lib/backend'
import { DataProvider, useData } from './DataContext'
import Login from './components/Login'
import Tracker from './components/Tracker'
import Body from './components/Body'
import Dashboard from './components/Dashboard'
import FoodDb from './components/FoodDb'
import Settings from './components/Settings'
import { today } from './lib/date'

type Tab = 'tracker' | 'body' | 'dashboard' | 'foods'

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [authReady, setAuthReady] = useState(!supabase)

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setAuthReady(true)
    })
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user.id
  const backend = useMemo(() => (supabase && userId ? cloudBackend(supabase) : localBackend), [userId])

  if (!authReady) return <div className="center muted">Lädt …</div>
  if (supabase && !session) return <Login />

  return (
    <DataProvider key={userId ?? 'local'} backend={backend}>
      <Shell email={session?.user.email ?? null} />
    </DataProvider>
  )
}

function Shell({ email }: { email: string | null }) {
  const [tab, setTab] = useState<Tab>('tracker')
  const [date, setDate] = useState(today())
  const [showSettings, setShowSettings] = useState(false)
  const { loading, toast, backend, hasMacros, hasFiber } = useData()

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">🔥 Kalorien-Tracker</div>
        <button className="icon-btn" onClick={() => setShowSettings(true)} aria-label="Einstellungen">
          ⚙️
        </button>
      </header>
      {backend.kind === 'local' && (
        <div className="banner">Lokaler Modus: Daten werden nur in diesem Browser gespeichert.</div>
      )}
      {!hasMacros && (
        <div className="banner">
          Für Eiweiß/Kohlenhydrate/Fett und den Barcode-Scanner braucht die Datenbank ein kleines Update (supabase/update-2.sql). Bis dahin funktioniert alles andere normal.
        </div>
      )}
      {hasMacros && !hasFiber && (
        <div className="banner">Für Ballaststoffe braucht die Datenbank ein kleines Update (supabase/update-3.sql). Bis dahin funktioniert alles andere normal.</div>
      )}
      <main className="page">
        {loading ? (
          <div className="center muted">Daten werden geladen …</div>
        ) : tab === 'tracker' ? (
          <Tracker date={date} setDate={setDate} />
        ) : tab === 'body' ? (
          <Body />
        ) : tab === 'dashboard' ? (
          <Dashboard
            date={date}
            onOpenDay={(x) => {
              setDate(x)
              setTab('tracker')
            }}
          />
        ) : (
          <FoodDb />
        )}
      </main>
      <nav className="tabbar">
        {(
          [
            ['tracker', '🍽️', 'Tracker'],
            ['body', '⚖️', 'Körper'],
            ['dashboard', '📊', 'Dashboard'],
            ['foods', '📚', 'Lebensmittel'],
          ] as [Tab, string, string][]
        ).map(([id, icon, label]) => (
          <button key={id} className={tab === id ? 'active' : ''} onClick={() => {
              setTab(id)
              window.scrollTo(0, 0)
            }}>
            <span className="tab-icon">{icon}</span>
            <span>{label}</span>
          </button>
        ))}
      </nav>
      {showSettings && <Settings email={email} onClose={() => setShowSettings(false)} />}
      {toast && (
        <div className="toast">
          <span>{toast.msg}</span>
          {toast.action && (
            <button className="toast-action" onClick={toast.action.fn}>
              {toast.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
