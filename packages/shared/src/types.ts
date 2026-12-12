export type SessionStatus =
  | 'READY'
  | 'CONNECTING'
  | 'ACTIVE'
  | 'PAUSED'
  | 'COMPLETED'
  | 'FAILED'
  | 'ERROR';

export type PatientState =
  | 'STABLE'
  | 'ANXIOUS'
  | 'DETERIORATING'
  | 'IMPROVING'
  | 'NEEDS_ASSISTANCE';

export type CompetencyArea =
  | 'communication'
  | 'observation'
  | 'interventions'
  | 'safety'
  | 'documentation';

export type GameEventType =
  | 'SESSION_STARTED'
  | 'SESSION_PAUSED'
  | 'SESSION_RESUMED'
  | 'ACTION_SELECTED'
  | 'OBSERVATION_COMPLETED'
  | 'COMMUNICATION_INTENT'
  | 'DOCUMENTATION_SUBMITTED'
  | 'PATIENT_STATE_CHANGED'
  | 'SCENARIO_COMPLETED'
  | 'SCENARIO_FAILED';

export type DifficultyLevel = 'Einsteiger' | 'Fortgeschritten' | 'Anspruchsvoll';

export type ActionCategory = 'safety' | 'observation' | 'intervention' | 'escalation';

export type SimulationMode = 'local' | 'live';

export type EventSource = 'USER_ACTION' | 'VOICE_AI' | 'TEXT_PARSER' | 'LOCAL_DIALOG' | 'SYSTEM';

export type PatientAvatarPreset =
  | 'elderly_female'
  | 'adult_male'
  | 'elderly_male'
  | 'adult_female';

export interface PatientProfile {
  /** Pseudonymisiertes Kürzel für die Pflegeansicht, z. B. "G. W." */
  patientCode: string;
  /** Anzeigename im fiktiven Rollenspiel, z. B. "Frau Weber" */
  displayName: string;
  age: number;
  gender: 'female' | 'male';
  avatarPreset: PatientAvatarPreset;
  /** Optionale ID für vorgefertigten Gemini Live Avatar (z. B. "Ben") */
  liveAvatarPresetName?: string;
  /** Stimmenprofil für Gemini Live API / TTS */
  voiceName: string;
  /** Optionale Ersatzstimme aus den 8 Kernstimmen, falls eine Modellvariante HD-Stimmen ablehnt */
  fallbackVoiceName?: string;
  voiceDirective: string;
  biography: string;
  communicationStyle: string;
}

export interface HiddenInfoItem {
  id: string;
  revealedByFlag: string;
  title: string;
  detail: string;
  category: 'anamnese' | 'symptom' | 'vital' | 'risiko';
}

export interface ObservableSymptom {
  id: string;
  label: string;
  visibleAtStart: boolean;
  revealedByFlag?: string;
  severity: 'low' | 'medium' | 'high';
}

export interface ScenarioAction {
  id: string;
  label: string;
  /** Kurzer 2-4-Wort-Titel für schnelles Erfassen auf den Kacheln während des Gesprächs */
  shortLabel?: string;
  description: string;
  category: ActionCategory;
  eventType: 'ACTION_SELECTED' | 'OBSERVATION_COMPLETED';
  requiredFlags: string[];
  blockedFlags: string[];
  setsFlags: string[];
  clearsFlags?: string[];
  nextPatientState?: PatientState;
  isCriticalError?: boolean;
  criticalFailureFlag?: string;
  plausibleDistractor?: boolean;
  patientReaction: string;
  didacticHint: string;
  unlocksObservationText?: string;
  blockedReasonText?: string;
  /** Kennzeichnet körpernahe/intime Maßnahmen, die vorher im Gespräch angekündigt/abgesprochen werden müssen */
  requiresPatientConsent?: boolean;
  /** Kurzer Hinweis für Hover/Tooltip, warum vorherige Absprache mit dem Patienten erforderlich ist */
  consentHint?: string;
}

