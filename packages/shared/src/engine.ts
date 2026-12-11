import type {
  CompetencyArea,
  CompetencyBreakdownItem,
  DebriefingResult,
  GameEvent,
  GameState,
  PatientState,
  ScenarioDefinition,
  ScoringRule,
  SessionStatus,
  SimulationMode,
} from './types.js';

export const COMPETENCY_LABELS: Record<CompetencyArea, string> = {
  communication: 'Kommunikation und Empathie',
  observation: 'Informationsgewinnung und Beobachtung',
  interventions: 'Pflegerische Maßnahmen',
  safety: 'Patientensicherheit',
  documentation: 'Dokumentation und Reflexion',
};

const VALID_STATUS_TRANSITIONS: Record<SessionStatus, SessionStatus[]> = {
  READY: ['CONNECTING', 'ACTIVE', 'ERROR'],
  CONNECTING: ['ACTIVE', 'ERROR', 'PAUSED'],
  ACTIVE: ['PAUSED', 'COMPLETED', 'FAILED', 'ERROR'],
  PAUSED: ['ACTIVE', 'COMPLETED', 'FAILED', 'ERROR'],
  COMPLETED: [],
  FAILED: [],
  ERROR: ['CONNECTING', 'ACTIVE', 'READY', 'PAUSED'],
};

export const MIN_INTENT_CONFIDENCE = 0.65;

export interface ApplyEventResult {
  state: GameState;
  accepted: boolean;
  rejectionReason?: string;
  patientReaction?: string;
  unlockedObservation?: string;
  pointsDelta: number;
}

export function canTransitionStatus(from: SessionStatus, to: SessionStatus): boolean {
  if (from === to) return true;
  return VALID_STATUS_TRANSITIONS[from]?.includes(to) ?? false;
}

export function createInitialGameState(
  scenario: ScenarioDefinition,
  sessionId: string,
  mode: SimulationMode,
  now = Date.now(),
  traineeName?: string
): GameState {
  const maxScore = Object.values(scenario.competencyWeights).reduce((acc, val) => acc + val, 0);
  const cleanName = traineeName?.trim() || undefined;
  return {
    sessionId,
    scenarioId: scenario.id,
    scenarioVersion: scenario.version,
    mode,
    ...(cleanName ? { traineeName: cleanName } : {}),
    status: 'READY',
    patientState: scenario.initialPatientState,
    flags: [...scenario.initialFlags],
    completedActions: [],
    completedObservations: [],
    triggeredIntents: [],
    awardedRuleIds: [],
    unlockedObservations: [],
    score: 0,
    maxScore,
    competencyScores: {
      communication: 0,
      observation: 0,
      interventions: 0,
      safety: 0,
      documentation: 0,
    },
    documentationSubmitted: false,
    documentationText: '',
    documentationMatchedIds: [],
    auditLog: [],
    eventHistory: [],
    feedbackFeed: [
      {
        id: `fb_init_${now}`,
        severity: 'info',
        title: 'Szenario vorbereitet',
        message: scenario.initialTask,
        timestamp: now,
      },
    ],
    transcript: [
      {
        id: `tr_init_${now}`,
        speaker: 'patient',
        text: scenario.initialGreeting,
        timestamp: now,
        source: 'system',
      },
    ],
    startedAt: now,
  };
}

function hasAllFlags(flags: Set<string>, required: string[]): boolean {
  return required.every((f) => flags.has(f));
}

function hasAnyFlag(flags: Set<string>, blocked: string[]): boolean {
  return blocked.some((f) => flags.has(f));
}

