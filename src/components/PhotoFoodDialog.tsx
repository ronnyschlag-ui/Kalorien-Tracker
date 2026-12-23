import { useEffect, useMemo, useState } from 'react'
import { useData } from '../DataContext'
import { estimateFood, type AiFoodItem } from '../lib/ai'
import { itemFromFood } from '../lib/calc'
import { estimateFiber } from '../lib/fiber'
import { fmt, num } from '../lib/format'
import { amountFor, matchFood, parseFoodText } from '../lib/voice'
import { MEALS, type TemplateItem } from '../types'
import Modal from './Modal'
import { searchFoods } from '../lib/foodSearch'
import { rollAlternatives, tareFor } from '../lib/scale'
import { parseShare, shareFromText, SHARE_PRESETS } from '../lib/share'
import { DD_GROUPS, DD_ITEMS, ddCountFromCart, ddItem, ddPortions, matchDD, type DDItem } from '../lib/deananddavid'

interface Row {
  key: number
  ai: AiFoodItem
  /** 'ai' = KI-Werte übernehmen, 'dd:<nr>' = Dean & David-Portion, sonst id aus der Datenbank */
  choice: string
  /** passende Dean & David-Zutat (Index in DD_ITEMS) */
  dd: number | null
  candidates: string[]
  amount: string
  on: boolean
  q: string
}

