import React, { useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Award,
  BookOpenCheck,
  CheckCircle2,
  ClipboardList,
  Compass,
  FileText,
  History,
  KeyRound,
  MessageSquareHeart,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { hasReadyApiCredentials, isStandalone, useGameStore } from '../store/useGameStore';
import { Badge, Button, Card, CollapsibleSection, ProgressBar } from './ui/primitives';

export const DebriefingScreen: React.FC = () => {
  const debriefing = useGameStore((s) => s.debriefing);
  const debriefError = useGameStore((s) => s.debriefError);
  const gameState = useGameStore((s) => s.gameState);
  const activeScenario = useGameStore((s) => s.activeScenario);
  const pastSessions = useGameStore((s) => s.pastSessions);
  const capabilities = useGameStore((s) => s.capabilities);
  const byokEnabled = useGameStore((s) => s.byokEnabled);
  const byokApiKey = useGameStore((s) => s.byokApiKey);
  const byokVerified = useGameStore((s) => s.byokVerified);
  const setSettingsOpen = useGameStore((s) => s.setSettingsOpen);
  const finishAndOpenDebrief = useGameStore((s) => s.finishAndOpenDebrief);
  const refreshEmpathyEvaluation = useGameStore((s) => s.refreshEmpathyEvaluation);
  const restartCurrentScenario = useGameStore((s) => s.restartCurrentScenario);
  const exitToOverview = useGameStore((s) => s.exitToOverview);

  const [aiLoading, setAiLoading] = useState(false);
  const [empathyRefreshing, setEmpathyRefreshing] = useState(false);

  if (!debriefing) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10">
        <Card className="p-6 text-center">
          <p className="text-sm text-slate-600">Keine Auswertungsdaten geladen.</p>
          <Button className="mt-4" onClick={() => exitToOverview('scenarios')}>
            Zur Szenarioauswahl
          </Button>
        </Card>
      </div>
    );
  }

  const canUseAiNarrative = !gameState?.liveTranscriptIncomplete && hasReadyApiCredentials({
    capabilities,
    byokEnabled,
    byokApiKey,
    byokVerified,
  });

  const otherRunsForScenario = pastSessions.filter(
    (s) => s.scenarioId === debriefing.scenarioId && s.sessionId !== debriefing.sessionId
  );

  const handleGenerateAiNarrative = async () => {
    setAiLoading(true);
    try {
      await finishAndOpenDebrief(true, false);
    } finally {
      setAiLoading(false);
    }
  };

  const handleRefreshEmpathy = async () => {
    setEmpathyRefreshing(true);
    try {
      await refreshEmpathyEvaluation();
    } finally {
      setEmpathyRefreshing(false);
    }
  };

  const empathy = debriefing.empathyEvaluation;
  const empathyRatingTone = (rating: string) =>
    rating === 'stark'
      ? 'emerald'
      : rating === 'solide'
      ? 'teal'
      : rating === 'ausbaufähig'
      ? 'amber'
      : 'rose';
  const empathyRatingText = (rating: string) =>
    rating === 'stark'
      ? 'Stark'
      : rating === 'solide'
      ? 'Solide'
      : rating === 'ausbaufähig'
      ? 'Ausbaufähig'
      : 'Kritisch';

  return (
    <div
      className="mx-auto max-w-6xl px-4 py-6 sm:px-6 space-y-5"
      data-testid="debriefing-screen"
    >
      {/* 1. Ergebnis-Kopfzeile */}
      <Card
        className={`p-5 sm:p-6 border-2 ${
          debriefing.passed
            ? 'border-emerald-300 bg-gradient-to-br from-white to-emerald-50/60'
            : 'border-rose-300 bg-gradient-to-br from-white to-rose-50/60'
        }`}
      >
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                tone={debriefing.passed ? 'emerald' : 'rose'}
                data-testid="debrief-result-badge"
              >
                {debriefing.passed ? (
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Bestanden
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1">
                    <XCircle className="h-3.5 w-3.5" /> Nicht bestanden
                  </span>
                )}
              </Badge>
              <Badge tone="neutral">Status: {debriefing.status}</Badge>
              {gameState?.traineeName && (
                <Badge tone="neutral" data-testid="debrief-trainee-name">
                  Auszubildende/r: {gameState.traineeName}
                </Badge>
              )}
            </div>

            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
              Auswertung &amp; Debriefing: {debriefing.scenarioTitle}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600">
              Regelbasierte Bewertung Ihrer Maßnahmen, Kommunikation und Pflegedokumentation.
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-5 rounded-xl border border-slate-200 bg-white px-5 py-3.5 shadow-sm">
            <div className="text-center">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Gesamtpunktzahl
              </p>
              <p className="text-xl sm:text-2xl font-extrabold text-slate-900" data-testid="debrief-score">
                {debriefing.totalScore} / {debriefing.maxScore} XP
              </p>
            </div>
            <div className="h-10 w-px bg-slate-200" />
            <div className="text-center">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Zielerreichung
              </p>
              <p
                className={`text-xl sm:text-2xl font-extrabold ${
                  debriefing.passed ? 'text-emerald-700' : 'text-rose-700'
                }`}
                data-testid="debrief-percentage"
              >
                {debriefing.percentage}%
              </p>
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2.5">
          <Button
            onClick={() => void restartCurrentScenario()}
            data-testid="retry-scenario-btn"
          >
            <RotateCcw className="h-4 w-4" />
            Szenario erneut starten
          </Button>
          <Button
            variant="outline"
            onClick={() => exitToOverview('scenarios')}
            data-testid="back-to-scenarios-btn"
          >
            <Compass className="h-4 w-4" />
            Zur Szenarioauswahl
          </Button>
        </div>
      </Card>

      {/* Kritischer Fehler & Pflichtkriterien */}
      {gameState?.criticalFailure && (
        <Card
          className="border-rose-300 bg-rose-50 p-5 text-rose-950"
          data-testid="critical-failure-banner"
        >
          <div className="flex items-start gap-3">
            <AlertOctagon className="h-6 w-6 shrink-0 text-rose-600 mt-0.5" />
            <div className="space-y-1.5">
              <p className="text-xs font-bold uppercase tracking-wider text-rose-700">
                Kritischer Patientensicherheits-Fehler
              </p>
              <h2 className="text-lg font-bold text-rose-950">
                {gameState.criticalFailure.title}
              </h2>
              <p className="text-sm font-medium text-rose-900">
                {gameState.criticalFailure.reason}
              </p>
              <p className="text-sm text-rose-800 leading-relaxed pt-1">
                {gameState.criticalFailure.didacticExplanation}
              </p>
            </div>
          </div>
        </Card>
      )}

      {debriefing.missingMandatorySafety.length > 0 && (
        <Card className="border-amber-300 bg-amber-50 p-4 text-amber-950">
          <h2 className="text-sm font-bold text-amber-900">
            Fehlende Pflicht-Sicherheitskriterien für das Bestehen:
          </h2>
          <ul className="mt-2 list-disc pl-5 text-xs space-y-1 text-amber-900">
            {debriefing.missingMandatorySafety.map((flag) => (
              <li key={flag} className="font-mono">
                {flag}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* 2. Kommunikation & Empathie */}
      {gameState?.liveTranscriptIncomplete ? (
        <Card className="border-2 border-amber-300 bg-amber-50 p-5 text-amber-950" data-testid="incomplete-transcript">
          <h2 className="font-bold">Sprachgespräch unvollständig</h2>
          <p>Ein Teil des Gesprächs konnte nicht bestätigt werden. Die regelbasierten Ergebnisse bleiben verfügbar.
            Für eine vollständige KI-Auswertung starten Sie die Simulation erneut.</p>
        </Card>
      ) : debriefError ? (
        <Card
          className="border-2 border-rose-300 bg-rose-50 p-5 text-rose-950 space-y-4"
          data-testid="empathy-error-card"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-6 w-6 shrink-0 text-rose-600 mt-0.5" />
            <div className="space-y-1">
              <h2 className="text-base font-bold text-rose-950">
                KI-Empathie-Auswertung konnte nicht abgeschlossen werden
              </h2>
              <p className="text-xs leading-relaxed text-rose-900">{debriefError}</p>
              <p className="text-xs text-rose-800">
                Für eine verlässliche pädagogische Begründung findet kein Offline-Fallback ohne KI
                mehr statt. Bitte prüfen Sie Ihren OpenAI API-Schlüssel und starten Sie die
                Auswertung erneut.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button
              size="sm"
              disabled={empathyRefreshing}
              onClick={() => void handleRefreshEmpathy()}
              data-testid="retry-empathy-btn"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${empathyRefreshing ? 'animate-spin' : ''}`}
              />
              <span>KI-Auswertung erneut starten</span>
            </Button>
            <Button size="sm" variant="outline" onClick={() => setSettingsOpen(true)}>
              <KeyRound className="h-3.5 w-3.5" />
              <span>{isStandalone ? 'API-Key prüfen' : 'Einstellungen'}</span>
            </Button>
          </div>
        </Card>
      ) : !empathy ? (
        <Card
          className="border-2 border-amber-300 bg-amber-50 p-5 text-amber-950 space-y-3"
          data-testid="empathy-missing-card"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <h2 className="text-base font-bold">
                KI-Empathie- &amp; Gesprächsauswertung noch ausstehend
              </h2>
              <p className="text-xs text-amber-900">
                Starten Sie die KI-Analyse über Ihren aktiven OpenAI API-Schlüssel, um eine
                detaillierte Bewertung mit Begründung zu erhalten.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                disabled={empathyRefreshing}
                onClick={() => void handleRefreshEmpathy()}
                data-testid="retry-empathy-btn"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${empathyRefreshing ? 'animate-spin' : ''}`}
                />
                <span>KI-Auswertung jetzt starten</span>
              </Button>
              <Button size="sm" variant="outline" onClick={() => setSettingsOpen(true)}>
                <KeyRound className="h-3.5 w-3.5" />
                <span>{isStandalone ? 'API-Key prüfen' : 'Einstellungen'}</span>
              </Button>
            </div>
          </div>
        </Card>
      ) : (
        <Card
          className={`p-5 sm:p-6 space-y-4 border-2 ${
            empathy.overallScore >= 75
              ? 'border-teal-200 bg-gradient-to-br from-white to-teal-50/40'
              : empathy.overallScore >= 40
              ? 'border-amber-200 bg-gradient-to-br from-white to-amber-50/40'
              : 'border-rose-300 bg-gradient-to-br from-white to-rose-50/50'
          }`}
          data-testid="empathy-evaluation-card"
        >
          {empathy.evaluatedBy !== 'ai' && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
              <span>
                <strong>Archivierter Altdurchlauf:</strong> Sie können diese ältere Sitzung jetzt
                direkt über die OpenAI KI neu bewerten lassen.
              </span>
              <Button
                size="sm"
                disabled={empathyRefreshing}
                onClick={() => void handleRefreshEmpathy()}
                data-testid="retry-empathy-btn"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${empathyRefreshing ? 'animate-spin' : ''}`}
                />
                <span>Jetzt mit OpenAI KI auswerten</span>
              </Button>
            </div>
          )}

          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <MessageSquareHeart className="h-5 w-5 text-teal-700" />
                <h2 className="text-lg font-bold text-slate-900">
                  Evaluation: Empathie &amp; Gesprächsführung
                </h2>
                <Badge
                  tone={
                    empathy.overallScore >= 75
                      ? 'emerald'
                      : empathy.overallScore >= 40
                      ? 'amber'
                      : 'rose'
                  }
                  data-testid="empathy-rating-badge"
                >
                  {empathy.ratingLabel}
                </Badge>
                <Badge tone={empathy.evaluatedBy === 'ai' ? 'teal' : 'neutral'}>
                  {empathy.evaluatedBy === 'ai'
                    ? `KI (${empathy.modelUsed ?? 'OpenAI'})`
                    : 'Archivierte Auswertung'}
                </Badge>
              </div>
              <p className="text-xs text-slate-600">
                Auswertung über {empathy.transcriptTurnCount} eigene Gesprächsbeiträge.
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <div className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-center shadow-xs">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  Empathie-Score
                </p>
                <p
                  className={`text-xl font-extrabold font-mono ${
                    empathy.overallScore >= 75
                      ? 'text-emerald-700'
                      : empathy.overallScore >= 40
                      ? 'text-amber-700'
                      : 'text-rose-700'
                  }`}
                  data-testid="empathy-score"
                >
                  {empathy.overallScore} / 100
                </p>
              </div>
              {canUseAiNarrative && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={empathyRefreshing}
                  onClick={() => void handleRefreshEmpathy()}
                  title="Empathiebewertung mit KI aktualisieren"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${empathyRefreshing ? 'animate-spin' : ''}`} />
                  <span>{empathy.evaluatedBy === 'ai' ? 'Neu bewerten' : 'Mit KI bewerten'}</span>
                </Button>
              )}
            </div>
          </div>

          {empathy.overallScore < 40 && empathy.transcriptTurnCount > 0 && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-100/70 px-4 py-3 text-xs text-rose-950">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
              <p className="leading-relaxed">
                <strong>Deutlicher Handlungsbedarf in der Kommunikation:</strong>{' '}
                Im Gespräch wurden unempathische oder belastende Formulierungen festgestellt.
              </p>
            </div>
          )}

          <div
            className="rounded-xl border border-slate-200 bg-white p-4 space-y-1"
            data-testid="empathy-summary-justification"
          >
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Begründung der Bewertung
            </p>
            <p className="text-sm leading-relaxed text-slate-800">
              {empathy.summaryJustification}
            </p>
          </div>

          <CollapsibleSection
            title="Teilkriterien & Gesprächsbelege anzeigen"
            subtitle="4 Einzelkriterien, gelungene Momente und Formulierungstipps"
            defaultOpen={empathy.overallScore < 40}
            className="rounded-xl bg-white/80 shadow-none"
          >
            <div className="space-y-4">
              <div className="grid gap-3 md:grid-cols-2">
                {empathy.criteria.map((crit) => (
                  <div
                    key={crit.id}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900">{crit.label}</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Badge tone={empathyRatingTone(crit.rating)}>
                          {empathyRatingText(crit.rating)}
                        </Badge>
                        <span className="font-mono text-xs font-bold text-slate-700">
                          {crit.score}/{crit.maxScore}
                        </span>
                      </div>
                    </div>
                    <ProgressBar
                      value={crit.score}
                      max={crit.maxScore}
                      indicatorClassName={
                        crit.rating === 'stark'
                          ? 'bg-emerald-600'
                          : crit.rating === 'solide'
                          ? 'bg-teal-600'
                          : crit.rating === 'ausbaufähig'
                          ? 'bg-amber-500'
                          : 'bg-rose-600'
                      }
                    />
                    <p className="text-xs leading-relaxed text-slate-700">
                      {crit.justification}
                    </p>
                  </div>
                ))}
              </div>

              {(empathy.positiveObservations.length > 0 ||
                empathy.criticalObservations.length > 0 ||
                empathy.improvementSuggestions.length > 0) && (
                <div className="grid gap-3 lg:grid-cols-3">
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 space-y-1.5">
                    <p className="text-xs font-bold text-emerald-900">Gelungene Momente</p>
                    {empathy.positiveObservations.length === 0 ? (
                      <p className="text-xs text-emerald-900/70">Keine Belege erfasst.</p>
                    ) : (
                      <ul className="space-y-1 text-xs text-emerald-950 list-disc pl-4">
                        {empathy.positiveObservations.map((obs, idx) => (
                          <li key={idx}>{obs}</li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-3.5 space-y-1.5">
                    <p className="text-xs font-bold text-rose-900">Kritische Momente</p>
                    {empathy.criticalObservations.length === 0 ? (
                      <p className="text-xs text-rose-900/70">Keine Brüche erkannt.</p>
                    ) : (
                      <ul className="space-y-1 text-xs text-rose-950 list-disc pl-4">
                        {empathy.criticalObservations.map((obs, idx) => (
                          <li key={idx}>{obs}</li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-3.5 space-y-1.5">
                    <p className="text-xs font-bold text-sky-900">Formulierungstipps</p>
                    {empathy.improvementSuggestions.length === 0 ? (
                      <p className="text-xs text-sky-900/70">Sehr stimmige Führung.</p>
                    ) : (
                      <ul className="space-y-1 text-xs text-sky-950 list-disc pl-4">
                        {empathy.improvementSuggestions.map((tip, idx) => (
                          <li key={idx}>{tip}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}
            </div>
          </CollapsibleSection>
        </Card>
      )}

      {/* 3. Kernauswertung: Kompetenzen & Dokumentationsabgleich */}
      <div className="grid gap-5 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-6 space-y-4">
          <div className="flex items-center gap-2">
            <Award className="h-5 w-5 text-teal-600" />
            <h2 className="text-base font-bold text-slate-900">
              Kompetenzbereich-Aufschlüsselung
            </h2>
          </div>

          <div className="space-y-3">
            {debriefing.competencies.map((comp) => (
              <div key={comp.area} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">{comp.label}</span>
                  <span className="font-medium text-slate-600">
                    {comp.earned} / {comp.max} XP ({comp.percentage}%)
                  </span>
                </div>
                <ProgressBar
                  value={comp.earned}
                  max={Math.max(comp.max, 1)}
                  indicatorClassName={
                    comp.percentage >= 75
                      ? 'bg-emerald-600'
                      : comp.percentage >= 40
                      ? 'bg-teal-600'
                      : 'bg-amber-500'
                  }
                />
              </div>
            ))}
          </div>

          <div className="grid gap-3 pt-2 border-t border-slate-100 sm:grid-cols-2">
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>Erkannte Stärken</span>
              </div>
              <ul className="space-y-1.5 text-xs text-slate-700">
                {debriefing.strengths.map((item, idx) => (
                  <li
                    key={idx}
                    className="rounded-lg bg-emerald-50/70 border border-emerald-200 px-2.5 py-1.5 leading-relaxed"
                  >
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800">
                <TrendingUp className="h-4 w-4 text-amber-600" />
                <span>Nächste Lernziele</span>
              </div>
              <ul className="space-y-1.5 text-xs text-slate-700">
                {debriefing.improvements.map((item, idx) => (
                  <li
                    key={idx}
                    className="rounded-lg bg-amber-50/70 border border-amber-200 px-2.5 py-1.5 leading-relaxed"
                  >
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Card>

        {activeScenario && gameState && (
          <Card className="p-5 lg:col-span-6 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-teal-600" />
                <h2 className="text-base font-bold text-slate-900">
                  Pflegedokumentation im Abgleich
                </h2>
              </div>
              <Badge tone={gameState.documentationSubmitted ? 'emerald' : 'amber'}>
                {gameState.documentationSubmitted
                  ? `${gameState.documentationMatchedIds.length} / ${activeScenario.documentationConfig.requiredElements.length} Kriterien erkannt`
                  : 'Nicht dokumentiert'}
              </Badge>
            </div>

            <div className="space-y-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1">
                <p className="text-xs font-semibold text-slate-700">Ihre Eingabe</p>
                <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
                  {gameState.documentationText.trim()
                    ? gameState.documentationText
                    : 'Sie haben in diesem Durchlauf keine Pflegedokumentation eingereicht.'}
                </p>
              </div>
              <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-3.5 space-y-1">
                <p className="text-xs font-semibold text-teal-900">
                  Musterdokumentation (Beispiel)
                </p>
                <p className="text-xs text-teal-900 leading-relaxed">
                  {activeScenario.documentationConfig.exampleModelNote}
                </p>
              </div>
            </div>
          </Card>
        )}
      </div>

      {/* 4. Sekundäre Vertiefung (einklappbar, um die Seite ruhig zu halten) */}
      <div className="space-y-3">
        <CollapsibleSection
          title="Verlaufswirkung & didaktische Reflexionsfragen"
          subtitle="Wie Ihre Maßnahmen gewirkt haben und Leitfragen für das Praxisgespräch"
          icon={<BookOpenCheck className="h-5 w-5 text-teal-600 shrink-0" />}
        >
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <ClipboardList className="h-4 w-4 text-sky-600" />
                <span>Wirkung Ihrer Maßnahmen auf den Verlauf</span>
              </div>
              {debriefing.consequencesSummary.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Keine spezifischen Zustandsänderungen im Protokoll erfasst.
                </p>
              ) : (
                <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4">
                  {debriefing.consequencesSummary.map((line, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {line}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-800">
                Didaktische Reflexionsfragen
              </div>
              <ul className="space-y-2 text-xs text-slate-700">
                {debriefing.reflectionPrompts.map((prompt, idx) => (
                  <li
                    key={idx}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 leading-relaxed"
                  >
                    {prompt}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </CollapsibleSection>

        <CollapsibleSection
          title="Optionale KI-Praxisanleitung (narratives Feedback)"
          subtitle="Ergänzende Lernzusammenfassung über OpenAI – beeinflusst keine Punkte"
          icon={<Sparkles className="h-5 w-5 text-teal-600 shrink-0" />}
          defaultOpen={Boolean(debriefing.aiNarrative)}
        >
          <div className="space-y-3">
            {!debriefing.aiNarrative && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-600">
                  {canUseAiNarrative
                    ? 'Fordern Sie optional eine zusammenhängende Lernrückmeldung an.'
                    : 'Für diese ergänzende KI-Zusammenfassung ist ein verifizierter OpenAI API-Schlüssel erforderlich.'}
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!canUseAiNarrative || aiLoading}
                  onClick={() => void handleGenerateAiNarrative()}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {aiLoading ? 'Generiere...' : 'KI-Feedback anfordern'}
                </Button>
              </div>
            )}

            {debriefing.aiNarrative && (
              <div className="rounded-xl border border-teal-200 bg-teal-50/40 p-4 text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
                {debriefing.aiNarrative}
              </div>
            )}
          </div>
        </CollapsibleSection>

        {otherRunsForScenario.length > 0 && (
          <CollapsibleSection
            title={`Vergleich mit früheren Durchläufen (${otherRunsForScenario.length})`}
            icon={<History className="h-5 w-5 text-slate-600 shrink-0" />}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-4 font-semibold">Datum</th>
                    <th className="py-2 pr-4 font-semibold">Modus</th>
                    <th className="py-2 pr-4 font-semibold">Punkte</th>
                    <th className="py-2 font-semibold">Ergebnis</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {otherRunsForScenario.slice(0, 5).map((run) => (
                    <tr key={run.sessionId}>
                      <td className="py-2 pr-4 text-slate-700">
                        {new Date(run.startedAt).toLocaleString('de-DE')}
                      </td>
                      <td className="py-2 pr-4 text-slate-600">
                        {run.mode === 'live' ? 'Live-KI' : 'Archiv (Lokal)'}
                      </td>
                      <td className="py-2 pr-4 font-medium text-slate-900">
                        {run.score} / {run.maxScore} XP ({run.percentage}%)
                      </td>
                      <td className="py-2">
                        <Badge tone={run.passed ? 'emerald' : 'rose'}>
                          {run.passed ? 'Bestanden' : 'Nicht bestanden'}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CollapsibleSection>
        )}

        {activeScenario && (
          <CollapsibleSection
            title="Trainingshinweis & fachliche Orientierungspunkte"
            icon={<ShieldCheck className="h-5 w-5 text-teal-700 shrink-0" />}
          >
            <div className="space-y-1.5 text-xs text-slate-600">
              <p>{activeScenario.clinicalDisclaimer}</p>
              <p className="text-[11px] text-slate-500">
                Orientierungspunkte: {activeScenario.sourceReferences.join(' · ')}
              </p>
            </div>
          </CollapsibleSection>
        )}
      </div>
    </div>
  );
};
