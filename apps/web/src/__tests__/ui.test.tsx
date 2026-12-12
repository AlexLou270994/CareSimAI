import '@testing-library/jest-dom/vitest';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import {
  SCENARIOS,
  applyGameEvent,
  computeDebriefing,
  createInitialGameState,
  getScenarioById,
  type EmpathyEvaluation,
  type GameState,
  type SimulationMode,
} from '@caresim/shared';

// Mock apiClient with an in-memory backend driven by the real deterministic engine
const { mockSessions, mockApi } = vi.hoisted(() => {
  const sessions = new Map<string, GameState>();
  return {
    mockSessions: sessions,
    mockApi: {
      allowsBrowserKey: true,
      getHealth: vi.fn(),
      getScenarios: vi.fn(),
      getSessions: vi.fn(),
      createSession: vi.fn(),
      getSession: vi.fn(),
      submitEvent: vi.fn(),
      sendChatTurn: vi.fn(),
      appendTranscript: vi.fn(),
      fetchDebriefing: vi.fn(),
      testApiKey: vi.fn(),
      buildLiveWsUrl: vi.fn((sessionId: string) => `ws://localhost/ws/live/${sessionId}`),
    },
  };
});

vi.mock('../api/client', () => ({
  apiClient: mockApi,
}));

import { App } from '../App';
import { useGameStore } from '../store/useGameStore';