function cloneState(state: GameState): GameState {
  return {
    ...state,
    flags: [...state.flags],
    completedActions: [...state.completedActions],
    completedObservations: [...state.completedObservations],
    triggeredIntents: [...state.triggeredIntents],
    awardedRuleIds: [...state.awardedRuleIds],
    unlockedObservations: [...state.unlockedObservations],
    competencyScores: { ...state.competencyScores },
    documentationMatchedIds: [...state.documentationMatchedIds],
    auditLog: [...state.auditLog],
    eventHistory: [...state.eventHistory],
    feedbackFeed: [...state.feedbackFeed],
    transcript: [...state.transcript],
    empathyEvaluation: state.empathyEvaluation ? { ...state.empathyEvaluation } : undefined,
    criticalFailure: state.criticalFailure ? { ...state.criticalFailure } : undefined,
  };
}

function applyScoringRule(
  next: GameState,
  scenario: ScenarioDefinition,
  rule: ScoringRule,
  event: GameEvent
): number {
  if (!rule.repeatable && next.awardedRuleIds.includes(rule.id)) {
    return 0;
  }

  let delta = rule.points;

  // Alternative gleichwertige Pfade bzw. Teilpunkte auf Gruppen-Maximum begrenzen
  if (rule.alternativeGroup && typeof rule.alternativeGroupCap === 'number' && delta > 0) {
    const earnedInGroup = next.auditLog
      .filter((entry) => {
        const matched = scenario.scoringRules.find((r) => r.id === entry.ruleId);
        return matched?.alternativeGroup === rule.alternativeGroup && entry.delta > 0;
      })
      .reduce((sum, entry) => sum + entry.delta, 0);

    const remainingGroupHeadroom = Math.max(0, rule.alternativeGroupCap - earnedInGroup);
    if (remainingGroupHeadroom <= 0) {
      return 0;
    }
    delta = Math.min(delta, remainingGroupHeadroom);
  }

  // Kompetenzbereich-Maximum nicht überschreiten (Abzüge bleiben innerhalb [0, weight])
  const compWeight = scenario.competencyWeights[rule.competency];
  const currentComp = next.competencyScores[rule.competency];
  let actualDelta = delta;

  if (delta > 0) {
    const compHeadroom = Math.max(0, compWeight - currentComp);
    actualDelta = Math.min(delta, compHeadroom);
  } else if (delta < 0) {
    const newComp = Math.max(0, currentComp + delta);
    actualDelta = newComp - currentComp;
  }

  next.competencyScores[rule.competency] = Math.max(
    0,
    Math.min(compWeight, currentComp + actualDelta)
  );
  next.score = Math.max(
    0,
    Math.min(
      next.maxScore,
      Object.values(next.competencyScores).reduce((sum, v) => sum + v, 0)
    )
  );

  if (!rule.repeatable) {
    next.awardedRuleIds.push(rule.id);
  }

  next.auditLog.push({
    id: `audit_${event.id}_${rule.id}`,
    eventId: event.id,
    ruleId: rule.id,
    competency: rule.competency,
    delta: actualDelta !== 0 ? actualDelta : delta,
    reason: rule.feedback,
    reflectionTip: rule.reflectionTip,
    timestamp: event.timestamp,
  });

  return delta;
}

