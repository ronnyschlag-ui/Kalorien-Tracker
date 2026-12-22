import type { Food } from '../types'
import { SPORT_TYPES } from '../types'

// ---------- Spracherkennung des Browsers (kostenlos, Web Speech API) ----------

type Rec = {
  lang: string
  interimResults: boolean
  maxAlternatives: number
  continuous: boolean
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
}

function recCtor(): (new () => Rec) | null {
  const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export const voiceSupported = () => recCtor() !== null

/** Startet die Aufnahme; liefert den erkannten Text. stop() beendet vorzeitig. */
export function listen(): { result: Promise<string>; stop: () => void } {
  const C = recCtor()
  if (!C) return { result: Promise.reject(new Error('Spracheingabe wird von diesem Browser nicht unterstützt.')), stop: () => {} }
  const r = new C()
  r.lang = 'de-DE'
  r.interimResults = false
  r.maxAlternatives = 1
  r.continuous = false
  const result = new Promise<string>((resolve, reject) => {
    let text = ''
    r.onresult = (e) => {
      text = Array.from(e.results)
        .map((x) => x[0].transcript)
        .join(' ')
    }
    r.onerror = (e) =>
      reject(new Error(e.error === 'not-allowed' ? 'Bitte den Mikrofon-Zugriff erlauben.' : e.error === 'no-speech' ? 'Nichts gehört. Bitte nochmal versuchen.' : 'Fehler: ' + e.error))
    r.onend = () => (text ? resolve(text) : reject(new Error('Nichts erkannt. Bitte nochmal versuchen.')))
  })
  r.start()
  return { result, stop: () => r.stop() }
}

// ---------- Text auswerten ----------

export function norm(s: string): string {
  return s
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
}

const NUM_WORDS: Record<string, number> = {
  ein: 1, eine: 1, einen: 1, einem: 1, einer: 1, eins: 1, zwei: 2, drei: 3, vier: 4, funf: 5, sechs: 6, sieben: 7,
  acht: 8, neun: 9, zehn: 10, elf: 11, zwolf: 12, zwanzig: 20, dreissig: 30, vierzig: 40, funfzig: 50, hundert: 100,
  halb: 0.5, halbe: 0.5, halben: 0.5, halbes: 0.5, halber: 0.5, anderthalb: 1.5, eineinhalb: 1.5, paar: 2, viertel: 0.25,
}

type UnitKind = 'g' | 'ml' | 'stk' | 'portion'
const UNIT_WORDS: [RegExp, UnitKind, number][] = [
  [/^(g|gr|gramm)$/, 'g', 1],
  [/^(kg|kilo|kilogramm)$/, 'g', 1000],
  [/^(ml|milliliter)$/, 'ml', 1],
  [/^(l|liter)$/, 'ml', 1000],
  [/^(stuck|stueck|stk|stucke)$/, 'stk', 1],
  [/^(scheibe|scheiben|portion|portionen|becher|glas|glaser|tasse|tassen|teller|schale|schalen|schussel|flasche|flaschen|dose|dosen|riegel|tute|packung|kugel|kugeln|handvoll|loffel|essloffel|el|teeloffel|tl|messloffel)$/, 'portion', 1],
]
const FILLER = new Set(['ich', 'habe', 'hab', 'hatte', 'gegessen', 'getrunken', 'dazu', 'noch', 'mit', 'und', 'von', 'vom', 'der', 'die', 'das', 'den', 'dem', 'des', 'etwa', 'ca', 'circa', 'so', 'mal', 'heute', 'zum', 'zur', 'als', 'auch', 'mittleren', 'mittlere', 'mittlerer', 'mittel', 'grossen', 'grosse', 'grosser', 'kleinen', 'kleine', 'kleiner', 'gross', 'klein', 'fruhstuck', 'mittag', 'abend', 'abendessen', 'mittagessen', 'snack'])

/** Wörter, die zu einer "pro Stück/Portion"-Angabe passen */
const PORTION_HINT: Record<string, RegExp> = {
  scheibe: /scheibe/, becher: /becher/, glas: /glas/, tasse: /tasse/, teller: /teller/, schale: /schale|schussel/, kugel: /kugel/,
  riegel: /riegel/, essloffel: /essloffel/, el: /essloffel/, teeloffel: /teeloffel/, tl: /teeloffel/, handvoll: /handvoll/, portion: /portion/, tute: /tute/,
}

export interface ParsedFood {
  text: string
  amount: number | null
  unit: UnitKind | null
  unitWord: string | null
  query: string
  size: 'klein' | 'mittel' | 'gross' | null
}

function parseNumber(w: string): number | null {
  const t = w.replace(',', '.')
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t)
  if (w in NUM_WORDS) return NUM_WORDS[w]
  return null
}

