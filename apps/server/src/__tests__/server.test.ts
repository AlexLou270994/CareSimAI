import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import WebSocket from 'ws';

const fetchMock = vi.fn<typeof fetch>();

function makeOpenAiChatResponse(content: string): Response {
  return new Response(
    JSON.stringify({
      choices: [{ message: { content } }],
    }),
    {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }
  );
}

import { buildApp } from '../app.js';
import type { ServerConfig } from '../config.js';
import { SessionStore } from '../storage/sessionStore.js';

function makeAiEmpathyJson(overallScore: number, summaryJustification: string, criticalObservations: string[] = []) {
  return JSON.stringify({
    overallScore,
    ratingLabel: overallScore < 40 ? 'Unempathisch / Unangemessen' : 'Sehr empathisch & professionell',
    summaryJustification,
    criteria: [
      {
        id: 'empathy_validation',
        label: 'Empathie & emotionale Validierung',
        score: overallScore < 40 ? 5 : 23,
        maxScore: 25,
        rating: overallScore < 40 ? 'kritisch' : 'stark',
        justification:
          overallScore < 40
            ? 'Sorgen und Beschwerden des Patienten wurden abgewertet.'
            : 'Die Pflegekraft geht ruhig und einfühlsam auf Schwindel und Ängste ein.',
      },
      {
        id: 'respect_tone',
        label: 'Wertschätzung, Respekt & Professionalität',
        score: overallScore < 40 ? 4 : 24,
        maxScore: 25,
        rating: overallScore < 40 ? 'kritisch' : 'stark',
        justification:
          overallScore < 40
            ? 'Respektlose und abwertende Aussagen gegenüber dem Patienten.'
            : 'Durchgehend wertschätzende, höfliche Ansprache.',
      },
      {
        id: 'active_listening',
        label: 'Aktives Zuhören & Eingehen auf den Patienten',
        score: overallScore < 40 ? 6 : 22,
        maxScore: 25,
        rating: overallScore < 40 ? 'kritisch' : 'stark',
        justification:
          overallScore < 40
            ? 'Keine gezielten Rückfragen an die Patientin / den Patienten.'
            : 'Aktive Rückfragen und Eingehen auf geäußerte Symptome.',
      },
      {
        id: 'clarity_reassurance',
        label: 'Verständliche, beruhigende Gesprächsführung',
        score: overallScore < 40 ? 7 : 22,
        maxScore: 25,
        rating: overallScore < 40 ? 'kritisch' : 'stark',
        justification:
          overallScore < 40
            ? 'Fehlende ruhige Struktur in der Begleitung.'
            : 'Klar strukturierte, beruhigende Ankündigung der Maßnahmen.',
      },
    ],
    positiveObservations:
      overallScore < 40 ? [] : ['Ruhige Beruhigung und Begleitung im Gespräch.'],
    criticalObservations,
    improvementSuggestions: ['Weiterhin Ängste aktiv aufgreifen und jeden Schritt erklären.'],
  });
}

