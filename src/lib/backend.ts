import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../config'

export type TableName = 'foods' | 'food_entries' | 'activities' | 'days' | 'body_logs' | 'settings'
type Row = { id: string } & Record<string, unknown>

export interface Backend {
  kind: 'cloud' | 'local'
  loadAll(table: TableName): Promise<Row[]>
  upsert(table: TableName, rows: Row[]): Promise<void>
  remove(table: TableName, ids: string[]): Promise<void>
}

export const supabase: SupabaseClient | null =
  SUPABASE_URL && SUPABASE_ANON_KEY ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null

/** Spalten, die erst mit supabase/update-2.sql (Makros) bzw. update-3.sql (Ballaststoffe) dazukommen */
export const MACRO_COLUMNS = ['protein', 'carbs', 'fat', 'barcode']
export const FIBER_COLUMNS = ['fiber']
let missingColumns: string[] = []
/** Spalten, die in der Cloud-Datenbank noch fehlen (werden beim Speichern weggelassen) */
export function setMissingColumns(cols: string[]) {
  missingColumns = cols
}

function strip(row: Row): Row {
  // user_id setzt die Datenbank selbst (auth.uid())
  const { user_id: _u, ...rest } = row as Row & { user_id?: unknown }
  for (const k of missingColumns) delete (rest as Record<string, unknown>)[k]
  return rest as Row
}

export const cloudBackend = (client: SupabaseClient): Backend => ({
  kind: 'cloud',
  async loadAll(table) {
    const out: Row[] = []
    const page = 1000
    for (let from = 0; ; from += page) {
      const { data, error } = await client.from(table).select('*').range(from, from + page - 1)
      if (error) throw new Error(`${table}: ${error.message}`)
      out.push(...((data as Row[]) ?? []))
      if (!data || data.length < page) break
    }
    return out
  },
  async upsert(table, rows) {
    if (!rows.length) return
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await client.from(table).upsert(rows.slice(i, i + 500).map(strip))
      if (error) throw new Error(`${table}: ${error.message}`)
    }
  },
  async remove(table, ids) {
    if (!ids.length) return
    for (let i = 0; i < ids.length; i += 200) {
      const { error } = await client.from(table).delete().in('id', ids.slice(i, i + 200))
      if (error) throw new Error(`${table}: ${error.message}`)
    }
  },
})

const key = (t: TableName) => `kt_${t}`
function readLocal(t: TableName): Row[] {
  try {
    return JSON.parse(localStorage.getItem(key(t)) || '[]') as Row[]
  } catch {
    return []
  }
}

export const localBackend: Backend = {
  kind: 'local',
  async loadAll(table) {
    return readLocal(table)
  },
  async upsert(table, rows) {
    const all = readLocal(table)
    const byId = new Map(all.map((r) => [r.id, r]))
    for (const r of rows) byId.set(r.id, { ...byId.get(r.id), ...r })
    localStorage.setItem(key(table), JSON.stringify([...byId.values()]))
  },
  async remove(table, ids) {
    const set = new Set(ids)
    localStorage.setItem(key(table), JSON.stringify(readLocal(table).filter((r) => !set.has(r.id))))
  },
}
