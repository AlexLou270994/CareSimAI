import assert from 'node:assert/strict';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import { createRequire } from 'node:module';
import { buildApp } from '../apps/server/dist/app.js';
import { loadServerConfig } from '../apps/server/dist/config.js';
import { mockKey, mockOpenAi } from './mock-openai.mjs';

const require = createRequire(new URL('../apps/server/package.json', import.meta.url));
const WebSocket = require('ws');
const duration = Number(process.argv.find(arg => arg.startsWith('--duration='))?.split('=')[1] ?? 0);
const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'caresim-load-'));
const latency = (count) => count % 19 === 0 ? 7000 : 1200 + (count % 9) * 400;
const mock = await mockOpenAi({
  delay: latency,
  voiceDelay: latency,
  framesPerTurn: duration ? 500 : 100,
});
const metrics = mock.metrics;
const base = loadServerConfig();
const deployment = {
  ...base.deployment,
  publicOrigin: undefined,
  httpRpm: 1200,
  aiConcurrency: 20,
  aiQueueSize: 64,
  aiQueueTimeoutMs: 25_000,
  chatTimeoutMs: 15_000,
  evaluationTimeoutMs: 25_000,
  liveConcurrency: 20,
  liveStartsPerMinute: 60,
  liveDurationMs: 20 * 60_000,
};
const app = await buildApp({
  config: { ...base, deployment, geminiApiKey: mockKey, dataFilePath: path.join(temp, 'runs.json') },
  connectRealtime: mock.connectRealtime,
});
const url = await app.listen({ host: '127.0.0.1', port: 0 });
const frame = Buffer.alloc(1920);
for (let sample = 0; sample < frame.length / 2; sample++) {
  frame.writeInt16LE(Math.round(1800 * Math.sin(sample * 2 * Math.PI * 230 / 24_000)), sample * 2);
}
const audioMessage = JSON.stringify({ type: 'audio', data: frame.toString('base64') });
let measurements = [];
let previousCpu = process.cpuUsage();
let cpuPeak = 0;
let memoryPeak = 0;
const time = setInterval(() => {
  const diff = process.cpuUsage(previousCpu);
  previousCpu = process.cpuUsage();
  cpuPeak = Math.max(cpuPeak, (diff.user + diff.system) / 1e4);
  memoryPeak = Math.max(memoryPeak, process.memoryUsage.rss() / 2 ** 20);
}, 1000);

async function call(route, { method, cookie, body, signal, label, headers = {} } = {}) {
  const start = Date.now();
  const response = await mock.localFetch(`${url}/api${route}`, {
    method: method ?? (body ? 'POST' : 'GET'),
    headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...headers },
    body: body && JSON.stringify(body),
    signal: signal ?? AbortSignal.timeout(100_000),
  });
  const result = await response.json();
  if (route.endsWith('/chat') || route.endsWith('/debrief')) {
    measurements.push({
      status: response.status, ms: Date.now() - start,
      waitMs: label && metrics.arrivals.has(label) ? metrics.arrivals.get(label) - start : undefined,
    });
    if (label) metrics.arrivals.delete(label);
  }
  return { status: response.status, result, cookie: response.headers.get('set-cookie')?.split(';')[0] };
}

async function newSession() {
  const result = await call('/sessions', { body: { scenarioId: 'scenario-1-mobilisation' } });
  assert.equal(result.status, 201);
  return { id: result.result.state.sessionId, cookie: result.cookie };
}
function sessionCall(user, suffix = '', options) {
  return call(`/sessions/${user.id}${suffix}`, { cookie: user.cookie, ...options });
}
async function event(user, type, actionId, requestId) {
  const response = await sessionCall(user, '/events', { body: { type, actionId, requestId } });
  assert.equal(response.status, 200);
  return response.result;
}
async function activeSession() {
  const user = await newSession();
  await event(user, 'SESSION_STARTED');
  return user;
}
async function finish(user) {
  const result = await event(user, 'SCENARIO_COMPLETED');
  assert.equal(result.state.liveTranscriptIncomplete, undefined);
  const eventIds = result.state.eventHistory.map(item => item.id);
  assert.equal(eventIds.length, new Set(eventIds).size);
  const voiceXp = result.state.auditLog.filter(item => item.ruleId === 'rule_s1_hydration_via_dialog');
  assert(voiceXp.length <= 1);

  const response = await sessionCall(user, '/debrief', { body: {} });
  assert.equal(response.status, 200);
  assert.equal(response.result.state.empathyEvaluation.overallScore, 88);
}

