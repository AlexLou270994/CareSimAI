import { z } from 'zod';

export const SessionStatusSchema = z.enum([
  'READY',
  'CONNECTING',
  'ACTIVE',
  'PAUSED',
  'COMPLETED',
  'FAILED',
  'ERROR',
]);

export const PatientStateSchema = z.enum([
  'STABLE',
  'ANXIOUS',
  'DETERIORATING',
  'IMPROVING',
  'NEEDS_ASSISTANCE',
]);

export const GameEventTypeSchema = z.enum([
  'SESSION_STARTED',
  'SESSION_PAUSED',
  'SESSION_RESUMED',
  'ACTION_SELECTED',
  'OBSERVATION_COMPLETED',
  'COMMUNICATION_INTENT',
  'DOCUMENTATION_SUBMITTED',
  'PATIENT_STATE_CHANGED',
  'SCENARIO_COMPLETED',
  'SCENARIO_FAILED',
]);

export const EventSourceSchema = z.enum([
  'USER_ACTION',
  'VOICE_AI',
  'TEXT_PARSER',
  'LOCAL_DIALOG',
  'SYSTEM',
]);

export const CreateSessionRequestSchema = z.object({
  scenarioId: z.string().min(1).max(120),
  mode: z.literal('live').default('live'),
  traineeName: z.string().trim().max(60).optional(),
  localByokApiKey: z.string().trim().min(10).max(256).optional(),
});

export const SubmitGameEventRequestSchema = z.object({
  requestId: z.string().uuid().optional(),
  type: GameEventTypeSchema,
  actionId: z.string().min(1).max(120).optional(),
  intentId: z.string().min(1).max(120).optional(),
  confidence: z.number().min(0).max(1).optional(),
  source: EventSourceSchema.default('USER_ACTION'),
  documentationText: z.string().max(4000).optional(),
});

export const ChatTurnRequestSchema = z.object({
  message: z.string().trim().min(1).max(1200),
  inputMethod: z.enum(['text', 'voice', 'local']).default('text'),
  /** Optional nur für lokale BYOK-Entwicklung, falls explizit aktiviert */
  localByokApiKey: z.string().trim().min(10).max(256).optional(),
});

export const EmpathyCriterionScoreSchema = z.object({
  id: z.enum([
    'empathy_validation',
    'respect_tone',
    'active_listening',
    'clarity_reassurance',
  ]),
  label: z.string().min(1).max(120),
  score: z.number().min(0).max(25),
  maxScore: z.number().min(1).max(25).default(25),
  rating: z.enum(['stark', 'solide', 'ausbaufähig', 'kritisch']),
  justification: z.string().min(5).max(800),
});

export const EmpathyEvaluationAiPayloadSchema = z.object({
  overallScore: z.number().min(0).max(100),
  ratingLabel: z.string().min(2).max(120),
  summaryJustification: z.string().min(10).max(1600),
  criteria: z.array(EmpathyCriterionScoreSchema).min(1).max(6),
  positiveObservations: z.array(z.string().min(1).max(500)).max(6).default([]),
  criticalObservations: z.array(z.string().min(1).max(500)).max(6).default([]),
  improvementSuggestions: z.array(z.string().min(1).max(500)).max(6).default([]),
});

export const ReportCommunicationIntentToolSchema = z.object({
  intentId: z.string().min(1).max(120),
  confidence: z.number().min(0).max(1),
  evidenceQuote: z.string().min(1).max(400),
  isClaimedActionOnly: z.boolean().optional().default(false),
});

export const LiveClientInitMessageSchema = z.object({
  type: z.literal('init'),
  avatarMode: z.enum(['auto', 'native_video', 'simplified']).default('auto'),
  prebuiltAvatarName: z.string().min(1).max(80).optional(),
  customAvatarImageBase64: z.string().max(4_000_000).optional(),
  customAvatarImageMimeType: z.enum(['image/jpeg', 'image/png']).optional(),
  localByokApiKey: z.string().trim().min(10).max(256).optional(),
  enableVoiceOutput: z.boolean().default(true),
});

export type CreateSessionRequest = z.infer<typeof CreateSessionRequestSchema>;
export type SubmitGameEventRequest = z.infer<typeof SubmitGameEventRequestSchema>;
export type ChatTurnRequest = z.infer<typeof ChatTurnRequestSchema>;
export type ReportCommunicationIntentToolArgs = z.infer<typeof ReportCommunicationIntentToolSchema>;
export type LiveClientInitMessage = z.infer<typeof LiveClientInitMessageSchema>;