/** Zerlegt "200 Gramm Hähnchenbrust und ein Apfel" in Einzelteile */
export function parseFoodText(text: string): ParsedFood[] {
  const parts = norm(text)
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/(\d)\s*(g|kg|ml|l)\b/g, '$1 $2')
    .split(/\s*(?:,|;|\bund\b|\bplus\b|\bsowie\b|\bdazu\b)\s*/)
    .map((p) => p.trim())
    .filter(Boolean)
  const out: ParsedFood[] = []
  for (const p of parts) {
    const words = p.split(/\s+/)
    let amount: number | null = null
    let unit: UnitKind | null = null
    let unitWord: string | null = null
    let factor = 1
    let size: ParsedFood['size'] = null
    const rest: string[] = []
    for (const w of words) {
      if (/^(klein|kleine|kleiner|kleinen|kleines)$/.test(w)) size = 'klein'
      if (/^(mittel|mittlere|mittlerer|mittleren|mittleres)$/.test(w)) size = 'mittel'
      if (/^(gross|grosse|grosser|grossen|grosses)$/.test(w)) size = 'gross'
      const n = parseNumber(w)
      if (n !== null && amount === null) {
        amount = n
        continue
      }
      if (n !== null && amount !== null && (w === 'halb' || w === 'halbe')) {
        amount += 0.5
        continue
      }
      const u = UNIT_WORDS.find(([re]) => re.test(w))
      if (u && unit === null) {
        unit = u[1]
        factor = u[2]
        unitWord = w
        continue
      }
      if (FILLER.has(w)) continue
      rest.push(w)
    }
    if (amount !== null) amount *= factor
    const query = rest.join(' ')
    if (query) out.push({ text: p, amount, unit, unitWord, query, size })
  }
  return out
}

