export class ServiceError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

export function overloaded(): ServiceError {
  return new ServiceError(503, 'SERVER_BUSY', 'CareSim AI ist ausgelastet. Bitte in Kürze erneut versuchen.');
}

/** Ein gleitendes Zeitfenster mit höchstens limit gespeicherten Zugriffen. */
export function rateLimit(limit: number, windowMs = 60_000): () => boolean {
  const times: number[] = [];
  return () => {
    const now = Date.now();
    while (times.length && times[0]! <= now - windowMs) times.shift();
    if (times.length >= limit) return false;
    times.push(now);
    return true;
  };
}

export class AiQueue {
  private active = 0;
  private readonly waiting = new Set<() => void>();

  constructor(
    private readonly concurrency: number,
    private readonly maxWaiting: number,
    private readonly maxWaitMs: number,
  ) {}

  async run<T>(signal: AbortSignal, job: () => Promise<T>): Promise<T> {
    signal.throwIfAborted();
    if (this.active < this.concurrency) {
      this.active++;
    } else {
      if (this.waiting.size >= this.maxWaiting) throw overloaded();
      await new Promise<void>((resolve, reject) => {
        const clean = () => {
          clearTimeout(timer);
          this.waiting.delete(admit);
          signal.removeEventListener('abort', abort);
        };
        const admit = () => { clean(); resolve(); };
        const abort = () => { clean(); reject(signal.reason); };
        const timer = setTimeout(() => { clean(); reject(overloaded()); }, this.maxWaitMs);
        this.waiting.add(admit);
        signal.addEventListener('abort', abort, { once: true });
      });
    }
    try {
      signal.throwIfAborted();
      return await job();
    } finally {
      const next = this.waiting.values().next().value;
      if (next) next();
      else this.active--;
    }
  }
}
