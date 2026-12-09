import type { Food, TemplateItem } from '../types'

/**
 * Dean & David „Mix Your Own“ (Salad-/Bowlbar).
 * kcal und Makros pro Portion aus der offiziellen Nährwertübersicht (Stand 08/2026).
 * Portionsgewicht = kcal pro Portion ÷ kcal pro 100 g (gerundet). Ballaststoffe stehen nicht
 * in der Tabelle und sind geschätzt. In der D&D-App heißen alle Toppings „… extra“:
 * „Gurken extra“ mit Anzahl 1 ist eine normale Portion.
 */
export interface DDItem {
  name: string
  group: 'Basis' | 'Protein' | 'Gemüse' | 'Obst' | 'Crunch' | 'Extra' | 'Dressing'
  grams: number
  kcal: number
  protein: number
  carbs: number
  fat: number
  fiber: number
  keywords: string[]
}

export const DD_ITEMS: DDItem[] = [
  { name: "Blattsalatmix", group: 'Basis', grams: 100, kcal: 20, protein: 1.4, carbs: 2.8, fat: 0.3, fiber: 1.5, keywords: ["blattsalat", "salatmix", "salatblätter", "blattsalate", "grüner salat", "salat"] },
  { name: "Quinoa-Vollkornreis", group: 'Basis', grams: 200, kcal: 241, protein: 6.4, carbs: 46.4, fat: 3.0, fiber: 5.0, keywords: ["quinoa", "vollkornreis"] },
  { name: "Jasmin-Duftreis", group: 'Basis', grams: 200, kcal: 330, protein: 6.5, carbs: 74.0, fat: 0.6, fiber: 0.8, keywords: ["jasmin", "reis"] },
  { name: "Hähnchen-Filetstreifen (Chicken)", group: 'Protein', grams: 85, kcal: 105, protein: 15.2, carbs: 2.4, fat: 3.8, fiber: 0.0, keywords: ["hähnchen", "haehnchen", "chicken", "huhn", "hühnchen", "geflügel", "pute"] },
  { name: "Räucherlachs (Lachs)", group: 'Protein', grams: 60, kcal: 108, protein: 12.7, carbs: 1.2, fat: 5.9, fiber: 0.0, keywords: ["lachs", "salmon"] },
  { name: "Rinderstreifen (Rind)", group: 'Protein', grams: 85, kcal: 136, protein: 13.6, carbs: 0.8, fat: 8.4, fiber: 0.0, keywords: ["rind", "beef", "steak"] },
  { name: "planted.chicken", group: 'Protein', grams: 85, kcal: 179, protein: 16.8, carbs: 1.8, fat: 10.8, fiber: 4.1, keywords: ["planted.chicken", "planted chicken", "planted", "vegan chicken", "fleischersatz"] },
  { name: "Falafel", group: 'Protein', grams: 85, kcal: 195, protein: 5.5, carbs: 19.7, fat: 10.3, fiber: 4.4, keywords: ["falafel"] },
  { name: "Halloumi", group: 'Protein', grams: 85, kcal: 293, protein: 19.5, carbs: 1.9, fat: 23.1, fiber: 0.0, keywords: ["halloumi", "grillkäse"] },
  { name: "Freilandei", group: 'Protein', grams: 40, kcal: 63, protein: 5.3, carbs: 0.2, fat: 4.5, fiber: 0.0, keywords: ["freilandei", "ei", "eier", "gekochtes ei"] },
  { name: "Schafskäse", group: 'Protein', grams: 50, kcal: 135, protein: 7.9, carbs: 0.4, fat: 11.4, fiber: 0.0, keywords: ["schafskäse", "feta"] },
  { name: "Ziegenkäse", group: 'Protein', grams: 60, kcal: 175, protein: 12.0, carbs: 0.6, fat: 13.8, fiber: 0.0, keywords: ["ziegenkäse"] },
  { name: "Italian Hardcheese Flakes", group: 'Protein', grams: 15, kcal: 57, protein: 4.7, carbs: 0.1, fat: 4.2, fiber: 0.0, keywords: ["hardcheese", "hartkäse", "parmesan", "grana", "käsespäne", "käse"] },
  { name: "Edamame", group: 'Gemüse', grams: 30, kcal: 40, protein: 4.2, carbs: 1.5, fat: 1.8, fiber: 1.5, keywords: ["edamame", "sojabohne"] },
  { name: "Rote Bete", group: 'Gemüse', grams: 50, kcal: 21, protein: 0.7, carbs: 3.6, fat: 0.2, fiber: 1.2, keywords: ["rote bete", "rote beete", "randen", "rote rübe"] },
  { name: "Rotkohl mariniert", group: 'Gemüse', grams: 30, kcal: 13, protein: 0.5, carbs: 1.0, fat: 0.7, fiber: 0.8, keywords: ["rotkohl", "rotkraut", "blaukraut", "kohl"] },
  { name: "Gurken", group: 'Gemüse', grams: 35, kcal: 4, protein: 0.2, carbs: 0.5, fat: 0.1, fiber: 0.2, keywords: ["gurke"] },
  { name: "Karotten", group: 'Gemüse', grams: 30, kcal: 10, protein: 0.2, carbs: 2.0, fat: 0.1, fiber: 0.8, keywords: ["karotte", "möhre", "moehre"] },
  { name: "Paprika", group: 'Gemüse', grams: 20, kcal: 6, protein: 0.2, carbs: 1.0, fat: 0.1, fiber: 0.4, keywords: ["paprika"] },
  { name: "Kirschtomaten", group: 'Gemüse', grams: 40, kcal: 8, protein: 0.4, carbs: 1.2, fat: 0.0, fiber: 0.5, keywords: ["tomate"] },
  { name: "Frühlingszwiebeln", group: 'Gemüse', grams: 11, kcal: 5, protein: 0.1, carbs: 0.9, fat: 0.0, fiber: 0.3, keywords: ["frühlingszwiebel", "lauchzwiebel", "zwiebel"] },
  { name: "Avocado", group: 'Gemüse', grams: 25, kcal: 35, protein: 0.4, carbs: 0.9, fat: 3.1, fiber: 1.7, keywords: ["avocado"] },
  { name: "Kürbis", group: 'Gemüse', grams: 85, kcal: 38, protein: 0.8, carbs: 4.2, fat: 1.7, fiber: 1.3, keywords: ["kürbis"] },
  { name: "Grillgemüse", group: 'Gemüse', grams: 85, kcal: 77, protein: 3.1, carbs: 7.7, fat: 3.6, fiber: 1.7, keywords: ["grillgemüse", "zucchini", "aubergine"] },
  { name: "Süßkartoffel Chunks", group: 'Gemüse', grams: 85, kcal: 130, protein: 1.6, carbs: 18.8, fat: 5.3, fiber: 2.5, keywords: ["süßkartoffel", "suesskartoffel"] },
  { name: "Roast Potatoes", group: 'Gemüse', grams: 85, kcal: 136, protein: 2.3, carbs: 18.3, fat: 5.3, fiber: 1.8, keywords: ["kartoffel", "potato"] },
  { name: "Mango", group: 'Obst', grams: 50, kcal: 30, protein: 0.3, carbs: 6.3, fat: 0.3, fiber: 0.8, keywords: ["mango"] },
  { name: "Birne", group: 'Obst', grams: 50, kcal: 29, protein: 0.3, carbs: 6.2, fat: 0.2, fiber: 1.6, keywords: ["birne"] },
  { name: "Weintrauben", group: 'Obst', grams: 50, kcal: 35, protein: 0.4, carbs: 7.6, fat: 0.2, fiber: 0.5, keywords: ["traube"] },
  { name: "Granatapfelkerne", group: 'Obst', grams: 11, kcal: 8, protein: 0.1, carbs: 1.6, fat: 0.1, fiber: 0.4, keywords: ["granatapfel"] },
  { name: "Cranberries", group: 'Obst', grams: 30, kcal: 49, protein: 0.0, carbs: 11.6, fat: 0.1, fiber: 1.5, keywords: ["cranberr", "preiselbeer"] },
  { name: "Walnüsse", group: 'Crunch', grams: 15, kcal: 99, protein: 2.2, carbs: 2.1, fat: 9.6, fiber: 1.0, keywords: ["walnuss", "walnüsse"] },
  { name: "Erdnüsse", group: 'Crunch', grams: 15, kcal: 93, protein: 4.1, carbs: 1.4, fat: 7.7, fiber: 1.3, keywords: ["erdnuss", "erdnüsse"] },
  { name: "Kürbis-Sonnenblumenkern-Mix", group: 'Crunch', grams: 10, kcal: 64, protein: 2.5, carbs: 0.4, fat: 5.7, fiber: 0.6, keywords: ["kürbiskern", "sonnenblumenkern", "kerne", "saaten"] },
  { name: "Croûtons", group: 'Crunch', grams: 15, kcal: 61, protein: 1.8, carbs: 9.8, fat: 1.5, fiber: 0.4, keywords: ["crouton", "croûton", "brotwürfel"] },
  { name: "Crunchy Onions", group: 'Crunch', grams: 10, kcal: 59, protein: 0.6, carbs: 4.0, fat: 4.4, fiber: 0.3, keywords: ["crunchy onion", "röstzwiebel", "roestzwiebel"] },
  { name: "Hummus", group: 'Extra', grams: 40, kcal: 83, protein: 2.2, carbs: 6.4, fat: 5.6, fiber: 2.4, keywords: ["hummus"] },
  { name: "Miso Mayo", group: 'Extra', grams: 20, kcal: 107, protein: 0.3, carbs: 1.4, fat: 11.1, fiber: 0.0, keywords: ["miso"] },
  { name: "Oliventapenade", group: 'Extra', grams: 10, kcal: 35, protein: 0.2, carbs: 0.1, fat: 3.6, fiber: 0.3, keywords: ["tapenade", "olive"] },
  { name: "Dressing Caesar", group: 'Dressing', grams: 80, kcal: 234, protein: 1.2, carbs: 5.4, fat: 23.2, fiber: 0.0, keywords: ["caesar"] },
  { name: "Dressing Rucola", group: 'Dressing', grams: 80, kcal: 292, protein: 0.9, carbs: 10.7, fat: 27.3, fiber: 0.2, keywords: ["rucola dressing", "rucola-dressing"] },
  { name: "Dressing Tahini Lemon", group: 'Dressing', grams: 80, kcal: 182, protein: 3.4, carbs: 6.1, fat: 15.5, fiber: 1.5, keywords: ["tahini", "sesam"] },
  { name: "Dressing Honey Mustard", group: 'Dressing', grams: 80, kcal: 384, protein: 0.6, carbs: 8.8, fat: 38.4, fiber: 0.4, keywords: ["honey mustard", "honig senf", "honig-senf"] },
  { name: "Dressing Balsamico-Ahorn", group: 'Dressing', grams: 80, kcal: 229, protein: 0.4, carbs: 8.8, fat: 20.8, fiber: 0.0, keywords: ["balsamico", "balsamic"] },
]

