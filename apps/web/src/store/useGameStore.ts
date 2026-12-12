import { create } from 'zustand';
import type {
  DebriefingResult,
  GameState,
  PersistedSessionSummary,
  ScenarioAction,
  ScenarioDefinition,
  ServerCapabilities,
} from '@caresim/shared';
import { apiClient } from '../api/client';
import { ProgressiveAudioEngine } from '../audio/audioEngine';
import { Mp4StreamPlayer } from '../audio/mp4StreamPlayer';
import type { AvatarMode, AvatarSpeechState } from '../avatar/types';

export const isStandalone = apiClient.allowsBrowserKey;
export const unavailableKiMessage = 'Die KI-Verbindung ist serverseitig nicht verfügbar. Bitte wenden Sie sich an die Veranstaltungsbetreuung.';

export type AppView = 'start' | 'scenarios' | 'simulation' | 'debriefing';

interface LiveErrorInfo {
  code?: string;
  message: string;
  retryable: boolean;
}

interface CareSimStoreState {
  view: AppView;
  loading: boolean;
  globalError: string | null;
  debriefError: string | null;
  capabilities: ServerCapabilities | null;
  scenarios: ScenarioDefinition[];
  pastSessions: PersistedSessionSummary[];

  activeScenario: ScenarioDefinition | null;
  gameState: GameState | null;
  debriefing: DebriefingResult | null;

  // Einstellungen & API-Konfiguration
  avatarModePref: 'auto' | 'native_video' | 'simplified';
  prebuiltAvatarName: string;
  customAvatarBase64: string | null;
  customAvatarMimeType: 'image/jpeg' | 'image/png' | null;
  byokEnabled: boolean;
  byokApiKey: string;
  byokVerified: boolean;
  traineeName: string;
  subtitlesEnabled: boolean;
  voiceOutputEnabled: boolean;
  volume: number;
  isMuted: boolean;
  settingsOpen: boolean;
  legalOpen: boolean;

  // Live-Dialog & Audio/Avatar-Status
  liveStatus: 'disconnected' | 'connecting' | 'connected' | 'error';
  liveStatusText: string;
  liveError: LiveErrorInfo | null;
  activeModelName: string | null;
  activeAvatarMode: AvatarMode;
  hasReceivedVideoFrame: boolean;
  isMicActive: boolean;
  micLevel: number;
  audioLevel: number;
  speechState: AvatarSpeechState;
  audioOutputBlocked: boolean;
  partialTraineeTranscript: string;
  partialPatientTranscript: string;
  isSendingChat: boolean;
  wasLiveBeforePause: boolean;
  lastActionNotice: string | null;

  // Aktionen
  setView: (view: AppView) => void;
  setSettingsOpen: (open: boolean) => void;
  setLegalOpen: (open: boolean) => void;
  setTraineeName: (name: string) => void;
  setAvatarModePref: (mode: 'auto' | 'native_video' | 'simplified') => void;
  setPrebuiltAvatarName: (name: string) => void;
  setCustomAvatar: (base64: string | null, mime: 'image/jpeg' | 'image/png' | null) => void;
  setByokConfig: (enabled: boolean, key: string, verified?: boolean) => void;
  verifyAndSaveByokKey: (key: string) => Promise<{ ok: boolean; message: string }>;
  setSubtitlesEnabled: (enabled: boolean) => void;
  setVoiceOutputEnabled: (enabled: boolean) => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;
  unlockAudioOutput: () => Promise<boolean>;
  playAudioTestTone: () => Promise<boolean>;
  clearActionNotice: () => void;
  clearDebriefError: () => void;

  bootstrap: () => Promise<void>;
  refreshPastSessions: () => Promise<void>;
  startScenario: (scenarioId: string) => Promise<void>;
  beginSimulation: () => Promise<void>;
  pauseSimulation: () => Promise<void>;
  resumeSimulation: () => Promise<void>;
  executeAction: (action: ScenarioAction) => Promise<void>;
  submitDocumentation: (text: string) => Promise<{ accepted: boolean; reason?: string }>;
  sendTextTurn: (message: string, inputMethod?: 'text' | 'voice') => Promise<void>;
  connectLiveVoice: () => Promise<void>;
  disconnectLiveVoice: () => void;
  toggleMicrophone: () => Promise<void>;
  finishAndOpenDebrief: (includeAiNarrative?: boolean, forceRefresh?: boolean) => Promise<void>;
  refreshEmpathyEvaluation: () => Promise<void>;
  restartCurrentScenario: () => Promise<void>;
  openPastSessionDebrief: (sessionId: string) => Promise<void>;
  exitToOverview: (targetView: 'start' | 'scenarios') => void;
}

export function hasReadyApiCredentials(state: {
  capabilities: ServerCapabilities | null;
  byokEnabled: boolean;
  byokApiKey: string;
  byokVerified: boolean;
}): boolean {
  return Boolean(
    state.capabilities?.hasGeminiApiKey ||
      state.capabilities?.hasVertexAiConfig ||
      (isStandalone && state.byokEnabled && state.byokVerified && state.byokApiKey.trim().length >= 10)
  );
}

// Externe Audio/WS-Singletons außerhalb des React-Renderzyklus
let wsInstance: WebSocket | null = null;
export const mp4StreamPlayer = new Mp4StreamPlayer();

