import { norm } from './voice'

/**
 * Ersatz-Schätzung für Ballaststoffe, wenn die KI keinen Wert liefert
 * (z. B. weil in Supabase noch eine ältere Version der KI-Funktion läuft).
 * Grobe Durchschnittswerte in g pro 100 g, ausgewählt über Stichwörter im Namen.
 * Reihenfolge = Priorität: spezielle Begriffe zuerst, Fleisch/Milch/Getränke (0 g) zuletzt.
 */
const RULES: [RegExp, number][] = [
  [/linsen|kichererbs|bohnen|erbsen|hulsenfr/, 6],
  [/vollkorn|dinkelvoll|haferflock|musli|muesli|leinsam|chia/, 7],
  [/(knackebrot|pumpernickel|roggenbrot|schwarzbrot)/, 8],
  [/(brot|brotchen|toast|baguette|semmel|wrap|tortilla)/, 3.5],
  [/(pizza|burger|flammkuchen)/, 2],
  [/(nudel|pasta|penne|spaghetti|fusilli|tagliatelle|makkaroni|maccaroni|farfalle|rigatoni|lasagne|spatzle|gnocchi)/, 1.8],
  [/(pommes|fritten|wedges|chips)/, 3.5],
  [/(kartoffel|knodel|puree|rosti)/, 1.8],
  [/(reis|risotto|couscous|bulgur|quinoa)/, 1],
  [/(brokkoli|broccoli|rosenkohl|blumenkohl|grunkohl|wirsing|kohl|spinat|mais|artischock|fenchel|lauch|porree|sellerie|rote bete)/, 2.8],
  [/(karotte|mohre|paprika|zucchini|zwiebel|aubergine|gemuse|pilz|champignon|spargel|bohne|kurbis|tomate|gurke|salat|rucola|radieschen)/, 2],
  [/(beere|himbeer|brombeer|johannisbeer)/, 4.5],
  [/(apfel|birne|banane|orange|mandarine|kiwi|pfirsich|pflaume|mango|ananas|traube|kirsche|erdbeer|obst|melone)/, 1.8],
  [/(nuss|nusse|mandel|erdnuss|cashew|walnuss|haselnuss|pistazie)/, 8],
  [/(sosse|sauce|sose|dip|dressing|pesto)/, 0.8],
  [/(schokolade|kuchen|keks|riegel)/, 2.5],
  [
    /(hahnchen|huhn|pute|rind|schwein|kalb|lamm|fleisch|steak|schnitzel|hack|wurst|schinken|speck|bacon|gyros|doner|fisch|lachs|thunfisch|garnele|scampi|ei\b|eier|kase|mozzarella|feta|quark|joghurt|skyr|milch|sahne|butter|ol\b|wasser|kaffee|tee\b|bier|wein|saft|cola|limo)/,
    0,
  ],
]

/** Ballaststoffe (g) für eine Menge in Gramm bzw. ml, oder null wenn nichts passt */
export function estimateFiber(name: string, grams: number): number | null {
  if (!(grams > 0)) return null
  const n = norm(name)
  for (const [re, per100] of RULES) {
    if (re.test(n)) return Math.round(((per100 * grams) / 100) * 10) / 10
  }
  return null
}

/** Name eines KI-Eintrags wie „Penne (gekocht) (240 g, KI)“ → Name und Gramm */
export function parseAiEntryName(name: string): { name: string; grams: number } | null {
  const m = name.match(/^(.*)\(([\d.]+(?:,\d+)?)\s*(g|ml), KI\)\s*$/)
  if (!m) return null
  const g = /^\d{1,3}(\.\d{3})+$/.test(m[2]) ? m[2].replace(/\./g, '') : m[2].replace(',', '.')
  return { name: m[1].trim(), grams: Number(g) }
}
