import http from 'node:http';
import { once } from 'node:events';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../apps/server/package.json', import.meta.url));
const WebSocket = require('ws');
const { WebSocketServer } = WebSocket;

export const mockKey = 'caresim-synthetic-test-key';

function answer(messages) {
  const prompt = messages.at(-1)?.content ?? '';
  if (prompt.includes('"summaryJustification"')) {
    const rude = /nerven|stell.*nicht so an/i.test(prompt);
    const completeLive = prompt.includes('FIKTIVE_ABSCHLUSSFRAGE') && prompt.includes('Vollständig gespeicherte Sprachantwort.');
    const ids = ['empathy_validation', 'respect_tone', 'active_listening', 'clarity_reassurance'];
    return JSON.stringify({
      overallScore: rude ? 20 : completeLive ? 92 : 88,
      ratingLabel: rude ? 'Unempathisch / Unangemessen' : 'Sehr empathisch & professionell',
      summaryJustification: 'KI-Bewertung: Rückmeldung zum fiktiven Gespräch.',
      criteria: ids.map(id => ({
        id, label: id, score: rude ? 5 : completeLive ? 23 : 22, maxScore: 25,
        rating: rude ? 'kritisch' : 'stark', justification: 'Begründung zur fiktiven Übung.',
      })),
    });
  }
  if (!prompt.includes('Aktuelle Aussage')) return 'Rückmeldung zur fiktiven Übung.';
  const message = prompt.split('Aktuelle Aussage der Pflegekraft:').at(-1).trim().slice(1, -1);
  let detectedIntentId = null;
  let isClaimedActionOnly = false;
  if (/gesichert.*blutdruck/i.test(message)) isClaimedActionOnly = true;
  if (/getrunken|schwindel/i.test(message)) detectedIntentId = 'intent_ask_hydration';
  if (/möller/i.test(message)) detectedIntentId = 'intent_empathy_calm_panic';
  if (/Verband.*ansehen/i.test(message)) detectedIntentId = 'intent_ask_consent';
  return JSON.stringify({ patientReply: `Antwort auf: ${message}`, detectedIntentId, confidence: 0.94, isClaimedActionOnly });
}

