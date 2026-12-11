import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import type { ServerCapabilities } from '@caresim/shared';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..', '..');

// Lädt lokale .env aus dem Projektstamm, falls vorhanden (ohne Fehler, wenn nicht existent)
dotenv.config({ path: path.join(repoRoot, '.env') });

export interface ServerConfig {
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
  const port = Number(process.env.PORT) || 3001;
  const host = process.env.HOST?.trim() || '127.0.0.1';
  const dataFilePath =
    process.env.CARESIM_DATA_FILE?.trim() ||
    path.join(repoRoot, 'data', 'sessions.json');
  const webDistPath = path.join(repoRoot, 'apps', 'web', 'dist');

  const geminiApiKey =
    process.env.OPENAI_API_KEY?.trim() ||
    process.env.GEMINI_API_KEY?.trim() ||
    undefined;
  const googleCloudProject = process.env.GOOGLE_CLOUD_PROJECT?.trim() || undefined;
  const googleCloudLocation = process.env.GOOGLE_CLOUD_LOCATION?.trim() || 'us-central1';
  const enableLiveAvatarVideo =
    process.env.ENABLE_LIVE_AVATAR_VIDEO?.trim().toLowerCase() === 'true';

  const liveModel =
    process.env.OPENAI_LIVE_MODEL?.trim() ||
    process.env.GEMINI_LIVE_MODEL?.trim() ||
    'gpt-realtime';
  const textModel =
    process.env.OPENAI_TEXT_MODEL?.trim() ||
    process.env.GEMINI_TEXT_MODEL?.trim() ||
    'gpt-4.1-mini';

  return {
    port,
    host,
    dataFilePath,
    webDistPath,
    geminiApiKey,
    googleCloudProject,
    googleCloudLocation,
    enableLiveAvatarVideo,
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
      'Keine Backend-API-Zugangsdaten gesetzt. Für Simulationen und KI-Auswertung ist ein gültiger OpenAI API-Schlüssel in den Einstellungen (BYOK) oder im Backend erforderlich.'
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
      'OPENAI_API_KEY über Backend-Umgebungsvariable geladen. Echtzeit-Sprachdialog und KI-Auswertung sind einsatzbereit.'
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
