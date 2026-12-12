import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import type { ServerCapabilities } from '@caresim/shared';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..', '..');

// Lädt lokale .env aus dem Projektstamm, falls vorhanden (ohne Fehler, wenn nicht existent)
dotenv.config({ path: path.join(repoRoot, '.env') });

export interface DeploymentConfig {
  publicOrigin?: string;
  sessionTtlMs: number;
  resultTtlMs: number;
  maxSessions: number;
  httpRpm: number;
  aiConcurrency: number;
  aiQueueSize: number;
  aiQueueTimeoutMs: number;
  chatTimeoutMs: number;
  evaluationTimeoutMs: number;
  liveConcurrency: number;
  liveStartsPerMinute: number;
  liveDurationMs: number;
  liveHandshakeMs: number;
}

export interface ServerConfig {
  deployment?: DeploymentConfig;
  evaluationModel?: string;
  transcriptionModel?: string;
  textFallbackModel?: string;
  liveFallbackModel?: string;
  port: number;
  host: string;
  dataFilePath: string;
  webDistPath: string;
  geminiApiKey?: string;
  googleCloudProject?: string;
  googleCloudLocation: string;
  enableLiveAvatarVideo: boolean;
  liveModel: string;
  textModel: string;
}

export function loadServerConfig(): ServerConfig {
  const integer = (name: string, fallback: number, min: number, max: number) => {
    const value = Number(process.env[name]?.trim() || fallback);
    if (!Number.isSafeInteger(value) || value < min || value > max) {
      throw new Error(`Ungültiger Wert für ${name} (erwartet: ${min}–${max}).`);
    }
    return value;
  };
  if ((process.env.CARESIM_MODE || 'server') !== 'server') {
    throw new Error('Das Backend unterstützt CARESIM_MODE=server.');
  }
  const publicOrigin = process.env.CARESIM_PUBLIC_ORIGIN?.trim() || undefined;
  if (publicOrigin && (!/^https?:\/\/[^/?#@]+$/.test(publicOrigin) ||
    URL.parse(publicOrigin)?.origin !== publicOrigin)) {
    throw new Error('CARESIM_PUBLIC_ORIGIN muss eine HTTP(S)-Origin ohne Pfad sein.');
  }
  const deployment: DeploymentConfig = {
    publicOrigin,
    sessionTtlMs: integer('CARESIM_SESSION_TTL_MIN', 120, 10, 1440) * 60_000,
    resultTtlMs: integer('CARESIM_RESULT_TTL_HOURS', 24, 1, 168) * 3_600_000,
    maxSessions: integer('CARESIM_MAX_SESSIONS', 250, 50, 500),
    httpRpm: integer('CARESIM_HTTP_RPM', 600, 60, 6000),
    aiConcurrency: integer('CARESIM_AI_CONCURRENCY', 12, 1, 64),
    aiQueueSize: integer('CARESIM_AI_QUEUE_SIZE', 32, 0, 100),
    aiQueueTimeoutMs: integer('CARESIM_AI_QUEUE_TIMEOUT_MS', 18_000, 1000, 45_000),
    chatTimeoutMs: integer('CARESIM_CHAT_TIMEOUT_MS', 12_000, 1000, 30_000),
    evaluationTimeoutMs: integer('CARESIM_EVALUATION_TIMEOUT_MS', 20_000, 1000, 40_000),
    liveConcurrency: integer('CARESIM_LIVE_CONCURRENCY', 8, 1, 50),
    liveStartsPerMinute: integer('CARESIM_LIVE_STARTS_RPM', 30, 1, 100),
    liveDurationMs: integer('CARESIM_LIVE_DURATION_MIN', 15, 1, 55) * 60_000,
    liveHandshakeMs: integer('CARESIM_LIVE_HANDSHAKE_MS', 8000, 1000, 15_000),
  };
  const port = integer('PORT', 3001, 1, 65535);
  const host = process.env.HOST?.trim() || '127.0.0.1';
  const dataFilePath = process.env.CARESIM_DATA_FILE?.trim() ||
    path.join(repoRoot, 'data', 'sessions.json');
  const webDistPath = path.join(repoRoot, 'apps', 'web', 'dist');

  const liveModel =
    process.env.OPENAI_LIVE_MODEL?.trim() || 'gpt-realtime';
  const textModel =
    process.env.OPENAI_TEXT_MODEL?.trim() || 'gpt-4.1-mini';

  return {
    port,
    host,
    dataFilePath,
    webDistPath,
    deployment,
    geminiApiKey: process.env.OPENAI_API_KEY?.trim() || undefined,
    googleCloudLocation: 'us-central1',
    enableLiveAvatarVideo: false,
    evaluationModel: process.env.OPENAI_EVALUATION_MODEL?.trim() || textModel,
    transcriptionModel: process.env.OPENAI_TRANSCRIPTION_MODEL?.trim() || 'gpt-4o-transcribe',
    textFallbackModel: process.env.OPENAI_TEXT_FALLBACK_MODEL?.trim() || undefined,
    liveFallbackModel: process.env.OPENAI_LIVE_FALLBACK_MODEL?.trim() || undefined,
    liveModel,
    textModel,
  };
}

export function getServerCapabilities(config: ServerConfig): ServerCapabilities {
  const hasGeminiApiKey = Boolean(config.geminiApiKey);
  const hasVertexAiConfig = Boolean(config.googleCloudProject);
  const notes: string[] = [];

  if (!hasGeminiApiKey && !hasVertexAiConfig) {
    notes.push(
      'Die OpenAI-Verbindung ist serverseitig nicht konfiguriert. Bitte wenden Sie sich an die Veranstaltungsbetreuung.'
    );
  } else if (hasVertexAiConfig) {
    notes.push(
      `Vertex AI Projekt "${config.googleCloudProject}" (${config.googleCloudLocation}) erkannt.`
    );
    if (!config.enableLiveAvatarVideo) {
      notes.push(
        'Native Videoavatare (VIDEO-Modalität) sind deaktiviert (ENABLE_LIVE_AVATAR_VIDEO=false). Es wird Audio + audio-reaktiver Avatar verwendet.'
      );
    }
  } else if (hasGeminiApiKey) {
    notes.push(
      'OPENAI_API_KEY über Backend-Umgebungsvariable geladen. Echtzeit-Sprachdialog und KI-Auswertung sind konfiguriert.'
    );
  }

  return {
    hasGeminiApiKey,
    hasVertexAiConfig,
    requiresApiKey: true,
    liveAvatarVideoEnabled: config.enableLiveAvatarVideo && hasVertexAiConfig,
    liveModel: config.liveModel,
    textModel: config.textModel,
    availableLiveAvatarPresets: ['Kira', 'Ben'],
    recommendedMode: 'live',
    notes,
  };
}
