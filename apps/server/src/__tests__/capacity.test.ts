import { describe, expect, it, vi } from 'vitest';
import { AiQueue } from '../capacity.js';

function pending<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(complete => { resolve = complete; });
  return { promise, resolve };
}

describe('AI capacity', () => {
  it('rejects excess work, drops aborted waiters and releases its slots', async () => {
    const queue = new AiQueue(1, 1, 1000);
    const signal = new AbortController().signal;
    const waiter = new AbortController();
    const active = pending<string>();
    const first = queue.run(signal, () => active.promise);
    const cancelledJob = vi.fn();
    const waiting = queue.run(waiter.signal, cancelledJob);
    await expect(queue.run(signal, vi.fn())).rejects.toMatchObject({ status: 503 });
    waiter.abort();
    await expect(waiting).rejects.toHaveProperty('name', 'AbortError');
    const next = queue.run(signal, async () => 'next');
    active.resolve('first');
    await expect(first).resolves.toBe('first');
    await expect(next).resolves.toBe('next');
    expect(cancelledJob).not.toHaveBeenCalled();
    await expect(queue.run(signal, async () => 'recovered')).resolves.toBe('recovered');
  });

  it('expires a queued job without affecting an active request', async () => {
    vi.useFakeTimers();
    try {
      const queue = new AiQueue(1, 1, 500);
      const signal = new AbortController().signal;
      const active = pending<void>();
      const first = queue.run(signal, () => active.promise);
      const expiredJob = vi.fn();
      const waiting = expect(queue.run(signal, expiredJob)).rejects.toMatchObject({ status: 503 });
      await vi.advanceTimersByTimeAsync(500);
      await waiting;
      expect(expiredJob).not.toHaveBeenCalled();
      active.resolve();
      await first;
      await expect(queue.run(signal, async () => 'recovered')).resolves.toBe('recovered');
    } finally {
      vi.useRealTimers();
    }
  });
});
