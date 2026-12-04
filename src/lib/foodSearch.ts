import type { Food } from '../types'
import { norm } from './voice'

/** Gleichbedeutende Wörter (regional, Umgangssprache, häufige Schreibweisen) – alles in norm()-Schreibweise */
const GROUPS: string[][] = [
  ['apfelsine', 'orange'],
  ['pomelo', 'pampelmuse', 'pamelo'],
  ['grapefruit', 'pampelmuse'],
  ['mandarine', 'clementine', 'klementine'],
  ['karotte', 'mohre', 'mohrrube', 'rubli'],
  ['kartoffel', 'erdapfel', 'grumbeere'],
  ['lauch', 'porree'],
  ['brotchen', 'semmel', 'schrippe', 'weckle', 'wecken', 'rundstuck', 'weck'],
  ['quark', 'topfen'],
  ['sahne', 'rahm', 'obers'],
  ['cremefine', 'kochsahne', 'kochcreme'],
  ['tomate', 'paradeiser'],
  ['aprikose', 'marille'],
  ['pfannkuchen', 'eierkuchen', 'palatschinke', 'crepe'],
  ['berliner', 'krapfen', 'kreppel'],
  ['frikadelle', 'bulette', 'fleischpflanzerl', 'fleischkuchle', 'boulette'],
  ['hackfleisch', 'hack', 'faschiertes', 'gehacktes'],
  ['blumenkohl', 'karfiol'],
  ['bete', 'beete'],
  ['heidelbeere', 'blaubeere'],
  ['johannisbeere', 'ribisel'],
  ['nudel', 'pasta', 'teigware'],
  ['protein', 'eiweiss'],
  ['champignon', 'pilz', 'champions'],
  ['kartoffelpuffer', 'reibekuchen', 'reiberdatschi', 'reibeplatzchen'],
  ['hahnchen', 'huhn', 'hendl', 'chicken', 'geflugel', 'poulet'],
  ['pute', 'truthahn', 'turkey'],
  ['joghurt', 'jogurt', 'yoghurt', 'yogurt'],
  ['erdnussbutter', 'erdnusscreme', 'peanutbutter'],
  ['nutella', 'nougatcreme', 'schokocreme'],
  ['pommes', 'fritten', 'fries'],
  ['wurstchen', 'wurst'],
  ['wiener', 'frankfurter'],
  ['leberkase', 'fleischkase'],
  ['zucchini', 'zucchetti'],
  ['aubergine', 'melanzani'],
  ['schlagsahne', 'schlagobers'],
  ['marmelade', 'konfiture', 'fruchtaufstrich', 'gelee'],
  ['cola', 'coke'],
  ['limo', 'limonade'],
  ['osaft', 'orangensaft'],
  ['hirtenkase', 'feta', 'schafskase'],
  ['zitrone', 'limone'],
  ['vollkorn', 'integral'],
  ['spaghetti', 'spagetti'],
  ['broccoli', 'brokkoli'],
  ['ketchup', 'ketschup'],
  ['mayo', 'mayonnaise', 'majo'],
  ['doner', 'kebab'],
  ['salami', 'salamie'],
]

// „ae/oe/ue“ wie „ä/ö/ü“ behandeln (Haehnchen = Hähnchen), auf beiden Seiten gleich
const clean = (s: string) =>
  norm(s)
    .replace(/ae/g, 'a')
    .replace(/oe/g, 'o')
    .replace(/ue/g, 'u')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

const SYN = new Map<string, string[]>()
for (const group of GROUPS) {
  const g = group.map(clean)
  for (const w of g) SYN.set(w, [...new Set([...(SYN.get(w) ?? []), ...g])])
}

interface Alt {
  w: string
  /** true = Synonym (zählt etwas weniger als das eingegebene Wort selbst) */
  syn: boolean
  /** kurze abgeleitete Formen (z. B. „ei“ aus „eier“) nur als ganzes Wort suchen */
  whole: boolean
}

/** Wort, seine Synonyme und einfache Plural-/Endungs-Varianten (Eier → Ei, Nudeln → Nudel) */
function variants(w: string): Alt[] {
  const out = new Map<string, Alt>()
  const add = (v: string, syn: boolean, derived: boolean) => {
    if (!out.has(v)) out.set(v, { w: v, syn, whole: derived && v.length <= 3 })
  }
  add(w, false, false)
  for (const s of SYN.get(w) ?? []) add(s, s !== w, false)
  for (const a of [...out.values()]) {
    for (const suf of ['en', 'er', 'n', 'e', 's']) {
      if (a.w.length - suf.length >= 2 && a.w.endsWith(suf)) {
        const st = a.w.slice(0, -suf.length)
        add(st, a.syn, true)
        for (const s of SYN.get(st) ?? []) add(s, s !== st || a.syn, false)
      }
    }
  }
  return [...out.values()]
}

const hayCache = new WeakMap<Food, { hay: string; name: string; tokens: string[] }>()
function hay(f: Food) {
  let h = hayCache.get(f)
  if (!h) {
    const name = clean(f.name)
    const full = name + ' ' + clean(f.category)
    h = { hay: ' ' + full + ' ', name, tokens: full.split(' ') }
    hayCache.set(f, h)
  }
  return h
}

function lev(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    let best = i
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      best = Math.min(best, cur[j])
    }
    if (best > max) return max + 1
    prev = cur
  }
  return prev[b.length]
}

/** Tippfehler-tolerant: ein Token im Namen ist (fast) gleich oder beginnt (fast) mit dem Suchwort */
function fuzzyHit(w: string, tokens: string[]): boolean {
  if (w.length < 4) return false
  const max = w.length >= 7 ? 2 : 1
  return tokens.some((t) => t.length >= 3 && (lev(w, t, max) <= max || (t.length > w.length && lev(w, t.slice(0, w.length), max) <= max)))
}

/** Durchsucht die Lebensmittel: Synonyme (Apfelsine = Orange), Plural und kleine Tippfehler werden berücksichtigt */
export function searchFoods(foods: Food[], q: string, limit = 12): Food[] {
  const words = clean(q).split(' ').filter(Boolean)
  if (!words.length) return []
  const alts = words.map(variants)
  const rank = (exact: boolean) =>
    foods
      .map((f) => {
        const h = hay(f)
        let score = 0
        for (let i = 0; i < words.length; i++) {
          let best = -1
          for (const a of alts[i]) {
            if (a.whole ? !h.hay.includes(' ' + a.w + ' ') : !h.hay.includes(a.w)) continue
            // Treffer am Wortanfang zählt mehr als mitten im Wort, das eingegebene Wort mehr als ein Synonym
            const v = (h.hay.includes(' ' + a.w) ? 1 : 0) + (a.syn ? 0 : 1)
            if (v > best) best = v
          }
          if (best >= 0) score += best
          else if (exact || !fuzzyHit(words[i], h.tokens)) return null
        }
        const starts = alts[0].some((a) => h.name.startsWith(a.w)) ? 2 : 0
        return { f, s: score + starts }
      })
      .filter((x): x is { f: Food; s: number } => x !== null)
  let hits = rank(true)
  if (!hits.length) hits = rank(false)
  return hits
    .sort((a, b) => b.s - a.s || a.f.name.length - b.f.name.length)
    .slice(0, limit)
    .map((x) => x.f)
}
