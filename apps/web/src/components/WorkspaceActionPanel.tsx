import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  FileText,
  Hand,
  Info,
  Lock,
  MessageCircle,
  MessageSquareHeart,
  PhoneCall,
  Send,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Target,
} from 'lucide-react';
import {
  COMPETENCY_LABELS,
  type CompetencyArea,
  type ScenarioAction,
} from '@caresim/shared';
import { useGameStore } from '../store/useGameStore';
import { Badge, Button, Card, ProgressBar, SegmentedTabs } from './ui/primitives';
import { extractCompactFindings, getVitalCheckForScenario } from './vitalsParser';

export type WorkspaceRightTab = 'actions' | 'documentation' | 'patient_file';

interface WorkspaceActionPanelProps {
  activeTab: WorkspaceRightTab;
  onTabChange: (tab: WorkspaceRightTab) => void;
}

export const WorkspaceActionPanel: React.FC<WorkspaceActionPanelProps> = ({
  activeTab,
  onTabChange,
}) => {
  const {
    activeScenario,
    gameState,
    loading,
    isSendingChat,
    executeAction,
    sendTextTurn,
    submitDocumentation,
    finishAndOpenDebrief,
  } = useGameStore();

  const [docText, setDocText] = useState('');
  const [docFeedback, setDocFeedback] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<'all' | ScenarioAction['category']>('all');
  const [hoveredActionId, setHoveredActionId] = useState<string | null>(null);
  const [selectedImpulseId, setSelectedImpulseId] = useState<string | null>(null);
  const [selectedVitalOption, setSelectedVitalOption] = useState<string | null>(null);
  const [showAllFeedback, setShowAllFeedback] = useState(false);

  useEffect(() => {
    setSelectedImpulseId(null);
    setSelectedVitalOption(null);
    setActiveCategory('all');
  }, [gameState?.sessionId]);

  if (!activeScenario || !gameState) return null;

  const flagSet = new Set(gameState.flags);
  const isReady = gameState.status === 'READY';
  const isPaused = gameState.status === 'PAUSED';
  const isEnded = gameState.status === 'COMPLETED' || gameState.status === 'FAILED';

  const visibleHiddenInfo = activeScenario.hiddenInformation.filter((item) =>
    flagSet.has(item.revealedByFlag)
  );
  const observationCount =
    gameState.unlockedObservations.length + visibleHiddenInfo.length;

  const compactFindings = extractCompactFindings(
    gameState.unlockedObservations,
    visibleHiddenInfo
  );

  const vitalCheck = getVitalCheckForScenario(activeScenario.id, compactFindings);
  const vitalPickedUpInDialogue = Boolean(
    vitalCheck?.relatedIntentIds.some((id) => gameState.triggeredIntents.includes(id))
  );

  const conversationImpulses = activeScenario.allowedIntents.filter((i) => !i.isClaimOnly);
  const selectedImpulse = selectedImpulseId
    ? conversationImpulses.find((i) => i.id === selectedImpulseId) ?? null
    : null;

  const doneCount = activeScenario.actions.filter(
    (a) =>
      gameState.completedActions.includes(a.id) ||
      gameState.completedObservations.includes(a.id)
  ).length;

  const filteredActions =
    activeCategory === 'all'
      ? activeScenario.actions
      : activeScenario.actions.filter((a) => a.category === activeCategory);

  const hoveredAction = hoveredActionId
    ? activeScenario.actions.find((a) => a.id === hoveredActionId) ?? null
    : null;

  const handleDocSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await submitDocumentation(docText);
    if (!res.accepted && res.reason) {
      setDocFeedback(res.reason);
    } else {
      setDocFeedback(null);
    }
  };

  const categoryOrder: ScenarioAction['category'][] = [
    'safety',
    'observation',
    'intervention',
    'escalation',
  ];

  const categoryLabels: Record<'all' | ScenarioAction['category'], string> = {
    all: 'Alle',
    safety: 'Sicherheit',
    observation: 'Beobachtung',
    intervention: 'Maßnahmen',
    escalation: 'Unterstützung',
  };

  const categoryAccentStyles: Record<ScenarioAction['category'], string> = {
    safety: 'text-teal-800 border-teal-200 bg-teal-50/70',
    observation: 'text-sky-800 border-sky-200 bg-sky-50/70',
    intervention: 'text-indigo-800 border-indigo-200 bg-indigo-50/70',
    escalation: 'text-amber-800 border-amber-200 bg-amber-50/70',
  };

  const renderActionTile = (action: ScenarioAction) => {
    const alreadyDone =
      gameState.completedActions.includes(action.id) ||
      gameState.completedObservations.includes(action.id);
    const missingPrereqs = !action.requiredFlags.every((f) => flagSet.has(f));
    const blockedByFlag = action.blockedFlags.some((f) => flagSet.has(f));
    const needsConsentFirst = Boolean(
      action.requiresPatientConsent && missingPrereqs && !alreadyDone
    );

    const CategoryIcon =
      action.category === 'safety'
        ? ShieldCheck
        : action.category === 'observation'
        ? Eye
        : action.category === 'escalation'
        ? PhoneCall
        : Stethoscope;

    const tileLabel = action.shortLabel ?? action.label;

    return (
      <button
        key={action.id}
        type="button"
        disabled={isReady || isPaused || isEnded || alreadyDone || blockedByFlag}
        onClick={() => executeAction(action)}
        onMouseEnter={() => setHoveredActionId(action.id)}
        onMouseLeave={() =>
          setHoveredActionId((prev) => (prev === action.id ? null : prev))
        }
        onFocus={() => setHoveredActionId(action.id)}
        onBlur={() =>
          setHoveredActionId((prev) => (prev === action.id ? null : prev))
        }
        data-testid={`action-${action.id}`}
        title={`${action.label} – ${action.description}`}
        className={`cs-action-card group flex aspect-[5/4] min-h-[82px] flex-col justify-between rounded-2xl border p-2 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
          alreadyDone
            ? 'border-emerald-200 bg-emerald-50/75 opacity-95 cursor-default'
            : needsConsentFirst
            ? 'border-amber-200 bg-amber-50/45 text-stone-800 hover:-translate-y-0.5 hover:border-amber-400 hover:shadow-xs cursor-pointer'
            : missingPrereqs
            ? 'border-stone-200 bg-stone-50/80 text-stone-600 hover:border-amber-300 cursor-pointer'
            : 'border-stone-200/90 bg-white hover:-translate-y-0.5 hover:border-teal-500 hover:bg-teal-50/40 hover:shadow-sm shadow-2xs cursor-pointer'
        } disabled:cursor-not-allowed`}
      >
        <div className="flex w-full items-start justify-between gap-1">
          <span
            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
              alreadyDone
                ? 'border-emerald-200 bg-emerald-100/70 text-emerald-700'
                : needsConsentFirst
                ? 'border-amber-200 bg-amber-100/70 text-amber-800'
                : categoryAccentStyles[action.category]
            }`}
          >
            <CategoryIcon className="h-2.5 w-2.5" aria-hidden="true" />
          </span>

          {alreadyDone ? (
            <Badge tone="emerald" className="shrink-0 px-1.5 py-0 text-[9px]">
              <Check className="h-2.5 w-2.5" aria-hidden="true" />
              Erledigt
            </Badge>
          ) : needsConsentFirst ? (
            <Badge tone="amber" className="shrink-0 px-1.5 py-0 text-[8.5px] leading-tight">
              <MessageCircle className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
              Absprache nötig
            </Badge>
          ) : missingPrereqs ? (
            <Badge tone="neutral" className="shrink-0 px-1.5 py-0 text-[8.5px]">
              <Lock className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
              Gesperrt
            </Badge>
          ) : null}
        </div>

        <div className="my-auto py-0.5">
          <span className="line-clamp-2 text-[11px] font-bold leading-snug text-slate-900">
            {tileLabel}
          </span>
        </div>

        {alreadyDone && action.unlocksObservationText ? (
          <div
            data-testid={`action-result-${action.id}`}
            className="line-clamp-1 w-full rounded-md border border-teal-200 bg-white px-1.5 py-0.5 text-[9.5px] font-medium text-teal-950"
          >
            {action.unlocksObservationText}
          </div>
        ) : (
          <span className="truncate text-[9.5px] font-medium text-slate-400">
            {categoryLabels[action.category]}
          </span>
        )}
      </button>
    );
  };

  const allRequiredForFinishMet = activeScenario.completionConditions.requiredAllFlags.every(
    (f) => flagSet.has(f)
  );

  const visibleFeedback = showAllFeedback
    ? gameState.feedbackFeed
    : gameState.feedbackFeed.slice(0, 2);

  return (
    <aside className="space-y-3" aria-label="Maßnahmen, Dokumentation und Fallakte">
      <Card
        data-testid="right-workspace-panel"
        className="cs-right-panel flex flex-col p-3.5 sm:p-4 space-y-3 lg:min-h-[660px] lg:resize-y lg:overflow-y-auto"
      >
        <SegmentedTabs<WorkspaceRightTab>
          ariaLabel="Arbeitsbereich rechts"
          activeId={activeTab}
          onChange={onTabChange}
          items={[
            {
              id: 'actions',
              label: 'Maßnahmen',
              icon: <Stethoscope className="h-3.5 w-3.5" aria-hidden="true" />,
              testId: 'tab-actions',
              badge: (
                <span className="rounded-full bg-slate-200/80 px-1.5 py-0.5 font-mono text-[10px] text-slate-700">
                  {doneCount}/{activeScenario.actions.length}
                </span>
              ),
            },
            {
              id: 'documentation',
              label: 'Dokumentation',
              icon: <FileText className="h-3.5 w-3.5" aria-hidden="true" />,
              testId: 'tab-documentation',
              badge: gameState.documentationSubmitted ? (
                <Badge tone="emerald" className="px-1.5 py-0 text-[10px]">
                  Fertig
                </Badge>
              ) : (
                <Badge tone="amber" className="px-1.5 py-0 text-[10px]">
                  Offen
                </Badge>
              ),
            },
            {
              id: 'patient_file',
              label: 'Akte & Ziele',
              icon: <Info className="h-3.5 w-3.5" aria-hidden="true" />,
              testId: 'tab-patient-file',
              badge:
                observationCount > 0 ? (
                  <Badge tone="sky" className="px-1.5 py-0 text-[10px]">
                    {observationCount}
                  </Badge>
                ) : undefined,
            },
          ]}
        />

        {/* TAB 1: VITAL-CHECK, GESPRÄCHSIMPULSE & KLICK-HANDLUNGEN */}
        {activeTab === 'actions' && (
          <div className="space-y-3" role="tabpanel" aria-label="Pflegerische Maßnahmen">
            {/* VITALZEICHEN EINORDNEN & IM GESPRÄCH AUFGREIFEN (erscheint nach Messung) */}
            {vitalCheck && (
              <div
                data-testid="vital-interpretation-card"
                className="rounded-2xl border border-teal-200 bg-gradient-to-br from-teal-50/70 via-white to-amber-50/40 p-3 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-stone-900">
                    <Activity className="h-4 w-4 text-teal-700" aria-hidden="true" />
                    <span>{vitalCheck.summaryTitle}</span>
                  </div>
                  <Badge tone={vitalPickedUpInDialogue ? 'emerald' : 'amber'} className="text-[10px]">
                    {vitalPickedUpInDialogue
                      ? 'Im Gespräch aufgegriffen ✓'
                      : 'Noch im Gespräch erklären'}
                  </Badge>
                </div>

                {/* Gemessene Werte mit direkter Bedeutung */}
                <div className="flex flex-wrap gap-1.5">
                  {compactFindings
                    .filter((f) => f.kind === 'vital')
                    .map((v) => (
                      <div
                        key={`vc-${v.id}`}
                        className="rounded-xl border border-stone-200 bg-white px-2.5 py-1 text-[11px]"
                      >
                        <span className="font-bold text-stone-900">
                          {v.label}: {v.value}
                        </span>
                        {v.interpretation && (
                          <span className="ml-1.5 text-stone-600">· {v.interpretation}</span>
                        )}
                      </div>
                    ))}
                </div>

                {/* Kurze Einordnungs-Prüfung */}
                <div className="space-y-1.5 pt-0.5">
                  <p className="text-[11px] font-semibold text-stone-800">
                    {vitalCheck.question}
                  </p>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                    {vitalCheck.options.map((opt) => {
                      const isChosen = selectedVitalOption === opt.id;
                      const isCorrect = opt.id === vitalCheck.correctOptionId;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setSelectedVitalOption(opt.id)}
                          className={`rounded-xl border px-2.5 py-1.5 text-left text-[11px] font-medium transition cursor-pointer ${
                            isChosen
                              ? isCorrect
                                ? 'border-emerald-400 bg-emerald-50 text-emerald-950 font-semibold'
                                : 'border-rose-300 bg-rose-50 text-rose-900'
                              : 'border-stone-200 bg-white text-stone-700 hover:border-teal-400 hover:bg-teal-50/40'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  {selectedVitalOption && (
                    <div
                      className={`rounded-xl border px-3 py-2 text-[11px] leading-relaxed ${
                        selectedVitalOption === vitalCheck.correctOptionId
                          ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
                          : 'border-amber-200 bg-amber-50/80 text-amber-950'
                      }`}
                    >
                      <p className="font-semibold">
                        {selectedVitalOption === vitalCheck.correctOptionId
                          ? 'Richtig eingeordnet: '
                          : 'Fachlicher Hinweis: '}
                        <span className="font-normal">{vitalCheck.explanation}</span>
                      </p>
                      <p className="mt-1 font-medium text-teal-900">
                        {vitalCheck.dialogueCue}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* BEREICH 1: GESPRÄCHSIMPULSE (IM DIALOG ABARBEITEN – KEIN KLICK ZUM ERLEDIGEN) */}
            <div
              className="rounded-2xl border border-sky-200/80 bg-gradient-to-br from-sky-50/60 via-[#fffdf9] to-teal-50/30 p-3 space-y-2"
              data-testid="conversation-impulses-section"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-sky-100 text-[10px] font-bold text-sky-800">
                    1
                  </span>
                  <MessageSquareHeart className="h-3.5 w-3.5 text-sky-700" aria-hidden="true" />
                  <span className="text-xs font-bold text-stone-900">
                    Im Gespräch ansprechen
                  </span>
                  <Badge tone="sky" className="px-1.5 py-0 text-[9.5px]">
                    Durch Sprechen / Chat
                  </Badge>
                </div>
                <span className="text-[10px] text-stone-500">
                  Wird beim Sprechen automatisch abgehakt
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:grid-cols-4">
                {conversationImpulses.map((intent) => {
                  const addressed = gameState.triggeredIntents.includes(intent.id);
                  const isSelected = selectedImpulseId === intent.id;
                  return (
                    <button
                      key={intent.id}
                      type="button"
                      onClick={() =>
                        setSelectedImpulseId((prev) => (prev === intent.id ? null : intent.id))
                      }
                      data-testid={`impulse-${intent.id}`}
                      className={`flex flex-col justify-between rounded-2xl border p-2 text-left transition-all duration-150 cursor-pointer ${
                        addressed
                          ? 'border-emerald-200 bg-emerald-50/85 text-emerald-950'
                          : isSelected
                          ? 'border-sky-500 bg-white ring-2 ring-sky-200 shadow-xs'
                          : 'border-sky-200/80 bg-white/95 hover:-translate-y-0.5 hover:border-sky-400 hover:shadow-xs'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <MessageCircle
                          className={`h-3 w-3 shrink-0 ${
                            addressed ? 'text-emerald-700' : 'text-sky-700'
                          }`}
                          aria-hidden="true"
                        />
                        <span
                          className={`rounded-full px-1.5 py-0 text-[8.5px] font-semibold ${
                            addressed
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-sky-100/80 text-sky-800'
                          }`}
                        >
                          {addressed ? 'Angesprochen ✓' : 'Im Gespräch'}
                        </span>
                      </div>
                      <span className="line-clamp-2 text-[10.5px] font-semibold leading-snug text-stone-800">
                        {intent.shortLabel ?? intent.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              {selectedImpulse && (
                <div className="rounded-xl border border-sky-200 bg-white px-3 py-2 text-[11px] space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-stone-900">
                      Gesprächsidee: {selectedImpulse.label}
                    </span>
                    {selectedImpulse.examples[0] && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isReady || isPaused || isEnded || isSendingChat}
                        onClick={() => void sendTextTurn(selectedImpulse.examples[0]!, 'text')}
                        className="h-7 px-2 text-[11px]"
                      >
                        <Send className="h-3 w-3" aria-hidden="true" />
                        <span>Im Chat senden</span>
                      </Button>
                    )}
                  </div>
                  <p className="text-stone-600">{selectedImpulse.description}</p>
                  {selectedImpulse.examples[0] && (
                    <p className="italic text-sky-900">
                      Beispiel: „{selectedImpulse.examples[0]}“
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* BEREICH 2: PRAKTISCHE MASSNAHMEN AM PATIENTEN (PER KLICK AUSFÜHREN) */}
            <div
              className="rounded-2xl border border-stone-200/90 bg-[#faf7f2]/70 p-3 space-y-2.5"
              data-testid="physical-actions-section"
            >
              <div
                className="flex flex-wrap items-center justify-between gap-2"
                role="tablist"
                aria-label="Maßnahmen filtern"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-teal-100 text-[10px] font-bold text-teal-800">
                    2
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-stone-900 mr-1">
                    <Hand className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                    Am Patienten handeln
                  </span>
                  <Badge tone="teal" className="px-1.5 py-0 text-[9.5px] mr-1">
                    Per Klick ausführen
                  </Badge>
                  {(['all', 'safety', 'observation', 'intervention', 'escalation'] as const).map(
                    (cat) => (
                      <button
                        key={cat}
                        type="button"
                        role="tab"
                        aria-selected={activeCategory === cat}
                        onClick={() => setActiveCategory(cat)}
                        className={`rounded-lg px-2 py-0.5 text-[10.5px] font-semibold transition-colors cursor-pointer ${
                          activeCategory === cat
                            ? 'bg-teal-800 text-white'
                            : 'bg-white text-stone-600 border border-stone-200/80 hover:bg-stone-100'
                        }`}
                      >
                        {categoryLabels[cat]}
                      </button>
                    )
                  )}
                </div>
              </div>

              {/* Kacheln: bei „Alle“ nach Kategorien gruppiert für sofortiges Finden im Gespräch */}
              {activeCategory === 'all' ? (
                <div className="space-y-2.5">
                  {categoryOrder.map((cat) => {
                    const groupActions = activeScenario.actions.filter(
                      (a) => a.category === cat
                    );
                    if (groupActions.length === 0) return null;
                    return (
                      <div key={cat} className="space-y-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${categoryAccentStyles[cat]}`}
                          >
                            {categoryLabels[cat]}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:grid-cols-4">
                          {groupActions.map(renderActionTile)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:grid-cols-4">
                  {filteredActions.map(renderActionTile)}
                </div>
              )}
            </div>

            {/* Hover- / Fokus-Detailbox (kein Layout-Springen in der Liste) */}
            <div
              data-testid="action-hover-details"
              className="min-h-[60px] rounded-xl border border-slate-200 bg-slate-50/90 px-3 py-2 text-xs transition-colors"
            >
              {hoveredAction ? (
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">{hoveredAction.label}</span>
                    <Badge tone="neutral" className="text-[10px] px-1.5 py-0">
                      {categoryLabels[hoveredAction.category]}
                    </Badge>
                  </div>
                  <p className="text-[11px] leading-relaxed text-slate-700">
                    {hoveredAction.description}
                  </p>
                  {!hoveredAction.requiredFlags.every((f) => flagSet.has(f)) && (
                    <p className="text-[11px] font-medium text-amber-800">
                      {hoveredAction.consentHint ?? hoveredAction.blockedReasonText}
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-[11px] text-slate-500">
                  Bewegen Sie die Maus über eine Maßnahme, um Beschreibung, Voraussetzungen und
                  Absprache-Hinweise anzuzeigen.
                </p>
              )}
            </div>

            {/* Kompakte Sofort-Rückmeldungen */}
            <div className="border-t border-slate-100 pt-2 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Rückmeldung
                </span>
                {gameState.feedbackFeed.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setShowAllFeedback((prev) => !prev)}
                    className="text-[11px] font-semibold text-teal-700 hover:underline cursor-pointer"
                  >
                    {showAllFeedback
                      ? 'Kompakt'
                      : `Verlauf (${gameState.feedbackFeed.length})`}
                  </button>
                )}
              </div>

              <div
                className="max-h-32 space-y-1.5 overflow-y-auto pr-1"
                data-testid="feedback-feed"
              >
                {visibleFeedback.map((item) => (
                  <div
                    key={item.id}
                    className={`rounded-xl border px-2.5 py-1.5 text-xs ${
                      item.severity === 'critical'
                        ? 'border-rose-300 bg-rose-50 text-rose-950'
                        : item.severity === 'warning'
                        ? 'border-amber-300 bg-amber-50 text-amber-950'
                        : item.severity === 'positive'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                        : 'border-slate-200 bg-slate-50 text-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 font-semibold">
                      <span className="flex items-center gap-1.5 text-[11px]">
                        {item.severity === 'critical' ? (
                          <ShieldAlert className="h-3.5 w-3.5 text-rose-600" aria-hidden="true" />
                        ) : item.severity === 'warning' ? (
                          <AlertTriangle className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                        ) : null}
                        <span>{item.title}</span>
                      </span>
                      {typeof item.pointsDelta === 'number' && (
                        <span className="font-mono text-[10px]">
                          {item.pointsDelta > 0 ? `+${item.pointsDelta}` : item.pointsDelta} XP
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] leading-snug opacity-90">
                      {item.message}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {allRequiredForFinishMet && !gameState.documentationSubmitted && !isEnded && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-teal-300 bg-teal-50 px-3 py-2 text-xs text-teal-950">
                <span className="font-medium">Pflichtschritte erfüllt – jetzt dokumentieren.</span>
                <Button size="sm" onClick={() => onTabChange('documentation')}>
                  Zur Doku
                </Button>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: PFLEGEDOKUMENTATION */}
        {activeTab === 'documentation' && (
          <div className="space-y-3" role="tabpanel" aria-label="Pflegedokumentation">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900">Pflegedokumentation</h3>
                {gameState.documentationSubmitted && (
                  <Badge tone="emerald">Eingereicht</Badge>
                )}
              </div>
              <p className="text-xs leading-relaxed text-slate-700">
                {activeScenario.documentationConfig.promptLabel}
              </p>
            </div>

            {gameState.documentationSubmitted ? (
              <div className="space-y-3">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs leading-relaxed text-slate-800 whitespace-pre-wrap">
                  {gameState.documentationText}
                </div>

                {allRequiredForFinishMet && !isEnded ? (
                  <Button
                    className="w-full"
                    disabled={loading}
                    onClick={() => finishAndOpenDebrief(false)}
                    data-testid="complete-scenario-btn"
                  >
                    <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {loading
                        ? 'Empathie & Auswertung wird erstellt…'
                        : 'Simulation abschließen & Auswertung anzeigen'}
                    </span>
                  </Button>
                ) : !isEnded ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                    <span>
                      Dokumentation gespeichert. Schließen Sie noch die offenen Pflichtmaßnahmen ab.
                    </span>
                    <Button size="sm" variant="outline" onClick={() => onTabChange('actions')}>
                      Zu den Maßnahmen
                    </Button>
                  </div>
                ) : null}
              </div>
            ) : (
              <form onSubmit={handleDocSubmit} className="space-y-2.5">
                <textarea
                  rows={5}
                  value={docText}
                  onChange={(e) => setDocText(e.target.value)}
                  disabled={isReady || isPaused || isEnded}
                  placeholder="Kurzer Pflegebericht (Symptome, gemessene Werte, Maßnahmen, Weiterleitung)…"
                  aria-label="Pflegedokumentation verfassen"
                  className="w-full rounded-xl border border-slate-300 bg-white p-3 text-xs leading-relaxed text-slate-900 placeholder-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:bg-slate-100"
                />
                {docFeedback && (
                  <p className="text-xs font-medium text-rose-700">{docFeedback}</p>
                )}
                <Button
                  type="submit"
                  variant="secondary"
                  size="md"
                  disabled={isReady || isPaused || isEnded || docText.trim().length < 10}
                  className="w-full"
                  data-testid="submit-doc-btn"
                >
                  Dokumentation einreichen
                </Button>
              </form>
            )}
          </div>
        )}

        {/* TAB 3: PATIENTENAKTE, PRÄGNANTE BEFUNDE & LERNZIELE */}
        {activeTab === 'patient_file' && (
          <div className="space-y-3.5" role="tabpanel" aria-label="Patientenakte und Lernziele">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Ausgangssituation
              </div>
              <p className="text-xs leading-relaxed text-slate-700">
                {activeScenario.initialSituation}
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <Activity className="h-4 w-4 text-teal-700" aria-hidden="true" />
                  <span>Erhobene Vitalwerte &amp; Befunde</span>
                </div>
                <Badge tone="sky">{observationCount}</Badge>
              </div>
              {observationCount === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 text-xs text-slate-500">
                  Noch keine Messwerte erhoben. Vitalwerte und Befunde erscheinen nach den
                  entsprechenden Kontrollen prägnant hier und oben in der Statusleiste.
                </p>
              ) : (
                <div className="space-y-2" data-testid="patient-file-observations">
                  {compactFindings.some((c) => c.kind === 'vital') && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                      {compactFindings
                        .filter((c) => c.kind === 'vital')
                        .map((v) => (
                          <div
                            key={`pf-v-${v.id}`}
                            title={v.detail}
                            className="rounded-xl border border-teal-200 bg-teal-50/50 px-2.5 py-1.5"
                          >
                            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                              {v.label}
                            </div>
                            <div className="font-mono text-xs font-extrabold text-slate-900">
                              {v.value}
                            </div>
                          </div>
                        ))}
                    </div>
                  )}

                  {gameState.unlockedObservations.map((obs, idx) => (
                    <div
                      key={`pf-obs-${idx}`}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] text-slate-700"
                    >
                      <span className="inline-flex items-center gap-1 font-semibold text-teal-900 mr-1">
                        <Eye className="h-3 w-3" aria-hidden="true" />
                      </span>
                      {obs}
                    </div>
                  ))}
                  {visibleHiddenInfo.map((info) => (
                    <div
                      key={`pf-${info.id}`}
                      className="rounded-lg border border-sky-200 bg-sky-50/80 px-2.5 py-1.5 text-[11px] text-sky-950"
                    >
                      <span className="font-semibold">{info.title}: </span>
                      <span>{info.detail}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                <Info className="h-4 w-4 text-teal-700" aria-hidden="true" />
                <span>Bekannte Informationen</span>
              </div>
              <ul className="space-y-1">
                {activeScenario.knownInformation.map((info, i) => (
                  <li
                    key={i}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-700"
                  >
                    {info}
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2 border-t border-slate-100 pt-2.5">
              <div className="text-xs font-bold text-slate-900">Kompetenzstand</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(Object.keys(activeScenario.competencyWeights) as CompetencyArea[]).map(
                  (area) => {
                    const max = activeScenario.competencyWeights[area];
                    const earned = gameState.competencyScores[area];
                    return (
                      <div key={area} className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="truncate font-medium text-slate-700">
                            {COMPETENCY_LABELS[area]}
                          </span>
                          <span className="font-mono font-bold text-slate-800">
                            {earned}/{max}
                          </span>
                        </div>
                        <ProgressBar value={earned} max={Math.max(1, max)} className="h-1.5" />
                      </div>
                    );
                  }
                )}
              </div>
            </div>

            <div className="space-y-1.5 border-t border-slate-100 pt-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                <Target className="h-4 w-4 text-teal-700" aria-hidden="true" />
                <span>Lernziele ({activeScenario.version})</span>
              </div>
              <ul className="space-y-1">
                {activeScenario.learningObjectives.map((obj, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 text-[11px] text-slate-700"
                  >
                    <CheckCircle2
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-700"
                      aria-hidden="true"
                    />
                    <span>{obj}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </Card>
    </aside>
  );
};
