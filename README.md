# CareSim AI – Interaktive Pflegesimulation mit Echtzeit-Sprachavatar & Gamification

**CareSim AI** ist eine lokal ausführbare Webanwendung für die Pflegeausbildung. Lernende üben in einer geschützten Trainingsumgebung realitätsnahe Gespräche mit virtuellen Patientinnen und Patienten, treffen pflegerische Entscheidungen, führen Beobachtungen durch, dokumentieren den Verlauf und erhalten eine transparente, regelbasierte Auswertung über fünf Kompetenzbereiche.

> **Wichtiger Fach- und Einsatzhinweis:** Alle in CareSim AI enthaltenen Fälle, Personenprofile, Vitalwerte und Bewertungsregeln sind **fiktive Ausbildungsbeispiele (nicht klinisch freigegeben)**. Vor dem Einsatz in der realen Pflegeausbildung müssen Inhalte und Schwellenwerte durch qualifizierte Pflegepädagoginnen, Pflegepädagogen oder Praxisanleitende geprüft werden. Die Anwendung ersetzt keine fachliche Anleitung, ärztliche Anordnung oder einrichtungsspezifische Standards.

---

## Funktionsübersicht (ehrlicher Implementierungsstand)

| Bereich | Funktionsumfang | Benötigte Zugangsdaten |
| --- | --- | --- |
| **Live-Sprachdialog (OpenAI Realtime API)** | Verpflichtender KI-Patientendialog über bidirektionalen Fastify-WebSocket-Relay (`gpt-realtime`, `gpt-realtime-mini`) sowie Text-Turn-KI (`gpt-4.1-mini`), mit altersgerechten OpenAI-Stimmen (`shimmer`, `ash`, `echo`, `sage`, `alloy`), 24-kHz-PCM-Mikrofonstreaming, 24-kHz-PCM-Audioausgabe, Unterbrechungen (*Barge-in*), Live-Transkription und abgesichertem Function Calling (`report_communication_intent`). | **Verpflichtend:** `OPENAI_API_KEY` im Server oder ein in der UI verifizierter Browser-API-Schlüssel (BYOK) |
| **Regelwerk & KI-Empathie-Evaluation** | Vier Pflegeszenarien mit deterministischer XP-/Kompetenzbewertung (Vorbedingungen, Alternativregeln, Vitalwerte-Befunde, kritische Fehler, Pflegedokumentation) sowie verpflichtender strukturierter KI-Empathie-Auswertung mit Einzelbegründungen (`evaluateEmpathyAndCommunication` über OpenAI Chat Completions ohne stillen Regel-Fallback). Persistenz in `data/sessions.json`. | Gültiger OpenAI API-Schlüssel (Server oder verifizierter BYOK) |
| **Patientenavatar-System** | Auswechselbare Renderer-Architektur (`AvatarRendererProps` / `AvatarStage`) mit lautstärkegesteuertem 2D-Patientenavatar sowie zustandsabhängigen Blick-/Emotionsdarstellungen (keine echte Phonem-Lippensynchronisation). | Keine zusätzlichen Zugangsdaten |

---

## Architektur & Projektstruktur

Monorepo mit NPM Workspaces:

- `packages/shared` (`@caresim/shared`):
  - Typisierte Domänenmodelle (`types.ts`), Zod-Validierungsschemas (`schemas.ts`)
  - Deterministische Bewertungs- und Zustandsmaschine (`engine.ts`) inkl. Event-Replay, Alternativgruppen-Kappung (`alternativeGroupCap`), Pflicht-Sicherheitsflags und kritischer Abbruchregeln
  - Versionierte Pflegeszenarien (`scenarios/scenario1-mobilisation.ts`, `scenarios/scenario2-postop-pain.ts`, `scenarios/scenario3-copd-dyspnea.ts`, `scenarios/scenario4-dementia-agitation.ts`)
  - Systemprompt-Generator und Gemini-Tool-Deklaration (`prompts.ts`)
- `apps/server` (`@caresim/server`):
  - Fastify-API-Server + `@fastify/websocket`-Relay (`app.ts`, `index.ts`)
  - Atomare lokale JSON-Sitzungspersistenz (`storage/sessionStore.ts` → standardmäßig `data/sessions.json`)
  - Gemini Live Bridge (`live/geminiLiveBridge.ts`) inkl. altersgerechter Stimmauswahl & Gemini Text-Evaluation (`live/geminiTextClient.ts`: Text-Chat, strukturierte KI-Empathie-Evaluation mit Begründung & narrative Lernzusammenfassung; ohne Offline-Fallback)
- `apps/web` (`@caresim/web`):
  - React 19 + TypeScript + Vite + Tailwind CSS v4 + Zustand + Lucide Icons
  - Barrierearme UI-Komponenten, `ProgressiveAudioEngine` (16-kHz-Capture + 24-kHz-Wiedergabe), `Mp4StreamPlayer`, `AvatarStage`, `StartScreen`, `ScenarioSelection`, `SimulationWorkspace`, `DebriefingScreen`, `SettingsModal`
- `e2e/`: Playwright End-to-End-Tests gegen den real gebauten Server & Client

---

## Enthaltene Szenarien (fiktive Trainingsbeispiele)