export const DD_GROUPS: DDItem['group'][] = ['Basis', 'Protein', 'Gemüse', 'Obst', 'Crunch', 'Extra', 'Dressing']

/** Name des passenden Eintrags in der Lebensmittel-Datenbank */
export const ddFoodName = (it: DDItem) => `Dean & David ${it.name} (1 Portion)`

/** Findet zu einem (KI-)Namen die passende Dean & David-Zutat (längstes Stichwort gewinnt) */
export function matchDD(text: string): number | null {
  const t = text.toLowerCase()
  let best: number | null = null
  let bestLen = 0
  DD_ITEMS.forEach((it, i) => {
    for (const kw of it.keywords) {
      const hit = kw.length <= 3 ? new RegExp(`(^|[^a-zäöüß])${kw}($|[^a-zäöüß])`).test(t) : t.includes(kw)
      if (hit && kw.length > bestLen) {
        best = i
        bestLen = kw.length
      }
    }
  })
  return best
}

/**
 * Aufpreis pro Portion in der Dean & David-App (Stand 12/2026, aus Ronnys Warenkorb-Screenshots).
 * Daraus wird bei Warenkorb-Screenshots die Anzahl berechnet: 7,90 € Lachs ÷ 3,95 € = 2 Portionen.
 */
const PRICE: Record<string, number> = {
  'Hähnchen-Filetstreifen (Chicken)': 3.75,
  'Räucherlachs (Lachs)': 3.95,
  'Rinderstreifen (Rind)': 3.95,
  'planted.chicken': 3.75,
  Halloumi: 3.75,
  Freilandei: 1.95,
}
const BASIC_PRICE = 0.95