function socket(user, options = {}) {
  return new WebSocket(url.replace(/^http/, 'ws') + `/ws/live/${user.id}`, {
    origin: url, headers: { cookie: user.cookie }, ...options,
  });
}

async function connect(user, sending = true, expected = 'ACTIVE') {
  const ws = socket(user);
  let timer;
  const messages = [];
  const closed = new Promise((resolve) => ws.once('close', resolve));
  ws.on('close', () => clearInterval(timer));
  const ready = new Promise((resolve, reject) => {
    const deadline = setTimeout(() => reject(new Error('Live-Timeout im Test')), 10_000);
    ws.on('message', raw => {
      const message = JSON.parse(raw);
      messages.push(message);
      const status = message.status ?? message.code;
      if (status === 'CONNECTING') return;
      if (status) { clearTimeout(deadline); resolve(status); }
    });
  });
  await once(ws, 'open', { signal: AbortSignal.timeout(10_000) });
  if (expected === 'ACTIVE') ws.send(JSON.stringify({ type: 'init', enableVoiceOutput: true }));
  assert.equal(await ready, expected);
  if (sending && expected === 'ACTIVE') timer = setInterval(() => ws.send(audioMessage), 40);
  return {
    messages,
    closed,
    stopAudio() { clearInterval(timer); },
    sendText(text) { ws.send(JSON.stringify({ type: 'text', text })); },
    async close() {
      clearInterval(timer);
      if (ws.readyState !== WebSocket.CLOSED) {
        const closed = once(ws, 'close');
        ws.close();
        await closed;
      }
    },
  };
}

async function text(user, label) {
  const response = await sessionCall(user, '/chat', { label, body: { message: label } });
  assert.equal(response.status, 200);
  assert.match(response.result.replyText, new RegExp(label));
  return response.result.state;
}

function report(profile, start, before) {
  const ordered = values => values.filter(value => value !== undefined).sort((a, b) => a - b);
  const p = (values, q) => values[Math.max(0, Math.ceil(values.length * q) - 1)];
  const latency = ordered(measurements.map(item => item.ms));
  const queue = ordered(measurements.map(item => item.waitMs));
  const statuses = {};
  for (const item of measurements) statuses[item.status] = (statuses[item.status] ?? 0) + 1;
  console.log(JSON.stringify({
    profile, elapsedMs: Date.now() - start, statuses,
    responseP50Ms: p(latency, .5), responseP95Ms: p(latency, .95), responseMaxMs: latency.at(-1),
    queueP95Ms: p(queue, .95), queueMaxMs: queue.at(-1),
    upstreamHttp: metrics.http - before.http, upstreamLive: metrics.live - before.live,
    peakHttp: metrics.peakHttp, peakLive: metrics.peakLive, frames: metrics.frames - before.frames,
    upstreamCancelled: metrics.cancelled - before.cancelled,
    tools: metrics.tools - before.tools, toolResults: metrics.toolResults - before.toolResults,
    conflicts: metrics.conflicts - before.conflicts, quotaErrors: metrics.quota - before.quota,
    openLive: metrics.activeLive, openHttp: metrics.activeHttp,
    peakCpuPercent: Math.round(cpuPeak), peakRssMiB: Math.round(memoryPeak),
  }));
}

