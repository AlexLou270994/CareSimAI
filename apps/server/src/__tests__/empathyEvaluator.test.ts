import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import {
  createInitialGameState,
  scenario2PostopPain,
  type GameState,
} from '@caresim/shared';
import type { ServerConfig } from '../config.js';
import { evaluateEmpathyAndCommunication } from '../live/geminiTextClient.js';

function makeOpenAiChatResponse(content: string, status = 200): Response {
  return new Response(
    JSON.stringify({
      choices: [{ message: { content } }],
    }),
    {
      status,
      headers: { 'Content-Type': 'application/json' },
    }
  );
}

function makeOpenAiErrorResponse(message: string, status: number): Response {
  return new Response(
    JSON.stringify({
      error: { message },
    }),
    {
      status,
      headers: { 'Content-Type': 'application/json' },
    }
  );
}

const dummyConfig: ServerConfig = {
  port: 3001,
  host: '127.0.0.1',
  dataFilePath: '/tmp/unused.json',
  webDistPath: '/tmp/unused-dist',
  geminiApiKey: 'sk-mock-test-key-for-unit-test-123',
  googleCloudLocation: 'us-central1',
  enableLiveAvatarVideo: false,
  liveModel: 'gpt-realtime',
  textModel: 'gpt-4.1-mini',
};

