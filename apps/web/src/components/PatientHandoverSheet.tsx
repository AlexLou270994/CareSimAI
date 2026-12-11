import React, { useEffect } from 'react';
import {
  ArrowLeft,
  Clock,
  HeartHandshake,
  MapPin,
  Play,
  Sparkles,
  X,
} from 'lucide-react';
import { translatePatientState, type GameState, type ScenarioDefinition } from '@caresim/shared';
import { SimplifiedPatientAvatarRenderer } from '../avatar/SimplifiedPatientAvatarRenderer';
import { useGameStore } from '../store/useGameStore';
import { Badge, Button, Card } from './ui/primitives';

interface PatientHandoverBodyProps {
  scenario: ScenarioDefinition;
  patientState: GameState['patientState'];
}

/**
 * Ruhige, persönliche Übergabekarte mit Patientenportrait und den wichtigsten
 * Eckdaten für den schnellen Überblick vor und während des Gesprächs.
 */
export const PatientHandoverBody: React.FC<PatientHandoverBodyProps> = ({
  scenario,
  patientState,
}) => {
  const { patientProfile, handoverMeta } = scenario;
  const startSymptoms = scenario.observableSymptoms.filter((s) => s.visibleAtStart);

  const patientTone =
    patientState === 'DETERIORATING'
      ? 'rose'
      : patientState === 'ANXIOUS' || patientState === 'NEEDS_ASSISTANCE'
      ? 'amber'
      : patientState === 'IMPROVING'
      ? 'emerald'
      : 'teal';

  return (
    <div className="space-y-4">
      {/* Persönliche Vorstellung mit Portrait */}
      <div className="flex flex-col gap-4 rounded-2xl border border-stone-200/80 bg-gradient-to-br from-[#f3ece0] via-[#fffdf9] to-[#eaf3ef] p-4 sm:flex-row sm:items-center">
        <div className="shrink-0 self-center sm:self-auto">
          <SimplifiedPatientAvatarRenderer
            compact
            patientProfile={patientProfile}
            patientState={patientState}
            speechState="idle"
            audioLevel={0}
            subtitleText=""
            isMuted={false}
          />
        </div>

        <div className="flex-1 space-y-2 text-center sm:text-left">
          <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-between">
            <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <span className="text-[11px] font-semibold text-teal-800">
                Patientenblatt · Übergabe
              </span>
              <Badge tone="neutral" className="text-[10px]">
                {scenario.difficulty}
              </Badge>
            </div>
            <Badge tone={patientTone}>
              {translatePatientState(patientState)}
            </Badge>
          </div>

          <div>
            <h2 className="text-xl font-bold text-stone-900">
              {patientProfile.displayName} ({patientProfile.patientCode}), {patientProfile.age} Jahre
            </h2>
            {(handoverMeta?.setting || handoverMeta?.shiftTime) && (
              <div className="mt-0.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-stone-600 sm:justify-start">
                {handoverMeta.setting && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                    {handoverMeta.setting}
                  </span>
                )}
                {handoverMeta.shiftTime && (
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                    {handoverMeta.shiftTime}
                  </span>
                )}
              </div>
            )}
          </div>

          <p className="text-xs leading-relaxed text-stone-700">
            {patientProfile.biography}
          </p>
        </div>
      </div>

      {/* Ruhige, luftige Karten ohne interne Regie-Spoiler */}
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
        <div className="rounded-2xl border border-stone-200/80 bg-white p-4 shadow-2xs space-y-2.5">
          <h3 className="text-sm font-bold text-stone-900">
            Aktuelle Situation
          </h3>
          <p className="text-xs leading-relaxed text-stone-700">
            {scenario.initialSituation}
          </p>
          {startSymptoms.length > 0 && (
            <div className="rounded-xl bg-amber-50/75 border border-amber-200/70 px-3 py-2 text-xs text-amber-950">
              <span className="font-semibold">Erster Eindruck: </span>
              <span>{startSymptoms.map((s) => s.label).join(' · ')}</span>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-stone-200/80 bg-white p-4 shadow-2xs space-y-2.5">
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-stone-900">
            <HeartHandshake className="h-4 w-4 text-teal-700" aria-hidden="true" />
            <span>Kurz zur Person &amp; Hinweise</span>
          </h3>
          <ul className="space-y-1.5 text-xs text-stone-700">
            {scenario.knownInformation.map((info, idx) => (
              <li key={idx} className="flex items-start gap-2 leading-relaxed">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-600" />
                <span>{info}</span>
              </li>
            ))}
          </ul>
          {handoverMeta?.safetyNote && (
            <p className="rounded-xl border border-stone-200/80 bg-[#faf7f2] px-3 py-2 text-[11px] font-medium text-stone-700">
              Hinweis: {handoverMeta.safetyNote}
            </p>
          )}
        </div>
      </div>

      {/* Ein klarer Fokus-Streifen für den Auftrag */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-teal-200/80 bg-teal-50/60 px-4 py-3">
        <div className="flex items-start gap-2 text-xs text-stone-800">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
          <div>
            <span className="font-bold text-teal-950">Ihr Ziel: </span>
            <span>{scenario.initialTask}</span>
          </div>
        </div>
        <Badge tone="teal">
          Ziel: ≥ {scenario.completionConditions.minScoreToPass} XP
        </Badge>
      </div>

      <p className="text-[11px] leading-relaxed text-stone-500">
        {scenario.clinicalDisclaimer}
      </p>
    </div>
  );
};

/**
 * Schritt 1 vor dem Eintreten ins Patientengespräch: persönliche Übergabe.
 */
export const PatientHandoverSheet: React.FC = () => {
  const { activeScenario, gameState, loading, beginSimulation, exitToOverview } = useGameStore();

  if (!activeScenario || !gameState) return null;

  return (
    <section aria-label="Patientenübergabe" data-testid="patient-handover-sheet">
      <Card className="mx-auto max-w-[1040px] p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200/70 pb-3">
          <div>
            <h1 className="text-lg font-bold text-stone-900 sm:text-xl">
              {activeScenario.title}
            </h1>
            <p className="text-xs text-stone-500">
              Kurze Übergabe vor dem Eintreten – im nächsten Schritt sprechen Sie direkt mit{' '}
              {activeScenario.patientProfile.displayName}.
            </p>
          </div>
          <Badge tone="teal">Schritt 1 · Übergabe</Badge>
        </div>

        <PatientHandoverBody
          scenario={activeScenario}
          patientState={gameState.patientState}
        />

        <div className="flex flex-col-reverse gap-2.5 border-t border-stone-200/70 pt-3.5 sm:flex-row sm:items-center sm:justify-between">
          <Button
            variant="ghost"
            onClick={() => exitToOverview('scenarios')}
            disabled={loading}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Zurück zur Auswahl</span>
          </Button>

          <Button
            size="lg"
            onClick={() => void beginSimulation()}
            disabled={loading}
            data-testid="start-simulation-btn"
            className="w-full sm:w-auto"
          >
            <Play className="h-5 w-5" aria-hidden="true" />
            <span>Ins Zimmer gehen &amp; Patientengespräch starten</span>
          </Button>
        </div>
      </Card>
    </section>
  );
};

interface PatientHandoverModalProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Kurzer Blick ins Patientenblatt während des Gesprächs, ohne den Dialog zu unterbrechen.
 */
export const PatientHandoverModal: React.FC<PatientHandoverModalProps> = ({
  open,
  onClose,
}) => {
  const { activeScenario, gameState } = useGameStore();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !activeScenario || !gameState) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/45 p-3 sm:p-5 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Patientenblatt nachschlagen"
      data-testid="handover-quick-modal"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-stone-200 bg-[#faf7f2] p-4 sm:p-5 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 border-b border-stone-200 pb-2.5">
          <div>
            <h2 className="text-base font-bold text-stone-900">
              Patientenblatt (Kurzansicht)
            </h2>
            <p className="text-[11px] text-stone-500">
              Ihr laufendes Gespräch bleibt im Hintergrund aktiv.
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={onClose} aria-label="Patientenblatt schließen">
            <X className="h-4 w-4" aria-hidden="true" />
            <span>Zurück ins Gespräch</span>
          </Button>
        </div>

        <PatientHandoverBody
          scenario={activeScenario}
          patientState={gameState.patientState}
        />
      </div>
    </div>
  );
};