async function profile(name, textUsers, liveUsers, cycle, soak = 0) {
  measurements = [];
  metrics.peakHttp = 0;
  metrics.peakLive = 0;
  cpuPeak = 0;
  memoryPeak = 0;
  const before = { ...metrics };
  const started = Date.now();
  const users = await Promise.all(Array.from({ length: textUsers + liveUsers }, activeSession));
  const voice = users.slice(textUsers);
  let sockets = await Promise.all(voice.map(user => connect(user)));
  await Promise.all(users.map(user => event(user, 'ACTION_SELECTED', 'act_seat_patient_safely')));
  let round = 0;
  do {
    round++;
    await Promise.all(users.slice(0, textUsers + (soak ? Math.min(5, liveUsers) : liveUsers)).map(
      (user, i) => text(user, `LOAD_${cycle}_${round}_${i}`)
    ));
    await Promise.all(users.map(user => sessionCall(user).then(result => {
      assert.equal(result.status, 200);
      assert(result.result.state.completedActions.includes('act_seat_patient_safely'));
      assert.equal(result.result.state.sessionId, user.id);
    })));
    if (round === 1) {
      await Promise.all(users.map(user => event(user, 'OBSERVATION_COMPLETED', 'obs_measure_vitals')));
    }
    if (liveUsers && soak && round % 5 === 0) {
      const replacing = voice.slice(0, 3);
      for (const live of sockets.slice(0, 3)) live.stopAudio();
      await Promise.all(replacing.map(finish));
      await Promise.all(sockets.slice(0, 3).map(item => item.closed));
      await quotaCycle();
      const replacements = await Promise.all(replacing.map(activeSession));
      await Promise.all(replacements.map(user => event(user, 'ACTION_SELECTED', 'act_seat_patient_safely')));
      const newSockets = await Promise.all(replacements.map(user => connect(user)));
      voice.splice(0, 3, ...replacements);
      users.splice(textUsers, 3, ...replacements);
      sockets.splice(0, 3, ...newSockets);
    }
    if (soak && Date.now() - started < soak) {
      await wait(20_000);
      console.log(`Dauertest: ${Math.round((Date.now() - started) / 1000)} s, Runde ${round}`);
    }
  } while (soak ? Date.now() - started < soak : round < 2);
  for (const live of sockets) live.stopAudio();
  await Promise.all(users.map(finish));
  await Promise.all(sockets.map(item => item.closed));
  await wait(200);
  assert.equal(metrics.activeLive, 0);
  assert.equal(metrics.activeHttp, 0);
  if (liveUsers) {
    assert.equal(metrics.peakLive, liveUsers);
    assert(metrics.tools > before.tools);
    assert.equal(metrics.tools - before.tools, metrics.toolResults - before.toolResults);
  }
  assert.equal(metrics.conflicts, before.conflicts);
  assert(metrics.peakHttp <= deployment.aiConcurrency);
  report(name, started, before);
}

async function quotaCycle() {
  const user = await activeSession();
  const original = await connect(user, false);
  original.sendText('FIKTIVE_KONTINGENTPROBE');
  await Promise.race([original.closed, wait(8000).then(() => { throw new Error('Unreleased quota slot'); })]);
  assert(original.messages.some(message => message.code === 'QUOTA_EXCEEDED' && !message.retryable));
  const replacement = await connect(user, false);
  await replacement.close();
}

async function liveErrors() {
  measurements = [];
  metrics.peakHttp = 0;
  metrics.peakLive = 0;
  cpuPeak = 0;
  memoryPeak = 0;
  const start = Date.now();
  const before = { ...metrics };
  const users = await Promise.all(Array.from({ length: 10 }, activeSession));
  const connections = await Promise.all(users.map(user => connect(user, false)));
  for (const connection of connections) connection.sendText('FIKTIVE_TOOLFRAGE');
  // Strict peers delay response.done and send every Tool event twice.
  await Promise.all(Array.from({ length: 3 }, quotaCycle));
  await wait(8000);
  await Promise.all(users.map(finish));
  await Promise.all(connections.map(connection => connection.closed));
  assert.equal(metrics.conflicts, before.conflicts);
  assert.equal(metrics.tools - before.tools, 10);
  assert.equal(metrics.toolResults - before.toolResults, 10);
  assert.equal(metrics.quota - before.quota, 3);
  assert.equal(metrics.activeLive, 0);
  assert.equal(metrics.activeHttp, 0);
  report('Parallele Sprachfehler und Wiederanlauf', start, before);
  const capacityProbe = await Promise.all(Array.from({ length: deployment.liveConcurrency }, activeSession));
  const admitted = await Promise.all(capacityProbe.map(user => connect(user, false)));
  await Promise.all(admitted.map(connection => connection.close()));
  await wait(200);
  assert.equal(metrics.activeLive, 0);
  console.log(`Wiederanlaufprobe: alle ${admitted.length} Sprachslots erneut belegbar; danach 0 offene Upstream-Verbindungen.`);
}

