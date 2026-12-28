import type { AiFoodItem, AiFoodResult } from './ai'
import type { Food } from '../types'
import { norm } from './voice'

/**
 * Gewicht von Schale/Teller, das von der abgelesenen Waage abgezogen wird.
 * 1. Angabe der KI (0 = Essen liegt direkt auf der Waage oder es wurde tariert)
 * 2. Ohne Angabe: Entsprechen die Mengen der KI schon dem ganzen Waagenwert, war keine Schale dabei
 * 3. Sonst der gemerkte Standardwert
 */
export function tareFor(r: Pick<AiFoodResult, 'items' | 'waage_g' | 'schale_g'>, stored: number): number {
  const shown = r.waage_g ?? 0
  if (r.schale_g != null && r.schale_g >= 0 && r.schale_g < shown) return Math.round(r.schale_g)
  const allWeighed = r.items.length > 0 && r.items.every((i) => i.einheit !== 'Stück')
  const sum = r.items.reduce((s, i) => s + i.menge, 0)
  if (allWeighed && shown - sum < 5) return 0
  return stored < shown ? stored : 0
}

/**
 * Gesamtgewicht einer in Stück geschätzten Position: Angabe der KI, sonst aus den kcal
 * und der Kaloriendichte des ähnlichsten Lebensmittels zurückgerechnet. null = nicht bekannt
 */
export function totalGrams(ai: AiFoodItem, similar: Food | undefined): number | null {
  if (ai.einheit !== 'Stück') return null
  if (ai.gewicht_g && ai.gewicht_g > 0) return ai.gewicht_g
  const perGram = !similar ? 0 : similar.unit === 'g' ? similar.kcal / 100 : similar.grams ? similar.kcal / similar.grams : 0
  return perGram > 0 && ai.kcal > 0 ? Math.round(ai.kcal / perGram) : null
}

const ROLLS = ['Roggenbrötchen', 'Vollkorn-Dinkelbrötchen', 'Vollkornbrötchen', 'Körnerbrötchen', 'Mehrkornbrötchen', 'Bäcker-Brötchen', 'Laugenbrötchen']
const ROLL_WORDS = ['vollkorn', 'dinkel', 'roggen', 'korner', 'mehrkorn', 'laugen']

/** Brötchensorten sind auf Fotos leicht zu verwechseln: bei einem einfachen Brötchen die üblichen Sorten anbieten, die ähnlichste zuerst */
export function rollAlternatives(name: string, foods: Food[]): string[] {
  const n = norm(name)
  if (!/(brotchen|semmel|schrippe|weckle)\b/.test(n) || /belegt|\bmit\b|burger|hot.?dog|fisch|lachs|matjes|hering|frikadelle|leberka|fleischka|wurst|franz|rosinen/.test(n)) return []
  const same = (roll: string) => ROLL_WORDS.filter((w) => n.includes(w) && norm(roll).includes(w)).length
  return [...ROLLS]
    .sort((a, b) => same(b) - same(a))
    .map((x) => foods.find((f) => f.name === x)?.id)
    .filter((id): id is string => !!id)
}
