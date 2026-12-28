// Supabase Edge Function "ki-schaetzung"
// Schätzt Essen auf Fotos bzw. liest Polar-Screenshots, Nährwerttabellen und Körperwaagen mit Claude aus.
// Benötigte Secrets (Supabase -> Edge Functions -> Secrets):
//   ANTHROPIC_API_KEY  = dein Schlüssel von console.anthropic.com
//   ALLOWED_EMAILS     = E-Mail-Adressen, die die KI nutzen dürfen (mit Komma getrennt)
//   MODEL (optional)   = z. B. claude-sonnet-5-5 (Standard) oder claude-opus-5-5
import Anthropic from 'npm:@anthropic-ai/sdk'
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const num = { anyOf: [{ type: 'number' }, { type: 'null' }] }
const str = { anyOf: [{ type: 'string' }, { type: 'null' }] }

const FOOD_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['items', 'hinweis', 'waage_g', 'schale_g', 'anteil'],
  properties: {
    waage_g: { ...num, description: 'Gewicht in Gramm, wenn eine Küchenwaage mit Anzeige im Bild zu sehen ist, sonst null' },
    schale_g: { ...num, description: 'Nur mit Küchenwaage: Gewicht von Schale/Teller, das im angezeigten Wert steckt. 0, wenn das Essen direkt auf der Waage liegt oder tariert wurde. null, wenn keine Waage zu sehen ist' },
    anteil: { ...num, description: 'Nur bei Zutatenlisten/Rezepten mit Vermerk wie "davon 2/3 rechnen" oder "halbe Portion": gegessener Anteil als Dezimalzahl (z. B. 0.667), sonst null' },
    items: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'menge', 'einheit', 'gewicht_g', 'kcal', 'eiweiss_g', 'kohlenhydrate_g', 'fett_g', 'ballaststoffe_g', 'sicherheit', 'anzahl', 'preis_eur'],
        properties: {
          name: { type: 'string', description: 'Kurzer deutscher Name, z. B. "Schnitzel paniert" oder "Pommes frites"' },
          menge: { type: 'number', description: 'Geschätzte Menge in der angegebenen Einheit' },
          einheit: { type: 'string', enum: ['g', 'ml', 'Stück'] },
          gewicht_g: { ...num, description: 'Nur bei einheit "Stück": geschätztes Gesamtgewicht aller Stücke zusammen in Gramm, sonst null' },
          kcal: { type: 'number', description: 'Kalorien für die gesamte geschätzte Menge' },
          eiweiss_g: { type: 'number' },
          kohlenhydrate_g: { type: 'number' },
          fett_g: { type: 'number' },
          ballaststoffe_g: { type: 'number' },
          sicherheit: { type: 'string', enum: ['hoch', 'mittel', 'niedrig'] },
          anzahl: { ...num, description: 'Nur bei Bestellungen/Warenkörben: Stückzahl dieser Position, wenn sichtbar (z. B. "2x" oder Zähler), sonst null' },
          preis_eur: { ...num, description: 'Nur bei Bestellungen/Warenkörben: angezeigter Preis bzw. Aufpreis dieser Position in Euro, sonst null' },
        },
      },
    },
    hinweis: { type: 'string', description: 'Ein kurzer Satz auf Deutsch, z. B. was schwer zu schätzen war. Leer, wenn nichts.' },
  },
}

const SPORT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['sportart', 'datum', 'dauer_min', 'kcal', 'distanz_km', 'puls_durchschnitt', 'schritte', 'hinweis'],
  properties: {
    sportart: { type: 'string', description: 'Deutsche Bezeichnung, z. B. Laufen, Laufband, Cross-Trainer, Radfahren, Krafttraining' },
    datum: { ...str, description: 'Datum der Einheit als JJJJ-MM-TT, falls sichtbar' },
    dauer_min: { ...num, description: 'Dauer in Minuten (Sekunden als Nachkommastelle umrechnen und auf ganze Minuten runden)' },
    kcal: num,
    distanz_km: num,
    puls_durchschnitt: num,
    schritte: { ...num, description: 'Nur wenn eine Schrittanzahl ausdrücklich angezeigt wird, sonst null' },
    hinweis: { type: 'string' },
  },
}