let audioEngineSingleton: ProgressiveAudioEngine | null = null;
function getAudioEngine(set: (partial: Partial<CareSimStoreState>) => void, get: () => CareSimStoreState): ProgressiveAudioEngine {
  if (!audioEngineSingleton) {
    audioEngineSingleton = new ProgressiveAudioEngine(
      (level) => set({ audioLevel: level }),
      (speaking) => {
        const cur = get();
        set({
          speechState: speaking
            ? 'speaking'
            : cur.isMicActive
            ? 'listening'
            : 'idle',
        });
      }
    );
  }
  return audioEngineSingleton;
}

function loadByokFromSessionStorage(): { enabled: boolean; key: string; verified: boolean } {
  try {
    const enabled = window.sessionStorage.getItem('CARESIM_BYOK_ENABLED') === '1';
    const key = enabled ? window.sessionStorage.getItem('CARESIM_BYOK_KEY') || '' : '';
    const verified =
      enabled &&
      key.trim().length >= 10 &&
      window.sessionStorage.getItem('CARESIM_BYOK_VERIFIED') === '1';
    return { enabled, key, verified };
  } catch {
    return { enabled: false, key: '', verified: false };
  }
}

const initialByok =
  isStandalone && typeof window !== 'undefined'
    ? loadByokFromSessionStorage()
    : { enabled: false, key: '', verified: false };

function persistByokToSessionStorage(enabled: boolean, key: string, verified: boolean): void {
  try {
    if (enabled && key) {
      window.sessionStorage.setItem('CARESIM_BYOK_ENABLED', '1');
      window.sessionStorage.setItem('CARESIM_BYOK_KEY', key);
      if (verified) {
        window.sessionStorage.setItem('CARESIM_BYOK_VERIFIED', '1');
      } else {
        window.sessionStorage.removeItem('CARESIM_BYOK_VERIFIED');
      }
    } else {
      window.sessionStorage.removeItem('CARESIM_BYOK_ENABLED');
      window.sessionStorage.removeItem('CARESIM_BYOK_KEY');
      window.sessionStorage.removeItem('CARESIM_BYOK_VERIFIED');
    }
  } catch {
    // ignore storage unavailable
  }
}

function getEffectiveByokKey(st: {
  byokEnabled: boolean;
  byokApiKey: string;
}): string | undefined {
  if (!isStandalone || !st.byokEnabled) return undefined;
  const trimmed = st.byokApiKey.trim();
  return trimmed.length >= 10 ? trimmed : undefined;
}

function loadTraineeNameFromLocalStorage(): string {
  try {
    return window.localStorage.getItem('CARESIM_TRAINEE_NAME') || '';
  } catch {
    return '';
  }
}

const initialTraineeName =
  typeof window !== 'undefined' ? loadTraineeNameFromLocalStorage() : '';

function cleanupMediaAndSockets(set: (p: Partial<CareSimStoreState>) => void): void {
  mediaGeneration++;
  if (wsInstance) {
    try {
      wsInstance.onopen = null;
      wsInstance.onmessage = null;
      wsInstance.onerror = null;
      wsInstance.onclose = null;
      if (wsInstance.readyState === 0 || wsInstance.readyState === 1) {
        if (wsInstance.readyState === 1) wsInstance.send(JSON.stringify({ type: 'stop' }));
        wsInstance.close(1000, 'Client cleanup');
      }
    } catch {
      // ignore
    }
    wsInstance = null;
  }
  if (audioEngineSingleton) {
    audioEngineSingleton.stopMicCapture();
    audioEngineSingleton.stopOutput();
  }
  mp4StreamPlayer.detach();
  set({
    isMicActive: false,
    micLevel: 0,
    audioLevel: 0,
    speechState: 'idle',
    liveStatus: 'disconnected',
    liveStatusText: 'Getrennt',
    hasReceivedVideoFrame: false,
  });
}

let simulationController = new AbortController();
let mediaGeneration = 0;
const transcriptWrites = new Map<string, Set<Promise<unknown>>>();

function changeSimulation(): AbortSignal {
  simulationController.abort();
  simulationController = new AbortController();
  return simulationController.signal;
}

function persistTranscript(sessionId: string, entry: Parameters<typeof apiClient.appendTranscript>[1]): void {
  const writes = transcriptWrites.get(sessionId) ?? new Set();
  transcriptWrites.set(sessionId, writes);
  const write = apiClient.appendTranscript(sessionId, entry).catch(() => undefined).finally(() => {
    writes.delete(write);
    if (!writes.size) transcriptWrites.delete(sessionId);
  });
  writes.add(write);
}

async function finishStandaloneVoice(sessionId: string, signal: AbortSignal): Promise<void> {
  const socket = wsInstance as (WebSocket & { finish?: () => Promise<boolean> }) | null;
  audioEngineSingleton?.stopMicCapture();
  await socket?.finish?.();
  if (signal.aborted) return;
  await Promise.all(transcriptWrites.get(sessionId) ?? []);

}

function newestState(current: GameState | null, incoming: GameState): GameState {
  return current?.sessionId === incoming.sessionId && (current.revision ?? 0) > (incoming.revision ?? 0)
    ? current
    : incoming;
}