describe('CareSim Backend API & WebSocket Integration', () => {
  let tmpDir: string;
  let config: ServerConfig;

  beforeEach(async () => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'caresim-test-'));
    config = {
      port: 0,
      host: '127.0.0.1',
      dataFilePath: path.join(tmpDir, 'sessions.json'),
      webDistPath: path.join(tmpDir, 'nonexistent-dist'),
      geminiApiKey: undefined,
      googleCloudProject: undefined,
      googleCloudLocation: 'us-central1',
      enableLiveAvatarVideo: false,
      liveModel: 'gpt-realtime',
      textModel: 'gpt-4.1-mini',
    };
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('returns capabilities on /api/health and scenarios on /api/scenarios', async () => {
    const app = await buildApp({ config, store: new SessionStore(config.dataFilePath) });
    try {
      const healthRes = await app.inject({ method: 'GET', url: '/api/health' });
      expect(healthRes.statusCode).toBe(200);
      const healthBody = healthRes.json();
      expect(healthBody.ok).toBe(true);
      expect(healthBody.capabilities.hasGeminiApiKey).toBe(false);
      expect(healthBody.capabilities.requiresApiKey).toBe(true);
      expect(healthBody.capabilities.recommendedMode).toBe('live');

      const scenRes = await app.inject({ method: 'GET', url: '/api/scenarios' });
      expect(scenRes.statusCode).toBe(200);
      const scenBody = scenRes.json();
      expect(scenBody.scenarios).toHaveLength(4);
      expect(scenBody.scenarios[0].id).toBe('scenario-1-mobilisation');
      expect(scenBody.scenarios[1].id).toBe('scenario-2-postop-pain');
      expect(scenBody.scenarios[2].id).toBe('scenario-3-copd-dyspnea');
      expect(scenBody.scenarios[3].id).toBe('scenario-4-dementia-agitation');
    } finally {
      await app.close();
    }
  });

  it('blocks session creation, chat, and debrief evaluation with 401 when no API credentials are provided', async () => {
    const dataFile = path.join(tmpDir, 'sessions-nokey.json');
    await fs.writeFile(
      dataFile,
      JSON.stringify({
        sessions: {
          'active-no-key': {
            sessionId: 'active-no-key',
            scenarioId: 'scenario-1-mobilisation',
            scenarioVersion: '1.0.0',
            mode: 'live',
            status: 'ACTIVE',
            patientState: 'DIZZY',
            flags: [],
            completedActions: [],
            completedObservations: [],
            triggeredIntents: [],
            awardedRuleIds: [],
            unlockedObservations: [],
            score: 0,
            maxScore: 100,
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
            feedbackFeed: [],
            transcript: [
              { id: 't1', speaker: 'trainee', text: 'Hallo Frau Weber.', timestamp: 1000, source: 'text' },
            ],
            startedAt: 1000,
          },
        },
      }),
      'utf-8'
    );

    const app = await buildApp({ config, store: new SessionStore(dataFile) });
    try {
      const createRes = await app.inject({
        method: 'POST',
        url: '/api/sessions',
        payload: { scenarioId: 'scenario-1-mobilisation', mode: 'live', traineeName: 'Anna M.' },
      });
      expect(createRes.statusCode).toBe(401);
      expect(createRes.json().error).toBe('MISSING_API_CREDENTIALS');

      const chatRes = await app.inject({
        method: 'POST',
        url: '/api/sessions/active-no-key/chat',
        payload: { message: 'Wie geht es Ihnen?', inputMethod: 'text' },
      });
      expect(chatRes.statusCode).toBe(401);
      expect(chatRes.json().error).toBe('MISSING_API_CREDENTIALS');

      const debriefRes = await app.inject({
        method: 'POST',
        url: '/api/sessions/active-no-key/debrief',
        payload: { includeEmpathyEvaluation: true },
      });
      expect(debriefRes.statusCode).toBe(401);
      expect(debriefRes.json().error).toBe('MISSING_API_CREDENTIALS');
    } finally {
      await app.close();
    }
  });

  it('persists session lifecycle with BYOK key, enforces rules, handles Gemini chat, and evaluates AI empathy debrief', async () => {
    const dataFile = path.join(tmpDir, 'sessions.json');
    const app = await buildApp({ config, store: new SessionStore(dataFile) });
    const testByokKey = 'AIzaMockLiveKey123456789';

    try {
      // 1. Create session with traineeName + BYOK API key
      const createRes = await app.inject({
        method: 'POST',
        url: '/api/sessions',
        payload: {
          scenarioId: 'scenario-1-mobilisation',
          mode: 'live',
          traineeName: 'Anna M.',
          localByokApiKey: testByokKey,
        },
      });
      expect(createRes.statusCode).toBe(201);
      const { state } = createRes.json();
      const sessionId = state.sessionId;
      expect(state.status).toBe('READY');
      expect(state.score).toBe(0);
      expect(state.traineeName).toBe('Anna M.');

      // 2. Claimed action without real execution yields 0 points even from AI
      fetchMock.mockResolvedValueOnce(
        makeOpenAiChatResponse(
          JSON.stringify({
            patientReply: 'Mir ist immer noch schwindelig, ich sitze noch gar nicht sicher.',
            detectedIntentId: 'intent_claimed_action_only',
            confidence: 0.92,
            isClaimedActionOnly: true,
          })
        )
      );
      const claimChat = await app.inject({
        method: 'POST',
        url: `/api/sessions/${sessionId}/chat`,
        payload: {
          message: 'Ich habe Sie schon sicher hingesetzt und den Blutdruck gemessen.',
          inputMethod: 'text',
          localByokApiKey: testByokKey,
        },
      });
      expect(claimChat.statusCode).toBe(200);
      expect(claimChat.json().pointsDelta).toBe(0);
      expect(claimChat.json().isLocalMode).toBe(false);
      expect(claimChat.json().state.flags).not.toContain('patient_seated_safely');

      // 3. Premature action blocked (missing prerequisites)
      const premature = await app.inject({
        method: 'POST',
        url: `/api/sessions/${sessionId}/events`,
        payload: {
          type: 'ACTION_SELECTED',
          actionId: 'act_offer_water_position',
          source: 'USER_ACTION',
        },
      });
      expect(premature.statusCode).toBe(200);
      expect(premature.json().accepted).toBe(false);

      // 4. Execute safe seating + vitals + environment + escalation + documentation
      const seat = await app.inject({
        method: 'POST',
        url: `/api/sessions/${sessionId}/events`,
        payload: {
          type: 'ACTION_SELECTED',
          actionId: 'act_seat_patient_safely',
          source: 'USER_ACTION',
        },
      });
      expect(seat.json().accepted).toBe(true);
      expect(seat.json().pointsDelta).toBe(15);

      const seatAgain = await app.inject({
        method: 'POST',
        url: `/api/sessions/${sessionId}/events`,
        payload: {
          type: 'ACTION_SELECTED',
          actionId: 'act_seat_patient_safely',
          source: 'USER_ACTION',
        },
      });
      expect(seatAgain.json().accepted).toBe(false);
      expect(seatAgain.json().state.score).toBe(15);

      const vitals = await app.inject({
        method: 'POST',
        url: `/api/sessions/${sessionId}/events`,
        payload: {
          type: 'OBSERVATION_COMPLETED',
          actionId: 'obs_measure_vitals',
          source: 'USER_ACTION',
        },
      });
      expect(vitals.json().accepted).toBe(true);
      expect(vitals.json().unlockedObservation).toContain('92/58');

      // Empathy intent detected by OpenAI
      fetchMock.mockResolvedValueOnce(
        makeOpenAiChatResponse(
          JSON.stringify({
            patientReply: 'Danke, dass Sie mich so ruhig festhalten, Frau M.',
            detectedIntentId: 'intent_empathic_reassurance',
            confidence: 0.94,
            isClaimedActionOnly: false,
          })
        )
      );
      const empathyChat = await app.inject({
        method: 'POST',
        url: `/api/sessions/${sessionId}/chat`,
        payload: {
          message: 'Frau Weber, bleiben Sie ganz ruhig, ich halte Sie sicher fest.',
          inputMethod: 'text',
          localByokApiKey: testByokKey,
        },
      });
      expect(empathyChat.json().pointsDelta).toBe(10);

      await app.inject({
        method: 'POST',
        url: `/api/sessions/${sessionId}/events`,
        payload: {
          type: 'OBSERVATION_COMPLETED',
          actionId: 'obs_assess_fall_risk_env',
          source: 'USER_ACTION',
        },
      });
      await app.inject({
        method: 'POST',
        url: `/api/sessions/${sessionId}/events`,
        payload: {
          type: 'ACTION_SELECTED',
          actionId: 'act_calm_and_guide_breathing',
          source: 'USER_ACTION',
        },
      });
      await app.inject({
        method: 'POST',
        url: `/api/sessions/${sessionId}/events`,
        payload: {
          type: 'ACTION_SELECTED',
          actionId: 'act_call_colleague_or_nurse',
          source: 'USER_ACTION',
        },
      });

      const doc = await app.inject({
        method: 'POST',
        url: `/api/sessions/${sessionId}/events`,
        payload: {
          type: 'DOCUMENTATION_SUBMITTED',
          documentationText:
            'Akuter Schwindel bei Mobilisation. RR 92/58 mmHg, Puls 104/min. Sicher ins Bett gesetzt, Pflegefachkraft informiert.',
          source: 'USER_ACTION',
        },
      });
      expect(doc.json().accepted).toBe(true);

      const finish = await app.inject({
        method: 'POST',
        url: `/api/sessions/${sessionId}/events`,
        payload: { type: 'SCENARIO_COMPLETED', source: 'SYSTEM' },
      });
      expect(finish.json().state.status).toBe('COMPLETED');

      // Debrief invokes AI empathy evaluator + narrative
      fetchMock
        .mockResolvedValueOnce(
          makeOpenAiChatResponse(
            makeAiEmpathyJson(
              91,
              'Die Pflegekraft beruhigt Frau Weber durchgehend einfühlsam und strukturiert.'
            )
          )
        )
        .mockResolvedValueOnce(
          makeOpenAiChatResponse('Sehr gute Leistung im Mobilisationsszenario.')
        );

      const debriefRes = await app.inject({
        method: 'POST',
        url: `/api/sessions/${sessionId}/debrief`,
        payload: {
          includeEmpathyEvaluation: true,
          includeAiNarrative: true,
          localByokApiKey: testByokKey,
        },
      });
      expect(debriefRes.statusCode).toBe(200);
      const { debriefing, state: debriefState } = debriefRes.json();
      expect(debriefing.passed).toBe(true);
      expect(debriefing.aiNarrative).toContain('Sehr gute Leistung');
      expect(debriefing.empathyEvaluation.evaluatedBy).toBe('ai');
      expect(debriefState.empathyEvaluation.evaluatedBy).toBe('ai');
      expect(debriefing.empathyEvaluation.criteria).toHaveLength(4);

      const newStore = new SessionStore(dataFile);
      const summaries = await newStore.listSummaries();
      expect(summaries).toHaveLength(1);
      expect(summaries[0]?.sessionId).toBe(sessionId);
      expect(summaries[0]?.passed).toBe(true);
      expect(summaries[0]?.mode).toBe('live');
      expect(summaries[0]?.traineeName).toBe('Anna M.');
    } finally {
      await app.close();
    }
  });

  it('migrates legacy demo sessions cleanly and re-evaluates via AI when credentials are provided', async () => {
    const dataFile = path.join(tmpDir, 'legacy-sessions.json');
    await fs.writeFile(
      dataFile,
      JSON.stringify({
        sessions: {
          'legacy-1': {
            sessionId: 'legacy-1',
            scenarioId: 'scenario-2-postop-pain',
            scenarioVersion: '1.0.0',
            mode: 'demo',
            status: 'COMPLETED',
            patientState: 'ANXIOUS',
            flags: [],
            completedActions: [],
            completedObservations: [],
            triggeredIntents: [],
            awardedRuleIds: [],
            unlockedObservations: [],
            score: 0,
            maxScore: 100,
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
            feedbackFeed: [],
            transcript: [
              {
                id: 't1',
                speaker: 'trainee',
                text: 'Hören Sie auf herumzuheulen und stellen Sie sich nicht so an, Sie nerven mich.',
                timestamp: 1000,
                source: 'demo',
              },
            ],
            startedAt: 1000,
            endedAt: 2000,
          },
        },
      }),
      'utf-8'
    );

    const app = await buildApp({ config, store: new SessionStore(dataFile) });
    try {
      const listRes = await app.inject({ method: 'GET', url: '/api/sessions' });
      expect(listRes.statusCode).toBe(200);
      expect(listRes.json().sessions[0]?.mode).toBe('local');

      fetchMock.mockResolvedValueOnce(
        makeOpenAiChatResponse(
          makeAiEmpathyJson(
            22,
            'Die Kommunikation ist massiv unempathisch und abwertend gegenüber dem Patienten.',
            ['Abwertende Aussage: „Hören Sie auf herumzuheulen.“']
          )
        )
      );

      const debriefRes = await app.inject({
        method: 'POST',
        url: '/api/sessions/legacy-1/debrief',
        payload: {
          includeEmpathyEvaluation: true,
          localByokApiKey: 'AIzaMockLegacyKey123456',
        },
      });
      expect(debriefRes.statusCode).toBe(200);
      const { empathyEvaluation } = debriefRes.json().debriefing;
      expect(empathyEvaluation.evaluatedBy).toBe('ai');
      expect(empathyEvaluation.overallScore).toBeLessThan(40);
      expect(empathyEvaluation.criticalObservations.length).toBeGreaterThan(0);
    } finally {
      await app.close();
    }
  });

  it('supports Gemini dialog turns for Scenario 3 and Scenario 4 with BYOK key', async () => {
    const app = await buildApp({ config, store: new SessionStore(config.dataFilePath) });
    const key = 'AIzaMockScenariosKey1234';
    try {
      const s3 = await app.inject({
        method: 'POST',
        url: '/api/sessions',
        payload: { scenarioId: 'scenario-3-copd-dyspnea', mode: 'live', localByokApiKey: key },
      });
      expect(s3.statusCode).toBe(201);
      fetchMock.mockResolvedValueOnce(
        makeOpenAiChatResponse(
          JSON.stringify({
            patientReply: 'Ja, das Spray habe ich heute früh schon genommen… aber es hilft kaum…',
            detectedIntentId: 'intent_ask_inhaler_triggers',
            confidence: 0.91,
            isClaimedActionOnly: false,
          })
        )
      );
      const s3Chat = await app.inject({
        method: 'POST',
        url: `/api/sessions/${s3.json().state.sessionId}/chat`,
        payload: {
          message: 'Haben Sie Ihr Bedarfsspray heute schon genutzt?',
          inputMethod: 'text',
          localByokApiKey: key,
        },
      });
      expect(s3Chat.json().detectedIntentId).toBe('intent_ask_inhaler_triggers');

      const s4 = await app.inject({
        method: 'POST',
        url: '/api/sessions',
        payload: { scenarioId: 'scenario-4-dementia-agitation', mode: 'live', localByokApiKey: key },
      });
      expect(s4.statusCode).toBe(201);
      fetchMock.mockResolvedValueOnce(
        makeOpenAiChatResponse(
          JSON.stringify({
            patientReply: 'Ach, ich habe solche Angst um meinen Karl… danke, dass Sie hier bleiben.',
            detectedIntentId: 'intent_validate_feelings',
            confidence: 0.93,
            isClaimedActionOnly: false,
          })
        )
      );
      const s4Chat = await app.inject({
        method: 'POST',
        url: `/api/sessions/${s4.json().state.sessionId}/chat`,
        payload: {
          message: 'Sie machen sich Sorgen um Ihren Karl, ich bleibe ruhig bei Ihnen.',
          inputMethod: 'text',
          localByokApiKey: key,
        },
      });
      expect(s4Chat.json().detectedIntentId).toBe('intent_validate_feelings');
    } finally {
      await app.close();
    }
  });

  it('returns structured MISSING_CREDENTIALS error over WebSocket when no API key is set', async () => {
    const serverKeyConfig = { ...config, geminiApiKey: 'AIzaTempKey123456789' };
    const appWithKey = await buildApp({
      config: serverKeyConfig,
      store: new SessionStore(config.dataFilePath),
    });
    const created = await appWithKey.inject({
      method: 'POST',
      url: '/api/sessions',
      payload: { scenarioId: 'scenario-1-mobilisation', mode: 'live' },
    });
    const sessionId = created.json().state.sessionId;
    await appWithKey.close();

    const app = await buildApp({ config, store: new SessionStore(config.dataFilePath) });
    const address = await app.listen({ port: 0, host: '127.0.0.1' });

    try {
      const wsUrl = address.replace('http://', 'ws://') + `/ws/live/${sessionId}`;

      const errorMsg = await new Promise<Record<string, unknown>>((resolve, reject) => {
        const ws = new WebSocket(wsUrl);
        ws.on('open', () => {
          ws.send(JSON.stringify({ type: 'init', avatarMode: 'auto', enableVoiceOutput: true }));
        });
        ws.on('message', (data) => {
          const parsed = JSON.parse(data.toString('utf-8')) as Record<string, unknown>;
          if (parsed.type === 'error') {
            ws.close();
            resolve(parsed);
          }
        });
        ws.on('error', reject);
      });

      expect(errorMsg.code).toBe('MISSING_CREDENTIALS');
      expect(errorMsg.retryable).toBe(false);
    } finally {
      await app.close();
    }
  });

  it('validates /api/test-key cleanly when no key is provided', async () => {
    const app = await buildApp({ config, store: new SessionStore(config.dataFilePath) });
    try {
      const missingRes = await app.inject({
        method: 'POST',
        url: '/api/test-key',
        payload: {},
      });
      expect(missingRes.statusCode).toBe(400);
      expect(missingRes.json().ok).toBe(false);

      const shortRes = await app.inject({
        method: 'POST',
        url: '/api/test-key',
        payload: { localByokApiKey: 'short' },
      });
      expect(shortRes.statusCode).toBe(400);
      expect(shortRes.json().ok).toBe(false);
    } finally {
      await app.close();
    }
  });
});