function setupMockBackend(): void {
  mockSessions.clear();

  mockApi.getHealth.mockResolvedValue({
    ok: true,
    capabilities: {
      hasGeminiApiKey: false,
      hasVertexAiConfig: false,
      requiresApiKey: true,
      liveAvatarVideoEnabled: false,
      liveModel: 'gemini-3.8-live',
      textModel: 'gemini-2.5-flash',
      availableLiveAvatarPresets: ['Kira', 'Ben'],
      recommendedMode: 'live',
      notes: ['Gemini API-Schlüssel erforderlich'],
    },
  });

  mockApi.getScenarios.mockResolvedValue({ scenarios: SCENARIOS });

  mockApi.getSessions.mockImplementation(async () => ({
    sessions: Array.from(mockSessions.values()).map((st) => {
      const sc = getScenarioById(st.scenarioId)!;
      const deb = computeDebriefing(sc, st);
      return {
        sessionId: st.sessionId,
        scenarioId: st.scenarioId,
        scenarioTitle: sc.title,
        mode: st.mode,
        status: st.status,
        score: st.score,
        maxScore: st.maxScore,
        percentage: deb.percentage,
        passed: deb.passed,
        startedAt: st.startedAt,
        endedAt: st.endedAt,
      };
    }),
  }));

  mockApi.createSession.mockImplementation(
    async (scenarioId: string, mode: SimulationMode, traineeName?: string) => {
      const scenario = getScenarioById(scenarioId);
      if (!scenario) throw new Error('Scenario not found');
      const id = `test-sess-${mockSessions.size + 1}`;
      const state = createInitialGameState(scenario, id, mode, Date.now(), traineeName);
      mockSessions.set(id, state);
      return { state, scenario };
    }
  );

  mockApi.getSession.mockImplementation(async (sessionId: string) => {
    const state = mockSessions.get(sessionId);
    if (!state) throw new Error('Session not found');
    const scenario = getScenarioById(state.scenarioId)!;
    const debriefing =
      state.status === 'COMPLETED' || state.status === 'FAILED'
        ? computeDebriefing(scenario, state)
        : undefined;
    return { state, scenario, debriefing };
  });

  mockApi.submitEvent.mockImplementation(async (sessionId: string, payload: Record<string, unknown>) => {
    const current = mockSessions.get(sessionId);
    if (!current) throw new Error('Session not found');
    const scenario = getScenarioById(current.scenarioId)!;
    const result = applyGameEvent(scenario, current, {
      id: `evt-${Date.now()}-${Math.random()}`,
      sessionId,
      type: payload.type as GameState['eventHistory'][number]['type'],
      actionId: payload.actionId as string | undefined,
      intentId: payload.intentId as string | undefined,
      confidence: payload.confidence as number | undefined,
      source: (payload.source as GameState['eventHistory'][number]['source']) ?? 'USER_ACTION',
      documentationText: payload.documentationText as string | undefined,
      timestamp: Date.now(),
    });
    mockSessions.set(sessionId, result.state);
    const debriefing =
      result.state.status === 'COMPLETED' || result.state.status === 'FAILED'
        ? computeDebriefing(scenario, result.state)
        : undefined;
    return {
      accepted: result.accepted,
      rejectionReason: result.rejectionReason,
      state: result.state,
      patientReaction: result.patientReaction,
      unlockedObservation: result.unlockedObservation,
      pointsDelta: result.pointsDelta,
      debriefing,
    };
  });

  mockApi.sendChatTurn.mockImplementation(
    async (sessionId: string, payload: { message: string; inputMethod: 'text' | 'voice' | 'local' }) => {
      const current = mockSessions.get(sessionId);
      if (!current) throw new Error('Session not found');
      const scenario = getScenarioById(current.scenarioId)!;
      const lower = payload.message.toLowerCase();

      let nextState: GameState = {
        ...current,
        transcript: [
          ...current.transcript,
          {
            id: `tr-t-${Date.now()}`,
            speaker: 'trainee',
            text: payload.message,
            timestamp: Date.now(),
            source: 'text',
          },
        ],
      };

      let replyText = 'Können Sie mir das bitte nochmal genauer erklären?';
      let detectedIntentId: string | undefined;
      let pointsDelta = 0;

      if (lower.includes('ich habe gesichert') || lower.includes('blutdruck gemessen')) {
        detectedIntentId = 'intent_claimed_action_only';
        replyText = 'Wirklich? Ich sitze ja noch gar nicht richtig sicher am Rand...';
      } else if (lower.includes('schwindel') || lower.includes('getrunken') || lower.includes('beschwerden')) {
        detectedIntentId = 'intent_ask_hydration';
        replyText = 'Mir wurde beim Aufstehen schwarz vor Augen und heute Morgen habe ich kaum etwas getrunken.';
      }

      if (detectedIntentId) {
        const applied = applyGameEvent(scenario, nextState, {
          id: `evt-chat-${Date.now()}`,
          sessionId,
          type: 'COMMUNICATION_INTENT',
          intentId: detectedIntentId,
          confidence: 0.9,
          source: 'VOICE_AI',
          timestamp: Date.now(),
        });
        nextState = applied.state;
        pointsDelta = applied.pointsDelta;
      }

      nextState = {
        ...nextState,
        transcript: [
          ...nextState.transcript,
          {
            id: `tr-p-${Date.now() + 1}`,
            speaker: 'patient',
            text: replyText,
            timestamp: Date.now(),
            source: 'text',
          },
        ],
      };
      mockSessions.set(sessionId, nextState);

      return {
        state: nextState,
        replyText,
        detectedIntentId,
        confidence: detectedIntentId ? 0.9 : 0.2,
        pointsDelta,
        isLocalMode: false,
        modelUsed: 'gemini-2.5-flash',
      };
    }
  );

  mockApi.appendTranscript.mockResolvedValue({ ok: true });

  mockApi.fetchDebriefing.mockImplementation(async (sessionId: string) => {
    const st = mockSessions.get(sessionId);
    if (!st) throw new Error('Session not found');
    const sc = getScenarioById(st.scenarioId)!;
    const traineeCount = st.transcript.filter((t) => t.speaker === 'trainee').length;
    const empathyEvaluation: EmpathyEvaluation = {
      evaluatedBy: 'ai',
      modelUsed: 'gemini-3.8-flash-lite',
      overallScore: traineeCount > 0 ? 78 : 0,
      ratingLabel: traineeCount > 0 ? 'Überwiegend empathisch & solide' : 'Kein Gespräch geführt',
      summaryJustification:
        traineeCount > 0
          ? 'Im Gespräch wurden die Beschwerden ernst genommen und gezielte Rückfragen gestellt.'
          : 'Es fand kein Gespräch mit der Patientin statt.',
      criteria: [
        {
          id: 'empathy_validation',
          label: 'Empathie & emotionale Validierung',
          score: traineeCount > 0 ? 20 : 0,
          maxScore: 25,
          rating: traineeCount > 0 ? 'stark' : 'kritisch',
          justification: 'Angst und Schwindel wurden ruhig aufgegriffen.',
        },
        {
          id: 'respect_tone',
          label: 'Wertschätzung, Respekt & Professionalität',
          score: traineeCount > 0 ? 21 : 0,
          maxScore: 25,
          rating: traineeCount > 0 ? 'stark' : 'kritisch',
          justification: 'Durchgehend höflicher und respektvoller Umgangston.',
        },
        {
          id: 'active_listening',
          label: 'Aktives Zuhören & Eingehen auf den Patienten',
          score: traineeCount > 0 ? 19 : 0,
          maxScore: 25,
          rating: traineeCount > 0 ? 'solide' : 'kritisch',
          justification: 'Gezielte Nachfrage zum Trinkverhalten im Verlauf.',
        },
        {
          id: 'clarity_reassurance',
          label: 'Verständliche, beruhigende Gesprächsführung',
          score: traineeCount > 0 ? 18 : 0,
          maxScore: 25,
          rating: traineeCount > 0 ? 'solide' : 'kritisch',
          justification: 'Klare und ruhige Orientierung im Ablauf.',
        },
      ],
      positiveObservations: traineeCount > 0 ? ['Gezielte Nachfrage nach Symptomen und Trinkmenge.'] : [],
      criticalObservations: [],
      improvementSuggestions: ['Schritte noch expliziter vorab ankündigen.'],
      transcriptTurnCount: traineeCount,
      evaluatedAt: Date.now(),
    };
    const updatedState: GameState = { ...st, empathyEvaluation };
    mockSessions.set(sessionId, updatedState);
    return { debriefing: computeDebriefing(sc, updatedState) };
  });

  mockApi.testApiKey.mockResolvedValue({
    ok: true,
    liveModels: ['gemini-3.8-live'],
    textModels: ['gemini-3.8-flash-lite'],
  });
}

