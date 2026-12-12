import { afterEach, describe, expect, it, vi } from 'vitest';
import { RealtimeTurns } from '../realtimeTurns.js';

afterEach(() => vi.useRealTimers());

describe('Realtime response ordering', () => {
  it('waits for response.done after the tool result', () => {
    const send = vi.fn();
    const turns = new RealtimeTurns(send, vi.fn());
    try {
      turns.request();
      turns.created('response-a');
      expect(turns.startTool('response-a', 'call-a')).toBe(true);
      turns.toolSent('response-a', 'call-a');
      expect(send).toHaveBeenCalledTimes(1);
      expect(turns.done('old-response', true, ['call-a'])).toBe(false);
      turns.done('response-a', true, ['call-a']);
      turns.done('response-a', true, ['call-a']);
      expect(send).toHaveBeenCalledTimes(2);
    } finally { turns.close(); }
  });

  it('waits for all tools when response.done arrives first', () => {
    const send = vi.fn();
    const turns = new RealtimeTurns(send, vi.fn());
    try {
      turns.request();
      turns.created('response-a');
      expect(turns.startTool('response-a', 'call-a')).toBe(true);
      turns.done('response-a', true, ['call-a', 'call-b']);
      turns.toolSent('response-a', 'call-a');
      expect(send).toHaveBeenCalledTimes(1);
      expect(turns.startTool('response-a', 'call-a')).toBe(false);
      expect(turns.startTool('response-a', 'call-b')).toBe(true);
      turns.toolSent('response-a', 'call-b');
      expect(send).toHaveBeenCalledTimes(2);
    } finally { turns.close(); }
  });

  it.each(['cancelled', 'failed', 'incomplete'])('does not continue a %s response', () => {
    const send = vi.fn();
    const turns = new RealtimeTurns(send, vi.fn());
    try {
      turns.request();
      turns.created('response-a');
      turns.startTool('response-a', 'call-a');
      turns.done('response-a', false, ['call-a']);
      turns.toolSent('response-a', 'call-a');
      expect(send).toHaveBeenCalledTimes(1);
      expect(turns.busy).toBe(false);
    } finally { turns.close(); }
  });

  it('bounds time waiting for response.done and drops work from closed sockets', async () => {
    vi.useFakeTimers();
    const send = vi.fn();
    const onTimeout = vi.fn();
    const turns = new RealtimeTurns(send, onTimeout, 100);
    try {
      turns.request();
      turns.created('response-a');
      await vi.advanceTimersByTimeAsync(100);
      expect(onTimeout).toHaveBeenCalledTimes(1);
      turns.close();
      expect(turns.done('response-a', true, ['call-a'])).toBe(false);
      expect(turns.startTool('response-a', 'call-a')).toBe(false);
      expect(send).toHaveBeenCalledTimes(1);
    } finally { turns.close(); }
  });
});
