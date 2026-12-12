export function base64ToUint8Array(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 8192;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    let seg = '';
    for (let j = 0; j < sub.length; j++) {
      seg += String.fromCharCode(sub[j]!);
    }
    binary += seg;
  }
  return btoa(binary);
}

export function downsampleFloat32ToInt16Pcm(
  float32Samples: Float32Array,
  inputSampleRate: number,
  targetRate = 16000
): Uint8Array {
  if (!float32Samples || float32Samples.length === 0) return new Uint8Array(0);
  let monoFloat = float32Samples;

  if (inputSampleRate && inputSampleRate !== targetRate) {
    const ratio = inputSampleRate / targetRate;
    const newLength = Math.max(1, Math.floor(float32Samples.length / ratio));
    monoFloat = new Float32Array(newLength);
    if (ratio > 1) {
      // Box-Mittelung über das Zeitfenster verhindert Aliasing bei 48/44.1 kHz -> 24 kHz
      for (let i = 0; i < newLength; i++) {
        const start = Math.floor(i * ratio);
        const end = Math.min(float32Samples.length, Math.max(start + 1, Math.floor((i + 1) * ratio)));
        let sum = 0;
        for (let j = start; j < end; j++) {
          sum += float32Samples[j] ?? 0;
        }
        monoFloat[i] = sum / (end - start);
      }
    } else {
      for (let i = 0; i < newLength; i++) {
        const srcIdx = i * ratio;
        const idx0 = Math.floor(srcIdx);
        const idx1 = Math.min(float32Samples.length - 1, idx0 + 1);
        const frac = srcIdx - idx0;
        monoFloat[i] =
          (float32Samples[idx0] ?? 0) * (1 - frac) +
          (float32Samples[idx1] ?? 0) * frac;
      }
    }
  }

  const pcmBytes = new Uint8Array(monoFloat.length * 2);
  const view = new DataView(pcmBytes.buffer);
  for (let i = 0; i < monoFloat.length; i++) {
    const clamped = Math.max(-1, Math.min(1, monoFloat[i] ?? 0));
    const val = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
    view.setInt16(i * 2, val, true);
  }
  return pcmBytes;
}

/**
 * Progressive Web Audio PCM-Player (24 kHz) mit Echo-Gate, Lautstärkeregelung
 * und Echtzeit-RMS-Pegelmessung für den vereinfachten audio-reaktiven Avatar.
 */
export class ProgressiveAudioEngine {
  private audioCtx: AudioContext | null = null;
  private hpFilter: BiquadFilterNode | null = null;
  private lpFilter: BiquadFilterNode | null = null;
  private gainNode: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private activeSources: AudioBufferSourceNode[] = [];
  private nextPlayTime = 0;
  private oddCarryByte: number | null = null;
  private isPlaying = false;
  private volume = 0.9;
  private muted = false;
  private muteMicUntilMs = 0;
  private levelRafId: number | null = null;
  private analyserData: Uint8Array<ArrayBuffer> | null = null;

  // Mikrofon-Capture für Live-Modus
  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private micProcessor: ScriptProcessorNode | null = null;
  private micSilentGain: GainNode | null = null;
  private bargeInLoudFrames = 0;

  // Browser SpeechSynthesis / SpeechRecognition für Lokalen Trainingsmodus
  private speechSynthTimer: number | null = null;

  constructor(
    private readonly onAudioLevel: (level: number) => void,
    private readonly onSpeakingChange: (speaking: boolean) => void
  ) {}

  getContextState(): AudioContextState | 'uninitialized' {
    return this.audioCtx ? this.audioCtx.state : 'uninitialized';
  }