export async function mockOpenAi({ delay = 0, framesPerTurn = 25, voiceDelay = 0 } = {}) {
  const metrics = {
    http: 0, activeHttp: 0, peakHttp: 0, live: 0, activeLive: 0, peakLive: 0,
    frames: 0, cancelled: 0, arrivals: new Map(),
    tools: 0, toolResults: 0, conflicts: 0, quota: 0,
  };
  const server = http.createServer(async (req, res) => {
    let raw = '';
    for await (const body of req) raw += body;
    if (req.url !== '/v1/chat/completions' || req.headers.authorization !== `Bearer ${mockKey}`) {
      res.writeHead(401).end();
      return;
    }
    const { messages } = JSON.parse(raw);
    const prompt = messages.at(-1).content;
    const label = prompt.match(/LOAD_[0-9]+_[0-9]+_[0-9]+/)?.[0];
    if (label) metrics.arrivals.set(label, Date.now());
    metrics.http++;
    metrics.peakHttp = Math.max(metrics.peakHttp, ++metrics.activeHttp);
    const status = Number(prompt.match(/MOCK_HTTP_(429|503)/)?.[1] ?? 200);
    const finish = setTimeout(() => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(status === 200
        ? { choices: [{ message: { content: answer(messages) } }] }
        : { error: { message: 'Upstream diagnostic ca-coded-fragment' } }));
    }, /MOCK_TIMEOUT/.test(prompt) ? 17_000 : /MOCK_SLOW/.test(prompt) ? 2500 : typeof delay === 'function' ? delay(metrics.http) : delay);
    res.on('close', () => {
      metrics.activeHttp--;
      if (!res.writableEnded) metrics.cancelled++;
      clearTimeout(finish);
    });
  });
  const wss = new WebSocketServer({ server });
  wss.on('connection', (ws, req) => {
    metrics.live++;
    metrics.peakLive = Math.max(metrics.peakLive, ++metrics.activeLive);
    ws.once('close', () => { metrics.activeLive--; });
    if (req.headers.authorization !== `Bearer ${mockKey}`) {
      ws.close(1008);
      return;
    }
    const send = payload => ws.send(JSON.stringify(payload));
    let frame = 0;
    let sequence = 0;
    let active = false;
    let next = 'greeting';
    let selectedIntent = 'intent_ask_hydration';
    let followUp = false;
    const timers = new Set();
    function later(ms, job) {
      const timer = setTimeout(() => {
        timers.delete(timer);
        if (ws.readyState === WebSocket.OPEN) job();
      }, ms);
      timers.add(timer);
    }
    ws.once('close', () => timers.forEach(clearTimeout));
    send({ type: 'session.created' });

    function turn() {
      const itemId = `mock_input_${metrics.live}_${frame}_${sequence}`;
      send({ type: 'input_audio_buffer.committed', item_id: itemId });
      later(50, () => send({ type: 'conversation.item.input_audio_transcription.completed',
        item_id: itemId, transcript: 'Fiktiver Sprachbeitrag' }));
    }

    ws.on('message', raw => {
      const msg = JSON.parse(raw);
      if (msg.type === 'session.update') {
        const ids = msg.session.tools?.[0]?.parameters?.properties?.intentId?.enum;
        if (ids?.length) selectedIntent = ids.includes('intent_ask_hydration') ? 'intent_ask_hydration' : ids[0];
        send({ type: 'session.updated' });
        return;
      }
      if (msg.type === 'input_audio_buffer.append') {
        frame++;
        metrics.frames++;
        if (frame % framesPerTurn === 0 && !active && !followUp) {
          next = 'tool';
          turn();
        }
        return;
      }
      if (msg.type === 'input_audio_buffer.commit') {
        turn();
        return;
      }
      if (msg.type === 'conversation.item.create') {
        if (msg.item.type === 'function_call_output') {
          metrics.toolResults++;
          followUp = true;
        } else {
          const text = msg.item.content?.[0]?.text ?? '';
          if (text.startsWith('FIKTIVE_')) next = text;
        }
        return;
      }
      if (msg.type !== 'response.create') return;
      if (active) {
        metrics.conflicts++;
        send({ type: 'error', error: { code: 'conversation_already_has_active_response' } });
        return;
      }
      const id = `mock_response_${metrics.live}_${++sequence}`;
      const kind = followUp ? 'follow' : next;
      next = 'plain';
      followUp = false;
      active = true;
      send({ type: 'response.created', response: { id, status: 'in_progress' } });
      function done(output = []) {
        active = false;
        send({ type: 'response.done', response: { id, status: 'completed', output } });
      }
      if (kind === 'FIKTIVE_KONTINGENTPROBE') {
        metrics.quota++;
        send({ type: 'error', error: { code: 'insufficient_quota', message: 'Testkontingent' } });
        return;
      }
      if (kind === 'FIKTIVE_ABSCHLUSS_TIMEOUT') {
        send({ type: 'response.output_audio_transcript.delta', response_id: id, delta: 'Unbestätigter Teilbeitrag' });
        return;
      }
      if (kind === 'greeting') {
        done();
        return;
      }
      if (kind === 'tool' || kind === 'FIKTIVE_TOOLFRAGE') {
        const callId = `${id}_call`;
        const item = { type: 'function_call', call_id: callId, name: 'report_communication_intent',
          arguments: JSON.stringify({ intentId: selectedIntent, confidence: 0.99, evidenceQuote: 'Fiktiver Testbeitrag' }) };
        metrics.tools++;
        send({ ...item, type: 'response.function_call_arguments.done', response_id: id });
        send({ ...item, type: 'response.function_call_arguments.done', response_id: id });
        later(Math.max(80, typeof voiceDelay === 'function' ? voiceDelay(sequence) : voiceDelay), () => done([item]));
        return;
      }
      const finalTurn = kind === 'FIKTIVE_ABSCHLUSSFRAGE';
      const text = finalTurn ? 'Vollständig gespeicherte Sprachantwort.' : 'Simulierte Sprachantwort.';
      send({ type: 'response.output_audio.delta', response_id: id, delta: Buffer.alloc(3840).fill(1).toString('base64') });
      send({ type: 'response.output_audio_transcript.delta', response_id: id, delta: finalTurn ? 'Vollständig gespeicherte' : text });
      later(finalTurn ? Math.max(850, typeof voiceDelay === 'function' ? voiceDelay(sequence) : voiceDelay) : 25,
        () => {
          if (finalTurn) send({ type: 'response.output_audio_transcript.delta', response_id: id, delta: ' Sprachantwort.' });
          done([{ type: 'message', content: [{ type: 'output_audio', transcript: text }] }]);
        });
    });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `127.0.0.1:${server.address().port}`;
  const realFetch = globalThis.fetch;
  globalThis.fetch = (input, options) => {
    const url = new URL(input);
    if (url.hostname !== 'api.openai.com' || url.pathname !== '/v1/chat/completions') {
      throw new Error('Nicht erlaubter Upstream im lokalen Test');
    }
    return realFetch(`http://${base}${url.pathname}`, options);
  };
  return {
    metrics,
    localFetch: realFetch,
    connectRealtime(url, opts) {
      const upstream = new URL(url);
      if (upstream.hostname !== 'api.openai.com' || upstream.pathname !== '/v1/realtime') {
        throw new Error('Nicht erlaubter WebSocket-Upstream im lokalen Test');
      }
      return new WebSocket(`ws://${base}${upstream.pathname}${upstream.search}`, opts);
    },
    async close() {
      globalThis.fetch = realFetch;
      for (const ws of wss.clients) ws.terminate();
      await new Promise(resolve => server.close(resolve));
    },
  };
}
