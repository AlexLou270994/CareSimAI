import { base64ToUint8Array } from './audioEngine';

/**
 * Progressiver MSE-Videoplayer für synchronisierte 24-FPS-MP4-Avatar-Streams
 * von Gemini 3.8 Live (falls nativer Videoavatar-Modus aktiv ist).
 */
export class Mp4StreamPlayer {
  private mediaSource: MediaSource | null = null;
  private sourceBuffer: SourceBuffer | null = null;
  private queue: Uint8Array[] = [];
  private objectUrl: string | null = null;
  private videoEl: HTMLVideoElement | null = null;
  private initialized = false;

  static isSupported(mimeType = 'video/mp4; codecs="avc1.42E01E, mp4a.40.2"'): boolean {
    if (typeof MediaSource === 'undefined') return false;
    return (
      MediaSource.isTypeSupported(mimeType) ||
      MediaSource.isTypeSupported('video/mp4')
    );
  }

  attach(videoEl: HTMLVideoElement, mimeType = 'video/mp4'): boolean {
    if (!Mp4StreamPlayer.isSupported(mimeType)) return false;
    this.detach();
    this.videoEl = videoEl;
    const ms = new MediaSource();
    this.mediaSource = ms;
    this.objectUrl = URL.createObjectURL(ms);
    videoEl.src = this.objectUrl;

    ms.addEventListener('sourceopen', () => {
      if (this.mediaSource !== ms) return;
      const codecsToTry = [
        mimeType,
        'video/mp4; codecs="avc1.42E01E, mp4a.40.2"',
        'video/mp4; codecs="avc1.42E01E"',
        'video/mp4',
      ];
      for (const candidate of codecsToTry) {
        if (MediaSource.isTypeSupported(candidate)) {
          try {
            this.sourceBuffer = ms.addSourceBuffer(candidate);
            this.sourceBuffer.mode = 'sequence';
            this.sourceBuffer.addEventListener('updateend', () => this.flushQueue());
            this.initialized = true;
            this.flushQueue();
            break;
          } catch {
            // Try next codec
          }
        }
      }
    });

    videoEl.play().catch(() => {});
    return true;
  }

  pushBase64Chunk(base64Data: string): void {
    const bytes = base64ToUint8Array(base64Data);
    if (bytes.length === 0) return;
    this.queue.push(bytes);
    this.flushQueue();
  }

  private flushQueue(): void {
    if (!this.initialized || !this.sourceBuffer || this.sourceBuffer.updating) return;
    const next = this.queue.shift();
    if (!next) return;
    try {
      const copy = new Uint8Array(next.byteLength);
      copy.set(next);
      this.sourceBuffer.appendBuffer(copy);
    } catch {
      this.queue = [];
    }
  }

  resetStream(): void {
    this.queue = [];
    if (this.videoEl) {
      const el = this.videoEl;
      this.attach(el);
    }
  }

  detach(): void {
    this.queue = [];
    this.initialized = false;
    this.sourceBuffer = null;
    if (this.mediaSource && this.mediaSource.readyState === 'open') {
      try {
        this.mediaSource.endOfStream();
      } catch {
        // ignore
      }
    }
    this.mediaSource = null;
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
    if (this.videoEl) {
      this.videoEl.removeAttribute('src');
      this.videoEl.load();
      this.videoEl = null;
    }
  }
}
