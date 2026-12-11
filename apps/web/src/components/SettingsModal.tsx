import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Server,
  Sliders,
  Trash2,
  Upload,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import { hasReadyApiCredentials, useGameStore } from '../store/useGameStore';
import { Badge, Button, SegmentedTabs } from './ui/primitives';

type SettingsTab = 'api' | 'avatar' | 'audio';

export const SettingsModal: React.FC = () => {
  const settingsOpen = useGameStore((s) => s.settingsOpen);
  const setSettingsOpen = useGameStore((s) => s.setSettingsOpen);
  const capabilities = useGameStore((s) => s.capabilities);
  const avatarModePref = useGameStore((s) => s.avatarModePref);
  const setAvatarModePref = useGameStore((s) => s.setAvatarModePref);
  const prebuiltAvatarName = useGameStore((s) => s.prebuiltAvatarName);
  const setPrebuiltAvatarName = useGameStore((s) => s.setPrebuiltAvatarName);
  const customAvatarBase64 = useGameStore((s) => s.customAvatarBase64);
  const customAvatarMimeType = useGameStore((s) => s.customAvatarMimeType);
  const setCustomAvatar = useGameStore((s) => s.setCustomAvatar);
  const byokEnabled = useGameStore((s) => s.byokEnabled);
  const byokApiKey = useGameStore((s) => s.byokApiKey);
  const byokVerified = useGameStore((s) => s.byokVerified);
  const setByokConfig = useGameStore((s) => s.setByokConfig);
  const verifyAndSaveByokKey = useGameStore((s) => s.verifyAndSaveByokKey);
  const subtitlesEnabled = useGameStore((s) => s.subtitlesEnabled);
  const setSubtitlesEnabled = useGameStore((s) => s.setSubtitlesEnabled);
  const voiceOutputEnabled = useGameStore((s) => s.voiceOutputEnabled);
  const setVoiceOutputEnabled = useGameStore((s) => s.setVoiceOutputEnabled);
  const playAudioTestTone = useGameStore((s) => s.playAudioTestTone);

  const [activeTab, setActiveTab] = useState<SettingsTab>('api');
  const [audioTestStatus, setAudioTestStatus] = useState<string | null>(null);
  const [draftByokEnabled, setDraftByokEnabled] = useState(byokEnabled);
  const [draftByokKey, setDraftByokKey] = useState(byokApiKey);
  const [showKey, setShowKey] = useState(false);
  const [testingKey, setTestingKey] = useState(false);
  const [byokMessage, setByokMessage] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    setDraftByokEnabled(byokEnabled);
    setDraftByokKey(byokApiKey);
    setByokMessage(null);
    setShowKey(false);
    if (settingsOpen) {
      const ready = hasReadyApiCredentials({
        capabilities,
        byokEnabled,
        byokApiKey,
        byokVerified,
      });
      if (!ready) {
        setActiveTab('api');
      }
    }
  }, [byokEnabled, byokApiKey, byokVerified, capabilities, settingsOpen]);

  const handleClose = () => {
    setSettingsOpen(false);
  };

  useEffect(() => {
    if (!settingsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSettingsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [settingsOpen, setSettingsOpen]);

  if (!settingsOpen) return null;

  const avatarPresets = capabilities?.availableLiveAvatarPresets ?? ['Kira', 'Ben'];
  const isByokCurrentlyActive =
    byokEnabled && byokVerified && byokApiKey.trim().length >= 10;
  const hasServerCreds = Boolean(
    capabilities?.hasGeminiApiKey || capabilities?.hasVertexAiConfig
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'image/jpeg' && file.type !== 'image/png') {
      setUploadError('Bitte nur JPEG- oder PNG-Dateien verwenden.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setUploadError('Das Referenzbild darf maximal 4 MB groß sein.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      if (commaIdx === -1) {
        setUploadError('Bild konnte nicht gelesen werden.');
        return;
      }
      const rawBase64 = result.slice(commaIdx + 1);
      setCustomAvatar(rawBase64, file.type as 'image/jpeg' | 'image/png');
    };
    reader.readAsDataURL(file);
  };

  const handleSaveByok = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = draftByokKey.trim();
    if (!draftByokEnabled && trimmed.length === 0) {
      setByokConfig(false, '', false);
      setByokMessage({
        tone: 'success',
        text: 'Browser-API-Schlüssel deaktiviert.',
      });
      return;
    }
    if (trimmed.length < 10) {
      setByokMessage({
        tone: 'error',
        text: 'Bitte einen gültigen OpenAI API-Schlüssel (mind. 10 Zeichen, beginnt meist mit sk-…) eingeben.',
      });
      return;
    }
    setDraftByokEnabled(true);
    setTestingKey(true);
    setByokMessage({
      tone: 'success',
      text: 'Prüfe Verbindung zur OpenAI API…',
    });
    try {
      const result = await verifyAndSaveByokKey(trimmed);
      setByokMessage({
        tone: result.ok ? 'success' : 'error',
        text: result.message,
      });
    } finally {
      setTestingKey(false);
    }
  };

  const handleClearByok = () => {
    setDraftByokEnabled(false);
    setDraftByokKey('');
    setByokConfig(false, '', false);
    setByokMessage({
      tone: 'success',
      text: 'Gespeicherter Sitzungsschlüssel wurde entfernt.',
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      data-testid="settings-modal"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
          <div className="flex items-center gap-2">
            <Sliders className="h-5 w-5 text-teal-600" />
            <h2 id="settings-modal-title" className="text-lg font-bold text-slate-900">
              Einstellungen
            </h2>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleClose}
            aria-label="Einstellungen schließen"
            data-testid="close-settings-btn"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="border-b border-slate-200 bg-slate-50/70 px-6 py-3">
          <SegmentedTabs<SettingsTab>
            ariaLabel="Einstellungsbereiche"
            activeId={activeTab}
            onChange={setActiveTab}
            items={[
              {
                id: 'api',
                label: 'API-Schlüssel',
                icon: <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />,
                testId: 'settings-tab-api',
                badge: isByokCurrentlyActive || hasServerCreds ? (
                  <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
                ) : (
                  <span className="h-2 w-2 rounded-full bg-amber-500" aria-hidden="true" />
                ),
              },
              {
                id: 'avatar',
                label: 'Avatar & Video',
                icon: <Video className="h-3.5 w-3.5" aria-hidden="true" />,
                testId: 'settings-tab-avatar',
              },
              {
                id: 'audio',
                label: 'Audio & Untertitel',
                icon: <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />,
                testId: 'settings-tab-audio',
              },
            ]}
          />
        </div>

        <div className="flex-1 overflow-y-auto p-6 text-sm space-y-5">
          {activeTab === 'api' && (
            <>
              <section className="space-y-3 rounded-xl border-2 border-teal-200 bg-teal-50/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-bold text-slate-900">
                    <KeyRound className="h-4 w-4 text-teal-700" />
                    <span>OpenAI API-Schlüssel im Browser eingeben</span>
                  </div>
                  {isByokCurrentlyActive ? (
                    <Badge tone="emerald" data-testid="byok-active-badge">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Im Browser verifiziert
                    </Badge>
                  ) : hasServerCreds ? (
                    <Badge tone="teal">Über Server aktiv (BYOK optional)</Badge>
                  ) : (
                    <Badge tone="amber" data-testid="byok-required-badge">
                      Erforderlich (noch nicht geprüft)
                    </Badge>
                  )}
                </div>

                <form onSubmit={handleSaveByok} className="space-y-2.5">
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <div className="relative flex-1">
                      <input
                        type={showKey ? 'text' : 'password'}
                        value={draftByokKey}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDraftByokKey(val);
                          setByokMessage(null);
                          if (byokVerified) {
                            setByokConfig(val.trim().length > 0, val, false);
                          }
                          if (val.trim().length > 0 && !draftByokEnabled) {
                            setDraftByokEnabled(true);
                          }
                        }}
                        placeholder="sk-... (wird nur im sessionStorage gehalten)"
                        aria-label="OpenAI API-Schlüssel"
                        data-testid="byok-key-input"
                        className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-3 pr-9 text-xs text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                      />
                      <button
                        type="button"
                        onClick={() => setShowKey((prev) => !prev)}
                        aria-label={showKey ? 'API-Schlüssel verbergen' : 'API-Schlüssel anzeigen'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    <Button type="submit" size="sm" disabled={testingKey} data-testid="byok-save-btn">
                      {testingKey ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>Prüfe…</span>
                        </>
                      ) : (
                        'Speichern & Testen'
                      )}
                    </Button>
                    {(isByokCurrentlyActive || draftByokKey.trim().length > 0) && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleClearByok}
                        data-testid="byok-clear-btn"
                      >
                        Löschen
                      </Button>
                    )}
                  </div>

                  <label className="flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftByokEnabled}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setDraftByokEnabled(checked);
                        if (!checked && byokEnabled) {
                          setByokConfig(false, '', false);
                        }
                      }}
                      data-testid="byok-toggle"
                      className="h-4 w-4 accent-teal-600"
                    />
                    <span>Eigenen Browser-API-Schlüssel für diese Tab-Sitzung aktivieren</span>
                  </label>
                </form>

                {byokMessage && (
                  <p
                    role="status"
                    data-testid="byok-status-message"
                    className={`rounded-lg px-3 py-2 text-xs font-medium ${
                      byokMessage.tone === 'success'
                        ? 'border border-emerald-200 bg-emerald-50 text-emerald-900'
                        : 'border border-rose-200 bg-rose-50 text-rose-900'
                    }`}
                  >
                    {byokMessage.text}
                  </p>
                )}

                <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 flex items-start gap-2.5">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                  <p className="leading-relaxed">
                    <strong>Sicherheitshinweis:</strong> Der eingegebene Schlüssel wird nur für diesen
                    Browser-Tab im <code>sessionStorage</code> gehalten und nicht auf der Festplatte
                    gespeichert. Für den Produktivbetrieb gehört ein Schlüssel in die Server-Datei{' '}
                    <code>.env</code>.
                  </p>
                </div>
              </section>

              <section className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                <div className="flex items-center gap-2 font-semibold text-slate-800">
                  <Server className="h-4 w-4 text-teal-600" />
                  <span>Erkannte Server-Konfiguration (.env)</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge tone={capabilities?.hasGeminiApiKey ? 'emerald' : 'neutral'}>
                    Server API-Key: {capabilities?.hasGeminiApiKey ? 'konfiguriert' : 'nicht gesetzt'}
                  </Badge>
                  <Badge tone={capabilities?.hasVertexAiConfig ? 'emerald' : 'neutral'}>
                    Vertex AI Projekt: {capabilities?.hasVertexAiConfig ? 'konfiguriert' : 'nicht gesetzt'}
                  </Badge>
                  <Badge tone={capabilities?.liveAvatarVideoEnabled ? 'teal' : 'neutral'}>
                    Video-Avatar: {capabilities?.liveAvatarVideoEnabled ? 'aktiv' : '2D-Fallback'}
                  </Badge>
                </div>
                {capabilities && (
                  <p className="text-xs text-slate-600">
                    Live-Modell: <code className="font-mono">{capabilities.liveModel}</code> ·
                    Text-Modell: <code className="font-mono">{capabilities.textModel}</code>
                  </p>
                )}
              </section>
            </>
          )}

          {activeTab === 'avatar' && (
            <section className="space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Patientenavatar-Darstellung
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  Wählen Sie, wie der Patient während des Gesprächs visuell dargestellt wird.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {(
                  [
                    { id: 'auto', label: 'Auto (Video + Fallback)' },
                    { id: 'native_video', label: 'Echtzeit-Video (falls verfügbar)' },
                    { id: 'simplified', label: 'Vereinfachter 2D-Avatar' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAvatarModePref(opt.id)}
                    className={`rounded-lg border px-3 py-2.5 text-xs font-medium transition cursor-pointer ${
                      avatarModePref === opt.id
                        ? 'border-teal-600 bg-teal-50 text-teal-900'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="grid gap-4 sm:grid-cols-2 pt-1">
                <div className="space-y-1.5">
                  <label
                    htmlFor="avatar-preset-select"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Vorgefertigter Echtzeit-Avatar (<code>avatarName</code>)
                  </label>
                  <select
                    id="avatar-preset-select"
                    value={prebuiltAvatarName}
                    onChange={(e) => setPrebuiltAvatarName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-teal-500 focus:outline-none"
                  >
                    {avatarPresets.map((preset) => (
                      <option key={preset} value={preset}>
                        {preset}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold text-slate-700">
                    Eigenes Avatar-Referenzbild (<code>customizedAvatar</code>)
                  </span>
                  <div className="flex items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
                      <Upload className="h-3.5 w-3.5" />
                      <span>Bild wählen (JPG/PNG)</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png"
                        onChange={handleFileChange}
                        className="sr-only"
                      />
                    </label>
                    {customAvatarBase64 && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setCustomAvatar(null, null)}
                        title="Referenzbild entfernen"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                      </Button>
                    )}
                  </div>
                  {customAvatarBase64 && customAvatarMimeType && (
                    <p className="text-[11px] text-emerald-700">
                      Referenzbild geladen ({customAvatarMimeType}).
                    </p>
                  )}
                  {uploadError && <p className="text-[11px] text-rose-700">{uploadError}</p>}
                </div>
              </div>

              <p className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600 leading-relaxed">
                Synchronisierte Videoavatare (<code>Modality.VIDEO</code>) erfordern Vertex AI und
                eine Projekt-Freischaltung; ohne Freischaltung nutzt CareSim AI automatisch den
                lautstärkegesteuerten 2D-Patientenavatar.
              </p>
            </section>
          )}

          {activeTab === 'audio' && (
            <section className="space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Barrierefreiheit &amp; Sprachausgabe
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  Steuern Sie Untertitel und die Echtzeit-Sprachausgabe des Patienten.
                </p>
              </div>
              <label className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-3 cursor-pointer hover:bg-slate-50">
                <div>
                  <div className="text-xs font-semibold text-slate-900">
                    Untertitel &amp; Transkript anzeigen
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Zeigt Patientenaussagen zusätzlich direkt unter dem Avatar an.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={subtitlesEnabled}
                  onChange={(e) => setSubtitlesEnabled(e.target.checked)}
                  className="h-4 w-4 accent-teal-600"
                />
              </label>
              <label className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-3 cursor-pointer hover:bg-slate-50">
                <div>
                  <div className="text-xs font-semibold text-slate-900">
                    Sprachausgabe (Echtzeit-Audio über OpenAI Realtime)
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Alternativ können Sie jederzeit rein über den Textchat trainieren.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={voiceOutputEnabled}
                  onChange={(e) => setVoiceOutputEnabled(e.target.checked)}
                  className="h-4 w-4 accent-teal-600"
                />
              </label>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                <div>
                  <div className="text-xs font-semibold text-slate-900">Lautsprecher testen</div>
                  <div className="text-[11px] text-slate-500">
                    {audioTestStatus ?? 'Spielt einen kurzen Ton zur Prüfung der Browser-Audioausgabe.'}
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    const ok = await playAudioTestTone();
                    setAudioTestStatus(
                      ok
                        ? 'Testton wurde abgespielt – Audioausgabe ist aktiv.'
                        : 'Browser blockiert Audio noch – bitte Lautstärke/Systemton prüfen.'
                    );
                  }}
                >
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Testton abspielen</span>
                </Button>
              </div>
            </section>
          )}
        </div>

        <div className="flex justify-end border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <Button onClick={handleClose}>Fertig &amp; Schließen</Button>
        </div>
      </div>
    </div>
  );
};
