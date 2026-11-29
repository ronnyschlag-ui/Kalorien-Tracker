# Kalorien-Tracker

Web-App fürs Handy und den PC: tägliche Kalorienaufnahme und -verbrauch erfassen.

- **Tracker:** Essen (aus der Lebensmittel-Datenbank oder frei), Tagesschritte, Sporteinheiten (z. B. von der Polar-Uhr)
- **Körper:** Gewicht, Körperfett, Bauchumfang, Grundumsatz (Katch-McArdle, überschreibbar)
- **Dashboard:** Tag, Woche, Monat mit Defizit, Durchschnitten und Diagrammen
- **Lebensmittel:** Datenbank pro 100 g und pro Stück, bearbeitbar, Excel Import und Export

## Berechnung

- Verbrauch = Grundumsatz + Alltagsschritte × kcal je 1.000 Schritte (Standard 40) + Sport-kcal
- Alltagsschritte = Gesamtschritte des Tages − Schritte aus Sporteinheiten
- Grundumsatz = 370 + 21,6 × Magermasse (Katch-McArdle), ersatzweise Mifflin-St Jeor oder eigener Wert
- Defizit = Verbrauch − Gegessen; ca. 7.000 kcal ≈ 1 kg Körperfett

## Technik

React + TypeScript + Vite, Supabase (Login und Cloud-Speicher), GitHub Pages (Hosting).
Ohne Supabase-Daten in `src/config.ts` läuft die App im lokalen Modus (Daten nur im Browser).

- Datenbank-Tabellen: `supabase/schema.sql`
- Entwickeln: `npm install` und `npm run dev`
- Jeder Push auf `main` wird automatisch auf GitHub Pages veröffentlicht.

Die alte Gemini-Version liegt in `alt/`.
