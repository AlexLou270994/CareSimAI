import React from 'react';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  KeyRound,
  Play,
  ShieldAlert,
  UserRound,
} from 'lucide-react';
import { hasReadyApiCredentials, isStandalone, unavailableKiMessage, useGameStore } from '../store/useGameStore';
import { Badge, Button, Card, CollapsibleSection } from './ui/primitives';

export const ScenarioSelection: React.FC = () => {
  const {
    scenarios,
    pastSessions,
    capabilities,
    byokEnabled,
    byokApiKey,
    byokVerified,
    startScenario,
    setView,
    setSettingsOpen,
    loading,
  } = useGameStore();

  const hasReadyCreds = hasReadyApiCredentials({
    capabilities,
    byokEnabled,
    byokApiKey,
    byokVerified,
  });

  const getPersonalBest = (scenarioId: string): number | null => {
    const runs = pastSessions.filter(
      (s) =>
        s.scenarioId === scenarioId &&
        (s.status === 'COMPLETED' || s.status === 'FAILED')
    );
    if (runs.length === 0) return null;
    return Math.max(...runs.map((r) => r.score));
  };

  return (
    <main className="mx-auto max-w-[1200px] space-y-6 px-4 py-8 lg:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setView('start')}
            className="mb-1.5 -ml-2"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Zurück zur Übersicht</span>
          </Button>
          <h1 className="text-2xl font-bold text-slate-900">
            Trainingsszenarien auswählen
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Wählen Sie einen fiktiven Pflegefall. Details zu Lernzielen können Sie bei Bedarf
            direkt an der jeweiligen Karte aufklappen.
          </p>
        </div>

        <Button
          variant={hasReadyCreds ? 'outline' : 'secondary'}
          size="sm"
          onClick={() => setSettingsOpen(true)}
        >
          <KeyRound className="h-4 w-4" aria-hidden="true" />
          <span>{isStandalone ? (hasReadyCreds ? 'API-Key aktiv' : 'OpenAI API-Key eingeben') : 'Einstellungen'}</span>
        </Button>
      </div>

      {!hasReadyCreds && (
        <Card
          className="border-2 border-amber-300 bg-amber-50 p-4 text-amber-950"
          data-testid="scenarios-api-key-gate"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5 text-xs">
              <p className="font-bold">
                {isStandalone ? 'OpenAI API-Schlüssel zum Starten erforderlich' : 'KI-Verbindung nicht verfügbar'}
              </p>
              <p className="text-amber-900">
                {isStandalone ? 'Bitte geben Sie einen API-Schlüssel in den Einstellungen ein und testen Sie die Verbindung.' : unavailableKiMessage}
              </p>
            </div>
            {isStandalone && <Button
              size="sm"
              onClick={() => setSettingsOpen(true)}
              className="bg-amber-600 text-white hover:bg-amber-700"
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              <span>API-Key eingeben &amp; testen</span>
            </Button>}
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {scenarios.map((scenario) => {
          const best = getPersonalBest(scenario.id);
          return (
            <Card
              key={scenario.id}
              className="flex flex-col justify-between p-5 sm:p-6 transition-all hover:border-teal-300 hover:shadow-md"
            >
              <div className="space-y-3.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      tone={
                        scenario.difficulty === 'Einsteiger'
                          ? 'teal'
                          : scenario.difficulty === 'Anspruchsvoll'
                          ? 'amber'
                          : 'sky'
                      }
                    >
                      {scenario.difficulty}
                    </Badge>
                    <Badge tone="neutral">{scenario.estimatedScope}</Badge>
                    <Badge tone="neutral">
                      <UserRound className="h-3 w-3" aria-hidden="true" />
                      {scenario.patientProfile.patientCode}, {scenario.patientProfile.age} J.
                    </Badge>
                  </div>

                  {best !== null && (
                    <Badge tone="emerald" className="shrink-0">
                      <Award className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Bestwert: {best} / 100 XP</span>
                    </Badge>
                  )}
                </div>

                <h2 className="text-lg font-bold text-slate-900 sm:text-xl">
                  {scenario.title}
                </h2>

                <p className="text-sm leading-relaxed text-slate-600">
                  {scenario.shortDescription}
                </p>

                <div className="rounded-xl border border-teal-200/80 bg-teal-50/45 px-3 py-2 text-xs text-slate-700">
                  <span className="font-bold text-teal-950">Ziel: </span>
                  <span>{scenario.learningObjectives[0]}</span>
                </div>

                <CollapsibleSection
                  title={`Alle Lernziele & Fachhinweis (${scenario.learningObjectives.length})`}
                  className="rounded-xl border-slate-200 bg-slate-50/70 shadow-none"
                >
                  <div className="space-y-3">
                    <ul className="space-y-1.5">
                      {scenario.learningObjectives.map((obj, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2 text-xs text-slate-700"
                        >
                          <CheckCircle2
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-700"
                            aria-hidden="true"
                          />
                          <span>{obj}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="rounded-lg border border-amber-200 bg-amber-50/80 p-2.5 text-[11px] text-amber-900">
                      <div className="flex items-start gap-2">
                        <ShieldAlert
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700"
                          aria-hidden="true"
                        />
                        <div>
                          <span className="font-semibold">Fachhinweis: </span>
                          {scenario.clinicalDisclaimer}
                        </div>
                      </div>
                    </div>
                  </div>
                </CollapsibleSection>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100">
                <Button
                  disabled={loading || !hasReadyCreds}
                  onClick={() => startScenario(scenario.id)}
                  className="w-full"
                  data-testid={`start-${scenario.id}`}
                >
                  {hasReadyCreds ? (
                    <>
                      <Play className="h-4 w-4" aria-hidden="true" />
                      <span>Szenario starten</span>
                    </>
                  ) : (
                    <>
                      <KeyRound className="h-4 w-4" aria-hidden="true" />
                      <span>{isStandalone ? 'API-Key erforderlich (Einstellungen)' : 'KI nicht verfügbar'}</span>
                    </>
                  )}
                </Button>
              </div>
            </Card>
          );
        })}
      </div>
    </main>
  );
};
