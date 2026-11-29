type XLSXType = typeof import('xlsx')
const load = (): Promise<XLSXType> => import('xlsx')
import type { Food, Unit } from '../types'

const HEAD = ['Kategorie', 'Produkt', 'Menge_Gramm', 'Kalorien_pro_Einheit']

export type ImportedFood = Omit<Food, 'id'>

/** Liest eine Excel-Datei im Format der Essensdatenbank (Blätter "pro 100 g" und "Stück") */
export async function readFoodsFromExcel(file: File): Promise<ImportedFood[]> {
  const XLSX = await load()
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' })
  const out: ImportedFood[] = []
  for (const name of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[name], { defval: null })
    const sheetUnit: Unit = /st(ü|u)ck|stk|portion/i.test(name) ? 'stk' : 'g'
    for (const r of rows) {
      const get = (...keys: string[]) => {
        for (const k of Object.keys(r)) if (keys.some((x) => k.toLowerCase().replace(/[\s_]/g, '').startsWith(x))) return r[k]
        return null
      }
      const prod = get('produkt', 'name', 'lebensmittel')
      const kcal = Number(String(get('kalorien', 'kcal') ?? '').replace(',', '.'))
      if (!prod || !Number.isFinite(kcal)) continue
      const unitCol = String(get('einheit') ?? '').toLowerCase()
      const unit: Unit = unitCol ? (/st|port/.test(unitCol) ? 'stk' : 'g') : sheetUnit
      const grams = Number(String(get('menge', 'gramm') ?? '').replace(',', '.'))
      let k = kcal
      // Falls im 100-g-Blatt eine andere Bezugsmenge steht: auf 100 g umrechnen
      if (unit === 'g' && grams && grams !== 100) k = (kcal / grams) * 100
      out.push({
        category: String(get('kategorie') ?? '').trim(),
        name: String(prod).trim(),
        unit,
        grams: unit === 'g' ? 100 : Number.isFinite(grams) && grams > 0 ? grams : null,
        kcal: Math.round(k * 10) / 10,
      })
    }
  }
  return out
}

function sheet(XLSX: XLSXType, rows: (string | number | null)[][]) {
  const ws = XLSX.utils.aoa_to_sheet(rows)
  ws['!cols'] = rows[0].map((_, i) => ({ wch: i === 1 ? 42 : 20 }))
  return ws
}

export async function exportFoods(foods: Food[]) {
  const XLSX = await load()
  const wb = XLSX.utils.book_new()
  const sort = (a: Food, b: Food) => a.name.localeCompare(b.name)
  const g = foods.filter((f) => f.unit === 'g').sort(sort)
  const s = foods.filter((f) => f.unit === 'stk').sort(sort)
  XLSX.utils.book_append_sheet(wb, sheet(XLSX, [HEAD, ...g.map((f) => [f.category, f.name, 100, f.kcal])]), 'pro 100 g')
  XLSX.utils.book_append_sheet(wb, sheet(XLSX, [HEAD, ...s.map((f) => [f.category, f.name, f.grams, f.kcal])]), 'Stück')
  XLSX.writeFile(wb, `Essensdatenbank_${new Date().toISOString().slice(0, 10)}.xlsx`)
}

export async function exportAll(sheets: { name: string; rows: (string | number | null)[][] }[]) {
  const XLSX = await load()
  const wb = XLSX.utils.book_new()
  for (const s of sheets) XLSX.utils.book_append_sheet(wb, sheet(XLSX, s.rows), s.name)
  XLSX.writeFile(wb, `Kalorien-Tracker_Export_${new Date().toISOString().slice(0, 10)}.xlsx`)
}
