import React, { useState } from 'react';
import {
  Activity,
  Award,
  Check,
  ChevronDown,
  ClipboardList,
  Flag,
  Pause,
  Play,
  Target,
  UserRound,
} from 'lucide-react';
import { translatePatientState } from '@caresim/shared';
import { useGameStore } from '../store/useGameStore';
import { Badge, Button, ProgressBar } from './ui/primitives';
import { extractCompactFindings } from './vitalsParser';
import type { WorkspaceRightTab } from './WorkspaceActionPanel';

interface SimulationStatusBarProps {
  onSelectTab: (tab: WorkspaceRightTab) => void;
  onOpenHandover?: () => void;
}

export const SimulationStatusBar: React.FC<SimulationStatusBarProps> = ({
  onSelectTab,
  onOpenHandover,
}) => {
  const {
    activeScenario,
    gameState,
    loading,
    pauseSimulation,
    resumeSimulation,
    finishAndOpenDebrief,
  } = useGameStore();

  const [mobileExpanded, setMobileExpanded] = useState(false);

  if (!activeScenario || !gameState) return null;

  const flagSet = new Set(gameState.flags);
  const visibleHiddenInfo = activeScenario.hiddenInformation.filter((item) =>
    flagSet.has(item.revealedByFlag)
  );

  const isReady = gameState.status === 'READY';
  const isPaused = gameState.status === 'PAUSED';
  const isEnded = gameState.status === 'COMPLETED' || gameState.status === 'FAILED';
  const allRequiredForFinishMet = activeScenario.completionConditions.requiredAllFlags.every(
    (f) => flagSet.has(f)
  );

  const mandatoryTotal = activeScenario.mandatorySafetyFlags.length;
  const mandatoryMet = activeScenario.mandatorySafetyFlags.filter((f) => flagSet.has(f)).length;

  const patientTone =
    gameState.patientState === 'DETERIORATING'
      ? 'rose'
      : gameState.patientState === 'ANXIOUS' || gameState.patientState === 'NEEDS_ASSISTANCE'
      ? 'amber'
      : gameState.patientState === 'IMPROVING'
      ? 'emerald'
      : 'teal';

  const currentStep = isReady
    ? 1
    : isEnded || (allRequiredForFinishMet && gameState.documentationSubmitted)
    ? 4
    : allRequiredForFinishMet && !gameState.documentationSubmitted
    ? 3
    : 2;

  const steps: Array<{ num: number; label: string; onClick?: () => void }> = [
    { num: 1, label: 'Übergabe' },
    { num: 2, label: 'Gespräch & Handeln', onClick: () => onSelectTab('actions') },
    { num: 3, label: 'Doku', onClick: () => onSelectTab('documentation') },
    { num: 4, label: 'Auswerten' },
  ];

  const compactFindings = extractCompactFindings(
    gameState.unlockedObservations,
    visibleHiddenInfo
  );

  return (
    <section
      aria-label="Simulationsstatus, Aufgabe und Befunde"
      data-mobile-expanded={mobileExpanded ? 'true' : 'false'}
      className="cs-sim-topbar rounded-2xl border border-slate-200 bg-white p-3 shadow-sm space-y-2.5"
    >
      {/* Zeile 1: Patient, Ablauf-Stepper, Score & Sitzungssteuerung */}
      <div className="flex flex-col gap-2.5 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-teal-200 bg-teal-50 text-teal-800">
              <UserRound className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <div className="text-xs font-bold text-slate-900 leading-tight">
                {activeScenario.patientProfile.patientCode} ({activeScenario.patientProfile.age} J.)
              </div>
              <div className="text-[11px] text-slate-500 leading-tight">
                {activeScenario.title}
              </div>
            </div>
          </div>

          <Badge tone={patientTone} data-testid="patient-state-badge">
            {translatePatientState(gameState.patientState)}
          </Badge>
        </div>

        <nav aria-label="Trainingsphasen" className="cs-sim-phases flex flex-wrap items-center gap-1">
          {steps.map((step, idx) => {
            const done = currentStep > step.num || (step.num === 4 && isEnded);
            const active = currentStep === step.num && !done;
            const clickable = Boolean(step.onClick && !isReady);

            return (
              <React.Fragment key={step.num}>
                <button
                  type="button"
                  disabled={!clickable}
                  onClick={step.onClick}
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold transition ${
                    done
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : active
                      ? 'border-teal-600 bg-teal-700 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-500'
                  } ${clickable ? 'cursor-pointer hover:opacity-90' : 'cursor-default'}`}
                >
                  <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-black/10 text-[9px]">
                    {done ? <Check className="h-2.5 w-2.5" aria-hidden="true" /> : step.num}
                  </span>
                  <span>{step.label}</span>
                </button>
                {idx < steps.length - 1 && (
                  <span className="text-slate-300 text-xs" aria-hidden="true">
                    ›
                  </span>
                )}
              </React.Fragment>
            );
          })}
        </nav>

        <div className="flex flex-wrap items-center justify-between gap-2 xl:justify-end">
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1">
            <Award className="h-3.5 w-3.5 text-teal-700 shrink-0" aria-hidden="true" />
            <div className="min-w-[100px]">
              <div className="flex items-baseline justify-between gap-2">
                <span
                  className="font-mono text-xs font-extrabold text-slate-900"
                  data-testid="live-score"
                >
                  {gameState.score} / {gameState.maxScore} XP
                </span>
                <span className="font-mono text-[10px] font-semibold text-slate-500">
                  {Math.round((gameState.score / Math.max(1, gameState.maxScore)) * 100)}%
                </span>
              </div>
              <ProgressBar
                value={gameState.score}
                max={gameState.maxScore}
                label="Gesamtfortschritt"
                className="mt-0.5 h-1"
              />
            </div>
          </div>

          <Button
            size="sm"
            variant="outline"
            disabled={isReady || isEnded}
            onClick={() => (isPaused ? resumeSimulation() : pauseSimulation())}
            className="h-8 px-2.5"
          >
            {isPaused ? (
              <>
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Fortsetzen</span>
              </>
            ) : (
              <>
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Pause</span>
              </>
            )}
          </Button>

          <Button
            size="sm"
            variant="outline"
            disabled={isReady || loading}
            onClick={() => finishAndOpenDebrief(false)}
            className="h-8 border-rose-300 bg-rose-50 px-2.5 text-rose-800 hover:bg-rose-100"
            data-testid="end-simulation-btn"
          >
            <Flag className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{loading ? 'Auswertung…' : 'Beenden'}</span>
          </Button>

          <button
            type="button"
            onClick={() => setMobileExpanded((prev) => !prev)}
            aria-expanded={mobileExpanded}
            data-testid="mobile-details-toggle"
            className="cs-mobile-details-toggle inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <span>{mobileExpanded ? 'Weniger' : 'Details'}</span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${mobileExpanded ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>

      {/* Zeile 2: Aufgabe & Ziel direkt sichtbar (ab Gesprächsbeginn) */}
      {!isReady && (
        <div className="cs-sim-taskbox flex flex-col gap-2 rounded-xl border border-teal-200/80 bg-teal-50/45 px-3 py-2 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-2 text-xs text-slate-800">
            <Target className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-700" aria-hidden="true" />
            <div>
              <span className="font-bold text-teal-950">Aufgabe: </span>
              <span className="text-slate-700">{activeScenario.initialTask}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0 text-[11px]">
            <Badge tone={gameState.score >= activeScenario.completionConditions.minScoreToPass ? 'emerald' : 'teal'}>
              Ziel: ≥ {activeScenario.completionConditions.minScoreToPass} XP
            </Badge>
            <Badge tone={mandatoryMet === mandatoryTotal ? 'emerald' : 'neutral'}>
              Pflichtschritte: {mandatoryMet}/{mandatoryTotal}
            </Badge>
            <Badge tone={gameState.documentationSubmitted ? 'emerald' : 'amber'}>
              Doku: {gameState.documentationSubmitted ? 'erledigt' : 'offen'}
            </Badge>
            {onOpenHandover && (
              <button
                type="button"
                onClick={onOpenHandover}
                data-testid="open-handover-modal-btn"
                className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-teal-800 hover:bg-teal-50 cursor-pointer"
              >
                <ClipboardList className="h-3 w-3" aria-hidden="true" />
                <span>Patientenblatt</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onSelectTab('patient_file')}
              className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-teal-800 hover:bg-teal-50 cursor-pointer"
            >
              Lernziele
            </button>
          </div>
        </div>
      )}

      {/* Zeile 3: Prägnante Vitalwerte & Befunde (erscheint ab erstem Befund) */}
      {compactFindings.length > 0 && (
        <div className="cs-sim-observations flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 mr-1">
            <Activity className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
            Befunde:
          </span>
          <div className="flex flex-wrap gap-1.5" data-testid="observations-list">
            {compactFindings.map((item) => (
              <Badge
                key={item.id}
                tone={item.tone}
                title={item.detail}
                className="rounded-lg px-2 py-0.5 text-[11px]"
              >
                {item.kind === 'vital' ? (
                  <>
                    <span className="font-semibold opacity-80">{item.label}:</span>
                    <span className="font-mono font-bold">{item.value}</span>
                  </>
                ) : (
                  <span className="font-medium">{item.value}</span>
                )}
              </Badge>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
