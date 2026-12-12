import React from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Info,
  KeyRound,
  MessageSquareHeart,
  Play,
  Stethoscope,
  TrendingUp,
} from 'lucide-react';
import fachtagQrUrl from '../assets/fachtag-qr.svg';
import { hasReadyApiCredentials, isStandalone, unavailableKiMessage, useGameStore } from '../store/useGameStore';
import { LegalContent } from './LegalModal';
import { Badge, Button, Card } from './ui/primitives';

const FACHTAG_EVENT_URL = 'https://pt-pflege.kiwerkstatt.nrw';

export const StartScreen: React.FC = () => {
  const {
    scenarios,
    pastSessions,
    capabilities,
    byokEnabled,
    byokApiKey,
    byokVerified,
    setView,
    setSettingsOpen,
    startScenario,
    openPastSessionDebrief,
    loading,
  } = useGameStore();

  const hasReadyCreds = hasReadyApiCredentials({
    capabilities,
    byokEnabled,
    byokApiKey,
    byokVerified,
  });

  const finishedRuns = pastSessions.filter(
    (s) => s.status === 'COMPLETED' || s.status === 'FAILED'
  );
  const passedRuns = finishedRuns.filter((s) => s.passed);
  const bestPct =
    finishedRuns.length > 0
      ? Math.max(...finishedRuns.map((s) => s.percentage))
      : 0;

  const firstScenarioId = scenarios[0]?.id ?? 'scenario-1-mobilisation';

  return (
    <main className="mx-auto max-w-[1200px] space-y-6 px-4 py-8 lg:px-6">
      {/* Einladender, warmer Einstieg */}
      <Card className="overflow-hidden border-teal-200/80 bg-gradient-to-br from-[#eaf4f0] via-[#fffdf9] to-[#fdf3e3] p-6 text-stone-900 shadow-sm sm:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="teal">
                CareSim AI • Pflegeausbildung
              </Badge>
              <Badge tone={hasReadyCreds ? 'emerald' : 'amber'}>
                {hasReadyCreds ? 'Live-KI bereit' : isStandalone ? 'API-Key erforderlich' : 'KI nicht verfügbar'}
              </Badge>
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl">
              Pflegerische Handlungskompetenz im realistischen Patientendialog trainieren
            </h1>

            <p className="text-sm leading-relaxed text-stone-600">
              Lernen Sie zuerst Ihren Patienten kennen, führen Sie das Gespräch einfühlsam per
              Sprache oder Text, setzen Sie passende Maßnahmen um und werten Sie den Verlauf in
              Ruhe aus.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row lg:flex-col lg:min-w-[240px]">
            <Button
              size="lg"
              onClick={() => setView('scenarios')}
            >
              <BookOpen className="h-5 w-5" aria-hidden="true" />
              <span>Szenarien auswählen</span>
            </Button>

            <Button
              variant="outline"
              size="md"
              disabled={loading || scenarios.length === 0 || !hasReadyCreds}
              onClick={() => startScenario(firstScenarioId)}
              data-testid="start-training-btn"
              className="border-teal-300 bg-white/90 text-teal-900 hover:bg-teal-50"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              <span>Schnellstart (Fall 1)</span>
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSettingsOpen(true)}
              data-testid="hero-api-key-btn"
              className="text-stone-700 hover:bg-white/70"
            >
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              <span>{isStandalone ? (hasReadyCreds ? 'API-Key & Einstellungen' : 'OpenAI API-Key eingeben') : 'Einstellungen'}</span>
            </Button>
          </div>
        </div>
      </Card>

      {/* Pflicht-Hinweis bei fehlendem oder noch nicht geprüftem API-Key */}
      {!hasReadyCreds && (
        <Card
          className="border-2 border-amber-300 bg-amber-50 p-5 text-amber-950 shadow-sm"
          data-testid="api-key-required-banner"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-bold text-amber-950">
                <KeyRound className="h-4 w-4 text-amber-700" aria-hidden="true" />
                <span>{isStandalone ? 'OpenAI API-Schlüssel hinterlegen' : 'KI-Verbindung nicht verfügbar'}</span>
              </div>
              <p className="text-xs leading-relaxed text-amber-900">
                {isStandalone ? 'Bitte hinterlegen und testen Sie einen OpenAI API-Schlüssel in den Einstellungen.' : unavailableKiMessage}
              </p>
            </div>
            {isStandalone && <Button
              size="md"
              onClick={() => setSettingsOpen(true)}
              data-testid="banner-api-key-btn"
              className="shrink-0 bg-amber-600 text-white hover:bg-amber-700"
            >
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              <span>API-Key eingeben &amp; testen</span>
            </Button>}
          </div>
        </Card>
      )}

      {/* Klare 3-Schritt-Orientierung: Was ist möglich? */}
      <section aria-label="Trainingsablauf und Möglichkeiten">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <Card className="p-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal-100 text-xs font-bold text-teal-800">
                1
              </span>
              <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <MessageSquareHeart className="h-4 w-4 text-teal-700" aria-hidden="true" />
                <span>Sprechen oder schreiben</span>
              </div>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Kommunizieren Sie per Mikrofon, freier Texteingabe oder optionalen
              Gesprächsvorschlägen direkt mit dem Patientenavatar.
            </p>
          </Card>

          <Card className="p-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal-100 text-xs font-bold text-teal-800">
                2
              </span>
              <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <Stethoscope className="h-4 w-4 text-teal-700" aria-hidden="true" />
                <span>Sicher handeln &amp; prüfen</span>
              </div>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Führen Sie Kontrollen und Pflegemaßnahmen in der richtigen Reihenfolge durch –
              erhobene Vitalwerte erscheinen sofort in der Fallakte.
            </p>
          </Card>

          <Card className="p-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal-100 text-xs font-bold text-teal-800">
                3
              </span>
              <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <ClipboardCheck className="h-4 w-4 text-teal-700" aria-hidden="true" />
                <span>Dokumentieren &amp; auswerten</span>
              </div>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Verfassen Sie einen kurzen Pflegebericht und erhalten Sie eine regelbasierte
              Kompetenz- sowie KI-Empathie-Auswertung.
            </p>
          </Card>
        </div>
      </section>

      {/* Lernfortschritt & Übersicht abgeschlossener Trainings */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Bisheriger Lernfortschritt
              </h2>
              <TrendingUp className="h-5 w-5 text-teal-700" aria-hidden="true" />
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-xl bg-slate-50 p-3 border border-slate-200">
                <div className="text-2xl font-bold text-slate-900 font-mono">
                  {finishedRuns.length}
                </div>
                <div className="text-[11px] font-medium text-slate-500">Beendet</div>
              </div>
              <div className="rounded-xl bg-emerald-50 p-3 border border-emerald-200">
                <div className="text-2xl font-bold text-emerald-800 font-mono">
                  {passedRuns.length}
                </div>
                <div className="text-[11px] font-medium text-emerald-700">Bestanden</div>
              </div>
              <div className="rounded-xl bg-teal-50 p-3 border border-teal-200">
                <div className="text-2xl font-bold text-teal-800 font-mono">{bestPct}%</div>
                <div className="text-[11px] font-medium text-teal-700">Bestwert</div>
              </div>
            </div>
          </div>

          <p className="mt-4 text-xs leading-relaxed text-slate-500">
            Übungsstände werden lokal ohne Benutzerkonto gespeichert. Mikrofon-Audiodaten werden
            nicht aufgezeichnet.
          </p>
        </Card>

        <Card className="p-5 lg:col-span-8">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Übersicht abgeschlossener Trainings
            </h2>
            <Award className="h-5 w-5 text-teal-700" aria-hidden="true" />
          </div>

          {finishedRuns.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
              <p className="text-sm font-medium text-slate-700">
                Noch keine abgeschlossenen Durchläufe vorhanden.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Wählen Sie ein Pflegeszenario aus, um Ihre erste Auswertung hier zu vergleichen.
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-2.5 max-h-64 overflow-y-auto pr-1">
              {finishedRuns.slice(0, 8).map((run) => (
                <div
                  key={run.sessionId}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-semibold text-slate-900">
                        {run.scenarioTitle}
                      </span>
                      <Badge tone={run.passed ? 'emerald' : 'rose'}>
                        {run.passed ? (
                          <>
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            Bestanden
                          </>
                        ) : (
                          'Nicht bestanden'
                        )}
                      </Badge>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      {run.traineeName ? `${run.traineeName} • ` : ''}
                      {new Date(run.startedAt).toLocaleString('de-DE')}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right font-mono">
                      <div className="text-sm font-bold text-slate-900">
                        {run.score} / {run.maxScore} XP
                      </div>
                      <div className="text-[11px] text-slate-500">{run.percentage}%</div>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openPastSessionDebrief(run.sessionId)}
                    >
                      Auswertung
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card className="p-5 sm:p-6 bg-[#fffdf9]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 mb-2">
          <div className="flex items-center gap-2">
            <Info className="h-4 w-4 text-teal-700" aria-hidden="true" />
            <h2 className="text-sm font-bold text-slate-900">
              Projektträger, Impressum &amp; rechtliche Hinweise
            </h2>
          </div>
          <Badge tone="teal">KI.Werkstatt Ausbildung NRW</Badge>
        </div>
        <div className="pt-2">
          <LegalContent />
        </div>
      </Card>

      <div className="flex flex-col items-center gap-3 pt-4 text-center sm:pt-6">
        <img
          src={fachtagQrUrl}
          alt="QR-Code zur Fachtag-Webseite von CareSim AI (pt-pflege.kiwerkstatt.nrw)"
          width={220}
          height={220}
          className="h-auto w-[220px] max-w-full rounded-xl bg-white p-1 shadow-xs sm:w-60"
        />
        <a
          href={FACHTAG_EVENT_URL}
          className="break-all text-xl font-bold text-teal-900 underline underline-offset-4 hover:text-teal-700 sm:text-2xl"
        >
          pt-pflege.kiwerkstatt.nrw
        </a>
      </div>
    </main>
  );
};
