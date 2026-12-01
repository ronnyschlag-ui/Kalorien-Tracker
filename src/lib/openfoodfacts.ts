import type { Food } from '../types'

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
  const p = j.product
  const n = (p.nutriments ?? {}) as Record<string, unknown>
  let kcal = num(n['energy-kcal_100g'])
  if (kcal === null) {
    const kj = num(n['energy_100g']) ?? num(n['energy-kj_100g'])
    if (kj !== null) kcal = Math.round(kj / 4.184)
  }
  const name = String(p.product_name_de || p.product_name || p.generic_name_de || '').trim()
  return {
    barcode: code,
    name: name || 'Unbekanntes Produkt',
    brand: String(p.brands ?? '').split(',')[0].trim(),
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

export function productToFood(p: OffProduct, id: string): Food {
  return {
    id,
    category: p.category,
    name: p.brand && !p.name.toLowerCase().includes(p.brand.toLowerCase()) ? `${p.name} (${p.brand})` : p.name,
    unit: 'g',
    grams: 100,
    kcal: Math.round(p.kcal100 ?? 0),
    protein: p.protein100,
    carbs: p.carbs100,
    fat: p.fat100,
    fiber: p.fiber100,
    barcode: p.barcode,
  }
}