describe('AI Empathy & Communication Evaluator', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('parses fenced OpenAI JSON output, passes full transcript, and returns justified criteria', async () => {
    fetchMock.mockResolvedValueOnce(
      makeOpenAiChatResponse(
        [
          '```json',
          JSON.stringify({
            overallScore: 22,
            ratingLabel: 'Unempathisch / Unangemessen',
            summaryJustification:
              'Die Pflegekraft hat den Patienten abwertend angesprochen („Hören Sie auf herumzuheulen“) und ist nicht auf die Angst eingegangen.',
            criteria: [
              {
                id: 'empathy_validation',
                label: 'Empathie & emotionale Validierung',
                score: 4,
                maxScore: 25,
                rating: 'kritisch',
                justification: 'Schmerzen und OP-Angst wurden vollständig abgetan.',
              },
              {
                id: 'respect_tone',
                label: 'Wertschätzung, Respekt & Professionalität',
                score: 3,
                maxScore: 25,
                rating: 'kritisch',
                justification: 'Schroffer, abwertender Tonfall im Gesprächsprotokoll.',
              },
              {
                id: 'active_listening',
                label: 'Aktives Zuhören & Eingehen auf den Patienten',
                score: 7,
                maxScore: 25,
                rating: 'kritisch',
                justification: 'Auf die Sorge um die Wunde wurde nicht eingegangen.',
              },
              {
                id: 'clarity_reassurance',
                label: 'Verständliche, beruhigende Gesprächsführung',
                score: 8,
                maxScore: 25,
                rating: 'kritisch',
                justification: 'Keine ruhige Erklärung der nächsten Schritte.',
              },
            ],
            positiveObservations: [],
            criticalObservations: ['Abwertende Aussage: „Hören Sie auf herumzuheulen.“'],
            improvementSuggestions: [
              'Nehmen Sie Schmerzen und Ängste zunächst wertschätzend an.',
            ],
          }),
          '```',
        ].join('\n')
      )
    );

    const base = createInitialGameState(scenario2PostopPain, 'eval-1', 'live', 1000);
    const state: GameState = {
      ...base,
      transcript: [
        ...base.transcript,
        {
          id: 'tr-1',
          speaker: 'trainee',
          text: 'Hören Sie auf herumzuheulen.',
          timestamp: 1100,
          source: 'voice',
        },
      ],
    };

    const result = await evaluateEmpathyAndCommunication(
      dummyConfig,
      scenario2PostopPain,
      state
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://api.openai.com/v1/chat/completions');
    const body = JSON.parse(String(init?.body));
    expect(body.model).toBe('gpt-4.1-mini');
    expect(body.messages?.[0]?.content).toContain('Hören Sie auf herumzuheulen.');
    expect(result.evaluatedBy).toBe('ai');
    expect(result.overallScore).toBe(22);
    expect(result.ratingLabel).toBe('Unempathisch / Unangemessen');
    expect(result.summaryJustification).toContain('abwertend');
    expect(result.criteria).toHaveLength(4);
    expect(result.criticalObservations[0]).toContain('herumzuheulen');
  });

  it('falls forward across unavailable models (404 model_not_found) to active candidate', async () => {
    const legacyConfiguredConfig: ServerConfig = {
      ...dummyConfig,
      textModel: 'gpt-legacy-unavailable',
    };

    fetchMock
      .mockResolvedValueOnce(
        makeOpenAiErrorResponse('model_not_found: gpt-legacy-unavailable does not exist', 404)
      )
      .mockResolvedValueOnce(
        makeOpenAiErrorResponse('model_not_found: gpt-4.1-mini does not exist', 404)
      )
      .mockResolvedValueOnce(
        makeOpenAiChatResponse(
          JSON.stringify({
            overallScore: 84,
            ratingLabel: 'Sehr empathisch & professionell',
            summaryJustification: 'Sehr ruhige und einfühlsame Gesprächsführung.',
            criteria: [
              {
                id: 'empathy_validation',
                label: 'Empathie & emotionale Validierung',
                score: 21,
                maxScore: 25,
                rating: 'stark',
                justification: 'Sorgen wurden einfühlsam validiert.',
              },
              {
                id: 'respect_tone',
                label: 'Wertschätzung, Respekt & Professionalität',
                score: 22,
                maxScore: 25,
                rating: 'stark',
                justification: 'Durchgehend wertschätzende Sprache.',
              },
              {
                id: 'active_listening',
                label: 'Aktives Zuhören & Eingehen auf den Patienten',
                score: 20,
                maxScore: 25,
                rating: 'stark',
                justification: 'Auf Rückfragen direkt eingegangen.',
              },
              {
                id: 'clarity_reassurance',
                label: 'Verständliche, beruhigende Gesprächsführung',
                score: 21,
                maxScore: 25,
                rating: 'stark',
                justification: 'Klare und ruhige Struktur.',
              },
            ],
            positiveObservations: ['Einfühlsame Ansprache'],
            criticalObservations: [],
            improvementSuggestions: [],
          })
        )
      );

    const base = createInitialGameState(scenario2PostopPain, 'eval-fallback-model', 'live', 1000);
    const state: GameState = {
      ...base,
      transcript: [
        ...base.transcript,
        {
          id: 'tr-m1',
          speaker: 'trainee',
          text: 'Ich verstehe Ihre Angst vor der Wunde, wir schauen ganz in Ruhe danach.',
          timestamp: 1100,
          source: 'voice',
        },
      ],
    };

    const result = await evaluateEmpathyAndCommunication(
      legacyConfiguredConfig,
      scenario2PostopPain,
      state
    );

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)).model).toBe(
      'gpt-legacy-unavailable'
    );
    expect(result.evaluatedBy).toBe('ai');
    expect(result.modelUsed).toBe('gpt-4.1');
    expect(result.overallScore).toBe(84);
  });

  it('rejects without local fallback when OpenAI API credentials are missing', async () => {
    const noKeyConfig: ServerConfig = {
      ...dummyConfig,
      geminiApiKey: undefined,
      googleCloudProject: undefined,
    };
    const state = createInitialGameState(scenario2PostopPain, 'eval-nokey', 'live', 1000);

    await expect(
      evaluateEmpathyAndCommunication(noKeyConfig, scenario2PostopPain, state)
    ).rejects.toThrow('NO_API_CREDENTIALS');
  });

  it('rejects cleanly without local fallback when OpenAI chat completion times out', async () => {
    fetchMock.mockImplementation(() => new Promise(() => {}));

    const base = createInitialGameState(scenario2PostopPain, 'eval-timeout', 'live', 1000);
    const state: GameState = {
      ...base,
      transcript: [
        ...base.transcript,
        {
          id: 'tr-t1',
          speaker: 'trainee',
          text: 'Ich verstehe Ihre Angst, wir schauen gemeinsam nach.',
          timestamp: 1100,
          source: 'voice',
        },
      ],
    };

    await expect(
      evaluateEmpathyAndCommunication(dummyConfig, scenario2PostopPain, state, undefined, 60)
    ).rejects.toThrow(/Zeitüberschreitung/i);
  });
});