1. **`scenario-1-mobilisation` – Schwindel bei der Mobilisation (Einsteiger):**
   Bewohnerin Frau G. W. (79 J.) klagt beim ersten Aufrichten nach zweitägiger Bettruhe über akuten Schwindel. Trainingsschwerpunkte: sofortige Sturzprävention, Vitalzeichenkontrolle (`RR 92/58 mmHg`, `Puls 104/min`), Trinkmengen- und Medikationsanamnese, Umgebungscheck, schluckweise Flüssigkeit nach Absicherung, Fachkraft-Eskalation und Pflegedokumentation.
2. **`scenario-2-postop-pain` – Patient mit Schmerzen und Angst nach OP (Fortgeschritten):**
   Patient Herr T. K. (58 J.) am 1. postoperativen Tag mit starken Schmerzen und Verunsicherung. Trainingsschwerpunkte: empathische Deeskalation, systematisches Schmerzassessment (NRS), Verband- und Atemkontrolle, Lagerungsentlastung, klare Einhaltung des pflegerischen Zuständigkeitsbereichs (eigenmächtige Schmerzmittelgabe führt sofort zu einem kritischen Fehler) sowie strukturierte Übergabe.
3. **`scenario-3-copd-dyspnea` – Akute Atemnot und Erstickungsangst bei COPD (Fortgeschritten):**
   Patient Herr H. M. (72 J.) gerät nach dem Toilettengang in akute Sprechdyspnoe (`SpO₂ 87 %`, `AF 26/min`) und Panik. Trainingsschwerpunkte: atemsynchrone Beruhigung, Kutschersitz, dosierte Lippenbremse, Inhalationsanamnese, sofortige Fachkraftalarmierung sowie Vermeidung eigenmächtiger High-Flow-O₂-Gabe oder flacher Lagerung.
4. **`scenario-4-dementia-agitation` – Nächtliche Unruhe und Verwirrtheit bei Demenz (Anspruchsvoll):**
   Bewohnerin Frau E. L. (84 J.) irrt abends suchend und weinerlich über den Flur und drängt nach Hause. Trainingsschwerpunkte: einfühlsame Validation statt schroffer Konfrontation, Erkennen körperlicher Ursachen (Harndrang, `37,6 °C` als Infekt-/Delirhinweis), reizarme Begleitung ohne freiheitsentziehende Maßnahmen sowie strukturierte Übergabe.

---

## Voraussetzungen & Lokale Installation

- **Node.js** `>= 22` (getestet mit Node `v24.22.2` und npm `11.19.1`)
- Optional für E2E-Browsertests: **Google Chrome** (`/Applications/Google Chrome.app` unter macOS)

```bash
# 1. Abhängigkeiten installieren
npm install

# 2. Optional: Umgebungsvariablen für Live-KI / Vertex AI vorbereiten
cp .env.example .env
```

---

## Umgebungsvariablen (`.env`)

Ohne gültigen API-Schlüssel in `.env` oder einen in der App unter **„Einstellungen“** erfolgreich getesteten Browser-API-Schlüssel sind der Start neuer Simulationen und die KI-Empathie-Auswertung gesperrt (kein Offline-Fallback).

| Variable | Standard | Beschreibung |
| --- | --- | --- |
| `PORT` | `3001` | Port des Fastify-Backends |
| `HOST` | `127.0.0.1` | Bind-Adresse des Servers (für externen Serverzugriff / Reverse-Proxy ggf. `0.0.0.0`) |
| `CARESIM_DATA_FILE` | `data/sessions.json` | Pfad zur lokalen JSON-Sitzungsdatei |
| `OPENAI_API_KEY` | *(leer)* | OpenAI API-Schlüssel im Backend (empfohlen für Server-Betrieb) |
| `OPENAI_LIVE_MODEL` | `gpt-realtime` | Modellname für OpenAI Realtime WebSocket-Sitzungen |
| `OPENAI_TEXT_MODEL` | `gpt-4.1-mini` | Modell für KI-Chat, KI-Empathie-Evaluation & optionale narrative Lernzusammenfassung |

> **Sicherheitshinweis zur BYOK-Einstellung:** In den App-Einstellungen existiert eine explizite Opt-in-Option (*Own Key / BYOK*), die einen lokal eingegebenen API-Schlüssel ausschließlich temporär im `sessionStorage` des Browsers hält. Für den Produktivbetrieb sollten API-Schlüssel **niemals** im Browser gespeichert, sondern ausschließlich in der serverseitigen `.env` hinterlegt werden.

---

## Lokal starten

### Entwicklungsmodus (Backend + Vite Dev Server parallel)

```bash
npm run dev
```

- Frontend: `http://localhost:5173` (leitet `/api` und `/ws` per Proxy an `http://127.0.0.1:3001` weiter)
- Backend: `http://127.0.0.1:3001`

### Produktionsnaher Einzelprozess (`npm run build && npm start`)

```bash
npm run build
npm start
```

Der gebaute Fastify-Server liefert anschließend API, WebSockets und das gebaute Frontend (`apps/web/dist`) gemeinsam unter `http://127.0.0.1:3001` aus.

---

## Tests & Qualitätsprüfungen

```bash
# TypeScript-Typprüfung über alle Workspaces (@caresim/shared, @caresim/server, @caresim/web)
npm run typecheck

# Produktiv-Build aller Pakete
npm run build

# Unit-, Engine-, Backend- und React-Testing-Library-Tests (Vitest)
npm test

# End-to-End-Tests mit Playwright (baut die App und testet gegen den realen Server)
npm run test:e2e
```