const LABEL_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['gefunden', 'name', 'bezug', 'bezug_menge', 'kcal', 'kj', 'eiweiss_g', 'kohlenhydrate_g', 'fett_g', 'ballaststoffe_g', 'hinweis'],
  properties: {
    gefunden: { type: 'boolean', description: 'true nur, wenn auf dem Bild gedruckte Nährwertangaben lesbar sind' },
    name: { type: 'string', description: 'Produktname laut Packung, leer wenn nicht sichtbar' },
    bezug: { type: 'string', enum: ['g', 'ml', 'Stück'], description: 'Einheit der abgelesenen Spalte. Stück nur, wenn es keine Gramm- oder ml-Angabe gibt' },
    bezug_menge: { type: 'number', description: 'Menge, auf die sich die abgelesene Spalte bezieht, z. B. 100 bei "pro 100 g"' },
    kcal: { ...num, description: 'gedruckter kcal-Wert, null wenn nicht lesbar' },
    kj: { ...num, description: 'gedruckter kJ-Wert, null wenn nicht lesbar' },
    eiweiss_g: num,
    kohlenhydrate_g: num,
    fett_g: num,
    ballaststoffe_g: num,
    hinweis: { type: 'string', description: 'Ein kurzer Satz auf Deutsch, z. B. welcher Wert unleserlich ist. Leer, wenn nichts.' },
  },
}

const BODY_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['messungen', 'hinweis'],
  properties: {
    messungen: {
      type: 'array',
      description: 'Jede Messung auf dem Bild einzeln, älteste zuerst. Leer, wenn keine Messwerte lesbar sind',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['datum', 'gewicht_kg', 'koerperfett_prozent', 'fettmasse_kg'],
        properties: {
          datum: { ...str, description: 'Datum dieser Messung als JJJJ-MM-TT, nur wenn es mit Tag, Monat und Jahr sichtbar ist, sonst null' },
          gewicht_kg: { ...num, description: 'Angezeigtes Körpergewicht in kg mit allen Nachkommastellen, null wenn nicht lesbar' },
          koerperfett_prozent: { ...num, description: 'Angezeigter Körperfettanteil in Prozent, null wenn keine Prozentangabe zu sehen ist' },
          fettmasse_kg: { ...num, description: 'Angezeigte Körperfettmasse in kg, null wenn nicht zu sehen' },
        },
      },
    },
    hinweis: { type: 'string', description: 'Ein kurzer Satz auf Deutsch, z. B. welcher Wert unleserlich ist. Leer, wenn nichts.' },
  },
}

const BODY_PROMPT = `Das Bild ist ein Screenshot aus der App einer Körperwaage oder ein Foto vom Display einer Personenwaage. Lies die Messwerte ab. Schätze und berechne nichts.
- Übernimm jede Zahl Ziffer für Ziffer mit allen Nachkommastellen. Punkt und Komma sind beide Dezimaltrennzeichen.
- Meist zeigt das Bild eine Messung. Ein Vergleich ("Datenvergleich") oder Verlauf zeigt mehrere: gib dann jede einzeln mit ihrem eigenen Datum zurück und ordne jeden Wert der Spalte bzw. Zeile seines Datums zu.
- Veränderungen und Differenzen (z. B. "-1.05kg", "-0.5%", Pfeile, "Gewichtsveränderung") sind keine Messwerte. Lass sie weg.
- Datumsangaben wie 22/12/2026 oder 22.12.2026 sind Tag, Monat, Jahr.
- gewicht_kg ist das gesamte Körpergewicht ("Gewicht"), nicht Muskelmasse, Magermasse, Zielgewicht oder eine Veränderung.
- koerperfett_prozent ist der Fettanteil in Prozent ("Körperfett", "Fettmasse 15.8%"). Verwechsle ihn nicht mit Körperwasser, Protein, viszeralem Fett oder BMI. Steht die Fettmasse nur in kg da, trage sie in fettmasse_kg ein und lass koerperfett_prozent auf null.
- Nur kg-Werte übernehmen. Zeigt die Waage eine andere Einheit (lb, st), setze gewicht_kg auf null und sage es im Hinweis.
- Felder, die nicht sichtbar oder unleserlich sind, setze auf null. Erfinde keine Werte.`

