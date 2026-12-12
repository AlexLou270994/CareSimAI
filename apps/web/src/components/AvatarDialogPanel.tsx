import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Captions,
  ChevronDown,
  KeyRound,
  MessageSquareText,
  Mic,
  MicOff,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AvatarStage } from '../avatar/AvatarStage';
import { isStandalone, mp4StreamPlayer, useGameStore } from '../store/useGameStore';
import { Badge, Button, Card } from './ui/primitives';

export const AvatarDialogPanel: React.FC = () => {
  const {
    activeScenario,
    gameState,
    traineeName,
    setSettingsOpen,
    subtitlesEnabled,
    setSubtitlesEnabled,
    volume,
    setVolume,
    isMuted,
    toggleMute,
    liveStatus,
    liveStatusText,
    liveError,
    activeModelName,
    activeAvatarMode,
    hasReceivedVideoFrame,
    isMicActive,
    micLevel,
    audioLevel,
    speechState,
    audioOutputBlocked,
    partialTraineeTranscript,
    partialPatientTranscript,
    isSendingChat,
    connectLiveVoice,
    disconnectLiveVoice,
    toggleMicrophone,
    unlockAudioOutput,
    sendTextTurn,
  } = useGameStore();

  const [inputText, setInputText] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [gameState?.transcript.length, partialPatientTranscript, partialTraineeTranscript]);

  if (!activeScenario || !gameState) return null;

  const isReady = gameState.status === 'READY';
  const isPaused = gameState.status === 'PAUSED';
  const isEnded = gameState.status === 'COMPLETED' || gameState.status === 'FAILED';
  const activeTraineeName = (gameState.traineeName || traineeName).trim();

  const latestPatientMessage =
    partialPatientTranscript ||
    [...gameState.transcript].reverse().find((t) => t.speaker === 'patient')?.text ||
    activeScenario.initialGreeting;

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || isReady || isPaused || isEnded || isSendingChat) return;
    void sendTextTurn(inputText, 'text');
    setInputText('');
  };

  const activeLevel = speechState === 'speaking' ? audioLevel : isMicActive ? micLevel : 0;

  return (
    <section
      className="cs-dialog-section flex flex-col gap-3"
      aria-label="Patientenavatar und Sprachdialog"
    >
      {/* Warme, einladende Gesprächs-Bühne */}
      <Card className="cs-avatar-card overflow-hidden border-stone-200/90 bg-gradient-to-b from-[#f6f1e8] via-[#fffdf9] to-[#eef5f2] p-3.5 sm:p-4 text-stone-900 shadow-sm">
        <div className="cs-avatar-status flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-stone-200/80">
          <Badge
            tone={
              liveStatus === 'connected'
                ? 'emerald'
                : liveStatus === 'error'
                ? 'rose'
                : 'teal'
            }
          >
            <Radio className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {liveStatus === 'connected'
                ? `Verbunden (${activeModelName ?? 'Live'})`
                : liveStatus === 'connecting'
                ? 'Verbindet…'
                : liveStatus === 'error'
                ? 'Verbindungsfehler'
                : 'Live-Audio bereit'}
            </span>
          </Badge>

          <span className="text-xs text-stone-600" aria-live="polite">
            {liveStatusText}
          </span>
        </div>

        <div className="cs-avatar-stage my-2.5 flex flex-col items-center">
          <div className="cs-avatar-title mb-2 text-center">
            <h2 className="text-base font-bold text-stone-900">
              {activeScenario.patientProfile.displayName} ({activeScenario.patientProfile.age} J.)
            </h2>
            <p className="text-[11px] text-stone-600">
              {activeScenario.handoverMeta?.setting ?? activeScenario.title}
            </p>
          </div>

          <AvatarStage
            mode={activeAvatarMode}
            patientProfile={activeScenario.patientProfile}
            patientState={gameState.patientState}
            speechState={speechState}
            audioLevel={audioLevel}
            subtitleText={latestPatientMessage}
            isMuted={isMuted}
            mp4Player={mp4StreamPlayer}
            hasReceivedVideoFrame={hasReceivedVideoFrame}
          />

          <div className="cs-audio-meter mt-2.5 flex items-center gap-2" aria-label="Audioaktivität">
            <span className="text-[11px] font-medium text-stone-600">Audio-Pegel:</span>
            <div className="flex h-4 items-end gap-1">
              {[0.15, 0.3, 0.45, 0.65, 0.85].map((thresh, idx) => (
                <span
                  key={idx}
                  className={`w-1.5 rounded-full transition-all duration-75 ${
                    activeLevel >= thresh
                      ? speechState === 'speaking'
                        ? 'bg-teal-600 h-4'
                        : 'bg-emerald-500 h-4'
                      : 'bg-stone-300 h-1.5'
                  }`}
                />
              ))}
            </div>
          </div>

          {subtitlesEnabled && !isReady && (
            <div
              aria-live="polite"
              className="cs-subtitle-box mt-3 w-full max-w-xl rounded-xl border border-stone-200 bg-white/90 px-4 py-2 text-center text-xs sm:text-sm leading-relaxed text-stone-800 shadow-2xs"
            >
              <span className="mr-1.5 text-[11px] font-bold uppercase tracking-wider text-teal-800">
                {activeScenario.patientProfile.displayName}:
              </span>
              <span>„{latestPatientMessage}“</span>
            </div>
          )}
        </div>

        {/* Reine Audio- & Sprachsteuerung */}
        <div className="cs-audio-controls mt-3 flex flex-wrap items-center justify-between gap-2.5 border-t border-stone-200/80 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            {liveStatus !== 'connected' ? (
              <Button
                size="sm"
                disabled={isReady || isPaused || isEnded || liveStatus === 'connecting'}
                onClick={() => connectLiveVoice()}
              >
                <Radio className="h-4 w-4" aria-hidden="true" />
                <span>
                  {liveStatus === 'connecting' ? 'Verbindet…' : 'Live-Sprache verbinden'}
                </span>
              </Button>
            ) : (
              <Button
                size="sm"
                variant={isMicActive ? 'danger' : 'primary'}
                disabled={isReady || isPaused || isEnded}
                onClick={() => toggleMicrophone()}
                aria-pressed={isMicActive}
                className={
                  isMicActive
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                    : ''
                }
              >
                {isMicActive ? (
                  <>
                    <Mic className="h-4 w-4 animate-pulse" aria-hidden="true" />
                    <span>Mikrofon aktiv (Stoppen)</span>
                  </>
                ) : (
                  <>
                    <MicOff className="h-4 w-4" aria-hidden="true" />
                    <span>Mikrofon aktivieren</span>
                  </>
                )}
              </Button>
            )}

            {liveStatus === 'connected' && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => disconnectLiveVoice()}
              >
                Trennen
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSubtitlesEnabled(!subtitlesEnabled)}
              aria-pressed={subtitlesEnabled}
              title="Untertitel ein-/ausblenden"
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium cursor-pointer ${
                subtitlesEnabled
                  ? 'border-teal-300 bg-teal-50 text-teal-900'
                  : 'border-stone-200 bg-white text-stone-600'
              }`}
            >
              <Captions className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Untertitel</span>
            </button>

            <button
              type="button"
              onClick={toggleMute}
              aria-pressed={isMuted}
              aria-label={isMuted ? 'Ton einschalten' : 'Stummschalten'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-700 hover:bg-stone-100 cursor-pointer"
            >
              {isMuted ? (
                <VolumeX className="h-4 w-4 text-rose-600" aria-hidden="true" />
              ) : (
                <Volume2 className="h-4 w-4 text-teal-700" aria-hidden="true" />
              )}
            </button>

            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={isMuted ? 0 : volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              aria-label="Lautstärke"
              className="w-16 accent-teal-700 cursor-pointer"
            />
          </div>
        </div>
      </Card>

      {audioOutputBlocked && (
        <div
          role="status"
          className="cs-dialog-alert flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-950"
        >
          <span className="font-medium">
            Der Browser hat die Audioausgabe noch stummgeschaltet/pausiert.
          </span>
          <Button
            size="sm"
            onClick={() => void unlockAudioOutput()}
            data-testid="unlock-audio-btn"
            className="bg-amber-600 text-white hover:bg-amber-700"
          >
            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Ton jetzt aktivieren</span>
          </Button>
        </div>
      )}

      {liveError && (
        <div
          role="alert"
          className="cs-dialog-alert flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-900"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
            <div>
              <span className="font-bold">Hinweis zur Sprachverbindung: </span>
              <span>{liveError.message}</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {liveError.retryable && (
              <Button size="sm" variant="outline" onClick={() => connectLiveVoice()}>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Erneut verbinden</span>
              </Button>
            )}
            {isStandalone && liveError.code === 'MISSING_CREDENTIALS' && (
              <Button size="sm" variant="outline" onClick={() => setSettingsOpen(true)}>
                <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                <span>API-Key prüfen</span>
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Kompakte Gesprächsführung & Eingabe */}
      <Card className="cs-chat-card flex flex-col p-3.5 sm:p-4">
        <div className="cs-chat-header flex flex-wrap items-center justify-between gap-2 border-b border-stone-200/70 pb-2">
          <div>
            <h3 className="text-sm font-bold text-stone-900">
              Gespräch mit {activeScenario.patientProfile.displayName}
            </h3>
            <p className="text-[11px] text-stone-500">
              Sprechen Sie über das Mikrofon oder schreiben Sie direkt hier
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] text-stone-500">
            <ShieldCheck className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
            Audio nicht gespeichert
          </span>
        </div>

        <div
          className="cs-transcript-list my-2.5 max-h-48 min-h-[115px] space-y-2.5 overflow-y-auto pr-1"
          aria-live="polite"
          data-testid="transcript-list"
        >
          {gameState.transcript.map((entry) => (
            <div
              key={entry.id}
              className={`flex flex-col ${
                entry.speaker === 'trainee' ? 'items-end' : 'items-start'
              }`}
            >
              <div
                className={`max-w-[88%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed shadow-2xs ${
                  entry.speaker === 'trainee'
                    ? 'bg-teal-700 text-white rounded-tr-xs'
                    : 'bg-[#f6f2ea] text-stone-800 border border-stone-200/80 rounded-tl-xs'
                }`}
              >
                {entry.text}
              </div>
              <span className="mt-0.5 px-1 text-[10px] text-stone-400">
                {entry.speaker === 'trainee'
                  ? activeTraineeName
                    ? `Sie (${activeTraineeName})`
                    : 'Sie (Pflegekraft)'
                  : activeScenario.patientProfile.displayName}
              </span>
            </div>
          ))}

          {partialTraineeTranscript && (
            <div className="flex flex-col items-end opacity-80">
              <div className="max-w-[88%] rounded-2xl rounded-tr-xs bg-teal-600/80 px-3.5 py-2 text-xs text-white italic">
                {partialTraineeTranscript}…
              </div>
            </div>
          )}

          {partialPatientTranscript && (
            <div className="flex flex-col items-start opacity-90">
              <div className="max-w-[88%] rounded-2xl rounded-tl-xs border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs text-slate-900">
                {partialPatientTranscript}
              </div>
            </div>
          )}
          <div ref={transcriptEndRef} />
        </div>

        {/* Optionale Textvorschläge (ein-/ausklappbar) */}
        <div className="cs-suggestions border-t border-slate-100 pt-2.5">
          <button
            type="button"
            aria-expanded={showSuggestions}
            onClick={() => setShowSuggestions((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-teal-800 hover:text-teal-950 cursor-pointer"
          >
            <MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              Textvorschläge ({activeScenario.scriptedTurns.length})
            </span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${
                showSuggestions ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          {showSuggestions && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {activeScenario.scriptedTurns.map((turn) => (
                <button
                  key={turn.id}
                  type="button"
                  disabled={isReady || isPaused || isEnded || isSendingChat}
                  onClick={() => sendTextTurn(turn.traineeText, 'text')}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left text-[11px] font-medium text-slate-700 hover:border-teal-400 hover:bg-teal-50 disabled:opacity-50 cursor-pointer"
                >
                  {turn.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <form onSubmit={handleSendText} className="cs-chat-form mt-2.5 flex items-center gap-2">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            disabled={isReady || isPaused || isEnded || isSendingChat}
            placeholder={
              isReady
                ? 'Bitte zuerst die Patientenübergabe übernehmen…'
                : isPaused
                ? 'Simulation pausiert…'
                : 'Nachricht an den Patienten eingeben…'
            }
            aria-label="Nachricht an den Patienten eingeben"
            className="min-h-[42px] flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:bg-slate-100"
          />
          <Button
            type="submit"
            disabled={isReady || !inputText.trim() || isPaused || isEnded || isSendingChat}
            aria-label="Nachricht senden"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Senden</span>
          </Button>
        </form>
      </Card>
    </section>
  );
};
