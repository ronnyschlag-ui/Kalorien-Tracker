import { useState } from 'react'
import { supabase } from '../lib/backend'

export default function Login() {
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!supabase) return
    setBusy(true)
    setMsg(null)
    if (mode === 'login') {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) setMsg(error.message === 'Invalid login credentials' ? 'E-Mail oder Passwort falsch.' : error.message)
    } else {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: window.location.origin + window.location.pathname },
      })
      if (error) setMsg(error.message)
      else if (!data.session) setMsg('Fast geschafft: Bitte bestätige den Link in der E-Mail, die du gerade bekommen hast. Danach hier anmelden.')
    }
    setBusy(false)
  }

  async function reset() {
    if (!supabase || !email) {
      setMsg('Bitte zuerst deine E-Mail-Adresse eintragen.')
      return
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin + window.location.pathname,
    })
    setMsg(error ? error.message : 'Wir haben dir eine E-Mail zum Zurücksetzen geschickt.')
  }

  return (
    <div className="login">
      <div className="card">
        <h1>🔥 Kalorien-Tracker</h1>
        <p className="muted center-text">{mode === 'login' ? 'Anmelden' : 'Neues Konto anlegen'}</p>
        <form onSubmit={submit} className="stack">
          <input type="email" placeholder="E-Mail" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
          <input
            type="password"
            placeholder="Passwort (mind. 6 Zeichen)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={6}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          />
          <button className="btn primary" disabled={busy}>
            {busy ? '…' : mode === 'login' ? 'Anmelden' : 'Registrieren'}
          </button>
        </form>
        {msg && <p className="msg">{msg}</p>}
        <div className="row-between small">
          <button className="link" onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}>
            {mode === 'login' ? 'Noch kein Konto? Registrieren' : 'Schon ein Konto? Anmelden'}
          </button>
          {mode === 'login' && (
            <button className="link" onClick={reset}>
              Passwort vergessen
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