/** Ähnlichkeit zwischen Suchtext und Lebensmittel (höher = besser) */
function score(q: string, f: Food): number {
  const name = norm(f.name)
  const qw = norm(q).split(/[^a-z0-9äöü]+/).filter((w) => w.length > 1)
  if (!qw.length) return 0
  let s = 0
  for (const w of qw) {
    // einfache Mehrzahl-/Endungsformen: "eier"→"ei", "bananen"→"banane", "apfel" (aus "äpfel")
    const forms = [w, w.replace(/(er|en|n|e|s)$/, ''), w.replace(/n$/, '')].filter((x) => x.length > 1)
    let best = 0
    for (const f of forms) {
      if (new RegExp(`\\b${f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(name)) best = Math.max(best, f === w ? 3 : 2.8)
      else if (name.includes(f)) best = Math.max(best, f === w ? 2 : 1.5)
    }
    s += best
  }
  if (s === 0) return 0
  s += 1 / (1 + name.length / 30) // kürzere Namen leicht bevorzugen
  if (name.startsWith(qw[0])) s += 1
  return s
}

export interface FoodMatch {
  parsed: ParsedFood
  candidates: Food[]
  food: Food | null
  amount: number
}

/** Ordnet ein erkanntes Teil der Datenbank zu und rechnet die Menge passend um */
export function matchFood(p: ParsedFood, foods: Food[]): FoodMatch {
  const ranked = foods
    .map((f) => {
      let s = score(p.query, f)
      if (s > 0) {
        // Einheit passend? Gramm-Angabe → 100-g-Eintrag bevorzugen, Stück → Stück-Eintrag
        if ((p.unit === 'g' || p.unit === 'ml') && f.unit === 'g') s += 1.5
        if ((p.unit === 'stk' || p.unit === 'portion' || (p.unit === null && p.amount !== null)) && f.unit === 'stk') s += 1.5
        if (p.unit === null && p.amount === null && f.unit === 'stk') s += 0.5
        if (p.unitWord && PORTION_HINT[p.unitWord]?.test(norm(f.name))) s += 2
        const n = norm(f.name)
        if (p.size === 'klein' && /klein|small/.test(n)) s += 1
        if (p.size === 'mittel' && /mittel|medium/.test(n)) s += 1
        if (p.size === 'gross' && /gross|large/.test(n)) s += 1
        // Gerichte mit Zahl im Namen ("Rührei aus 2 Eiern") nicht für einfache Wörter bevorzugen
        if (/\d/.test(n) && !/\d/.test(p.query)) s -= 0.3
      }
      return { f, s }
    })
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
  const candidates = ranked.slice(0, 8).map((x) => x.f)
  const food = candidates[0] ?? null
  return { parsed: p, candidates, food, amount: food ? amountFor(p, food) : p.amount ?? 1 }
}

/** Menge in der Einheit des Lebensmittels (Gramm bzw. Stück) */
export function amountFor(p: ParsedFood, f: Food): number {
  const a = p.amount ?? (f.unit === 'g' ? 100 : 1)
  if (f.unit === 'g') {
    if (p.unit === 'g' || p.unit === 'ml') return a
    // "2 Äpfel" bei 100-g-Eintrag: Stückgewicht unbekannt → 100 g pro Stück als Schätzung
    return p.amount === null ? 100 : a * 100
  }
  // Stück-Eintrag
  if ((p.unit === 'g' || p.unit === 'ml') && f.grams) return Math.round((a / f.grams) * 100) / 100
  return a
}

// ---------- Sport ----------

export interface ParsedSport {
  type: string | null
  duration_min: number | null
  kcal: number | null
  steps: number | null
}

export function parseSportText(text: string): ParsedSport {
  const t = norm(text).replace(/(\d)\.(\d{3})/g, '$1$2')
  const words = t.split(/\s+/)
  const numBefore = (re: RegExp): number | null => {
    for (let i = 1; i < words.length; i++) {
      if (re.test(words[i])) {
        const n = parseNumber(words[i - 1])
        if (n !== null) return n
      }
    }
    return null
  }
  const minutes = numBefore(/^(minuten|minute|min)$/)
  const hours = numBefore(/^(stunden|stunde|std|h)$/)
  let duration = minutes
  if (hours !== null) duration = hours * 60 + (minutes ?? 0)
  const kcal = numBefore(/^(kalorien|kcal|kilokalorien|kalorie)$/)
  const tausend = /(\d+(?:[.,]\d+)?)\s*tausend/.exec(t)
  let steps = numBefore(/^(schritte|schritten|schritt)$/)
  if (tausend && /schritt/.test(t)) steps = Math.round(Number(tausend[1].replace(',', '.')) * 1000)
  const type = sportTypeFor(t)
  return { type, duration_min: duration, kcal, steps }
}

// Reihenfolge wichtig: der letzte Treffer gewinnt (speziell vor allgemein)
const SPORT_SYNONYMS: [RegExp, string][] = [
  [/lauf|jogg|run/, 'Joggen'],
  [/laufband|treadmill/, 'Joggen Laufband'],
  [/incline|steigung|schrag|bergauf/, 'Incline Lauf Laufband'],
  [/walk|spazier/, 'Walking'],
  [/nordic|stockgehen|stock ?walk/, 'Nordic Walking'],
  [/wander/, 'Wandern'],
  [/\brad\b|radfahr|fahrrad|bike|cycl|radeln/, 'Radfahren'],
  [/ergometer|spinning|heimtrainer|indoor ?(rad|cycl|bike)|rad.*ergo/, 'Radfahren (Ergometer)'],
  [/cross ?trainer|crosstrainer|ellipt/, 'Cross-Trainer'],
  [/kraft|gewicht|hantel|gym|fitness|studio|strength/, 'Krafttraining'],
  [/ruder|rowing|rower/, 'Rudergerät'],
  [/schwimm|swim/, 'Schwimmen'],
  [/yoga/, 'Yoga'],
  [/angel|fischen|spinnfisch|raubfisch/, 'Angeln (Boot, stehend)'],
  [/\bems\b|eagle ?fit|reizstrom|elektro ?muskel/, 'EMS-Training'],
  [/treppe|stair|\bstepper\b/, 'Endlostreppe'],
]

/** ordnet einen Text (Sprache, Polar-Screenshot, alte Einträge) einer deiner Sportarten zu */
export function sportTypeFor(text: string | null | undefined): string | null {
  if (!text) return null
  const t = norm(text)
  let type: string | null = null
  for (const [re, name] of SPORT_SYNONYMS) if (re.test(t)) type = name
  if (!type) type = SPORT_TYPES.find((s) => t.includes(norm(s))) ?? null
  return type
}