export interface AllowedCommunicationIntent {
  id: string;
  label: string;
  /** Kurzer 2-4-Wort-Titel für Gesprächsimpuls-Kacheln */
  shortLabel?: string;
  description: string;
  examples: string[];
  setsFlags: string[];
  requiredFlags: string[];
  /**
   * Wenn true, handelt es sich nur um eine sprachlich behauptete Handlung
   * (z. B. "Ich habe gesichert"). Darf KEINE Punkte für echte Maßnahmenausführung vergeben!
   */
  isClaimOnly?: boolean;
  /** Wenn true, bestätigt das Gespräch ein Einverständnis für körpernahe/intime Maßnahmen */
  isConsentGranting?: boolean;
  nextPatientState?: PatientState;
  patientReactionHint: string;
  unlocksObservationText?: string;
}

export interface ScoringRule {
  id: string;
  competency: CompetencyArea;
  triggerEvent: GameEventType;
  actionId?: string;
  intentId?: string;
  /** Positive XP oder negativer Punktabzug bei kritischem Fehler */
  points: number;
  /** Optionale Gruppe für alternative gleichwertige Handlungswege (höchstens volle Gruppenpunkte) */
  alternativeGroup?: string;
  alternativeGroupCap?: number;
  repeatable: boolean;
  requiredFlags: string[];
  blockedFlags: string[];
  feedback: string;
  reflectionTip: string;
}

export interface CriticalFailureRule {
  id: string;
  triggerFlag: string;
  title: string;
  reason: string;
  didacticExplanation: string;
}

export interface DocumentationElementRule {
  id: string;
  label: string;
  keywords: string[];
  points: number;
}

export interface DocumentationConfig {
  promptLabel: string;
  requiredElements: DocumentationElementRule[];
  exampleModelNote: string;
}

export interface ScriptedDialogTurn {
  id: string;
  label: string;
  traineeText: string;
  patientReply: string;
  detectedIntentId?: string;
  confidence: number;
}

export interface HandoverMetadata {
  /** Bereich / Station für die Patientenübergabe */
  setting: string;
  /** Schicht & Uhrzeit bei Übergabe */
  shiftTime: string;
  /** Hauptanlass / klinischer Fokus in wenigen Worten */
  primaryFocus: string;
  /** Wichtiger Rahmen- oder Sicherheitshinweis für das Patientenblatt */
  safetyNote?: string;
}

export interface ScenarioDefinition {
  id: string;
  version: string;
  title: string;
  shortDescription: string;
  estimatedScope: string;
  difficulty: DifficultyLevel;
  clinicalDisclaimer: string;
  sourceReferences: string[];
  learningObjectives: string[];
  patientProfile: PatientProfile;
  handoverMeta?: HandoverMetadata;
  initialSituation: string;
  initialTask: string;
  initialGreeting: string;
  initialPatientState: PatientState;
  initialFlags: string[];
  knownInformation: string[];
  hiddenInformation: HiddenInfoItem[];
  observableSymptoms: ObservableSymptom[];
  actions: ScenarioAction[];
  allowedIntents: AllowedCommunicationIntent[];
  competencyWeights: Record<CompetencyArea, number>;
  scoringRules: ScoringRule[];
  mandatorySafetyFlags: string[];
  completionConditions: {
    requiredAllFlags: string[];
    requiredAnyFlags?: string[];
    minScoreToPass: number;
  };
  criticalFailureRules: CriticalFailureRule[];
  documentationConfig: DocumentationConfig;
  scriptedTurns: ScriptedDialogTurn[];
}

export interface GameEvent {
  id: string;
  sessionId: string;
  type: GameEventType;
  actionId?: string;
  intentId?: string;
  confidence?: number;
  source: EventSource;
  documentationText?: string;
  timestamp: number;
}

export interface ScoreAuditEntry {
  id: string;
  eventId: string;
  ruleId: string;
  competency: CompetencyArea;
  delta: number;
  reason: string;
  reflectionTip: string;
  timestamp: number;
}

