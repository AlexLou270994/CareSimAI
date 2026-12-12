import { once } from 'node:events';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import WebSocket, { WebSocketServer } from 'ws';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildApp, type BuildAppOptions } from '../app.js';
import { loadServerConfig } from '../config.js';
import { SessionStore } from '../storage/sessionStore.js';

type Message = Record<string, unknown> & { type: string };

const until = (check: () => boolean) => vi.waitFor(() => expect(check()).toBe(true), { timeout: 2500 });
const wire = (socket: WebSocket, message: Message) => socket.send(JSON.stringify(message));

class StrictPeer {
  readonly requests: Message[] = [];
  active?: string;
  responses = 0;
  conflicts = 0;

  constructor(readonly socket: WebSocket, readonly label: number, acknowledge: boolean) {
    socket.on('message', data => {
      const message = JSON.parse(data.toString()) as Message;
      this.requests.push(message);
      if (message.type === 'session.update' && acknowledge) {
        this.send({ type: 'session.updated' });
      } else if (message.type === 'response.create') {
        if (this.active) {
          this.conflicts++;
          this.send({ type: 'error', error: { code: 'conversation_already_has_active_response' } });
        } else {
          this.active = `response_${this.label}_${++this.responses}`;
          this.send({ type: 'response.created', response: { id: this.active } });
          const first = this.requests.find(item => item.type === 'conversation.item.create')?.item as
            { content?: Array<{ text?: string }> } | undefined;
          if (this.responses === 1 && first?.content?.[0]?.text?.startsWith('Die Simulation beginnt jetzt.')) {
            this.done();
          }
        }
      }
    });
    this.send({ type: 'session.created' });
  }

  send(message: Message) {
    wire(this.socket, message);
  }

  done(status = 'completed', output: unknown[] = []) {
    const id = this.active;
    this.active = undefined;
    this.send({ type: 'response.done', response: { id, status, output } });
    return id;
  }

  tool(responseId: string | undefined, callId: string, intentId: string) {
    this.send({
      type: 'response.function_call_arguments.done', response_id: responseId, call_id: callId,
      name: 'report_communication_intent', arguments: JSON.stringify({
        intentId, confidence: 0.99, evidenceQuote: 'Fiktiver Gesprächsbeitrag',
      }),
    });
  }

  toolOutputs() {
    return this.requests.filter(item =>
      item.type === 'conversation.item.create' && (item.item as { type: string }).type === 'function_call_output'
    ).length;
  }
}

const callItem = (call_id: string) => ({ type: 'function_call', call_id });

