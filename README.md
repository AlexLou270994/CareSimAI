# CareSim AI – Interaktive Pflegesimulation mit Echtzeit-Sprachavatar & Gamification

**CareSim AI** ist eine lokal ausführbare Webanwendung für die Pflegeausbildung. Lernende üben in einer geschützten Trainingsumgebung realitätsnahe Gespräche mit virtuellen Patientinnen und Patienten, treffen pflegerische Entscheidungen, führen Beobachtungen durch, dokumentieren den Verlauf und erhalten eine transparente, regelbasierte Auswertung über fünf Kompetenzbereiche.

> **Wichtiger Fach- und Einsatzhinweis:** Alle in CareSim AI enthaltenen Fälle, Personenprofile, Vitalwerte und Bewertungsregeln sind **fiktive Ausbildungsbeispiele (nicht klinisch freigegeben)**. Vor dem Einsatz in der realen Pflegeausbildung müssen Inhalte und Schwellenwerte durch qualifizierte Pflegepädagoginnen, Pflegepädagogen oder Praxisanleitende geprüft werden. Die Anwendung ersetzt keine fachliche Anleitung, ärztliche Anordnung oder einrichtungsspezifische Standards.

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

## Betrieb für Fabian

Voraussetzungen sind Docker Engine 28 oder neuer, Docker Compose ab 2.24, ein OpenAI-Projektschlüssel und ein HTTPS-Reverse-Proxy mit zentraler Authentifizierung. Der Dienst läuft als einzelner Node-24-LTS-Prozess und liefert Frontend, API und WebSocket auf Containerport **3001** aus. Compose bindet ihn an **127.0.0.1:8083**. Der Start benötigt keine Internetverbindung zu OpenAI, der Build benötigt Zugriff auf Docker Hub und die npm-Registry. [Docker-Portbindung](https://docs.docker.com/engine/network/port-publishing/)

1. Den freigegebenen Repository-Stand übernehmen, im Projektstamm einmalig `cp .env.example .env` und `chmod 600 .env` ausführen.
2. Das Profil unten übernehmen, dann `OPENAI_API_KEY` und `CARESIM_PUBLIC_ORIGIN` ausfüllen. Die Origin ist die öffentliche HTTPS-Adresse ohne abschließenden Schrägstrich.
3. `docker compose config -q` und `docker compose up -d --build --wait` ausführen.
4. `curl -fsS http://127.0.0.1:8083/api/health` muss HTTP 200 und `ok: true` liefern. `capabilities.hasGeminiApiKey` ist der historische Feldname für „OpenAI-Key gesetzt“. Der Check ruft OpenAI nie auf und prüft keine Modellrechte.
5. HTTPS und Authentifizierung vor der Freigabe prüfen. Über die öffentliche Adresse einen Textdialog, Mikrofon und Sprachausgabe sowie eine abgeschlossene KI-Auswertung mit fiktiven Daten testen. Aus einem zweiten angemeldeten Browser darf die fremde Sitzung auch mit bekannter ID nicht abrufbar sein.

`docker compose stop` stoppt den Dienst. `docker compose restart` startet ihn mit seiner bisherigen Konfiguration neu. Nach einer Änderung der `.env` `docker compose up -d --wait` ausführen, nach Übernahme eines freigegebenen Updates `docker compose up -d --build --wait`. Das benannte Volume `sessions` übersteht Stop, Neustart und Update. Eine Instanz darf auf das Volume schreiben.

### Reverse Proxy

- Den gesamten HTTPS-Virtual-Host authentifizieren. Insbesondere `/api/sessions`, `/api/sessions/:id`, deren POST-Unterpfade `/events`, `/chat`, `/transcript`, `/debrief` und `/ws/live/:sessionId` schützen. Statische Dateien und `/api/scenarios` gehören zur selben Origin. `/api/health` kann ausschließlich für internes Monitoring erreichbar bleiben.
- WebSocket-Upgrade über HTTP/1.1 unterstützen, Browser-`Origin` und Cookies weitergeben und HTTP-Antworten der Sitzungs-API nicht zwischenspeichern. Mindestens 120 Sekunden öffentliches Proxy-Timeout für wartende HTTP-KI-Anfragen einplanen. Für WebSockets Ping/Pong passieren lassen, mindestens 75 Sekunden Leerlauf-Timeout und kein hartes Limit unter der konfigurierten Live-Dauer. Mikrofonzugriff für die eigene HTTPS-Origin erlauben. Die UI wählt bei HTTPS automatisch `wss:`.
- Bei einem Proxy direkt auf dem Host ist das Backend `http://127.0.0.1:8083`. Bei einem containerisierten Proxy die `ports`-Veröffentlichung entfernen, beide Services an ein gemeinsames internes Netz für den Proxy-Zugriff anschließen und `http://caresim:3001` verwenden. Der App-Container benötigt weiterhin ausgehendes HTTPS/WSS zu `api.openai.com`. Das Backend vertraut keinen `X-Forwarded-*`-Headern. Origin-Prüfung und Sitzungs-Cookie ergänzen den vorgelagerten Zugriffsschutz.
- Vor der Freigabe von einem anderen Rechner prüfen, dass 8083 nicht erreichbar ist und ein nicht angemeldeter Client am Proxy mit HTTP- und WebSocket-Anfragen abgewiesen wird. Der Zugriffsschutz auf dem Universitätsserver ist eine Freigabebedingung.

### ENV-Profil für den Fachtag am 15.12.2026

Die [.env.example](.env.example) enthält die konservativen Standardwerte. Der folgende Block ist für 40 aktive Teilnehmende mit Reserve bis 50 vorgesehen. Für CareSim 1 vCPU und 512 MiB reservieren. Bei gleichzeitigem Betrieb des Backstuben-Assistenten sind nach den lokalen Tests 2 vCPU und 1 GiB für beide App-Container zusammen ein Startwert. Proxy und Betriebssystem brauchen eigenen Spielraum. Compose erzwingt `CARESIM_MODE=server`, die interne Bindung, Port und Datenpfad. `CARESIM_HTTP_RPM` zählt alle API-Zugriffe außer Health über ein gleitendes Minutenfenster. `CARESIM_LIVE_STARTS_RPM` zählt zugelassene Sprachverbindungen einschließlich Wiederverbindungen. Der Server hält KI-Anfragen pro Simulation einzeln und weist zusätzliche Anfragen bei voller Warteschlange verständlich ab. Sprachverbindungen werden nur auf Wunsch geöffnet und nach Ablauf oder Trennung freigegeben.

```dotenv
OPENAI_API_KEY=
OPENAI_TEXT_MODEL=gpt-4.1-mini
OPENAI_EVALUATION_MODEL=gpt-4.1-mini
OPENAI_TRANSCRIPTION_MODEL=gpt-4o-transcribe
OPENAI_LIVE_MODEL=gpt-realtime
OPENAI_TEXT_FALLBACK_MODEL=
OPENAI_LIVE_FALLBACK_MODEL=
CARESIM_MODE=server
HOST=0.0.0.0
PORT=3001
CARESIM_PUBLIC_ORIGIN=
CARESIM_DATA_FILE=/app/data/sessions.json
CARESIM_SESSION_TTL_MIN=120
CARESIM_RESULT_TTL_HOURS=24
CARESIM_MAX_SESSIONS=250
CARESIM_HTTP_RPM=1200
CARESIM_AI_CONCURRENCY=20
CARESIM_AI_QUEUE_SIZE=64
CARESIM_AI_QUEUE_TIMEOUT_MS=25000
CARESIM_CHAT_TIMEOUT_MS=15000
CARESIM_EVALUATION_TIMEOUT_MS=25000
CARESIM_LIVE_CONCURRENCY=20
CARESIM_LIVE_STARTS_RPM=60
CARESIM_LIVE_DURATION_MIN=20
CARESIM_LIVE_HANDSHAKE_MS=8000
```

### Modelle und tatsächliche Anfragepfade

| Funktion | Modell am Fachtag | Schnittstelle und angekündigte Abschaltung |
| --- | --- | --- |
| Patientenrolle per HTTP-Text und Erkennung der Gesprächsabsicht | `gpt-4.1-mini` | `POST /v1/chat/completions`, 14.01.2027 |
| Empathie und optionale narrative Rückmeldung | `gpt-4.1-mini`, separat konfigurierbar | Derselbe Endpunkt, 14.01.2027 |
| Sprache und Text bei aktiver Sprachverbindung, einschließlich Intent-Tool | `gpt-realtime` | GA-WebSocket `/v1/realtime`, 20.01.2027 |
| Deutsche Mikrofontranskription | `gpt-4o-transcribe` | Realtime-Sitzung, 26.02.2027 |

Die Standardwerte bewahren die Modelle des Prototyps für den Fachtag. Für den Weiterbetrieb rechtzeitig vor den Terminen ein kompatibles Modell je Schnittstelle mit Text, JSON-Auswertung, PCM, Transkription und Tool-Calls prüfen. Die offizielle Liste empfiehlt für Text `gpt-6-luna` und für Realtime `gpt-realtime-2.1`. Auch das Ersatzmodell für die integrierte Transkription muss im konkreten Realtime-Setup geprüft werden. Die Vorschau-Realtime-Modelle sind bereits abgeschaltet. [OpenAI-Abschaltungen](https://developers.openai.com/api/docs/deprecations), [OpenAI Realtime](https://developers.openai.com/api/docs/guides/realtime-conversations)

Pflegeaktionen, Befunde, Vitalwerte, Punkte und die fachliche Bestehensentscheidung laufen deterministisch ohne Upstream-Aufruf. Ein HTTP-Textbeitrag umfasst eine Completion für Rolle und Intent. Eine Abschlussbewertung umfasst einen separaten Aufruf mit dem Transkript und der Ausführung der Maßnahmen. Die narrative Zusammenfassung ist eine optionale zusätzliche API-Funktion. Bei aktiver Sprachverbindung läuft getippter Dialog über denselben Sprach-WebSocket. Realtime kann pro Gesprächsschritt nach einem Tool-Aufruf eine weitere Antwort erzeugen. Der 2D-Avatar und der Audioplayer laufen im Browser, das Backend leitet 24-kHz-PCM und Transkriptionsereignisse weiter. Die Browser-Sprachausgabe für HTTP-Text hängt von den installierten Stimmen ab.

Der Server-Build verwendet relative API-Pfade und hat weder Schlüsselverwaltung im Browser noch direkte KI-Verbindungen. Ein konfigurierter Modell-Fallback wird im Server nur bei einem fehlenden Modell versucht. Das separate Standalone-Artefakt aus `npm run build:pages` nutzt den eigenen, temporären Schlüssel des jeweiligen Browsers. Die Einzeldatei erwartet bei der Veröffentlichung die Logo-Dateien unter `logos/`, wie im vorhandenen Upload-Verzeichnis. Den Pages-Build in einer Kopie ausführen, wenn die versionierte `github-pages/index.html` erhalten bleiben soll.

### OpenAI-Kapazität

Planungsannahmen je Spitzenminute sind zwei HTTP-Textbeiträge je Textperson, ein möglicher gemeinsamer Abschluss und bis zu fünf zusätzliche HTTP-Textbeiträge von Sprachpersonen nach Umstieg auf Text. Als Rechenwerte gelten 4.000 Eingabetokens pro Textbeitrag und 8.000 Eingabetokens pro Auswertung. Der Server begrenzt die Ausgabe auf 280 beziehungsweise 2.048 Tokens. Lange Gespräche können die geschätzten Auswertungseingaben überschreiten. Die Tabelle nimmt vorsichtshalber an, dass alle Abschlüsse in dieselbe Minute fallen.

| Profil | HTTP-Text + gleichzeitige Auswertungen | Geschätzte HTTP-Eingabetokens/min | Maximale angeforderte HTTP-Ausgabetokens/min | Realtime parallel |
| --- | ---: | ---: | ---: | ---: |
| 40 Text | 80 + 40 = 120 | 640.000 | 104.320 | 0 |
| 50 Text | 100 + 50 = 150 | 800.000 | 130.400 | 0 |
| 30 Text und 10 Sprache | 65 + 40 = 105 | 580.000 | 100.120 | 10 |
| 30 Text und 20 Sprache | 65 + 50 = 115 | 660.000 | 120.600 | 20 |

Für Sprache ergibt ein Beispiel mit je 20 Sekunden Eingabe und Ausgabe pro aktiver Minute etwa 200 neue Audio-Eingabetokens und 400 neue Audio-Ausgabetokens pro Verbindung. Bei 20 Verbindungen sind das 4.000 bzw. 8.000 pro Minute, zuzüglich Wiederverwendung des Gesprächskontexts, Textanteilen, Tools und getrennter Transkription. Kontingente und Kosten im Projekt-Dashboard anhand eines echten, kurzen Probelaufs prüfen. [OpenAI-Sprachkosten](https://developers.openai.com/api/docs/guides/voice-latency-cost?voice-api=realtime), [OpenAI-Preise](https://developers.openai.com/api/docs/pricing)

Fabian prüft für den Schlüssel Projekt- und Organisationsgrenzen, Modellfreigaben, Text-RPM/TPM, Audio- und Transkriptionskontingente, Realtime-Parallelität, Starts und Ausgabenlimit. Falls Anwendungen ein gemeinsames Kontingent nutzen, zum CareSim-Spitzenwert den tatsächlich gemessenen KI-Bedarf des Backstuben-Assistenten addieren. Dessen Referenz von 360 HTTP-Anfragen/min ist eine Anwendungsgrenze. Bei voller gleichzeitiger Nutzung sind nach den beiden lokalen Profilen bis zu **44 parallele HTTP-KI-Anfragen** und **40 parallele Sprachverbindungen** möglich. Die beiden lokalen Startgrenzen addieren sich rechnerisch auf 120/min. Eine Budgetwarnung lässt den Verkehr weiterlaufen. Die Plattform bietet je nach Konfiguration zusätzlich eine ausgabenbezogene Durchsetzung. [OpenAI-Ratenlimits](https://developers.openai.com/api/docs/guides/rate-limits), [OpenAI-Projektverwaltung](https://help.openai.com/en/articles/9186755-managing-projects-in-the-api-platform)

### Daten und Betrieb

- Auf dem Server speichert das Volume optionalen Ausbildungsnamen, Szenariozustand, Eingaben, Pflegedokumentation, Gesprächstranskripte, Bewertung und Zeitpunkte in einer atomar ersetzten JSON-Datei. Die Besitzerzuordnung basiert auf dem Hash eines zufälligen `HttpOnly`-Cookies mit `SameSite=Strict` und bei öffentlichem HTTPS zusätzlich `Secure`. Getrennte Browserprofile sind bei gemeinsam genutzten Geräten erforderlich. Der Browser speichert seinen optionalen Namenseintrag lokal. Dieser lässt sich durch Leeren des Namensfelds oder über die Browser-Sitedaten löschen.
- Aktive und abgebrochene Durchläufe laufen standardmäßig nach 120 Minuten ab Start aus. Abgeschlossene Ergebnisse bleiben 24 Stunden ab Abschluss. Der Server bereinigt beim Start und minütlich. Einzelne gespeicherte Serverdurchläufe lassen sich über die Anwendung nicht löschen. Für vorzeitige Löschung kann der Betreiber im gestoppten Zustand die Sitzungsdatei bzw. das dedizierte Volume gemäß Datenfreigabe löschen. Bestehende Dateien aus älteren Installationen enthalten keine verifizierbare Browser-Zuordnung. Bei einer Übernahme bleiben solche Datensätze im regulären Servermodus außerhalb der Besucheransicht und unterliegen der Aufbewahrungsfrist.
- OpenAI erhält die Gesprächsinhalte und den relevanten Übungszustand für Text und Auswertung sowie den Mikrofonstream der aktivierten Sprachverbindung. Der optionale Namenseintrag als separates Feld bleibt in der Anwendung. Namen oder andere Angaben, die in Gespräch oder Dokumentation eingegeben werden, können Bestandteil des Upstream-Inhalts werden. CareSim speichert keine Audioaufnahmen. Der Server schreibt keine Gesprächsinhalte, Schlüssel oder Rohfehler des Anbieters in Anfragelogs.
- Die Projektverantwortlichen klären Erforderlichkeit des Ausbildungsnamens, Aufbewahrung, Informationen für Teilnehmende sowie OpenAI-Verarbeitung, institutionelle Vertrags- und Projekteinstellungen. Für Demonstrationen fiktive Angaben verwenden.

Die [lokale Abnahme](docs/abnahme-2026-12-12.md) enthält Funktionsmatrix, Lastmessungen und Freigabestatus.

### Lokal entwickeln und prüfen

```bash
npm ci
npm run build
npm run typecheck
npm test
npm run test:e2e
node scripts/load-test.mjs
node scripts/load-test.mjs --duration=600
npm audit
npm audit --omit=dev
docker compose config -q
```

`npm run dev` startet Vite auf Port 5173 mit API- und WebSocket-Proxy zum lokalen Server. `npm start` liefert nach dem Build denselben Servermodus auf Port 3001. Playwright verwendet installiertes Chrome. Die Testskripte starten einen lokalen HTTP-/WebSocket-Upstream ausschließlich mit fiktiven Daten und einem synthetischen Testwert.