  /**
   * Muss synchron innerhalb eines User-Klicks (vor jedem `await`) aufgerufen werden,
   * damit Safari und strikte Browser den AudioContext sofort freigeben.
   */
  unlockFromUserGesture(): boolean {
    if (typeof window === 'undefined') return false;
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return false;

    if (!this.audioCtx || this.audioCtx.state === 'closed') {
      this.audioCtx = new Ctor();
      this.setupOutputChain(this.audioCtx);
    }

    if (this.audioCtx.state !== 'running') {
      void this.audioCtx.resume().catch(() => {});
    }

    // Stiller 1-Sample-Impuls entsperrt Safari-Audio zuverlässig im Click-Handler
    try {
      const silentBuf = this.audioCtx.createBuffer(1, 1, this.audioCtx.sampleRate || 24000);
      const silentSrc = this.audioCtx.createBufferSource();
      silentSrc.buffer = silentBuf;
      silentSrc.connect(this.audioCtx.destination);
      silentSrc.start(0);
    } catch {
      // ignore if browser disallows before gesture
    }

    return this.audioCtx.state === 'running';
  }

  async ensureContext(): Promise<AudioContext> {
    if (!this.audioCtx || this.audioCtx.state === 'closed') {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.audioCtx = new Ctor();
      this.setupOutputChain(this.audioCtx);
    }
    if (this.audioCtx.state !== 'running') {
      await this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  /**
   * Spielt einen kurzen, sanften Bestätigungston (24 kHz-Kette) zur Lautsprecherprüfung ab.
   */
  async playTestTone(): Promise<boolean> {
    this.unlockFromUserGesture();
    const ctx = await this.ensureContext();
    if (ctx.state !== 'running' || !this.hpFilter) {
      return false;
    }
    const now = ctx.currentTime + 0.02;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, now);
    osc.frequency.setValueAtTime(659.25, now + 0.11);
    env.gain.setValueAtTime(0.001, now);
    env.gain.exponentialRampToValueAtTime(0.14, now + 0.03);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(env);
    env.connect(this.hpFilter);
    osc.start(now);
    osc.stop(now + 0.3);
    return true;
  }

  private setupOutputChain(ctx: AudioContext): void {
    this.hpFilter = ctx.createBiquadFilter();
    this.hpFilter.type = 'highpass';
    this.hpFilter.frequency.value = 60;

    this.lpFilter = ctx.createBiquadFilter();
    this.lpFilter.type = 'lowpass';
    this.lpFilter.frequency.value = 11400;

    this.gainNode = ctx.createGain();
    this.gainNode.gain.value = this.muted ? 0 : this.volume;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyserData = new Uint8Array(new ArrayBuffer(this.analyser.fftSize));

    this.hpFilter.connect(this.lpFilter);
    this.lpFilter.connect(this.gainNode);
    this.gainNode.connect(this.analyser);
    this.analyser.connect(ctx.destination);
  }

  setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.gainNode && this.audioCtx) {
      this.gainNode.gain.setTargetAtTime(
        this.muted ? 0 : this.volume,
        this.audioCtx.currentTime,
        0.02
      );
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.gainNode && this.audioCtx) {
      this.gainNode.gain.setTargetAtTime(
        muted ? 0 : this.volume,
        this.audioCtx.currentTime,
        0.02
      );
    }
    if (muted && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  getIsSpeaking(): boolean {
    return this.isPlaying;
  }

  private startLevelMeterLoop(): void {
    if (this.levelRafId !== null) return;
    const tick = () => {
      if (!this.isPlaying || !this.analyser || !this.analyserData) {
        this.onAudioLevel(0);
        this.levelRafId = null;
        return;
      }
      this.analyser.getByteTimeDomainData(this.analyserData);
      let sq = 0;
      for (let i = 0; i < this.analyserData.length; i++) {
        const centered = ((this.analyserData[i] ?? 128) - 128) / 128;
        sq += centered * centered;
      }
      const rms = Math.sqrt(sq / this.analyserData.length);
      this.onAudioLevel(Math.min(1, rms * 3.2));
      this.levelRafId = requestAnimationFrame(tick);
    };
    this.levelRafId = requestAnimationFrame(tick);
  }

  async pushPcmChunk(
    base64: string,
    mimeType = 'audio/pcm;rate=24000'
  ): Promise<'played' | 'suspended' | 'empty'> {
    // Synchroner Schnellpfad bei bereits laufendem AudioContext verhindert Chunk-Rennen
    const ctx =
      this.audioCtx && this.audioCtx.state === 'running'
        ? this.audioCtx
        : await this.ensureContext();
    if (!this.hpFilter) return 'empty';
    if (ctx.state !== 'running') {
      return 'suspended';
    }

    let raw = base64ToUint8Array(base64);
    if (raw.length === 0) return 'empty';

    const rateMatch = mimeType.match(/rate=(\d+)/i);
    const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;

    if (this.oddCarryByte !== null) {
      const merged = new Uint8Array(1 + raw.length);
      merged[0] = this.oddCarryByte;
      merged.set(raw, 1);
      raw = merged;
      this.oddCarryByte = null;
    }
    if (raw.length % 2 === 1) {
      this.oddCarryByte = raw[raw.length - 1] ?? null;
      raw = raw.subarray(0, raw.length - 1);
    }
    if (raw.length === 0) return 'empty';

    if (this.nextPlayTime - ctx.currentTime > 45) return 'empty';
    const totalFrames = raw.length / 2;
    const samples = new Float32Array(totalFrames);
    const view = new DataView(raw.buffer, raw.byteOffset, raw.length);
    for (let i = 0; i < totalFrames; i++) {
      samples[i] = Math.max(-1, Math.min(1, view.getInt16(i * 2, true) / 32768));
    }

    const buffer = ctx.createBuffer(1, samples.length, sampleRate);
    buffer.getChannelData(0).set(samples);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(this.hpFilter);

    const now = ctx.currentTime;
    if (!this.isPlaying || this.nextPlayTime < now + 0.015) {
      this.nextPlayTime = now + 0.045;
    }
    const startAt = this.nextPlayTime;
    this.nextPlayTime = startAt + buffer.duration;

    this.activeSources.push(src);
    if (!this.isPlaying) {
      this.isPlaying = true;
      this.onSpeakingChange(true);
      this.startLevelMeterLoop();
    }

    src.onended = () => {
      this.activeSources = this.activeSources.filter((s) => s !== src);
      if (this.activeSources.length === 0 && ctx.currentTime >= this.nextPlayTime - 0.05) {
        this.isPlaying = false;
        this.muteMicUntilMs = Date.now() + 80;
        this.onSpeakingChange(false);
        this.onAudioLevel(0);
      }
    };

    src.start(startAt);
    return 'played';
  }

  stopOutput(): void {
    this.oddCarryByte = null;
    this.nextPlayTime = 0;
    for (const src of this.activeSources) {
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch {
        // ignore
      }
    }
    this.activeSources = [];
    this.isPlaying = false;
    this.muteMicUntilMs = Date.now() + 80;

    if (this.levelRafId !== null) {
      cancelAnimationFrame(this.levelRafId);
      this.levelRafId = null;
    }

    if (this.speechSynthTimer !== null) {
      window.clearInterval(this.speechSynthTimer);
      this.speechSynthTimer = null;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    this.onSpeakingChange(false);
    this.onAudioLevel(0);
  }

  /**
   * Browser-Sprachausgabe im Lokalen Trainingsmodus (vereinfachte Browser-Stimme).
   */
  speakLocalBrowserVoice(text: string): void {
    this.stopOutput();
    if (this.muted || !('speechSynthesis' in window)) return;

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'de-DE';
    utterance.volume = this.volume;
    utterance.rate = 0.96;

    const voices = window.speechSynthesis.getVoices() || [];
    const deVoice = voices.find((v) => v.lang.toLowerCase().startsWith('de'));
    if (deVoice) utterance.voice = deVoice;

    utterance.onstart = () => {
      this.isPlaying = true;
      this.onSpeakingChange(true);
      let phase = 0;
      this.speechSynthTimer = window.setInterval(() => {
        phase += 0.45;
        const level = 0.25 + 0.55 * Math.abs(Math.sin(phase) * Math.cos(phase * 0.7));
        this.onAudioLevel(level);
      }, 65);
    };

    const finish = () => {
      if (this.speechSynthTimer !== null) {
        window.clearInterval(this.speechSynthTimer);
        this.speechSynthTimer = null;
      }
      this.isPlaying = false;
      this.onSpeakingChange(false);
      this.onAudioLevel(0);
    };

    utterance.onend = finish;
    utterance.onerror = finish;
    window.speechSynthesis.speak(utterance);
  }

  private micGeneration = 0;

  async startMicCapture(
    onPcmBase64: (b64: string) => void,
    onMicLevel: (level: number) => void
  ): Promise<void> {
    this.stopMicCapture();
    const generation = this.micGeneration;
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      throw new Error('Dieser Browser unterstützt keine Mikrofon-Aufnahme (getUserMedia).');
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
    });

    try {
      if (generation !== this.micGeneration) throw new DOMException('Mikrofonstart abgebrochen.', 'AbortError');
      const ctx = await this.ensureContext();
      if (generation !== this.micGeneration) throw new DOMException('Mikrofonstart abgebrochen.', 'AbortError');
      this.attachMicrophone(ctx, stream, onPcmBase64, onMicLevel);
    } catch (error) {
      stream.getTracks().forEach((track) => track.stop());
      throw error;
    }
  }