export function applyGameEvent(
  scenario: ScenarioDefinition,
  currentState: GameState,
  event: GameEvent
): ApplyEventResult {
  if (currentState.scenarioId !== scenario.id) {
    return {
      state: currentState,
      accepted: false,
      rejectionReason: 'Ereignis gehört zu einem anderen Szenario.',
      pointsDelta: 0,
    };
  }

  // Verhindere doppelte Ereignisverarbeitung mit derselben Event-ID
  if (currentState.eventHistory.some((e) => e.id === event.id)) {
    return {
      state: currentState,
      accepted: false,
      rejectionReason: 'Doppeltes Ereignis wurde verworfen (Idempotenzschutz).',
      pointsDelta: 0,
    };
  }

  const next = cloneState(currentState);

  // Sitzungs-Lebenszyklus-Events
  if (event.type === 'SESSION_STARTED') {
    if (!canTransitionStatus(next.status, 'ACTIVE')) {
      return {
        state: currentState,
        accepted: false,
        rejectionReason: `Ungültiger Zustandsübergang von ${next.status} nach ACTIVE.`,
        pointsDelta: 0,
      };
    }
    next.status = 'ACTIVE';
    next.eventHistory.push(event);
    return { state: next, accepted: true, pointsDelta: 0 };
  }

  if (event.type === 'SESSION_PAUSED') {
    if (!canTransitionStatus(next.status, 'PAUSED')) {
      return {
        state: currentState,
        accepted: false,
        rejectionReason: `Sitzung kann im Zustand ${next.status} nicht pausiert werden.`,
        pointsDelta: 0,
      };
    }
    next.status = 'PAUSED';
    next.eventHistory.push(event);
    return { state: next, accepted: true, pointsDelta: 0 };
  }

  if (event.type === 'SESSION_RESUMED') {
    if (!canTransitionStatus(next.status, 'ACTIVE')) {
      return {
        state: currentState,
        accepted: false,
        rejectionReason: `Sitzung kann im Zustand ${next.status} nicht fortgesetzt werden.`,
        pointsDelta: 0,
      };
    }
    next.status = 'ACTIVE';
    next.eventHistory.push(event);
    return { state: next, accepted: true, pointsDelta: 0 };
  }

  // Terminale Zustände sperren weitere inhaltliche Spielaktionen
  if (next.status === 'COMPLETED' || next.status === 'FAILED') {
    return {
      state: currentState,
      accepted: false,
      rejectionReason: 'Die Simulation ist bereits beendet. Starten Sie für weitere Aktionen einen neuen Durchlauf.',
      pointsDelta: 0,
    };
  }

  if (next.status === 'READY' || next.status === 'CONNECTING') {
    // Automatische Aktivierung bei erster Interaktion, sofern nicht explizit fehlgeschlagen
    next.status = 'ACTIVE';
  }

  if (next.status !== 'ACTIVE') {
    return {
      state: currentState,
      accepted: false,
      rejectionReason: `Aktion im Status ${next.status} nicht erlaubt. Bitte zuerst fortsetzen.`,
      pointsDelta: 0,
    };
  }

  const flagSet = new Set(next.flags);
  let totalRuleDelta = 0;
  let patientReaction: string | undefined;
  let unlockedObservation: string | undefined;

  if (event.type === 'ACTION_SELECTED' || event.type === 'OBSERVATION_COMPLETED') {
    if (!event.actionId) {
      return {
        state: currentState,
        accepted: false,
        rejectionReason: 'Fehlende Aktions-ID.',
        pointsDelta: 0,
      };
    }

    const action = scenario.actions.find(
      (a) => a.id === event.actionId && a.eventType === event.type
    );
    if (!action) {
      return {
        state: currentState,
        accepted: false,
        rejectionReason: `Unbekannte oder ungültige Aktion "${event.actionId}".`,
        pointsDelta: 0,
      };
    }

    if (!hasAllFlags(flagSet, action.requiredFlags)) {
      const reason =
        action.blockedReasonText ??
        (action.requiresPatientConsent
          ? 'Vorherige Absprache nötig: Kündigen Sie diese körpernahe Maßnahme zuerst im Gespräch an und holen Sie das Einverständnis ein.'
          : 'Erforderliche vorherige Sicherheits- oder Beobachtungsschritte fehlen noch.');
      next.feedbackFeed.unshift({
        id: `fb_req_${event.id}`,
        severity: 'warning',
        title: action.requiresPatientConsent
          ? 'Vorherige Absprache nötig'
          : 'Voraussetzung nicht erfüllt',
        message: reason,
        timestamp: event.timestamp,
      });
      return {
        state: next,
        accepted: false,
        rejectionReason: reason,
        pointsDelta: 0,
      };
    }

    if (hasAnyFlag(flagSet, action.blockedFlags)) {
      const reason =
        action.blockedReasonText ?? 'Diese Maßnahme wurde bereits durchgeführt oder ist nicht mehr nötig.';
      return {
        state: currentState,
        accepted: false,
        rejectionReason: reason,
        pointsDelta: 0,
      };
    }

    // Aktion als durchgeführt registrieren
    if (event.type === 'ACTION_SELECTED') {
      next.completedActions.push(action.id);
    } else {
      next.completedObservations.push(action.id);
    }

    // Vorherigen Flag-Snapshot für Regelauswertung vor Setzen der Aktionsflags sichern
    const preFlags = new Set(next.flags);

    for (const flag of action.setsFlags) {
      if (!next.flags.includes(flag)) {
        next.flags.push(flag);
      }
    }
    if (action.clearsFlags) {
      next.flags = next.flags.filter((f) => !action.clearsFlags!.includes(f));
    }

    if (action.unlocksObservationText && !next.unlockedObservations.includes(action.unlocksObservationText)) {
      next.unlockedObservations.push(action.unlocksObservationText);
      unlockedObservation = action.unlocksObservationText;
    }

    if (action.nextPatientState) {
      next.patientState = action.nextPatientState;
    }
    patientReaction = action.patientReaction;

    // Passende Bewertungsregeln gegen VOR-Zustand prüfen (damit requiredFlags/blockedFlags exakt greifen!)
    const matchingRules = scenario.scoringRules.filter(
      (r) =>
        r.triggerEvent === event.type &&
        r.actionId === action.id &&
        hasAllFlags(preFlags, r.requiredFlags) &&
        !hasAnyFlag(preFlags, r.blockedFlags)
    );

    for (const rule of matchingRules) {
      totalRuleDelta += applyScoringRule(next, scenario, rule, event);
    }

    const severity = action.isCriticalError
      ? 'critical'
      : action.plausibleDistractor || totalRuleDelta < 0
      ? 'warning'
      : 'positive';

    next.feedbackFeed.unshift({
      id: `fb_${event.id}`,
      severity,
      title: action.label,
      message: action.didacticHint,
      pointsDelta: totalRuleDelta !== 0 ? totalRuleDelta : undefined,
      timestamp: event.timestamp,
    });

    // Prüfe kritische Abbruchbedingungen
    const updatedFlagSet = new Set(next.flags);
    for (const crit of scenario.criticalFailureRules) {
      if (updatedFlagSet.has(crit.triggerFlag)) {
        next.status = 'FAILED';
        next.endedAt = event.timestamp;
        next.criticalFailure = {
          ruleId: crit.id,
          title: crit.title,
          reason: crit.reason,
          didacticExplanation: crit.didacticExplanation,
        };
        break;
      }
    }

    next.eventHistory.push(event);
    return {
      state: next,
      accepted: true,
      patientReaction,
      unlockedObservation,
      pointsDelta: totalRuleDelta,
    };
  }

  if (event.type === 'COMMUNICATION_INTENT') {
    if (!event.intentId) {
      return {
        state: currentState,
        accepted: false,
        rejectionReason: 'Fehlende Intent-ID.',
        pointsDelta: 0,
      };
    }

    const intent = scenario.allowedIntents.find((i) => i.id === event.intentId);
    if (!intent) {
      return {
        state: currentState,
        accepted: false,
        rejectionReason: `Unbekannte Gesprächsabsicht "${event.intentId}" abgelehnt.`,
        pointsDelta: 0,
      };
    }

    const confidence = event.confidence ?? 0;
    if (confidence < MIN_INTENT_CONFIDENCE) {
      return {
        state: currentState,
        accepted: false,
        rejectionReason: `Konfidenz (${confidence.toFixed(2)}) unter Schwellenwert (${MIN_INTENT_CONFIDENCE}). Keine Bewertung verbucht.`,
        pointsDelta: 0,
      };
    }

    if (intent.isClaimOnly) {
      next.feedbackFeed.unshift({
        id: `fb_claim_${event.id}`,
        severity: 'warning',
        title: 'Behauptete Handlung erkannt',
        message:
          'Eine mündliche Behauptung („Ich habe abgesichert / gemessen“) ersetzt keine tatsächlich über die Simulation ausgeführte Maßnahme.',
        pointsDelta: 0,
        timestamp: event.timestamp,
      });
      next.eventHistory.push(event);
      return {
        state: next,
        accepted: true,
        patientReaction: intent.patientReactionHint,
        pointsDelta: 0,
      };
    }

    if (!hasAllFlags(flagSet, intent.requiredFlags)) {
      return {
        state: currentState,
        accepted: false,
        rejectionReason: 'Voraussetzungen für diese Gesprächsabsicht noch nicht erfüllt.',
        pointsDelta: 0,
      };
    }

    const preFlags = new Set(next.flags);
    if (!next.triggeredIntents.includes(intent.id)) {
      next.triggeredIntents.push(intent.id);
    }

    for (const flag of intent.setsFlags) {
      if (!next.flags.includes(flag)) {
        next.flags.push(flag);
      }
    }

    if (intent.unlocksObservationText && !next.unlockedObservations.includes(intent.unlocksObservationText)) {
      next.unlockedObservations.push(intent.unlocksObservationText);
      unlockedObservation = intent.unlocksObservationText;
    }

    if (intent.nextPatientState) {
      next.patientState = intent.nextPatientState;
    }

    const matchingRules = scenario.scoringRules.filter(
      (r) =>
        r.triggerEvent === 'COMMUNICATION_INTENT' &&
        r.intentId === intent.id &&
        hasAllFlags(preFlags, r.requiredFlags) &&
        !hasAnyFlag(preFlags, r.blockedFlags)
    );

    for (const rule of matchingRules) {
      totalRuleDelta += applyScoringRule(next, scenario, rule, event);
    }

    if (totalRuleDelta > 0 || intent.isConsentGranting) {
      next.feedbackFeed.unshift({
        id: `fb_${event.id}`,
        severity: 'positive',
        title: intent.label,
        message: intent.patientReactionHint,
        ...(totalRuleDelta > 0 ? { pointsDelta: totalRuleDelta } : {}),
        timestamp: event.timestamp,
      });
    }

    next.eventHistory.push(event);
    return {
      state: next,
      accepted: true,
      patientReaction: intent.patientReactionHint,
      unlockedObservation,
      pointsDelta: totalRuleDelta,
    };
  }

  if (event.type === 'DOCUMENTATION_SUBMITTED') {
    if (next.documentationSubmitted) {
      return {
        state: currentState,
        accepted: false,
        rejectionReason: 'Pflegedokumentation wurde in dieser Sitzung bereits eingereicht.',
        pointsDelta: 0,
      };
    }

    const docText = (event.documentationText ?? '').trim();
    if (docText.length < 10) {
      return {
        state: currentState,
        accepted: false,
        rejectionReason: 'Bitte geben Sie eine nachvollziehbare Pflegedokumentation (mind. 10 Zeichen) ein.',
        pointsDelta: 0,
      };
    }

    const lowerDoc = docText.toLowerCase();
    const matchedIds: string[] = [];
    let docPoints = 0;

    for (const elem of scenario.documentationConfig.requiredElements) {
      const matched = elem.keywords.some((kw) => lowerDoc.includes(kw.toLowerCase()));
      if (matched) {
        matchedIds.push(elem.id);
        docPoints += elem.points;
      }
    }

    const compWeight = scenario.competencyWeights.documentation;
    const clampedDocPoints = Math.min(compWeight, docPoints);

    next.documentationSubmitted = true;
    next.documentationText = docText;
    next.documentationMatchedIds = matchedIds;
    if (!next.flags.includes('documentation_submitted')) {
      next.flags.push('documentation_submitted');
    }

    next.competencyScores.documentation = clampedDocPoints;
    next.score = Math.max(
      0,
      Math.min(
        next.maxScore,
        Object.values(next.competencyScores).reduce((sum, v) => sum + v, 0)
      )
    );

    next.auditLog.push({
      id: `audit_doc_${event.id}`,
      eventId: event.id,
      ruleId: `doc_eval_${scenario.id}`,
      competency: 'documentation',
      delta: clampedDocPoints,
      reason: `Dokumentation ausgewertet (${matchedIds.length}/${scenario.documentationConfig.requiredElements.length} Kerninhalte abgedeckt).`,
      reflectionTip: 'Eine vollständige Dokumentation nennt Symptom, Messwerte, durchgeführte Maßnahmen und Information an die Fachkraft.',
      timestamp: event.timestamp,
    });

    next.feedbackFeed.unshift({
      id: `fb_doc_${event.id}`,
      severity: clampedDocPoints >= compWeight * 0.7 ? 'positive' : 'warning',
      title: 'Pflegedokumentation erfasst',
      message: `${matchedIds.length} von ${scenario.documentationConfig.requiredElements.length} Dokumentationskriterien erkannt.`,
      pointsDelta: clampedDocPoints,
      timestamp: event.timestamp,
    });

    next.eventHistory.push(event);
    return {
      state: next,
      accepted: true,
      pointsDelta: clampedDocPoints,
    };
  }

  if (event.type === 'SCENARIO_COMPLETED') {
    next.status = 'COMPLETED';
    next.endedAt = event.timestamp;
    next.eventHistory.push(event);
    return { state: next, accepted: true, pointsDelta: 0 };
  }

  if (event.type === 'SCENARIO_FAILED') {
    next.status = 'FAILED';
    next.endedAt = event.timestamp;
    next.eventHistory.push(event);
    return { state: next, accepted: true, pointsDelta: 0 };
  }

  return {
    state: currentState,
    accepted: false,
    rejectionReason: `Nicht unterstützter Ereignistyp "${event.type}".`,
    pointsDelta: 0,
  };
}