export const useGameStore = create<CareSimStoreState>((set, get) => ({
  view: 'start',
  loading: false,
  globalError: null,
  debriefError: null,
  capabilities: null,
  scenarios: [],
  pastSessions: [],

  activeScenario: null,
  gameState: null,
  debriefing: null,

  avatarModePref: 'auto',
  prebuiltAvatarName: 'Kira',
  customAvatarBase64: null,
  customAvatarMimeType: null,
  byokEnabled: initialByok.enabled,
  byokApiKey: initialByok.key,
  byokVerified: initialByok.verified,
  traineeName: initialTraineeName,
  subtitlesEnabled: true,
  voiceOutputEnabled: true,
  volume: 0.9,
  isMuted: false,
  settingsOpen: false,
  legalOpen: false,

  liveStatus: 'disconnected',
  liveStatusText: 'Bereit für Live-KI-Simulation',
  liveError: null,
  activeModelName: null,
  activeAvatarMode: 'simplified',
  hasReceivedVideoFrame: false,
  isMicActive: false,
  micLevel: 0,
  audioLevel: 0,
  speechState: 'idle',
  audioOutputBlocked: false,
  partialTraineeTranscript: '',
  partialPatientTranscript: '',
  isSendingChat: false,
  wasLiveBeforePause: false,
  lastActionNotice: null,

  setView: (view) => set({ view }),
  setSettingsOpen: (open) => set({ settingsOpen: open }),
  setLegalOpen: (open) => set({ legalOpen: open }),
  setTraineeName: (name) => {
    try {
      if (name.trim()) {
        window.localStorage.setItem('CARESIM_TRAINEE_NAME', name);
      } else {
        window.localStorage.removeItem('CARESIM_TRAINEE_NAME');
      }
    } catch {
      // ignore storage unavailable
    }
    set({ traineeName: name });
  },
  setAvatarModePref: (mode) => set({ avatarModePref: mode }),
  setPrebuiltAvatarName: (name) => set({ prebuiltAvatarName: name }),
  setCustomAvatar: (base64, mime) =>
    set({ customAvatarBase64: base64, customAvatarMimeType: mime }),
  setByokConfig: (enabled, key, verified = false) => {
    if (!isStandalone) return;
    const cleanKey = enabled ? key.trim() : '';
    const isVerified = Boolean(enabled && cleanKey.length >= 10 && verified);
    persistByokToSessionStorage(enabled, cleanKey, isVerified);
    set({ byokEnabled: enabled, byokApiKey: cleanKey, byokVerified: isVerified });
  },
  verifyAndSaveByokKey: async (rawKey) => {
    if (!isStandalone) return { ok: false, message: unavailableKiMessage };
    const trimmed = rawKey.trim();
    if (trimmed.length < 10) {
      return {
        ok: false,
        message: 'Bitte einen gültigen OpenAI API-Schlüssel (mind. 10 Zeichen) eingeben.',
      };
    }
    try {
      const res = await apiClient.testApiKey(trimmed);
      if (!res.ok) {
        persistByokToSessionStorage(true, trimmed, false);
        set({ byokEnabled: true, byokApiKey: trimmed, byokVerified: false });
        return {
          ok: false,
          message: 'API-Schlüssel wurde von OpenAI nicht akzeptiert.',
        };
      }
      persistByokToSessionStorage(true, trimmed, true);
      set({
        byokEnabled: true,
        byokApiKey: trimmed,
        byokVerified: true,
        globalError: null,
        debriefError: null,
      });
      const liveHint =
        res.liveModels.length > 0
          ? `Live-Modelle erkannt: ${res.liveModels.slice(0, 3).join(', ')}`
          : 'API-Schlüssel gültig (Standard-Live-Modelle werden beim Start verwendet).';
      return {
        ok: true,
        message: `Verbindung zur OpenAI API erfolgreich! ${liveHint}`,
      };
    } catch (err) {
      persistByokToSessionStorage(true, trimmed, false);
      set({ byokEnabled: true, byokApiKey: trimmed, byokVerified: false });
      return {
        ok: false,
        message:
          err instanceof Error
            ? `API-Test fehlgeschlagen: ${err.message}`
            : 'Verbindung zur OpenAI API fehlgeschlagen.',
      };
    }
  },
  setSubtitlesEnabled: (enabled) => set({ subtitlesEnabled: enabled }),
  setVoiceOutputEnabled: (enabled) => {
    set({ voiceOutputEnabled: enabled });
    if (!enabled) {
      audioEngineSingleton?.stopOutput();
    }
  },
  setVolume: (vol) => {
    const clamped = Math.max(0, Math.min(1, vol));
    const engine = getAudioEngine(set, get);
    engine.unlockFromUserGesture();
    set({ volume: clamped, audioOutputBlocked: false });
    engine.setVolume(clamped);
  },
  toggleMute: () => {
    const nextMuted = !get().isMuted;
    const engine = getAudioEngine(set, get);
    engine.unlockFromUserGesture();
    set({ isMuted: nextMuted, audioOutputBlocked: false });
    engine.setMuted(nextMuted);
  },
  unlockAudioOutput: async () => {
    const engine = getAudioEngine(set, get);
    engine.unlockFromUserGesture();
    const ctx = await engine.ensureContext();
    const ok = ctx.state === 'running';
    set({ audioOutputBlocked: !ok });
    return ok;
  },
  playAudioTestTone: async () => {
    const engine = getAudioEngine(set, get);
    const st = get();
    engine.setVolume(st.volume);
    engine.setMuted(st.isMuted);
    const ok = await engine.playTestTone();
    set({ audioOutputBlocked: !ok });
    return ok;
  },
  clearActionNotice: () => set({ lastActionNotice: null }),
  clearDebriefError: () => set({ debriefError: null }),

  bootstrap: async () => {
    if (get().loading) return;
    set({ loading: true, globalError: null });
    try {
      const [health, scenRes, sessRes] = await Promise.all([
        apiClient.getHealth(),
        apiClient.getScenarios(),
        apiClient.getSessions(),
      ]);
      set({
        capabilities: health.capabilities,
        scenarios: scenRes.scenarios,
        pastSessions: sessRes.sessions,
        loading: false,
      });
    } catch (err) {
      set({
        loading: false,
        globalError:
          err instanceof Error ? err.message : 'Serververbindung konnte nicht hergestellt werden.',
      });
    }
  },

  refreshPastSessions: async () => {
    try {
      const res = await apiClient.getSessions();
      set({ pastSessions: res.sessions });
    } catch {
      // non-fatal
    }
  },

  startScenario: async (scenarioId) => {
    const st = get();
    if (!hasReadyApiCredentials(st)) {
      set({
        globalError: isStandalone
          ? 'Bitte geben Sie zuerst einen funktionierenden OpenAI API-Schlüssel in den Einstellungen ein und testen Sie die Verbindung.'
          : unavailableKiMessage,
        settingsOpen: isStandalone,
      });
      return;
    }

    const signal = changeSimulation();
    cleanupMediaAndSockets(set);
    set({
      loading: true,
      isSendingChat: false,
      globalError: null,
      debriefError: null,
      liveError: null,
      debriefing: null,
      lastActionNotice: null,
      partialTraineeTranscript: '',
      partialPatientTranscript: '',
      wasLiveBeforePause: false,
    });

    try {
      const { state, scenario } = await apiClient.createSession(
        scenarioId,
        'live',
        st.traineeName.trim() || undefined,
        getEffectiveByokKey(st)
      );

      if (signal.aborted) return;
      // Wichtig: Sitzung startet bewusst im Status READY (Patientenübergabe / Patientenblatt).
      // Erst nach Übernahme der Übergabe starten Dialog, Stimme & Maßnahmen.
      set({
        activeScenario: scenario,
        gameState: state,
        view: 'simulation',
        loading: false,
        activeAvatarMode: 'simplified',
        liveStatusText: 'Übergabe bereit – Patientenblatt prüfen',
      });

      await get().refreshPastSessions();
    } catch (err) {
      if (signal.aborted) return;
      set({
        loading: false,
        globalError:
          err instanceof Error ? err.message : 'Szenario konnte nicht gestartet werden.',
      });
    }
  },

  beginSimulation: async () => {
    const st = get();
    const signal = simulationController.signal;
    const gs = st.gameState;
    const scenario = st.activeScenario;
    if (!gs || !scenario) return;

    // AudioContext direkt synchron im Click-Handler (vor jedem await) für Safari entsperren
    getAudioEngine(set, get).unlockFromUserGesture();

    try {
      let currentState = gs;
      if (gs.status === 'READY') {
        const started = await apiClient.submitEvent(gs.sessionId, {
          type: 'SESSION_STARTED',
          source: 'SYSTEM',
        });
        currentState = started.state;
        if (signal.aborted) return;
        set({ gameState: newestState(get().gameState, currentState) });
      }

      if (isStandalone) await get().connectLiveVoice();
    } catch (err) {
      if (signal.aborted) return;
      set({
        globalError:
          err instanceof Error ? err.message : 'Simulation konnte nicht gestartet werden.',
      });
    }
  },

  pauseSimulation: async () => {
    const st = get();
    const signal = simulationController.signal;
    const gs = st.gameState;
    if (!gs || get().loading) return;
    const wasLive = st.liveStatus === 'connected' || st.liveStatus === 'connecting';
    await Promise.all(transcriptWrites.get(gs.sessionId) ?? []);
    if (signal.aborted) return;
    cleanupMediaAndSockets(set);
    set({ wasLiveBeforePause: wasLive });
    try {
      const res = await apiClient.submitEvent(gs.sessionId, {
        type: 'SESSION_PAUSED',
        source: 'SYSTEM',
      });
      if (signal.aborted) return;
      set({
        gameState: newestState(get().gameState, res.state),
        liveStatusText: 'Simulation pausiert (Fortschritt gespeichert)',
      });
    } catch {
      // ignore
    }
  },

  resumeSimulation: async () => {
    const st = get();
    const signal = simulationController.signal;
    const gs = st.gameState;
    if (!gs || get().loading) return;
    getAudioEngine(set, get).unlockFromUserGesture();
    const shouldReconnectLive = st.wasLiveBeforePause;
    set({ wasLiveBeforePause: false });
    try {
      const res = await apiClient.submitEvent(gs.sessionId, {
        type: 'SESSION_RESUMED',
        source: 'SYSTEM',
      });
      if (signal.aborted) return;
      set({
        gameState: newestState(get().gameState, res.state),
        liveStatusText: shouldReconnectLive
          ? 'Verbindung wird ab Pausenstand fortgesetzt…'
          : 'Bereit zum Fortsetzen',
      });
      if (shouldReconnectLive) {
        await get().connectLiveVoice();
      }
    } catch {
      // ignore
    }
  },

  executeAction: async (action) => {
    const signal = simulationController.signal;
    const gs = get().gameState;
    if (!gs || get().loading) return;
    try {
      const res = await apiClient.submitEvent(gs.sessionId, {
        type: action.eventType,
        actionId: action.id,
        source: 'USER_ACTION',
      });
      if (signal.aborted) return;
      set({
        gameState: newestState(get().gameState, res.state),
        lastActionNotice: res.accepted
          ? res.unlockedObservation || res.patientReaction || action.didacticHint
          : res.rejectionReason || 'Aktion nicht möglich.',
      });

      if (res.state.status === 'FAILED' && res.debriefing) {
        cleanupMediaAndSockets(set);
        let finalDebrief = res.debriefing;
        let finalState = res.state;
        let evalErrorMsg: string | null = null;
        try {
          const evalRes = await apiClient.fetchDebriefing(gs.sessionId, {
            includeEmpathyEvaluation: true,
            includeAiNarrative: false,
            localByokApiKey: getEffectiveByokKey(get()),
          }, signal);
          finalDebrief = evalRes.debriefing;
          if (evalRes.state) {
            finalState = evalRes.state;
          }
        } catch (evalErr) {
          evalErrorMsg =
            evalErr instanceof Error
              ? evalErr.message
              : 'KI-Empathie-Auswertung konnte nicht geladen werden.';
        }
        if (signal.aborted) return;
        set({
          gameState: newestState(get().gameState, finalState),
          debriefing: finalDebrief,
          debriefError: evalErrorMsg,
          view: 'debriefing',
        });
        await get().refreshPastSessions();
      }
    } catch (err) {
      if (signal.aborted) return;
      set({
        lastActionNotice:
          err instanceof Error ? err.message : 'Fehler bei Aktionsausführung.',
      });
    }
  },

  submitDocumentation: async (text) => {
    const signal = simulationController.signal;
    const gs = get().gameState;
    if (!gs || get().loading) return { accepted: false, reason: 'Keine aktive Sitzung.' };
    try {
      const res = await apiClient.submitEvent(gs.sessionId, {
        type: 'DOCUMENTATION_SUBMITTED',
        documentationText: text,
        source: 'USER_ACTION',
      });
      if (signal.aborted) return { accepted: false };
      set({
        gameState: newestState(get().gameState, res.state),
        lastActionNotice: res.accepted
          ? `Pflegedokumentation gespeichert (+${res.pointsDelta} XP).`
          : res.rejectionReason || 'Dokumentation abgelehnt.',
      });
      return { accepted: res.accepted, reason: res.rejectionReason };
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Fehler bei Dokumentation.';
      return { accepted: false, reason };
    }
  },

  sendTextTurn: async (message, inputMethod = 'text') => {
    const st = get();
    const signal = simulationController.signal;
    const gs = st.gameState;
    if (!gs || !message.trim() || st.isSendingChat || st.loading) return;

    getAudioEngine(set, get).unlockFromUserGesture();

    // Wenn eine Live-WebSocket-Sitzung aktiv ist, Text direkt über Live-Audio schicken
    if (wsInstance && wsInstance.readyState === 1 && st.liveStatus === 'connected') {
      if (wsInstance.bufferedAmount > 128 * 1024) return;
      const cleanText = message.trim();
      const source = inputMethod === 'voice' ? 'voice' : 'text';
      if (!isStandalone) {
        set({ speechState: 'thinking' });
        wsInstance.send(JSON.stringify({ type: 'text', text: cleanText }));
        return;
      }
      set({
        speechState: 'thinking',
        gameState: {
          ...gs,
          transcript: [
            ...gs.transcript,
            {
              id: `local_tr_in_${Date.now()}`,
              speaker: 'trainee',
              text: cleanText,
              timestamp: Date.now(),
              source,
            },
          ],
        },
      });
      wsInstance.send(JSON.stringify({ type: 'text', text: cleanText }));
      persistTranscript(gs.sessionId, { speaker: 'trainee', text: cleanText, source });
      return;
    }

    set({ isSendingChat: true, speechState: 'thinking', liveError: null });
    try {
      const res = await apiClient.sendChatTurn(gs.sessionId, {
        message: message.trim(),
        inputMethod,
        localByokApiKey: getEffectiveByokKey(st),
      }, signal);

      if (signal.aborted) return;
      set({
        gameState: newestState(get().gameState, res.state),
        isSendingChat: false,
        speechState: 'idle',
        activeModelName: res.modelUsed ?? null,
      });

      if (get().gameState?.status === 'ACTIVE' && get().voiceOutputEnabled && !get().isMuted && res.replyText) {
        getAudioEngine(set, get).speakLocalBrowserVoice(res.replyText);
      }
    } catch (err) {
      if (signal.aborted) return;
      set({
        isSendingChat: false,
        speechState: 'error',
        liveError: {
          message:
            err instanceof Error ? err.message : 'Fehler bei der Gesprächsantwort.',
          retryable: true,
        },
      });
    }
  },

  connectLiveVoice: async () => {
    const st = get();
    const gs = st.gameState;
    if (!gs || st.loading || gs.status !== 'ACTIVE' || st.liveStatus === 'connecting' || st.isSendingChat) return;

    const engine = getAudioEngine(set, get);
    engine.unlockFromUserGesture();
    cleanupMediaAndSockets(set);
    const generation = mediaGeneration;
    set({
      liveStatus: 'connecting',
      liveStatusText: 'Verbindung zur OpenAI Realtime API wird aufgebaut…',
      liveError: null,
      speechState: 'thinking',
    });

    await engine.ensureContext();
    if (generation !== mediaGeneration) return;
    engine.setVolume(st.volume);
    engine.setMuted(st.isMuted);
    set({ audioOutputBlocked: engine.getContextState() !== 'running' });

    const createLiveSocket = (
      apiClient as { createLiveSocket?: (sessionId: string) => WebSocket }
    ).createLiveSocket;
    const ws = createLiveSocket
      ? createLiveSocket(gs.sessionId)
      : new WebSocket(apiClient.buildLiveWsUrl(gs.sessionId));
    wsInstance = ws;
    let audioPlaybackChain: Promise<void> = Promise.resolve();
    let queuedAudioChunks = 0;

    ws.onopen = () => {
      if (wsInstance !== ws) return;
      ws.send(
        JSON.stringify({
          type: 'init',
          avatarMode: get().avatarModePref,
          prebuiltAvatarName: get().prebuiltAvatarName,
          customAvatarImageBase64: isStandalone ? get().customAvatarBase64 ?? undefined : undefined,
          customAvatarImageMimeType: isStandalone ? get().customAvatarMimeType ?? undefined : undefined,
          localByokApiKey: getEffectiveByokKey(get()),
          enableVoiceOutput: get().voiceOutputEnabled,
        })
      );
    };

    ws.onmessage = async (event) => {
      if (wsInstance !== ws) return;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(event.data)) as Record<string, unknown>;
      } catch {
        return;
      }

      if (msg.type === 'status') {
        const status = String(msg.status || '');
        const message = String(msg.message || '');
        const model = msg.model ? String(msg.model) : get().activeModelName;
        const avatarMode =
          msg.avatarMode === 'native_video' ? 'native_video' : get().activeAvatarMode;

        set({
          liveStatus:
            status === 'ACTIVE'
              ? 'connected'
              : status === 'CONNECTING'
              ? 'connecting'
              : get().liveStatus,
          liveStatusText: message,
          activeModelName: model,
          activeAvatarMode: avatarMode,
        });

        // Nach erfolgreicher Aktivierung automatisch Mikrofon öffnen (falls noch nicht an)
        if (status === 'ACTIVE' && !get().loading && !get().isMicActive) {
          try {
            await engine.startMicCapture(
              (b64) => {
                if (wsInstance === ws && ws.readyState === 1 && ws.bufferedAmount < 128 * 1024) {
                  ws.send(
                    JSON.stringify({
                      type: 'audio',
                      mimeType: 'audio/pcm;rate=24000',
                      data: b64,
                    })
                  );
                }
              },
              (lvl) => set({ micLevel: lvl })
            );
            if (wsInstance !== ws) return;
            set({
              isMicActive: true,
              speechState: 'listening',
            });
          } catch (micErr) {
            if (wsInstance !== ws || get().loading) return;
            if (!isStandalone) cleanupMediaAndSockets(set);
            set({
              isMicActive: false,
              liveError: {
                message:
                  micErr instanceof Error
                    ? `Mikrofon konnte nicht aktiviert werden: ${micErr.message}. Sie können weiterhin über das Textfeld kommunizieren.`
                    : 'Mikrofonberechtigung abgelehnt. Texteingabe bleibt nutzbar.',
                retryable: true,
              },
            });
          }
        }
        return;
      }

      if (msg.type === 'media') {
        const mimeType = String(msg.mimeType || '');
        const data = String(msg.data || '');
        if (!data) return;
        if (mimeType.startsWith('video/')) {
          set({ hasReceivedVideoFrame: true, activeAvatarMode: 'native_video' });
          mp4StreamPlayer.pushBase64Chunk(data);
        } else {
          if (get().voiceOutputEnabled && !get().isMuted && queuedAudioChunks < 64) {
            queuedAudioChunks++;
            audioPlaybackChain = audioPlaybackChain
              .then(async () => {
                if (wsInstance !== ws) return;
                const playResult = await engine.pushPcmChunk(data, mimeType);
                if (playResult === 'suspended') {
                  set({ audioOutputBlocked: true });
                } else if (playResult === 'played' && get().audioOutputBlocked) {
                  set({ audioOutputBlocked: false });
                }
              })
              .catch(() => {})
              .finally(() => { queuedAudioChunks--; });
          }
        }
        return;
      }

      if (msg.type === 'transcript') {
        const speaker = msg.speaker === 'trainee' ? 'trainee' : 'patient';
        const chunk = String(msg.text || '');
        if (!chunk) return;
        if (speaker === 'trainee') {
          const prev = get().partialTraineeTranscript;
          const cleanChunk = chunk.trim();
          const merged = !prev
            ? cleanChunk
            : cleanChunk.startsWith(prev)
            ? cleanChunk
            : `${prev} ${cleanChunk}`;
          set({ partialTraineeTranscript: merged.slice(0, 2000) });
        } else {
          const prev = get().partialPatientTranscript;
          const merged = (isStandalone && msg.isPartial === false) || chunk.startsWith(prev)
            ? chunk
            : `${prev}${chunk}`;
          set({ partialPatientTranscript: merged.slice(0, 2000) });
        }
        return;
      }

      if (msg.type === 'interrupted') {
        engine.stopOutput();
        if (get().hasReceivedVideoFrame) {
          mp4StreamPlayer.resetStream();
        }
        set({
          partialPatientTranscript: '',
          speechState: get().isMicActive ? 'listening' : 'idle',
        });
        return;
      }

      if (msg.type === 'turn_complete') {
        if (!isStandalone) {
          set({ partialTraineeTranscript: '', partialPatientTranscript: '' });
          return;
        }
        const cur = get();
        const sid = cur.gameState?.sessionId;
        const traineeText = cur.partialTraineeTranscript.trim();
        const patientText = cur.partialPatientTranscript.trim();

        if (sid && traineeText) {
          persistTranscript(sid, { speaker: 'trainee', text: traineeText, source: 'voice' });
        }
        if (sid && patientText) {
          persistTranscript(sid, { speaker: 'patient', text: patientText, source: 'voice' });
        }

        if (sid && (traineeText || patientText) && cur.gameState) {
          const nextTranscript = [...cur.gameState.transcript];
          if (traineeText) {
            nextTranscript.push({
              id: `local_tr_in_${Date.now()}`,
              speaker: 'trainee',
              text: traineeText,
              timestamp: Date.now(),
              source: 'voice',
            });
          }
          if (patientText) {
            nextTranscript.push({
              id: `local_tr_out_${Date.now() + 1}`,
              speaker: 'patient',
              text: patientText,
              timestamp: Date.now(),
              source: 'voice',
            });
          }
          set({
            gameState: { ...cur.gameState, transcript: nextTranscript },
            partialTraineeTranscript: '',
            partialPatientTranscript: '',
          });
        } else {
          set({ partialTraineeTranscript: '', partialPatientTranscript: '' });
        }
        return;
      }

      if (msg.type === 'game_state' && msg.state) {
        const incoming = msg.state as GameState;
        const current = get().gameState;
        if (!current || current.sessionId !== incoming.sessionId || newestState(current, incoming) === current) return;
        const currentTranscript = isStandalone ? current.transcript : [];
        set({
          gameState: {
            ...incoming,
            transcript:
              incoming.transcript.length >= currentTranscript.length
                ? incoming.transcript
                : currentTranscript,
          },
          lastActionNotice:
            typeof msg.rejectionReason === 'string' && msg.rejectionReason
              ? msg.rejectionReason
              : get().lastActionNotice,
        });
        return;
      }

      if (msg.type === 'error') {
        const code = msg.code ? String(msg.code) : undefined;
        const message = String(msg.message || 'Unbekannter Live-Fehler');
        const retryable = Boolean(msg.retryable);
        engine.stopMicCapture();
        set({
          liveStatus: 'error',
          liveStatusText: 'Verbindungsfehler',
          liveError: { code, message, retryable },
          isMicActive: false,
          speechState: 'error',
        });
      }
    };

    ws.onerror = () => {
      if (wsInstance !== ws) return;
      set({
        liveStatus: 'error',
        liveStatusText: 'WebSocket-Fehler',
        liveError: {
          code: 'CONNECTION_ERROR',
          message: 'Die Echtzeit-Audioverbindung wurde unterbrochen.',
          retryable: true,
        },
        isMicActive: false,
        speechState: 'error',
      });
    };

    ws.onclose = () => {
      if (wsInstance !== ws) return;
      wsInstance = null;
      engine.stopMicCapture();
      if (get().liveStatus !== 'error') {
        set({
          liveStatus: 'disconnected',
          liveStatusText: 'Live-Verbindung beendet',
          isMicActive: false,
          speechState: 'idle',
        });
      }
    };
  },

  disconnectLiveVoice: () => {
    if (!get().loading) cleanupMediaAndSockets(set);
  },

  toggleMicrophone: async () => {
    const st = get();
    const ws = wsInstance;
    const gs = st.gameState;
    if (!gs || get().loading) return;

    const engine = getAudioEngine(set, get);
    engine.unlockFromUserGesture();

    if (st.liveStatus !== 'connected') {
      await get().connectLiveVoice();
      return;
    }
    if (st.isMicActive) {
      engine.stopMicCapture();
      set({
        isMicActive: false,
        micLevel: 0,
        speechState: engine.getIsSpeaking() ? 'speaking' : 'idle',
      });
    } else {
      try {
        await engine.startMicCapture(
          (b64) => {
            if (ws && wsInstance === ws && ws.readyState === 1 && ws.bufferedAmount < 128 * 1024) {
              ws.send(
                JSON.stringify({
                  type: 'audio',
                  mimeType: 'audio/pcm;rate=24000',
                  data: b64,
                })
              );
            }
          },
          (lvl) => set({ micLevel: lvl })
        );
        if (wsInstance !== ws) return;
        set({ isMicActive: true, speechState: 'listening', liveError: null });
      } catch (err) {
        if (wsInstance !== ws) return;
        set({
          liveError: {
            message:
              err instanceof Error
                ? `Mikrofonzugriff fehlgeschlagen: ${err.message}`
                : 'Mikrofonzugriff wurde verweigert.',
            retryable: true,
          },
        });
      }
    }
  },

  finishAndOpenDebrief: async (includeAiNarrative = false, forceRefresh = false) => {
    const st = get();
    const signal = simulationController.signal;
    const gs = st.gameState;
    if (!gs || st.loading) return;

    if (!isStandalone) {
      // Keep the relay open while the server drains recognized input and final responses.
      audioEngineSingleton?.stopMicCapture();
    }
    set({
      loading: true,
      globalError: null,
      debriefError: null,
      isMicActive: false,
      wasLiveBeforePause: false,
    });

    try {
      if (isStandalone) {
        await finishStandaloneVoice(gs.sessionId, signal);
      }
      if (signal.aborted) return;
      let latestState = gs;
      let fallbackDebrief = st.debriefing;
      if (gs.status !== 'COMPLETED' && gs.status !== 'FAILED') {
        const completedRes = await apiClient.submitEvent(gs.sessionId, {
          type: 'SCENARIO_COMPLETED',
          source: 'SYSTEM',
        });
        if (signal.aborted) return;
        latestState = completedRes.state;
        if (!completedRes.accepted && !completedRes.debriefing) {
          throw new Error(completedRes.rejectionReason ?? 'Die Simulation konnte nicht abgeschlossen werden.');
        }
        if (completedRes.debriefing) {
          fallbackDebrief = completedRes.debriefing;
        }
      }

      cleanupMediaAndSockets(set);
      set({ partialTraineeTranscript: '', partialPatientTranscript: '' });
      const byokKey = getEffectiveByokKey(get());

      try {
        const debriefRes = await apiClient.fetchDebriefing(gs.sessionId, {
          includeEmpathyEvaluation: !latestState.liveTranscriptIncomplete,
          includeAiNarrative: includeAiNarrative && !latestState.liveTranscriptIncomplete,
          forceRefresh,
          localByokApiKey: byokKey,
        }, signal);

        const resolvedState =
          debriefRes.state ?? (await apiClient.getSession(gs.sessionId)).state;

        if (signal.aborted) return;
        set({
          gameState: newestState(get().gameState, resolvedState),
          debriefing: debriefRes.debriefing,
          debriefError: null,
          view: 'debriefing',
          loading: false,
        });
        await get().refreshPastSessions();
      } catch (debriefErr) {
        if (signal.aborted) return;
        const errMessage =
          debriefErr instanceof Error
            ? debriefErr.message
            : 'KI-Auswertung konnte nicht durchgeführt werden.';
        // Zeige die Auswertungsseite mit explizitem Fehler- und Wiederholungsbanner statt hängen zu bleiben
        let sessionSnapshot = {
          state: latestState,
          debriefing: fallbackDebrief,
        };
        if (!sessionSnapshot.debriefing) {
          const fetched = await apiClient.getSession(gs.sessionId).catch(() => null);
          if (fetched) {
            sessionSnapshot = {
              state: fetched.state,
              debriefing: fetched.debriefing ?? fallbackDebrief,
            };
          }
        }
        if (signal.aborted) return;
        if (sessionSnapshot.debriefing) {
          set({
            gameState: sessionSnapshot.state,
            debriefing: sessionSnapshot.debriefing,
            debriefError: errMessage,
            view: 'debriefing',
            loading: false,
          });
        } else {
          set({
            loading: false,
            globalError: errMessage,
          });
        }
        await get().refreshPastSessions();
      }
    } catch (err) {
      if (signal.aborted) return;
      set({
        loading: false,
        globalError:
          err instanceof Error ? err.message : 'Auswertung konnte nicht geladen werden.',
      });
    } finally {
      if (!signal.aborted && get().loading) {
        set({ loading: false });
      }
    }
  },

  refreshEmpathyEvaluation: async () => {
    await get().finishAndOpenDebrief(false, true);
  },

  restartCurrentScenario: async () => {
    const scenario = get().activeScenario;
    if (!scenario) return;
    await get().startScenario(scenario.id);
  },

  openPastSessionDebrief: async (sessionId) => {
    const signal = changeSimulation();
    cleanupMediaAndSockets(set);
    set({ loading: true, globalError: null, debriefError: null });
    try {
      const st = get();
      const { state, scenario, debriefing } = await apiClient.getSession(sessionId);
      let finalDebrief = debriefing;
      let finalState = state;
      let evalErrorMsg: string | null = null;

      if (!state.liveTranscriptIncomplete && (
        !debriefing?.empathyEvaluation ||
        debriefing.empathyEvaluation.evaluatedBy !== 'ai'
      )) {
        try {
          const evalRes = await apiClient.fetchDebriefing(sessionId, {
            includeEmpathyEvaluation: true,
            includeAiNarrative: false,
            localByokApiKey: getEffectiveByokKey(st),
          }, signal);
          finalDebrief = evalRes.debriefing;
          if (evalRes.state) {
            finalState = evalRes.state;
          }
        } catch (evalErr) {
          evalErrorMsg =
            evalErr instanceof Error
              ? evalErr.message
              : 'KI-Empathie-Auswertung konnte nicht abgerufen werden.';
        }
      }
      if (signal.aborted) return;
      set({
        activeScenario: scenario,
        gameState: finalState,
        debriefing: finalDebrief,
        debriefError: evalErrorMsg,
        view: 'debriefing',
        loading: false,
      });
    } catch (err) {
      if (signal.aborted) return;
      set({
        loading: false,
        globalError:
          err instanceof Error ? err.message : 'Vergangener Durchlauf konnte nicht geladen werden.',
      });
    }
  },

  exitToOverview: (targetView) => {
    changeSimulation();
    cleanupMediaAndSockets(set);
    set({ view: targetView, loading: false, isSendingChat: false, wasLiveBeforePause: false });
  },
}));