describe('CareSim AI Frontend UI Integration', () => {
  beforeEach(() => {
    cleanup();
    setupMockBackend();
    window.sessionStorage.clear();
    window.localStorage.clear();
    Element.prototype.scrollIntoView = vi.fn();
    useGameStore.setState({
      view: 'start',
      loading: false,
      globalError: null,
      debriefError: null,
      scenarios: [],
      pastSessions: [],
      activeScenario: null,
      gameState: null,
      debriefing: null,
      avatarModePref: 'auto',
      byokEnabled: false,
      byokApiKey: '',
      byokVerified: false,
      traineeName: '',
      settingsOpen: false,
    });
  });

  it('blocks scenario starts until a Gemini API key is verified, rejects invalid keys, and unlocks after valid check', async () => {
    render(<App />);

    await screen.findByText(/Pflegerische Handlungskompetenz im realistischen Patientendialog trainieren/i);
    expect(screen.getByTestId('mode-badge')).toHaveTextContent(/API-Key erforderlich/i);
    expect(screen.getByTestId('api-key-required-banner')).toBeInTheDocument();
    expect(screen.getByTestId('start-training-btn')).toBeDisabled();

    // Szenarien ansehen -> Start-Buttons sind ohne verifizierten API-Key gesperrt
    fireEvent.click(screen.getByRole('button', { name: /Szenarien auswählen/i }));
    await screen.findByTestId('scenarios-api-key-gate');
    expect(screen.getByTestId('start-scenario-1-mobilisation')).toBeDisabled();
    expect(screen.getByTestId('start-scenario-3-copd-dyspnea')).toBeDisabled();
    expect(screen.getByTestId('start-scenario-4-dementia-agitation')).toBeDisabled();

    // Ungültigen API-Key testen -> bleibt gesperrt; Settings-Tabs prüfen
    fireEvent.click(screen.getByTestId('open-settings-btn'));
    await screen.findByTestId('settings-modal');
    fireEvent.click(screen.getByTestId('settings-tab-audio'));
    expect(screen.getByText(/Barrierefreiheit & Sprachausgabe/i)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('settings-tab-api'));
    mockApi.testApiKey.mockRejectedValueOnce(new Error('400: API key not valid.'));

    fireEvent.change(screen.getByTestId('byok-key-input'), {
      target: { value: 'AIzaInvalidFakeKey99' },
    });
    fireEvent.click(screen.getByTestId('byok-save-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('byok-status-message')).toHaveTextContent(/API-Test fehlgeschlagen/i);
    });
    expect(screen.queryByTestId('byok-active-badge')).not.toBeInTheDocument();
    expect(window.sessionStorage.getItem('CARESIM_BYOK_VERIFIED')).toBeNull();

    // Gültigen API-Key eingeben und testen -> entsperrt Start-Buttons
    mockApi.testApiKey.mockResolvedValueOnce({
      ok: true,
      liveModels: ['gemini-3.8-live'],
      textModels: ['gemini-2.5-flash'],
    });
    fireEvent.change(screen.getByTestId('byok-key-input'), {
      target: { value: 'AIzaDirectHeroTestKey99' },
    });
    fireEvent.click(screen.getByTestId('byok-save-btn'));

    await screen.findByTestId('byok-active-badge');
    expect(window.sessionStorage.getItem('CARESIM_BYOK_ENABLED')).toBe('1');
    expect(window.sessionStorage.getItem('CARESIM_BYOK_KEY')).toBe('AIzaDirectHeroTestKey99');
    expect(window.sessionStorage.getItem('CARESIM_BYOK_VERIFIED')).toBe('1');

    fireEvent.click(screen.getByTestId('close-settings-btn'));
    expect(screen.getByTestId('mode-badge')).toHaveTextContent(/Live-KI aktiv/i);
    expect(screen.getByTestId('start-scenario-1-mobilisation')).toBeEnabled();

    // Löschen des Schlüssels sperrt erneut
    fireEvent.click(screen.getByTestId('open-settings-btn'));
    fireEvent.click(await screen.findByTestId('byok-clear-btn'));
    fireEvent.click(screen.getByTestId('close-settings-btn'));

    expect(screen.getByTestId('mode-badge')).toHaveTextContent(/API-Key erforderlich/i);
    expect(screen.getByTestId('start-scenario-1-mobilisation')).toBeDisabled();
    expect(window.sessionStorage.getItem('CARESIM_BYOK_KEY')).toBeNull();
    expect(window.sessionStorage.getItem('CARESIM_BYOK_VERIFIED')).toBeNull();
  });

  it('plays Scenario 1 after API verification, shows error & retry UI if AI debrief fails, and renders AI empathy evaluation on retry', async () => {
    render(<App />);

    await screen.findByText(/Pflegerische Handlungskompetenz im realistischen Patientendialog trainieren/i);

    // Zuerst gültigen API-Key über Hero CTA verifizieren
    fireEvent.click(screen.getByTestId('hero-api-key-btn'));
    await screen.findByTestId('settings-modal');
    fireEvent.change(screen.getByTestId('byok-key-input'), {
      target: { value: 'AIzaValidMockKey123456' },
    });
    fireEvent.click(screen.getByTestId('byok-save-btn'));
    await screen.findByTestId('byok-active-badge');
    fireEvent.click(screen.getByTestId('close-settings-btn'));

    // Eigene Namenseingabe (keine festen Pflegekräfte)
    expect(screen.queryByRole('combobox', { name: /Pflegekraft-Spielfigur/i })).not.toBeInTheDocument();
    const nameInput = screen.getByTestId('trainee-name-input');
    fireEvent.change(nameInput, { target: { value: 'Lena K.' } });

    fireEvent.click(screen.getByRole('button', { name: /Szenarien auswählen/i }));
    await screen.findByText(/Trainingsszenarien auswählen/i);
    expect(screen.getByTestId('start-scenario-3-copd-dyspnea')).toBeEnabled();
    expect(screen.getByTestId('start-scenario-4-dementia-agitation')).toBeEnabled();

    // Szenario 1 öffnen (zuerst erscheint das Patientenblatt / die Übergabe)
    fireEvent.click(screen.getByTestId('start-scenario-1-mobilisation'));

    await screen.findByTestId('live-score');
    expect(screen.getByTestId('live-score')).toHaveTextContent('0 / 100 XP');
    expect(screen.getByText(/Ziel: ≥ 60 XP/i)).toBeInTheDocument();

    const handoverSheet = await screen.findByTestId('patient-handover-sheet');
    expect(handoverSheet).toHaveTextContent(/Patientenblatt · Übergabe/i);
    expect(handoverSheet).toHaveTextContent(/Frau Weber \(G\. W\.\)/i);
    expect(screen.queryByTestId('action-act_seat_patient_safely')).not.toBeInTheDocument();

    const startSimBtn = screen.getByTestId('start-simulation-btn');
    expect(startSimBtn).toHaveTextContent(/Patientengespräch starten/i);

    fireEvent.click(startSimBtn);
    await waitFor(() => {
      expect(screen.queryByTestId('patient-handover-sheet')).not.toBeInTheDocument();
      expect(screen.getByTestId('action-act_seat_patient_safely')).toBeEnabled();
    });
    expect(screen.getByTestId('action-act_seat_patient_safely')).toHaveTextContent(
      /Sicher hinsetzen/i
    );

    // Patientenblatt lässt sich im Gespräch kurz einsehen, ohne das Gespräch zu verlassen
    fireEvent.click(screen.getByTestId('open-handover-modal-btn'));
    expect(await screen.findByTestId('handover-quick-modal')).toHaveTextContent(
      /Patientenblatt \(Kurzansicht\)/i
    );
    fireEvent.click(screen.getByRole('button', { name: /Patientenblatt schließen/i }));
    await waitFor(() => {
      expect(screen.queryByTestId('handover-quick-modal')).not.toBeInTheDocument();
    });

    // Sprachlich nur behauptete Handlung ("Ich habe gesichert") gibt 0 XP
    const chatInput = screen.getByLabelText(/Nachricht an den Patienten eingeben/i);
    fireEvent.change(chatInput, { target: { value: 'Ich habe gesichert und den Blutdruck gemessen' } });
    fireEvent.click(screen.getByRole('button', { name: /Nachricht senden/i }));

    await waitFor(() => {
      expect(screen.getByTestId('transcript-list')).toHaveTextContent(
        /Wirklich\? Ich sitze ja noch gar nicht richtig sicher/i
      );
    });
    expect(screen.getByTestId('live-score')).toHaveTextContent('0 / 100 XP');

    // Wasser/Lagerung vor Sicherheit/Vitalzeichen gibt Hinweis auf fehlende Voraussetzung
    fireEvent.click(screen.getByTestId('action-act_offer_water_position'));
    await waitFor(() => {
      expect(screen.getByTestId('feedback-feed')).toHaveTextContent(/Voraussetzung fehlt/i);
    });

    // Hover auf Maßnahme zeigt Detailbeschreibung; intime/körpernahe Kontrolle erfordert vorherige Absprache
    const hydrationAction = screen.getByTestId('action-obs_check_hydration_skin');
    expect(hydrationAction).toHaveTextContent(/Absprache nötig/i);
    fireEvent.mouseEnter(hydrationAction);
    expect(screen.getByTestId('action-hover-details')).toHaveTextContent(
      /Lippen, Mundschleimhaut und Trinkprotokoll prüfen/i
    );
    fireEvent.click(hydrationAction);
    await waitFor(() => {
      expect(screen.getByTestId('feedback-feed')).toHaveTextContent(/Vorherige Absprache nötig/i);
    });

    // Sichere Sitzposition -> +15 XP
    fireEvent.click(screen.getByTestId('action-act_seat_patient_safely'));
    await waitFor(() => {
      expect(screen.getByTestId('live-score')).toHaveTextContent('15 / 100 XP');
    });

    // Gesprächsimpulse und Klick-Handlungen sind klar getrennt
    expect(screen.getByTestId('conversation-impulses-section')).toHaveTextContent(
      /Im Gespräch ansprechen/i
    );
    expect(screen.getByTestId('physical-actions-section')).toHaveTextContent(
      /Per Klick ausführen/i
    );
    expect(screen.getByTestId('impulse-intent_ask_hydration')).toHaveTextContent(
      /Nach Trinken fragen/i
    );

    // Vitalzeichenkontrolle -> +10 XP & prägnante Vitalwert-Badges + Einordnungskarte
    fireEvent.click(screen.getByTestId('action-obs_measure_vitals'));
    await waitFor(() => {
      expect(screen.getByTestId('live-score')).toHaveTextContent('25 / 100 XP');
    });
    expect(screen.getByTestId('observations-list')).toHaveTextContent(/RR:92\/58 mmHg/);
    expect(screen.getByTestId('observations-list')).toHaveTextContent(/Puls:104\/min/);
    expect(screen.getByTestId('action-result-obs_measure_vitals')).toHaveTextContent(/RR 92\/58 mmHg/);
    expect(screen.getByTestId('vital-interpretation-card')).toHaveTextContent(
      /Noch im Gespräch erklären/i
    );
    fireEvent.click(
      screen.getByRole('button', { name: /Kreislaufabfall \/ Orthostase/i })
    );
    expect(screen.getByTestId('vital-interpretation-card')).toHaveTextContent(
      /Richtig eingeordnet/i
    );
    expect(screen.getByTestId('transcript-list')).toHaveTextContent(/Sie \(Lena K\.\)/);

    // Gezielte Anamnese im Chat -> +5 XP (und schaltet Absprache für Flüssigkeitskontrolle frei)
    fireEvent.change(chatInput, { target: { value: 'Wie fühlt sich der Schwindel an und haben Sie getrunken?' } });
    fireEvent.click(screen.getByRole('button', { name: /Nachricht senden/i }));
    await waitFor(() => {
      expect(screen.getByTestId('live-score')).toHaveTextContent('30 / 100 XP');
    });
    expect(screen.getByTestId('action-obs_check_hydration_skin')).not.toHaveTextContent(
      /Absprache nötig/i
    );

    // Weitere Maßnahmen für Bestehen
    fireEvent.click(screen.getByTestId('action-obs_assess_fall_risk_env'));
    fireEvent.click(screen.getByTestId('action-act_calm_and_guide_breathing'));
    fireEvent.click(screen.getByTestId('action-act_offer_water_position'));
    fireEvent.click(screen.getByTestId('action-act_call_colleague_or_nurse'));

    // Tab-Wechsel zu Akte & Lernziele prüfen
    fireEvent.click(screen.getByTestId('tab-patient-file'));
    expect(screen.getByTestId('patient-file-observations')).toHaveTextContent(/92\/58/);

    // Dokumentation einreichen (im Dokumentations-Tab)
    fireEvent.click(screen.getByTestId('tab-documentation'));
    const docArea = screen.getByLabelText(/Pflegedokumentation verfassen/i);
    fireEvent.change(docArea, {
      target: {
        value: 'Schwindel beim Aufstehen, Blutdruck RR 92/58 mmHg und Puls 104/min gemessen, Patientin sicher hingesetzt, schluckweise Wasser angeboten, Pflegefachkraft informiert.',
      },
    });
    fireEvent.click(screen.getByTestId('submit-doc-btn'));

    // Einmalig KI-Auswertungsfehler simulieren -> kein stiller Lokal-Fallback, sondern Fehlerkarte mit Retry
    mockApi.fetchDebriefing.mockRejectedValueOnce(new Error('KI-Empathie-Auswertung fehlgeschlagen: Timeout'));

    const finishBtn = await screen.findByTestId('complete-scenario-btn');
    fireEvent.click(finishBtn);

    const errCard = await screen.findByTestId('empathy-error-card');
    expect(errCard).toHaveTextContent(/kein Offline-Fallback/i);

    // Retry führt reguläre KI-Empathie-Auswertung aus
    fireEvent.click(screen.getByTestId('retry-empathy-btn'));

    const debrief = await screen.findByTestId('debriefing-screen');
    await screen.findByTestId('empathy-evaluation-card');
    expect(within(debrief).getByTestId('debrief-result-badge')).toHaveTextContent(/Bestanden/i);
    expect(within(debrief).getByText(/Kompetenzbereich-Aufschlüsselung/i)).toBeInTheDocument();
    expect(within(debrief).getByText(/Musterdokumentation/i)).toBeInTheDocument();
    expect(within(debrief).getByTestId('empathy-score')).toHaveTextContent('78 / 100');
    expect(within(debrief).getByTestId('empathy-summary-justification')).toHaveTextContent(
      /Beschwerden ernst genommen/i
    );
    expect(within(debrief).getByTestId('debrief-trainee-name')).toHaveTextContent(/Lena K\./);
  });

  it('triggers immediate FAILED debriefing when critical failure action is selected in Scenario 2', async () => {
    mockApi.getHealth.mockResolvedValue({
      ok: true,
      capabilities: {
        hasGeminiApiKey: true,
        hasVertexAiConfig: false,
        requiresApiKey: true,
        liveAvatarVideoEnabled: false,
        liveModel: 'gemini-3.8-live',
        textModel: 'gemini-2.5-flash',
        availableLiveAvatarPresets: ['Kira', 'Ben'],
        recommendedMode: 'live',
        notes: ['Server-Key aktiv'],
      },
    });

    render(<App />);

    await screen.findByText(/Szenarien auswählen/i);
    fireEvent.click(screen.getByRole('button', { name: /Szenarien auswählen/i }));
    await waitFor(() => {
      expect(screen.getByTestId('start-scenario-2-postop-pain')).toBeEnabled();
    });
    fireEvent.click(screen.getByTestId('start-scenario-2-postop-pain'));

    fireEvent.click(await screen.findByTestId('start-simulation-btn'));
    await screen.findByTestId('action-act_administer_painkiller_autonomously');
    await waitFor(() => {
      expect(screen.getByTestId('action-act_administer_painkiller_autonomously')).toBeEnabled();
    });
    fireEvent.click(screen.getByTestId('action-act_administer_painkiller_autonomously'));

    const banner = await screen.findByTestId('critical-failure-banner');
    expect(banner).toHaveTextContent(/Eigenmächtige Medikamentengabe/i);

    await screen.findByTestId('debriefing-screen');
    expect(screen.getByTestId('debrief-result-badge')).toHaveTextContent(/Nicht bestanden/i);
  });
});
