interface Turn {
  id: string;
  tools: Map<string, 'expected' | 'running' | 'sent'>;
  terminal?: 'completed' | 'stopped';
}

export function realtimeResponseId(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 && value.length <= 512 ? value : undefined;
}

/** One writer to the default Realtime conversation. */
export class RealtimeTurns {
  private awaiting = false;
  private queued = false;
  private turn?: Turn;
  private lastFinishedId?: string;
  private deadline?: ReturnType<typeof setTimeout>;
  private closed = false;

  constructor(
    private readonly send: () => void,
    private readonly timeout: () => void,
    private readonly timeoutMs = 25_000,
  ) {}

  get busy(): boolean {
    return this.awaiting || Boolean(this.turn);
  }

  request(): void {
    if (this.closed) return;
    if (this.busy) {
      this.queued = true;
      return;
    }
    this.awaiting = true;
    this.armDeadline();
    this.send();
  }

  created(id: string): boolean {
    if (this.closed || this.turn || id === this.lastFinishedId) return false;
    this.awaiting = false;
    this.turn = { id, tools: new Map() };
    this.armDeadline();
    return true;
  }

  owns(id: string): boolean {
    return this.turn?.id === id && !this.turn.terminal;
  }

  startTool(responseId: string, callId: string): boolean {
    const turn = this.turn;
    if (turn?.id !== responseId || turn.terminal === 'stopped') return false;
    const call = turn.tools.get(callId);
    if (call === 'running' || call === 'sent' || (!call && turn.terminal)) return false;
    turn.tools.set(callId, 'running');
    return true;
  }

  canSendTool(responseId: string): boolean {
    return this.turn?.id === responseId && this.turn.terminal !== 'stopped';
  }

  toolSent(responseId: string, callId: string): void {
    if (!this.canSendTool(responseId) || this.turn?.tools.get(callId) !== 'running') return;
    this.turn.tools.set(callId, 'sent');
    this.advance();
  }

  done(id: string, completed: boolean, calls: readonly string[]): boolean {
    if (this.turn?.id !== id || this.turn.terminal) return false;
    this.turn.terminal = completed ? 'completed' : 'stopped';
    for (const callId of calls) {
      if (!this.turn.tools.has(callId)) this.turn.tools.set(callId, 'expected');
    }
    this.advance();
    return true;
  }

  close(): void {
    this.closed = true;
    clearTimeout(this.deadline);
    this.turn = undefined;
    this.awaiting = false;
    this.queued = false;
  }

  private advance(): void {
    const turn = this.turn;
    if (!turn?.terminal) return;
    const successful = turn.terminal === 'completed';
    if (successful && [...turn.tools.values()].some((state) => state !== 'sent')) return;
    const followUp = this.queued || (successful && turn.tools.size > 0);
    this.lastFinishedId = turn.id;
    this.turn = undefined;
    this.queued = false;
    clearTimeout(this.deadline);
    if (followUp) this.request();
  }

  private armDeadline(): void {
    clearTimeout(this.deadline);
    this.deadline = setTimeout(this.timeout, this.timeoutMs);
  }
}