async function errors() {
  measurements = [];
  metrics.peakHttp = 0;
  metrics.peakLive = 0;
  const before = { ...metrics };
  const started = Date.now();
  const user = await activeSession();
  const other = await activeSession();
  assert.equal((await sessionCall(user, '', { cookie: other.cookie })).status, 404);
  assert.equal((await call('/sessions', { cookie: other.cookie })).result.sessions.length, 1);
  assert.equal((await call('/sessions', { headers: { origin: 'https://other.invalid' }, body: {} })).status, 403);
  const forbidden = socket(user, { headers: { cookie: other.cookie } });
  const handshakeError = await once(forbidden, 'error', { signal: AbortSignal.timeout(5000) });
  assert.match(handshakeError[0].message, /404/);
  const delayed = text(user, 'LOAD_1_5_0 MOCK_SLOW');
  await wait(300);
  const requestId = randomUUID();
  const duplicate = await Promise.all([1, 2].map(() => event(user, 'ACTION_SELECTED', 'act_seat_patient_safely', requestId)));
  assert.equal(duplicate.filter(result => result.accepted).length, 1);
  assert.equal((await delayed).score, 15);
  for (const [mode, status] of [['429', 429], ['503', 502]]) {
    const before = metrics.http;
    const failure = await sessionCall(user, '/chat', { body: { message: `MOCK_HTTP_${mode}` } });
    assert.equal(failure.status, status);
    assert(!JSON.stringify(failure).includes('ca-coded-fragment'));
    assert.equal(metrics.http, before + 1);
  }
  const abort = new AbortController();
  const disconnected = sessionCall(user, '/chat', {
    signal: abort.signal, body: { message: 'MOCK_SLOW' },
  });
  await wait(400);
  abort.abort();
  await assert.rejects(disconnected, { name: 'AbortError' });
  await wait(400);
  assert.equal(metrics.activeHttp, 0);
  const timeout = await sessionCall(user, '/chat', { body: { message: 'MOCK_TIMEOUT' } });
  assert.equal(timeout.status, 502);
  const pauseChat = sessionCall(other, '/chat', { body: { message: 'MOCK_SLOW' } });
  await wait(250);
  await event(other, 'SESSION_PAUSED');
  await event(other, 'SESSION_RESUMED');
  assert.equal((await pauseChat).status, 409);
  const voiceUsers = await Promise.all(Array.from({ length: 20 }, activeSession));
  const sockets = await Promise.all(voiceUsers.map(person => connect(person, false)));
  await (await connect(other, false, 'SERVER_BUSY')).close();
  await Promise.all(sockets.map(item => item.close()));
  await wait(250);
  await (await connect(other, false)).close();
  await text(user, 'LOAD_1_5_1');
  await wait(200);
  assert.equal(metrics.activeLive, 0);
  assert.equal(metrics.activeHttp, 0);
  report('Fehler und Wiederanlauf', started, before);
}

try {
  if (duration) {
    await profile('Dauerlauf 30 Text / 20 Live', 30, 20, 5, duration * 1000);
  } else if (process.argv.includes('--live')) {
    await profile('30 Text / 10 Live', 30, 10, 3);
    await profile('30 Text / 20 Live', 30, 20, 4);
    await liveErrors();
  } else if (process.argv.includes('--errors')) {
    await errors();
  } else {
    await profile('40 Text', 40, 0, 1);
    await profile('50 Text', 50, 0, 2);
    await profile('30 Text / 10 Live', 30, 10, 3);
    await profile('30 Text / 20 Live', 30, 20, 4);
    await errors();
  }
} finally {
  clearInterval(time);
  await app.close();
  await mock.close();
  await fs.rm(temp, { recursive: true, force: true });
}