export interface FeedbackFeedItem {
  id: string;
  severity: 'positive' | 'warning' | 'critical' | 'info';
  title: string;
  message: string;
  pointsDelta?: number;
  timestamp: number;
}

export interface ChatTranscriptEntry {
  id: string;
  speaker: 'trainee' | 'patient' | 'system';
  text: string;
  timestamp: number;
  source: 'voice' | 'text' | 'local' | 'system';
}

export type EmpathyCriterionId =
  | 'empathy_validation'
  | 'respect_tone'
  | 'active_listening'
  | 'clarity_reassurance';

export type EmpathyCriterionRating = 'stark' | 'solide' | 'ausbaufähig' | 'kritisch';

export interface EmpathyCriterionScore {
  id: EmpathyCriterionId;
  label: string;
  score: number;
  maxScore: number;
  rating: EmpathyCriterionRating;
  justification: string;
}

export interface EmpathyEvaluation {
  evaluatedBy: 'ai' | 'local_fallback';
  modelUsed?: string;
  overallScore: number;
  ratingLabel: string;
  summaryJustification: string;
  criteria: EmpathyCriterionScore[];
  positiveObservations: string[];
  criticalObservations: string[];
  improvementSuggestions: string[];
  transcriptTurnCount: number;
  evaluatedAt: number;
}

export interface GameState {
  liveTranscriptIncomplete?: boolean;
  /** Serverseitige Reihenfolge gespeicherter Zustände. */
  revision?: number;
  sessionId: string;
  scenarioId: string;
  scenarioVersion: string;
  mode: SimulationMode;
  traineeName?: string;
  status: SessionStatus;
  patientState: PatientState;
  flags: string[];
  completedActions: string[];
  completedObservations: string[];
  triggeredIntents: string[];
  awardedRuleIds: string[];
  unlockedObservations: string[];
  score: number;
  maxScore: number;
  competencyScores: Record<CompetencyArea, number>;
  documentationSubmitted: boolean;
  documentationText: string;
  documentationMatchedIds: string[];
  criticalFailure?: {
    ruleId: string;
    title: string;
    reason: string;
    didacticExplanation: string;
  };
  auditLog: ScoreAuditEntry[];
  eventHistory: GameEvent[];
  feedbackFeed: FeedbackFeedItem[];
  transcript: ChatTranscriptEntry[];
  empathyEvaluation?: EmpathyEvaluation;
  startedAt: number;
  endedAt?: number;
}

export interface CompetencyBreakdownItem {
  area: CompetencyArea;
  label: string;
  earned: number;
  max: number;
  percentage: number;
}

export interface DebriefingResult {
  sessionId: string;
  scenarioId: string;
  scenarioTitle: string;
  status: SessionStatus;
  totalScore: number;
  maxScore: number;
  percentage: number;
  passed: boolean;
  missingMandatorySafety: string[];
  competencies: CompetencyBreakdownItem[];
  strengths: string[];
  improvements: string[];
  reflectionPrompts: string[];
  consequencesSummary: string[];
  empathyEvaluation?: EmpathyEvaluation;
  aiNarrative?: string;
  completedAt: number;
}

export interface PersistedSessionSummary {
  sessionId: string;
  scenarioId: string;
  scenarioTitle: string;
  mode: SimulationMode;
  traineeName?: string;
  status: SessionStatus;
  score: number;
  maxScore: number;
  percentage: number;
  passed: boolean;
  startedAt: number;
  endedAt?: number;
}

export interface ServerCapabilities {
  hasGeminiApiKey: boolean;
  hasVertexAiConfig: boolean;
  requiresApiKey: boolean;
  liveAvatarVideoEnabled: boolean;
  liveModel: string;
  textModel: string;
  availableLiveAvatarPresets: string[];
  recommendedMode: SimulationMode;
  notes: string[];
}
