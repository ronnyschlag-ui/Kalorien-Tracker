import type { Food } from '../types'
import { saneMacros } from './calc'

export interface OffProduct {
  barcode: string
  name: string
  brand: string
  kcal100: number | null
  protein100: number | null
  carbs100: number | null
  fat100: number | null
  fiber100: number | null
  /** Portionsgröße in g/ml, falls angegeben */
  serving: number | null
  servingLabel: string | null
  category: string
}

const num = (v: unknown): number | null => {
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : typeof v === 'number' ? v : NaN
  return Number.isFinite(n) ? n : null
}

/** Fragt die freie Datenbank Open Food Facts ab (kostenlos, ohne Konto) */
export async function lookupBarcode(code: string): Promise<OffProduct | null> {
  const fields = 'product_name,product_name_de,generic_name_de,brands,nutriments,serving_size,serving_quantity,categories_tags'
  const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${fields}`)
  if (res.status === 404) return null
  if (!res.ok) throw new Error('Open Food Facts nicht erreichbar (' + res.status + ')')
  const j = (await res.json()) as { status: number; product?: Record<string, unknown> }
  if (j.status !== 1 || !j.product) return null
  return fromProduct(j.product, code)
}

function fromProduct(p: Record<string, unknown>, code: string): OffProduct {
  const n = (p.nutriments ?? {}) as Record<string, unknown>
  let kcal = num(n['energy-kcal_100g'])
  if (kcal === null) {
    const kj = num(n['energy_100g']) ?? num(n['energy-kj_100g'])
    if (kj !== null) kcal = Math.round(kj / 4.184)
  }
  const name = String(p.product_name_de || p.product_name || p.generic_name_de || '').trim()
  const brands = Array.isArray(p.brands) ? p.brands.join(',') : String(p.brands ?? '')
  return {
    barcode: code,
    name: name || 'Unbekanntes Produkt',
    brand: brands.split(',')[0].trim(),
    kcal100: kcal,
    protein100: num(n['proteins_100g']),
    carbs100: num(n['carbohydrates_100g']),
    fat100: num(n['fat_100g']),
    fiber100: num(n['fiber_100g']),
    serving: num(p.serving_quantity),
    servingLabel: p.serving_size ? String(p.serving_size) : null,
    category: 'Gescannt',
  }
}

const SEARCH_FIELDS = 'code,product_name,product_name_de,generic_name_de,brands,nutriments,serving_size,serving_quantity'

/** Freitextsuche in Open Food Facts (Markenprodukte), bevorzugt in Deutschland verkaufte Produkte */
export async function searchProducts(q: string): Promise<OffProduct[]> {
  let products: Record<string, unknown>[] = []
  try {
    const url = `https://search.openfoodfacts.org/search?q=${encodeURIComponent(q)}&langs=de&page_size=30&fields=${SEARCH_FIELDS}`
    const res = await fetch(url)
    if (!res.ok) throw new Error(String(res.status))
    const j = (await res.json()) as { hits?: Record<string, unknown>[] }
    products = j.hits ?? []
  } catch {
    // Ausweich-Schnittstelle (langsamer)
    const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=30&tagtype_0=countries&tag_contains_0=contains&tag_0=germany&fields=${SEARCH_FIELDS}`
    const res = await fetch(url)
    if (!res.ok) throw new Error('Open Food Facts nicht erreichbar (' + res.status + ')')
    const j = (await res.json()) as { products?: Record<string, unknown>[] }
    products = j.products ?? []
  }
  return products
    .map((p) => ({ ...fromProduct(p, String(p.code ?? '')), category: 'Online gefunden' }))
    .filter((p) => p.kcal100 !== null && p.name !== 'Unbekanntes Produkt')
    .slice(0, 20)
}

export function productToFood(p: OffProduct, id: string): Food {
  return {
    id,
    category: p.category,
    name: p.brand && !p.name.toLowerCase().includes(p.brand.toLowerCase()) ? `${p.name} (${p.brand})` : p.name,
    unit: 'g',
    grams: 100,
    kcal: Math.round(p.kcal100 ?? 0),
    // Tippfehler in Open Food Facts (z. B. 450 g Fett pro 100 g) nicht übernehmen
    ...saneMacros(p.kcal100 ?? 0, { protein: p.protein100, carbs: p.carbs100, fat: p.fat100, fiber: p.fiber100 }),
    barcode: p.barcode,
  }
}