export default function PhotoFoodDialog({ file, date, meal: m0, onClose }: { file: File; date: string; meal: string; onClose: () => void }) {
  const d = useData()
  const [meal, setMeal] = useState(m0)
  const [rows, setRows] = useState<Row[] | null>(null)
  const [hint, setHint] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [ddMode, setDdMode] = useState(false)
  /** Gewogenes Gesamtgewicht (Waage) und Gewicht der Schale */
  const [weight, setWeight] = useState('')
  const [tare, setTare] = useState(() => localStorage.getItem('foto_schale_g') ?? '20')
  /** Anteil, der tatsächlich gegessen wurde (z. B. „2/3“ vom ganzen Rezept) */
  const [shareText, setShareText] = useState('1')
  const share = parseShare(shareText) ?? 1
  const preview = useMemo(() => URL.createObjectURL(file), [file])
  const byId = useMemo(() => new Map(d.foods.map((f) => [f.id, f])), [d.foods])

  useEffect(() => {
    let alive = true
    estimateFood(file)
      .then((r) => {
        if (!alive) return
        setHint(r.hinweis)
        // „davon 2/3 rechnen“ o. Ä. auf dem Zettel: Anteil übernehmen
        const anteil = r.anteil != null && r.anteil > 0 && r.anteil < 1 ? r.anteil : shareFromText(r.hinweis)
        if (anteil) setShareText(SHARE_PRESETS.find((p) => Math.abs(p.value - anteil) < 0.01)?.label ?? String(Math.round(anteil * 100)) + ' %')
        const rs: Row[] = r.items.map((ai, i) => {
          const m = matchFood({ text: ai.name, amount: ai.menge, unit: ai.einheit === 'Stück' ? 'stk' : ai.einheit, unitWord: null, query: parseFoodText(ai.name)[0]?.query ?? ai.name.toLowerCase(), size: null }, d.foods)
          return { key: i, ai, choice: 'ai', dd: matchDD(ai.name), candidates: [...new Set([...rollAlternatives(ai.name, d.foods), ...m.candidates.slice(0, 5).map((c) => c.id)])], amount: String(ai.menge).replace('.', ','), on: true, q: '' }
        })
        // Dean & David nur bei eindeutigem Hinweis automatisch (Warenkorb-Screenshot der D&D-App).
        // Gleiche Zutaten gibt es auch an anderen Salatbars, daher sonst nur per Knopf.
        const text = (r.hinweis + ' ' + r.items.map((x) => x.name).join(' ')).toLowerCase()
        const extras = r.items.filter((x) => /\bextra\b/i.test(x.name)).length
        const auto = rs.some((x) => x.dd != null) && (/dean|david|bowlbar/.test(text) || extras >= 3)
        setDdMode(auto)
        let start = auto ? applyDD(rs, true) : rs
        // Waage auf dem Foto abgelesen: Gewicht übernehmen und verteilen
        if (r.waage_g && r.waage_g > 0) {
          setWeight(String(Math.round(r.waage_g)))
          const t = tareFor(r, num(tare) ?? 0)
          setTare(String(t))
          start = distribute(start, r.waage_g - t)
        }
        setRows(start)
      })
      .catch((e: Error) => alive && setErr(e.message))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file])

  /** Gramm einer Zeile (für die Gewichtsverteilung); null = nicht in Gramm */
  function gramsOf(r: Row): number | null {
    const a = num(r.amount) ?? 0
    if (r.choice.startsWith('dd:')) return a * DD_ITEMS[Number(r.choice.slice(3))].grams
    if (r.choice === 'ai') return r.ai.einheit === 'Stück' ? null : a
    const f = byId.get(r.choice)
    if (!f) return null
    return f.unit === 'g' ? a : f.grams ? a * f.grams : null
  }
  /** Ist die Menge dieser Zeile frei in Gramm verteilbar? (D&D-Portionen und Stück bleiben fest) */
  const scalable = (r: Row) => r.on && !r.choice.startsWith('dd:') && (r.choice === 'ai' ? r.ai.einheit !== 'Stück' : byId.get(r.choice)?.unit === 'g')

  /** Nettogewicht anteilig auf die Zutaten verteilen (Verhältnis der KI-Schätzung bleibt) */
  function distribute(rs: Row[], net: number): Row[] {
    const fixed = rs.filter((r) => r.on && !scalable(r)).reduce((s, r) => s + (gramsOf(r) ?? 0), 0)
    const sc = rs.filter(scalable)
    const sum = sc.reduce((s, r) => s + (gramsOf(r) ?? 0), 0)
    const rest = net - fixed
    if (!(sum > 0) || !(rest > 0)) return rs
    const k = rest / sum
    return rs.map((r) => (scalable(r) ? { ...r, amount: String(Math.max(1, Math.round((num(r.amount) ?? 0) * k))) } : r))
  }

  const netWeight = Math.max(0, (num(weight) ?? 0) - (num(tare) ?? 0))
  const sumGrams = (rows ?? []).filter((r) => r.on).reduce((s, r) => s + (gramsOf(r) ?? 0), 0)

  const update = (key: number, patch: Partial<Row>) => setRows((rs) => rs!.map((r) => (r.key === key ? { ...r, ...patch } : r)))

  /** Eintrag einer Zeile; die Menge wird mit dem gegessenen Anteil multipliziert */
  function itemOf(r: Row): TemplateItem | null {
    const a = (num(r.amount) ?? 0) * share
    if (a <= 0) return null
    if (r.choice.startsWith('dd:')) return ddItem(DD_ITEMS[Number(r.choice.slice(3))], a, d.foods)
    if (r.choice === 'ai') {
      const f = r.ai.menge > 0 ? a / r.ai.menge : 1
      const k = (v: number) => Math.round(v * f * 10) / 10
      const unitLabel = r.ai.einheit === 'Stück' ? `${fmt(a, a % 1 ? 1 : 0)} Stk.` : `${fmt(a)} ${r.ai.einheit}`
      return { food_id: null, name: `${r.ai.name} (${unitLabel}, KI)`, unit: 'frei', amount: 1, kcal: Math.round(r.ai.kcal * f), protein: k(r.ai.eiweiss_g), carbs: k(r.ai.kohlenhydrate_g), fat: k(r.ai.fett_g), fiber: r.ai.ballaststoffe_g != null ? k(r.ai.ballaststoffe_g) : r.ai.einheit !== 'Stück' ? estimateFiber(r.ai.name, a) : null }
    }
    const food = byId.get(r.choice)
    return food ? itemFromFood(food, a) : null
  }

  function choose(r: Row, choice: string) {
    if (choice.startsWith('dd:')) {
      const it = DD_ITEMS[Number(choice.slice(3))]
      const n = ddCountFromCart(it, r.ai.anzahl, r.ai.preis_eur) ?? ddPortions(it, r.ai.menge, r.ai.einheit)
      return update(r.key, { choice, amount: String(n).replace('.', ',') })
    }
    // Aktuelles (z. B. gewogenes) Gewicht beim Wechsel der Auswahl behalten
    const amount = r.ai.einheit === 'Stück' || r.choice.startsWith('dd:') ? r.ai.menge : Math.round(gramsOf(r) || r.ai.menge)
    if (choice === 'ai') return update(r.key, { choice, amount: String(amount).replace('.', ',') })
    const f = byId.get(choice)!
    const amt = amountFor({ text: '', amount, unit: r.ai.einheit === 'Stück' ? 'stk' : r.ai.einheit, unitWord: null, query: '', size: null }, f)
    update(r.key, { choice, amount: String(amt).replace('.', ',') })
  }

  function pickFromSearch(r: Row, id: string) {
    const rest = r.candidates.filter((c) => c !== id)
    setRows((rs) => rs!.map((x) => (x.key === r.key ? { ...x, candidates: [id, ...rest], q: '' } : x)))
    choose({ ...r, candidates: [id, ...rest] }, id)
  }

  /** kcal der KI-Schätzung direkt überschreiben (bezogen auf die aktuelle Menge) */
  function setAiKcal(r: Row, v: string) {
    const k = num(v)
    const a = (num(r.amount) ?? 0) * share
    if (k === null || k < 0 || a <= 0) return
    const f = r.ai.menge / a
    update(r.key, { ai: { ...r.ai, kcal: k * f } })
  }

  /** Zeile für eine Dean & David-Zutat ohne KI-Erkennung */
  const ddRow = (i: number, key: number): Row => {
    const it: DDItem = DD_ITEMS[i]
    return {
      key,
      ai: { name: it.name, menge: it.grams, einheit: 'g', kcal: it.kcal, eiweiss_g: it.protein, kohlenhydrate_g: it.carbs, fett_g: it.fat, ballaststoffe_g: it.fiber, sicherheit: 'hoch' },
      choice: `dd:${i}`,
      dd: i,
      candidates: [],
      amount: '1',
      on: true,
      q: '',
    }
  }

  /** Dean & David-Modus: erkannte Zutaten auf die offiziellen Portionswerte umstellen */
  function toggleDD() {
    const on = !ddMode
    setDdMode(on)
    setRows((rs) => applyDD(rs!, on))
  }

  function applyDD(rs: Row[], on: boolean): Row[] {
    let next = rs.map((r) => {
      if (r.dd == null) return r
      if (on) {
        const it = DD_ITEMS[r.dd]
        const n = ddCountFromCart(it, r.ai.anzahl, r.ai.preis_eur) ?? ddPortions(it, r.ai.menge, r.ai.einheit)
        return { ...r, choice: `dd:${r.dd}`, amount: String(n).replace('.', ',') }
      }
      return r.choice.startsWith('dd:') ? { ...r, choice: 'ai', amount: String(r.ai.menge).replace('.', ',') } : r
    })
    // Blattsalatmix ist in jeder Bowl enthalten
    const salad = DD_ITEMS.findIndex((x) => x.name === 'Blattsalatmix')
    if (on && !next.some((r) => r.dd === salad)) next = [ddRow(salad, Math.max(0, ...next.map((r) => r.key)) + 1), ...next]
    return next
  }

  /** Dean & David-Zutat antippen: Zeile hinzufügen bzw. wieder einschalten */
  function addDD(i: number) {
    setRows((rs) => {
      const ex = rs!.find((r) => r.choice === `dd:${i}`)
      if (ex) return rs!.map((r) => (r === ex ? { ...r, on: true, amount: r.on ? String((num(r.amount) ?? 0) + 1).replace('.', ',') : r.amount } : r))
      return [...rs!, ddRow(i, Math.max(0, ...rs!.map((r) => r.key)) + 1)]
    })
  }

  const items = (rows ?? []).filter((r) => r.on).map(itemOf).filter((x): x is TemplateItem => !!x)
  const total = items.reduce((s, i) => s + i.kcal, 0)

  async function addAll() {
    await d.addItems(date, meal, items)
    d.showToast(`${items.length} Einträge in ${meal} ✓`)
    onClose()
  }

  return (
    <Modal title="📸 Foto-Schätzung" onClose={onClose}>
      <div className="stack">
        <img src={preview} alt="" className="photo-preview" />
        {!rows && !err && <p className="center muted">KI schätzt … (ca. 5–15 Sekunden)</p>}
        {err && <p className="warn">{err}</p>}
        {rows && rows.length === 0 && !ddMode && <p>Keine Lebensmittel erkannt. {hint}</p>}
        {rows && (
          <button className={'btn' + (ddMode ? '' : ' primary')} onClick={toggleDD}>
            {ddMode ? '✓ Dean & David-Werte aktiv (tippen zum Ausschalten)' : '🥗 Das ist von Dean & David: offizielle Werte nehmen'}
          </button>
        )}
        {ddMode && <p className="muted small">Werte pro Portion aus der offiziellen Dean &amp; David-Nährwertübersicht (08/2026). „Gurken extra“ mit Anzahl 1 im Warenkorb = 1 Portion. Fehlt eine Zutat, unten antippen.</p>}
        {rows?.map((r) => {
          const it = itemOf(r)
          const f = r.choice !== 'ai' ? byId.get(r.choice) : null
          return (
            <div key={r.key} className={'voice-row' + (r.on ? '' : ' off')}>
              <div className="row-between">
                <label className="small">
                  <input type="checkbox" checked={r.on} onChange={(e) => update(r.key, { on: e.target.checked })} /> <b>{r.ai.name}</b>{' '}
                  {r.choice.startsWith('dd:') ? (
                    <span className="conf hoch">offiziell D&amp;D</span>
                  ) : r.choice === 'ai' ? (
                    <span className={'conf ' + r.ai.sicherheit}>{r.ai.sicherheit === 'hoch' ? 'sicher' : r.ai.sicherheit === 'mittel' ? 'ungefähr' : 'unsicher'}</span>
                  ) : (
                    <span className="conf hoch">Datenbank</span>
                  )}
                </label>
                <b className="nowrap">{it ? fmt(it.kcal) + ' kcal' : ''}</b>
              </div>
              <select value={r.choice} onChange={(e) => choose(r, e.target.value)}>
                {r.dd != null && (
                  <option value={`dd:${r.dd}`}>
                    Dean &amp; David: {DD_ITEMS[r.dd].name} (1 Portion ≈ {DD_ITEMS[r.dd].grams} g, {DD_ITEMS[r.dd].kcal} kcal)
                  </option>
                )}
                <option value="ai">
                  KI-Schätzung ({fmt(r.ai.kcal)} kcal für {fmt(r.ai.menge)} {r.ai.einheit})
                </option>
                {r.candidates.map((id) => (
                  <option key={id} value={id}>
                    Aus Datenbank: {byId.get(id)?.name}
                  </option>
                ))}
              </select>
              <input
                placeholder="🔍 Andere Auswahl aus deiner Datenbank suchen …"
                value={r.q}
                onChange={(e) => update(r.key, { q: e.target.value })}
              />
              {r.q.trim() && (
                <div className="results">
                  {searchFoods(d.foods, r.q, 8).map((sf) => (
                    <button key={sf.id} className="result" onClick={() => pickFromSearch(r, sf.id)}>
                      <span>{sf.name}</span> <span className="muted small nowrap">{fmt(sf.kcal)} kcal / {sf.unit === "g" ? "100 g" : "Stk."}</span>
                    </button>
                  ))}
                  {searchFoods(d.foods, r.q, 1).length === 0 && <p className="muted small">Nichts gefunden.</p>}
                </div>
              )}
              <div className="row">
                <label className="grow small">Menge ({r.choice.startsWith('dd:') ? `Portionen à ${DD_ITEMS[Number(r.choice.slice(3))].grams} g` : f ? (f.unit === 'g' ? 'Gramm' : 'Stück') : r.ai.einheit === 'Stück' ? 'Stück' : r.ai.einheit})</label>
                <input inputMode="decimal" className="w120" value={r.amount} onChange={(e) => update(r.key, { amount: e.target.value })} />
              </div>
              {r.choice === 'ai' && it && (
                <div className="row">
                  <label className="grow small">kcal gesamt (änderbar)</label>
                  <input key={r.amount} inputMode="decimal" className="w120" defaultValue={String(it.kcal)} onBlur={(e) => setAiKcal(r, e.target.value)} />
                </div>
              )}
            </div>
          )
        })}
        {rows && rows.length > 0 && (
          <div className="voice-row">
            <b className="small">⚖️ Gewogen? Gewicht eintragen, die App verteilt es auf die Zutaten</b>
            <div className="row">
              <label className="grow small">Waage zeigt (g)</label>
              <input inputMode="decimal" className="w120" placeholder="z. B. 760" value={weight} onChange={(e) => setWeight(e.target.value)} />
            </div>
            <div className="row">
              <label className="grow small">davon Schale/Teller (g)</label>
              <input
                inputMode="decimal"
                className="w120"
                value={tare}
                onChange={(e) => {
                  setTare(e.target.value)
                  localStorage.setItem('foto_schale_g', e.target.value)
                }}
              />
            </div>
            {netWeight > 0 && Math.abs(netWeight - sumGrams) >= 1 && (
              <button className="btn primary" onClick={() => setRows((rs) => distribute(rs!, netWeight))}>
                {fmt(netWeight)} g Essen auf die Zutaten verteilen (bisher {fmt(Math.round(sumGrams))} g)
              </button>
            )}
            <p className="muted small">Liegt das Essen direkt auf der Waage oder hast du die Schale mit TARE auf 0 gestellt, gehört bei Schale eine 0 hin. Pappschale Salatbar ca. 20 g.</p>
          </div>
        )}
        {rows && rows.length > 0 && (
          <div className="voice-row">
            <b className="small">🍽️ Davon gegessen (z. B. 2/3 vom ganzen Rezept)</b>
            <div className="chips">
              {SHARE_PRESETS.map((p) => (
                <button key={p.label} className={'chip' + (Math.abs(share - p.value) < 0.001 ? ' on' : '')} onClick={() => setShareText(p.label)}>
                  {p.label === '1' ? 'alles' : p.label}
                </button>
              ))}
            </div>
            <div className="row">
              <label className="grow small">Anteil (Bruch, % oder Zahl)</label>
              <input inputMode="text" className="w120" value={shareText} onChange={(e) => setShareText(e.target.value)} />
            </div>
            {parseShare(shareText) == null && <p className="warn small">Bitte z. B. 2/3, 50 % oder 0,5 eintragen.</p>}
            {share !== 1 && (
              <p className="muted small">
                Die Mengen oben sind das ganze Rezept. Eingetragen wird nur dein Anteil ({fmt(Math.round(share * 100))} %): {fmt(total)} kcal statt {fmt(Math.round(total / share))} kcal.
              </p>
            )}
          </div>
        )}
        {ddMode && rows && (
          <div className="stack">
            <b className="small">Zutat ergänzen (+1 Portion pro Tipp)</b>
            {DD_GROUPS.map((g) => (
              <div key={g}>
                <span className="muted small">{g}</span>
                <div className="chips">
                  {DD_ITEMS.map((it, i) =>
                    it.group === g ? (
                      <button key={i} className={'chip' + (rows.some((r) => r.on && r.choice === `dd:${i}`) ? ' on' : '')} onClick={() => addDD(i)}>
                        {it.name.replace(/^Dressing /, '')} · {it.kcal}
                      </button>
                    ) : null,
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
        {hint && rows && rows.length > 0 && <p className="muted small">💡 {hint}</p>}
        {rows && rows.length > 0 && (
          <>
            <div className="chips">
              {MEALS.map((m) => (
                <button key={m} className={'chip' + (meal === m ? ' on' : '')} onClick={() => setMeal(m)}>
                  {m}
                </button>
              ))}
            </div>
            <button className="btn primary" onClick={addAll} disabled={!items.length}>
              {items.length} Einträge hinzufügen ({fmt(total)} kcal)
            </button>
            <p className="muted small">
              {ddMode
                ? 'Mit „offiziell D&D“ markierte Zeilen nutzen die Werte aus der Dean & David-Nährwertübersicht (1 = eine Portion). Nur Zeilen ohne diese Markierung sind KI-Schätzungen.'
                : 'Die Mengen sind Schätzungen. Bitte kurz prüfen und bei Bedarf anpassen.'}
            </p>
          </>
        )}
      </div>
    </Modal>
  )
}