const LABEL_PROMPT = `Auf dem Foto ist eine Verpackung mit einer Nährwerttabelle. Lies die gedruckten Werte ab. Schätze und berechne nichts.
- Nimm die Spalte "pro 100 g" bzw. "pro 100 ml". Nur wenn es sie nicht gibt, nimm die Portionsspalte mit ihrer Menge.
- Übernimm jede Zahl genau so, wie sie gedruckt ist, mit Nachkommastellen. Bei "< 0,5 g" nimm 0.5.
- Ordne jeden Wert der richtigen Zeile zu, auch wenn die Packung gewölbt ist. "davon gesättigte Fettsäuren" ist nicht Fett, "davon Zucker" ist nicht Kohlenhydrate. Verwechsle kJ nicht mit kcal.
- Fehlt ein Wert oder ist er unleserlich, setze ihn auf null. Erfinde keine Werte aus Erfahrung mit ähnlichen Produkten.
- Sind keine Nährwertangaben lesbar, setze gefunden auf false und sage im Hinweis kurz, was zu sehen ist.`

const FOOD_PROMPT = `Du hilfst bei einem Kalorien-Tagebuch. Auf dem Foto ist Essen oder Trinken, eine Verpackung oder eine Nährwerttabelle.
- Liste jedes erkennbare Lebensmittel bzw. jede Komponente einzeln auf (z. B. Fleisch, Beilage, Soße, Salat getrennt).
- Schätze die Menge realistisch anhand von Tellergröße, Besteck und typischen Portionen. Sichtbares Öl, Butter und Soßen mit einrechnen.
- Steht eine Nährwerttabelle oder Kalorienangabe auf dem Bild, nutze diese Werte und setze sicherheit auf "hoch".
- Gib kcal und Makros für die geschätzte Menge an, nicht pro 100 g.
- Bei einem Screenshot einer Bestellung oder eines Warenkorbs: jede Position einzeln, mit Anzahl (z. B. "2x") und Preis bzw. Aufpreis in Euro, genau wie angezeigt. Ist eine Position teurer als üblich, könnte sie mehrfach bestellt sein; die Anzahl dann nur eintragen, wenn sie sichtbar ist.
- Brot und Brötchen: Bestimme die Sorte in dieser Reihenfolge und nimm den ersten Treffer:
  1. Oberfläche dicht mit Schrot, Kleie oder Getreideflocken bedeckt, oft kastenförmig oder eckig = "Vollkornbrötchen". Das gilt auch bei sehr dunkler Kruste.
  2. Viele ganze Körner oder Saaten (Sonnenblume, Kürbis, Sesam, Mohn) = "Körnerbrötchen".
  3. Glatt, glänzend braun, meist mit Salz = "Laugenbrötchen".
  4. Rund, rotbraune, überwiegend glatte Kruste, höchstens leicht mit Mehl oder einzelnen Flocken bestreut = "Roggenbrötchen".
  5. Helle, goldgelbe Kruste = "Brötchen hell", mit sternförmigem Einschnitt "Kaisersemmel".
  Eine dunkle Farbe allein bedeutet nicht Roggen. Die Getreideart (Dinkel, Roggen, Weizen) ist bei Vollkorn von außen nicht erkennbar: nicht in den Namen schreiben, sondern im Hinweis kurz erwähnen. Nutze die Nährwerte der genannten Sorte (Vollkornbrötchen ca. 240, Roggenbrötchen ca. 230 kcal pro 100 g).
- Mehrere gleiche Stücke (z. B. zwei gleiche Brötchen) sind EINE Position mit der gemeinsamen Menge, nicht mehrere Positionen.
- Ist eine Küchenwaage mit Anzeige zu sehen, lies den Wert Ziffer für Ziffer ab und trage ihn in waage_g ein. Liegt das Essen direkt auf der Waage, ist schale_g 0. Steht eine Schale oder ein Teller darauf, schätze deren Gewicht in schale_g (Pappschale ca. 20 g, Teller ca. 400 g), oder 0, wenn der Wert zeigt, dass tariert wurde. Die Mengen aller Komponenten müssen zusammen waage_g minus schale_g ergeben.
- Bei einer (handgeschriebenen) Zutatenliste oder einem Rezept: jede Zutat einzeln mit der GANZEN angegebenen Menge. Stehen dort Kalorien pro 100 g, nutze genau diese Werte (sicherheit "hoch").
- Steht ein Vermerk wie "davon 2/3 rechnen", "nur die Hälfte" oder "1 von 4 Portionen", trage den Anteil als Dezimalzahl in anteil ein (2/3 = 0.667). Die Mengen der Zutaten NICHT selbst kürzen, das macht die App. Ohne Vermerk ist anteil null.
- Ist kein Essen zu sehen, gib eine leere Liste zurück und erkläre es im Hinweis.`