export function replayGameEvents(
  scenario: ScenarioDefinition,
  sessionId: string,
  mode: SimulationMode,
  events: GameEvent[],
  startedAt?: number
): GameState {
  let state = createInitialGameState(
    scenario,
    sessionId,
    mode,
    startedAt ?? events[0]?.timestamp ?? Date.now()
  );
  for (const event of events) {
    const res = applyGameEvent(scenario, state, event);
    state = res.state;
  }
  return state;
}

export function computeDebriefing(
  scenario: ScenarioDefinition,
  state: GameState
): DebriefingResult {
  const competencies: CompetencyBreakdownItem[] = (
    Object.keys(scenario.competencyWeights) as CompetencyArea[]
  ).map((area) => {
    const max = scenario.competencyWeights[area];
    const earned = state.competencyScores[area];
    return {
      area,
      label: COMPETENCY_LABELS[area],
      earned,
      max,
      percentage: max > 0 ? Math.round((earned / max) * 100) : 0,
    };
  });

  const flagSet = new Set(state.flags);
  const missingMandatorySafety = scenario.mandatorySafetyFlags.filter(
    (f) => !flagSet.has(f)
  );

  const percentage =
    state.maxScore > 0 ? Math.round((state.score / state.maxScore) * 100) : 0;

  const passed =
    state.status !== 'FAILED' &&
    !state.criticalFailure &&
    missingMandatorySafety.length === 0 &&
    state.score >= scenario.completionConditions.minScoreToPass;

  const strengths: string[] = [];
  const improvements: string[] = [];
  const reflectionPrompts: string[] = [];
  const consequencesSummary: string[] = [];

  for (const entry of state.auditLog) {
    if (entry.delta > 0) {
      strengths.push(`${entry.reason} (+${entry.delta} XP)`);
    } else if (entry.delta < 0) {
      improvements.push(`${entry.reason} (${entry.delta} XP)`);
    }
    if (entry.reflectionTip && !reflectionPrompts.includes(entry.reflectionTip)) {
      reflectionPrompts.push(entry.reflectionTip);
    }
  }

  if (state.criticalFailure) {
    improvements.unshift(`${state.criticalFailure.title}: ${state.criticalFailure.reason}`);
    reflectionPrompts.unshift(state.criticalFailure.didacticExplanation);
  }

  // Fehlende wichtige Regeln & nicht abgedeckte Dokumentationselemente benennen
  const awardedSet = new Set(state.awardedRuleIds);
  for (const rule of scenario.scoringRules) {
    if (rule.points <= 0 || awardedSet.has(rule.id)) continue;
    // Wenn alternative Gruppe bereits voll erfüllt wurde, nicht als fehlend bemängeln
    if (rule.alternativeGroup && typeof rule.alternativeGroupCap === 'number') {
      const groupEarned = state.auditLog
        .filter((e) => {
          const matched = scenario.scoringRules.find((r) => r.id === e.ruleId);
          return matched?.alternativeGroup === rule.alternativeGroup && e.delta > 0;
        })
        .reduce((s, e) => s + e.delta, 0);
      if (groupEarned >= rule.alternativeGroupCap) continue;
    }
    improvements.push(`Ausgelassener bzw. unvollständiger Schritt: ${rule.feedback}`);
  }

  if (!state.documentationSubmitted) {
    improvements.push('Pflegedokumentation wurde am Ende nicht eingereicht.');
  } else {
    for (const docElem of scenario.documentationConfig.requiredElements) {
      if (!state.documentationMatchedIds.includes(docElem.id)) {
        improvements.push(`Dokumentation unvollständig – fehlender Punkt: ${docElem.label}`);
      }
    }
  }

  if (missingMandatorySafety.length > 0) {
    improvements.unshift(
      `Verpflichtende Sicherheits-/Kontrollschritte fehlten (${missingMandatorySafety.join(', ')}) – Bestehen dadurch blockiert.`
    );
  }

  if (strengths.length === 0) {
    strengths.push('Erste Orientierung im Szenario vorgenommen; nutzen Sie den nächsten Durchlauf für eine strukturierte Abfolge.');
  }

  if (reflectionPrompts.length === 0) {
    reflectionPrompts.push(
      'Wie können Sie im nächsten Durchlauf Patientensicherheit, gezielte Beobachtung und empathische Kommunikation noch besser verbinden?'
    );
  }

  // Konsequenzen nachvollziehbar aus Zustand & Aktionen ableiten
  consequencesSummary.push(
    `Patientenzustand am Ende der Simulation: ${translatePatientState(state.patientState)}.`
  );
  if (state.unlockedObservations.length > 0) {
    consequencesSummary.push(
      `Durch gezielte Kontrollen/Fragen ermittelte Befunde: ${state.unlockedObservations.join(' | ')}`
    );
  } else {
    consequencesSummary.push(
      'Es wurden keine versteckten klinischen Befunde oder Beobachtungen freigeschaltet.'
    );
  }
  if (state.criticalFailure) {
    consequencesSummary.push(`Abbruchfolge: ${state.criticalFailure.reason}`);
  }

  return {
    sessionId: state.sessionId,
    scenarioId: scenario.id,
    scenarioTitle: scenario.title,
    status: state.status,
    totalScore: state.score,
    maxScore: state.maxScore,
    percentage,
    passed,
    missingMandatorySafety,
    competencies,
    strengths,
    improvements,
    reflectionPrompts,
    consequencesSummary,
    empathyEvaluation: state.empathyEvaluation,
    completedAt: state.endedAt ?? Date.now(),
  };
}

export function translatePatientState(state: PatientState): string {
  const labels: Record<PatientState, string> = {
    STABLE: 'Stabilisiert',
    ANXIOUS: 'Ängstlich / verunsichert',
    DETERIORATING: 'Zustand kritisch verschlechtert',
    IMPROVING: 'Spürbar gebessert',
    NEEDS_ASSISTANCE: 'Benötigt Unterstützung',
  };
  return labels[state];
}