/** Anzahl aus Warenkorb: sichtbare Anzahl, sonst Preis ÷ Einzelpreis (nur wenn glatt teilbar) */
export function ddCountFromCart(it: DDItem, anzahl?: number | null, preis?: number | null): number | null {
  if (anzahl && anzahl >= 1) return Math.round(anzahl)
  if (!preis || preis <= 0 || it.group === 'Basis' || it.group === 'Dressing') return null
  const unit = PRICE[it.name] ?? (['Gemüse', 'Obst', 'Crunch'].includes(it.group) && it.kcal < 100 ? BASIC_PRICE : null)
  if (!unit) return null
  const n = preis / unit
  return Math.abs(n - Math.round(n)) < 0.05 && Math.round(n) >= 1 ? Math.round(n) : null
}

/**
 * Portionen aus der KI-Mengenschätzung. Bei D&D gibt es feste Portionen, und die KI überschätzt
 * kleine Toppings auf Fotos leicht. Daher Standard 1 Portion; nur bei großen Komponenten
 * (Protein, Basis), die deutlich nach doppelter Menge aussehen, 2 Portionen.
 */
export function ddPortions(it: DDItem, menge: number, einheit: string): number {
  if (einheit === 'Stück' || !(menge > 0) || it.grams < 50) return 1
  return menge >= it.grams * 1.8 ? 2 : 1
}

export function ddItem(it: DDItem, portions: number, foods: Food[]): TemplateItem {
  const food = foods.find((f) => f.unit === 'stk' && f.name.toLowerCase() === ddFoodName(it).toLowerCase())
  const r = (v: number) => Math.round(v * portions * 10) / 10
  return {
    food_id: food?.id ?? null,
    name: ddFoodName(it),
    unit: 'stk',
    amount: portions,
    kcal: Math.round(it.kcal * portions),
    protein: r(it.protein),
    carbs: r(it.carbs),
    fat: r(it.fat),
    fiber: r(it.fiber),
  }
}