const SPORT_PROMPT = `Das Bild ist ein Screenshot einer Trainingseinheit (z. B. Polar Flow, Garmin, Apple Health).
Lies Sportart, Datum, Dauer, Kalorien, Distanz und Durchschnittspuls genau so ab, wie sie angezeigt werden. Rechne Dauer hh:mm:ss in Minuten um.
Felder, die nicht sichtbar sind, setze auf null. Erfinde keine Werte.`

const MODES: Record<string, { schema: unknown; prompt: string }> = {
  essen: { schema: FOOD_SCHEMA, prompt: FOOD_PROMPT },
  sport: { schema: SPORT_SCHEMA, prompt: SPORT_PROMPT },
  naehrwerte: { schema: LABEL_SCHEMA, prompt: LABEL_PROMPT },
  koerper: { schema: BODY_SCHEMA, prompt: BODY_PROMPT },
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    // Nutzer prüfen
    const token = (req.headers.get('Authorization') ?? '').replace('Bearer ', '')
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!)
    const { data: userData, error: userErr } = await sb.auth.getUser(token)
    if (userErr || !userData.user) return json({ error: 'Bitte zuerst anmelden.' }, 401)
    const allowed = (Deno.env.get('ALLOWED_EMAILS') ?? '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
    if (!allowed.includes((userData.user.email ?? '').toLowerCase())) {
      return json({ error: 'Die KI-Funktion ist für dieses Konto nicht freigeschaltet.' }, 403)
    }

    const { mode, image, mediaType } = await req.json()
    if (!image || !(mode in MODES)) return json({ error: 'Ungültige Anfrage.' }, 400)

    const client = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY') })
    const params = {
      model: Deno.env.get('MODEL') || 'claude-sonnet-5-5',
      max_tokens: 8000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: MODES[mode].schema } },
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: mediaType || 'image/jpeg', data: image } },
            { type: 'text', text: MODES[mode].prompt },
          ],
        },
      ],
    }
    // deno-lint-ignore no-explicit-any
    const res: any = await client.beta.messages.create(params as any)
    if (res.stop_reason === 'refusal') return json({ error: 'Die KI hat dieses Bild abgelehnt. Bitte ein anderes Foto versuchen.' }, 422)
    if (res.stop_reason === 'max_tokens') return json({ error: 'Antwort zu lang. Bitte nochmal versuchen.' }, 500)
    // deno-lint-ignore no-explicit-any
    const text = res.content.filter((b: any) => b.type === 'text').map((b: any) => b.text).join('')
    return json({ result: JSON.parse(text), usage: res.usage, model: res.model })
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return json({ error: 'Der Anthropic-Schlüssel ist ungültig. Bitte in Supabase prüfen.' }, 500)
    if (e instanceof Anthropic.RateLimitError) return json({ error: 'Zu viele Anfragen. Bitte kurz warten.' }, 429)
    if (e instanceof Anthropic.APIError) {
      const msg = String((e as Error).message)
      if (/credit|balance/i.test(msg)) return json({ error: 'Kein Guthaben mehr bei Anthropic. Bitte auf console.anthropic.com aufladen.' }, 402)
      return json({ error: 'KI-Fehler: ' + msg }, 500)
    }
    return json({ error: 'Fehler: ' + (e as Error).message }, 500)
  }
})