  private attachMicrophone(
    ctx: AudioContext,
    stream: MediaStream,
    onPcmBase64: (b64: string) => void,
    onMicLevel: (level: number) => void
  ): void {
    const src = ctx.createMediaStreamSource(stream);
    const processor = ctx.createScriptProcessor(2048, 1, 1);
    const silentGain = ctx.createGain();
    silentGain.gain.value = 0;

    processor.onaudioprocess = (ev) => {
      const input = ev.inputBuffer.getChannelData(0);
      if (!input || input.length === 0) return;

      let sq = 0;
      for (let i = 0; i < input.length; i++) {
        const s = input[i] ?? 0;
        sq += s * s;
      }
      const rms = Math.sqrt(sq / input.length);
      onMicLevel(Math.min(1, rms * 4));

      // Sanftes Echo-Gate: Browser-EchoCancellation ist aktiv; während Patient spricht nur bei Barge-in senden
      const inEchoWindow = this.isPlaying || Date.now() < this.muteMicUntilMs;
      if (inEchoWindow) {
        if (rms >= 0.035) {
          this.bargeInLoudFrames++;
        } else {
          this.bargeInLoudFrames = 0;
        }
        if (this.bargeInLoudFrames < 2) return;
      } else {
        this.bargeInLoudFrames = 0;
      }

      const pcm = downsampleFloat32ToInt16Pcm(input, ctx.sampleRate || 48000, 24000);
      if (pcm.length > 0) {
        onPcmBase64(uint8ToBase64(pcm));
      }
    };

    src.connect(processor);
    processor.connect(silentGain);
    silentGain.connect(ctx.destination);

    this.micStream = stream;
    this.micSource = src;
    this.micProcessor = processor;
    this.micSilentGain = silentGain;
  }

  stopMicCapture(): void {
    this.micGeneration++;
    this.bargeInLoudFrames = 0;
    if (this.micProcessor) {
      try {
        this.micProcessor.onaudioprocess = null;
        this.micProcessor.disconnect();
      } catch {
        // ignore
      }
      this.micProcessor = null;
    }
    if (this.micSilentGain) {
      try {
        this.micSilentGain.disconnect();
      } catch {
        // ignore
      }
      this.micSilentGain = null;
    }
    if (this.micSource) {
      try {
        this.micSource.disconnect();
      } catch {
        // ignore
      }
      this.micSource = null;
    }
    if (this.micStream) {
      try {
        this.micStream.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {
            // ignore
          }
        });
      } catch {
        // ignore
      }
      this.micStream = null;
    }
  }

  dispose(): void {
    this.stopMicCapture();
    this.stopOutput();
    if (this.audioCtx && this.audioCtx.state !== 'closed') {
      this.audioCtx.close().catch(() => {});
    }
    this.audioCtx = null;
  }
}