describe('Realtime relay with a strict local upstream', () => {
  let directory: string;
  let app: Awaited<ReturnType<typeof buildApp>>;
  let store: SessionStore;
  let upstream: WebSocketServer;
  let address: string;
  let peers: StrictPeer[];
  let clients: WebSocket[];
  let acknowledge: boolean;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    directory = await fs.mkdtemp(path.join(os.tmpdir(), 'caresim-realtime-'));
    peers = [];
    clients = [];
    acknowledge = true;
    upstream = new WebSocketServer({ port: 0, host: '127.0.0.1' });
    await once(upstream, 'listening');
    upstream.on('connection', socket => peers.push(new StrictPeer(socket, peers.length, acknowledge)));
    const port = (upstream.address() as { port: number }).port;
    const connect: BuildAppOptions['connectRealtime'] = (url, opts) => {
      expect(new URL(url).hostname).toBe('api.openai.com');
      return new WebSocket(`ws://127.0.0.1:${port}`, opts);
    };
    const config = loadServerConfig();
    const deployment = { ...config.deployment!, publicOrigin: undefined, liveConcurrency: 2, liveHandshakeMs: 200 };
    store = new SessionStore(path.join(directory, 'sessions.json'), deployment);
    fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify({
        overallScore: 90, ratingLabel: 'Sehr empathisch',
        summaryJustification: 'Fiktive Begründung aus dem Testgespräch.',
        criteria: [{
          id: 'empathy_validation', label: 'Empathie', score: 23, rating: 'stark', justification: 'Fiktive Begründung',
        }],
      }) } }],
    }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    app = await buildApp({ config: { ...config, deployment, geminiApiKey: 'synthetic-realtime-test' },
      store, connectRealtime: connect });
    address = await app.listen({ port: 0, host: '127.0.0.1' });
  });

  afterEach(async () => {
    for (const ws of clients) ws.terminate();
    await app.close();
    for (const ws of upstream.clients) ws.terminate();
    await new Promise<void>(resolve => upstream.close(() => resolve()));
    vi.unstubAllGlobals();
    await fs.rm(directory, { recursive: true, force: true });
  });

  async function session(scenarioId = 'scenario-1-mobilisation') {
    const res = await app.inject({ method: 'POST', url: '/api/sessions', payload: { scenarioId } });
    expect(res.statusCode).toBe(201);
    const id = res.json().state.sessionId as string;
    const owner = String(res.headers['set-cookie']).split(';')[0]!;
    const event = (type: string, actionId?: string) => app.inject({ method: 'POST', url: `/api/sessions/${id}/events`,
      headers: { cookie: owner }, payload: { type, actionId } });
    await event('SESSION_STARTED');
    return { id, event, owner, evaluate: () => app.inject({
      method: 'POST', url: `/api/sessions/${id}/debrief`, headers: { cookie: owner }, payload: {},
    }) };
  }

  async function channel(user: Awaited<ReturnType<typeof session>>, expected = 'ACTIVE') {
    const ws = new WebSocket(address.replace('http:', 'ws:') + '/ws/live/' + user.id,
      { origin: address, headers: { cookie: user.owner } });
    clients.push(ws);
    const messages: Message[] = [];
    const closed = once(ws, 'close');
    ws.on('message', data => messages.push(JSON.parse(data.toString()) as Message));
    await once(ws, 'open');
    wire(ws, { type: 'init' });
    await until(() => messages.some(message => (message.status ?? message.code) === expected));
    if (expected === 'ACTIVE') await until(() =>
      messages.some(message => message.type === 'turn_complete') ||
        !peers.at(-1)?.requests.some(message => message.type === 'response.create'));
    return { ws, messages, closed, peer: peers.at(-1)! };
  }

  it.each([
    ['scenario-1-mobilisation', 'intent_ask_hydration'],
    ['scenario-2-postop-pain', 'intent_explain_and_reassure'],
    ['scenario-3-copd-dyspnea', 'intent_empathy_calm_panic'],
    ['scenario-4-dementia-agitation', 'intent_validate_feelings'],
  ])('scores one tool from %s and continues only after the terminal event', async (scenarioId, intent) => {
    const user = await session(scenarioId);
    const { ws, peer, messages } = await channel(user);
    wire(ws, { type: 'text', text: 'Fiktiver Text im Sprachdialog.' });
    await until(() => Boolean(peer.active));
    const id = peer.active;
    peer.tool(id, 'mock_repeated_call', intent);
    peer.tool(id, 'mock_repeated_call', intent);
    await until(() => peer.toolOutputs() === 1);
    expect(peer.responses).toBe(2);
    peer.done('completed', [callItem('mock_repeated_call')]);
    await until(() => peer.responses === 3);
    const answerId = peer.active;
    peer.send({ type: 'response.output_audio_transcript.delta', response_id: answerId, delta: 'Fiktive Patientenreaktion.' });
    peer.done('completed', [{ type: 'message', content: [{ type: 'output_audio', transcript: 'Fiktive Patientenreaktion.' }] }]);
    await until(() => messages.some(message => message.type === 'transcript' && message.text === 'Fiktive Patientenreaktion.'));
    const done = await user.event('SCENARIO_COMPLETED');
    expect(done.json().state.eventHistory.filter((event: { intentId?: string }) => event.intentId === intent)).toHaveLength(1);
    expect(done.json().state.score).toBeGreaterThan(0);
    expect(peer.conflicts).toBe(0);
  });

  it('drains delayed transcription and persistence before debriefing, without mixing concurrent sessions', async () => {
    const owner = await session();
    const other = await session();
    const live = await channel(owner);
    const parallel = await channel(other);
    let release!: () => void;
    const disk = new Promise<void>(resolve => { release = resolve; });
    const realAppend = store.appendTranscript.bind(store);
    const slowWrite = vi.spyOn(store, 'appendTranscript').mockImplementation(async (id, turn) => {
      if (id === owner.id && turn.text === 'Abgeschlossene Sprachantwort') await disk;
      return realAppend(id, turn);
    });
    const peer = live.peer;
    peer.send({ type: 'input_audio_buffer.committed', item_id: 'incoming-speech' });
    await until(() => Boolean(peer.active));
    peer.send({ type: 'response.output_audio_transcript.delta', response_id: peer.active, delta: 'Abgeschlossene' });
    await until(() => live.messages.some(item => item.type === 'transcript' && item.text === 'Abgeschlossene'));
    wire(live.ws, { type: 'audio', data: Buffer.alloc(3840).toString('base64') });
    await until(() => peer.requests.some(item => item.type === 'input_audio_buffer.append'));
    const finishing = owner.event('SCENARIO_COMPLETED');
    await until(() => peer.requests.filter(item => item.type === 'session.update').length === 2);
    peer.done('completed', [{ type: 'message', content: [{ type: 'output_audio', transcript: 'Abgeschlossene Sprachantwort' }] }]);
    await until(() => slowWrite.mock.calls.some(([, entry]) => entry.speaker === 'patient'));
    expect((await owner.event('SCENARIO_COMPLETED')).statusCode).toBe(409);
    expect((await owner.event('ACTION_SELECTED', 'act_seat_patient_safely')).statusCode).toBe(409);
    expect((await owner.evaluate()).statusCode).toBe(409);
    peer.send({ type: 'conversation.item.input_audio_transcription.completed',
      item_id: 'incoming-speech', transcript: 'Vollständiger Auszubildendenbeitrag' });
    release();
    const done = await finishing;
    expect(done.json().state.transcript.filter((entry: { source: string }) => entry.source === 'voice')).toEqual(
      expect.arrayContaining([expect.objectContaining({ text: 'Abgeschlossene Sprachantwort' }),
        expect.objectContaining({ text: 'Vollständiger Auszubildendenbeitrag' })]));
    expect((await owner.evaluate()).statusCode).toBe(200);
    const requestBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as { messages: { content: string }[] };
    expect(requestBody.messages.at(-1)?.content).toContain('Abgeschlossene Sprachantwort');
    expect(requestBody.messages.at(-1)?.content).toContain('Vollständiger Auszubildendenbeitrag');
    expect((await store.get(other.id))?.transcript.length).toBe(1);
    expect(parallel.ws.readyState).toBe(WebSocket.OPEN);
  });

  it('commits audio when VAD still has an unfinished spoken turn at completion', async () => {
    const user = await session();
    const { ws, peer } = await channel(user);
    wire(ws, { type: 'audio', data: Buffer.alloc(8000).toString('base64') });
    await until(() => peer.requests.some(item => item.type === 'input_audio_buffer.append'));
    peer.send({ type: 'input_audio_buffer.speech_started', item_id: 'uncommitted-speech' });
    const closing = user.event('SCENARIO_COMPLETED');
    await until(() => peer.requests.some(item => item.type === 'input_audio_buffer.commit'));
    peer.send({ type: 'input_audio_buffer.committed', item_id: 'uncommitted-speech' });
    peer.send({ type: 'conversation.item.input_audio_transcription.completed',
      item_id: 'uncommitted-speech', transcript: 'Zum Abschluss gesprochener Beitrag' });
    const result = await closing;
    expect(result.json().state.liveTranscriptIncomplete).toBeUndefined();
    expect(result.json().state.transcript.filter((item: { text: string }) =>
      item.text === 'Zum Abschluss gesprochener Beitrag')).toHaveLength(1);
    expect(peer.responses).toBe(1);
  });

  it('marks a failed transcript write and suppresses an incomplete AI assessment', async () => {
    const user = await session();
    const { ws, peer } = await channel(user);
    wire(ws, { type: 'text', text: 'Fiktive Frage' });
    await until(() => Boolean(peer.active));
    const realAppend = store.appendTranscript.bind(store);
    vi.spyOn(store, 'appendTranscript').mockImplementation((id, entry) =>
      entry.speaker === 'patient' ? Promise.reject(new Error('Test write failure')) : realAppend(id, entry));
    const completed = user.event('SCENARIO_COMPLETED');
    peer.done('completed', [{ type: 'message', content: [{ type: 'output_text', text: 'Antwort' }] }]);
    expect((await completed).json().state.liveTranscriptIncomplete).toBe(true);
    expect((await user.evaluate()).json().error).toBe('TRANSCRIPT_INCOMPLETE');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('expires the drain when response.done is missing and retains prior complete entries', async () => {
    const user = await session();
    const { ws, peer } = await channel(user);
    wire(ws, { type: 'text', text: 'Bereits gespeicherte Frage' });
    await until(() => Boolean(peer.active));
    const complete = await user.event('SCENARIO_COMPLETED');
    expect(complete.json().state.liveTranscriptIncomplete).toBe(true);
    expect(complete.json().state.transcript.some((entry: { text: string }) =>
      entry.text === 'Bereits gespeicherte Frage')).toBe(true);
    expect((await user.evaluate()).statusCode).toBe(409);
  }, 16_000);

  it.each([
    ['insufficient_quota', 'QUOTA_EXCEEDED', false],
    ['invalid_api_key', 'INVALID_CREDENTIALS', false],
    ['rate_limit_exceeded', 'QUOTA_EXCEEDED', true],
    ['server_error', 'CONNECTION_ERROR', true],
  ])('releases the correct slot on %s and allows a manual reconnect', async (code, expected, retryable) => {
    const user = await session();
    const other = await session();
    const first = await channel(user);
    const neighbor = await channel(other);
    first.peer.send({ type: 'error', error: { code } });
    first.peer.send({ type: 'error', error: { code } });
    await first.closed;
    await until(() => first.peer.socket.readyState === WebSocket.CLOSED);
    expect(first.messages.filter(item => item.type === 'error')).toEqual([
      expect.objectContaining({ code: expected, retryable }),
    ]);
    const recovered = await channel(user);
    expect(neighbor.ws.readyState).toBe(WebSocket.OPEN);
    expect(upstream.clients.size).toBe(2);
    recovered.ws.terminate();
    await recovered.closed;
    await until(() => recovered.peer.socket.readyState === WebSocket.CLOSED);
    expect(upstream.clients.size).toBe(1);
  });

  it('releases an upstream handshake that times out and shuts down active relays', async () => {
    const user = await session();
    acknowledge = false;
    const failed = await channel(user, 'CONNECTION_ERROR');
    await failed.closed;
    await until(() => upstream.clients.size === 0);
    acknowledge = true;
    const retry = await channel(user);
    await app.close();
    await retry.closed;
    await until(() => upstream.clients.size === 0);
  });

  it('does not apply late tools after disconnect or score a repeated call after reconnect', async () => {
    const user = await session();
    const first = await channel(user);
    wire(first.ws, { type: 'text', text: 'Erster fiktiver Beitrag' });
    await until(() => Boolean(first.peer.active));
    first.peer.tool(first.peer.active, 'stable_call', 'intent_ask_hydration');
    await until(() => first.peer.toolOutputs() === 1);
    const originalScore = (await store.get(user.id))!.score;
    first.ws.terminate();
    await first.closed;
    await until(() => first.peer.socket.readyState === WebSocket.CLOSED);
    const second = await channel(user);
    wire(second.ws, { type: 'text', text: 'Zweiter fiktiver Beitrag' });
    await until(() => Boolean(second.peer.active));
    second.peer.tool(second.peer.active, 'stable_call', 'intent_ask_hydration');
    await until(() => second.peer.toolOutputs() === 1);
    expect((await store.get(user.id))?.score).toBe(originalScore);
    expect((await store.get(user.id))?.eventHistory.filter(event => event.id === 'ai_intent_stable_call')).toHaveLength(1);
  });
});
