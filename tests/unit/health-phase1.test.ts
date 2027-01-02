// Phase 1 of REACH-PRODUCT-FIXES-BUILD.md: see it break.
// The reference tests for resilience and health, ported, plus the December
// outage replayed: a refused AI key must make the deep check say "down".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TimeoutError, withRetry, withTimeout } from '../../lib/resilience.ts';
import { nextAlert, runProbes, safeDetail, ProbeHttpError } from '../../lib/observe/probes.ts';
import { deepProbes, noticeLines } from '../../lib/observe/deep-health.ts';
import { TRIP_MODELS } from '../../lib/ai-models.ts';
import { safeTags } from '../../lib/report.ts';
import { whereAmI } from '../../lib/observe/where-am-i.ts';

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

// ── The reference tests, as written ─────────────────────────────────────
test('withTimeout returns fast work and stops slow work', async () => {
  assert.equal(await withTimeout(async () => 7, 50), 7);
  let aborted = false;
  await assert.rejects(
    withTimeout((signal) => new Promise((resolve) => { signal.addEventListener('abort', () => { aborted = true; }); setTimeout(resolve, 300); }), 20),
    TimeoutError,
  );
  assert.equal(aborted, true);
});

test('withRetry retries, stops early when told, and gives up after the last try', async () => {
  const waits: number[] = [];
  const sleep = async (ms: number) => { waits.push(ms); };
  let calls = 0;
  assert.equal(await withRetry(async () => { calls += 1; if (calls < 3) throw new Error('flaky'); return 'ok'; }, { sleep }), 'ok');
  assert.equal(calls, 3);
  assert.equal(waits.length, 2);
  assert.ok(waits[0] >= 500 && waits[0] <= 625 && waits[1] >= 1000 && waits[1] <= 1250);
  calls = 0;
  await assert.rejects(withRetry(async () => { calls += 1; throw new Error('bad request'); }, { sleep, retryOn: () => false }));
  assert.equal(calls, 1);
  calls = 0;
  await assert.rejects(withRetry(async () => { calls += 1; throw new Error('down'); }, { sleep, attempts: 2 }), /down/);
  assert.equal(calls, 2);
});

test('runProbes grades the result and never leaks an error message', async () => {
  const ok = { name: 'database', critical: true, run: async () => {} };
  const softFail = { name: 'email', critical: false, run: async () => { throw Object.assign(new Error('https://x?apiKey=SECRET'), { status: 401 }); } };
  const hardFail = { name: 'ai', critical: true, run: async () => { throw new Error('key refused sk-SECRET'); } };
  const slow = { name: 'slow', critical: true, run: () => new Promise<void>((resolve) => setTimeout(resolve, 200)) };
  assert.equal((await runProbes([ok])).status, 'ok');
  const degraded = await runProbes([ok, softFail]);
  assert.equal(degraded.status, 'degraded');
  assert.equal(degraded.results[1].detail, 'Error 401');
  const down = await runProbes([ok, softFail, hardFail]);
  assert.equal(down.status, 'down');
  assert.ok(!JSON.stringify(down).includes('SECRET'));
  const timedOut = await runProbes([slow], 20);
  assert.equal(timedOut.status, 'down');
  assert.equal(timedOut.results[0].detail, 'TimeoutError');
  assert.equal(safeDetail(null), 'Error');
});

test('nextAlert alerts once, reminds later, and reports recovery', () => {
  const hour = 60 * 60 * 1000;
  assert.equal(nextAlert({ status: 'ok', lastAlertAt: null }, 'ok', 0), 'none');
  assert.equal(nextAlert({ status: 'ok', lastAlertAt: null }, 'down', 0), 'alert');
  assert.equal(nextAlert({ status: 'down', lastAlertAt: 0 }, 'down', hour), 'none');
  assert.equal(nextAlert({ status: 'down', lastAlertAt: 0 }, 'down', 6 * hour), 'alert');
  assert.equal(nextAlert({ status: 'degraded', lastAlertAt: 0 }, 'down', hour), 'alert');
  assert.equal(nextAlert({ status: 'down', lastAlertAt: 0 }, 'degraded', hour), 'none');
  assert.equal(nextAlert({ status: 'down', lastAlertAt: 0 }, 'ok', hour), 'recovered');
});

// ── The deep check, against fakes ───────────────────────────────────────
const SECRET_KEY = 'sk-ant-api03-THIS-IS-NOT-A-REAL-KEY-abcdefghijklmnop';
const okDb = { from: () => ({ select: () => ({ limit: async () => ({ error: null }) }) }) } as never;

/** A stand-in for the network: Anthropic, Stripe and the others, each answering as told. */
function network(anthropic: number, stripe: { status: number; livemode?: boolean } = { status: 200, livemode: false }) {
  const asked: string[] = [];
  const f = (async (input: string | URL | Request) => {
    const url = String(input instanceof Request ? input.url : input);
    asked.push(url);
    if (url.includes('api.anthropic.com')) {
      return anthropic === 200
        ? new Response(JSON.stringify({ id: 'msg_1', type: 'message', role: 'assistant', content: [{ type: 'text', text: 'o' }], model: 'x', stop_reason: 'max_tokens', usage: { input_tokens: 1, output_tokens: 1 } }), { status: 200, headers: { 'content-type': 'application/json' } })
        : new Response(JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: `invalid x-api-key ${SECRET_KEY}` } }), { status: anthropic, headers: { 'content-type': 'application/json' } });
    }
    if (url.includes('api.stripe.com')) {
      return new Response(JSON.stringify(stripe.status === 200 ? { object: 'balance', livemode: stripe.livemode, available: [], pending: [] } : { error: { message: 'Invalid API Key' } }), { status: stripe.status, headers: { 'content-type': 'application/json' } });
    }
    return new Response('{}', { status: 200 });
  }) as typeof fetch;
  return { f, asked };
}
const ENV = { ANTHROPIC_API_KEY: SECRET_KEY, STRIPE_SECRET_KEY: 'sk_test_notreal', STRIPE_EXPECTED_MODE: 'test', RESEND_API_KEY: 're_notreal' };

test('December replayed: a refused AI key makes the deep check say down, naming ai — and never quoting the key', async () => {
  const { f } = network(401);
  const r = await runProbes(deepProbes(ENV, { db: okDb, fetch: f }), 3000);
  assert.equal(r.status, 'down');
  const ai = r.results.find(x => x.name === 'ai')!;
  assert.equal(ai.ok, false);
  assert.equal(ai.critical, true);
  assert.match(ai.detail ?? '', /401/);
  assert.ok(!JSON.stringify(r).includes(SECRET_KEY), 'the key never appears in the report');
  assert.ok(r.results.filter(x => x.name !== 'ai').every(x => x.ok), 'everything else still reads ok');
});

test('a healthy Reach reads ok, and the AI probe sends a real message to every model the planner calls', async () => {
  const { f, asked } = network(200);
  const r = await runProbes(deepProbes(ENV, { db: okDb, fetch: f }), 3000);
  assert.equal(r.status, 'ok', JSON.stringify(r.results));
  const toAi = asked.filter(u => u.includes('api.anthropic.com'));
  assert.equal(toAi.length, TRIP_MODELS.length);
  assert.ok(toAi.every(u => u.endsWith('/v1/messages')), 'messages — not the model list the old probe used');
});

test('Stripe in the wrong mode is a critical failure, even though every call succeeds', async () => {
  const live = await runProbes(deepProbes(ENV, { db: okDb, fetch: network(200, { status: 200, livemode: true }).f }), 3000);
  assert.equal(live.status, 'down');
  assert.equal(live.results.find(x => x.name === 'stripe')!.detail, 'StripeNotTestMode');
});

test('a missing key, a database error, or a failing optional service each read as what they are', async () => {
  const none = await runProbes(deepProbes({}, { db: okDb, fetch: network(200).f }), 3000);
  assert.equal(none.status, 'down');
  assert.deepEqual(none.results.map(r => r.name).sort(), ['ai', 'database', 'stripe'], 'optional services are left out when not configured');
  assert.equal(none.results.find(r => r.name === 'ai')!.detail, 'MissingAnthropicKey');
  const badDb = { from: () => ({ select: () => ({ limit: async () => ({ error: { code: '57014' } }) }) }) } as never;
  assert.equal((await runProbes(deepProbes(ENV, { db: badDb, fetch: network(200).f }), 3000)).results.find(r => r.name === 'database')!.detail, 'DatabaseError 57014');
  const emailDown = (async (u: string | URL | Request) => String(u).includes('resend') ? new Response('', { status: 500 }) : network(200).f(u)) as typeof fetch;
  const soft = await runProbes(deepProbes(ENV, { db: okDb, fetch: emailDown }), 3000);
  assert.equal(soft.status, 'degraded');
  assert.equal(soft.results.find(r => r.name === 'email')!.detail, 'ResendError 500');
  assert.equal(safeDetail(new ProbeHttpError('Duffel', 401)), 'DuffelError 401');
});

test('the alert email names the failing checks and nothing else', () => {
  const when = new Date('2027-01-02T12:00:00Z');
  const lines = noticeLines('alert', 'down', [{ name: 'ai', ok: false, ms: 3, critical: true, detail: 'AuthenticationError 401' }, { name: 'database', ok: true, ms: 2, critical: true }], when);
  assert.match(lines[0], /DOWN/);
  assert.deepEqual(lines.filter(l => l.startsWith('ai')), ['ai (critical): AuthenticationError 401']);
  assert.ok(!lines.some(l => l.startsWith('database')));
  assert.match(noticeLines('recovered', 'ok', [], when)[0], /healthy again/);
});

test('the route: secret-gated, 503 only when down, never cached, alerts through health_state', () => {
  const r = read('app/api/health/deep/route.ts');
  assert.match(r, /req\.headers\.get\('authorization'\) === `Bearer \$\{secret\}`/);
  assert.match(r, /status: status === 'down' \? 503 : 200/);
  assert.match(r, /'Cache-Control': 'no-store, max-age=0'/);
  assert.match(r, /nextAlert\(prev, status, now\.getTime\(\)\)/);
  assert.match(r, /writeHealthState\(db, status, decision === 'alert' \? now : null, now\)/);
  assert.doesNotMatch(r, /\.message/, 'no error message leaves the route');
  const sql = read('sql/fix-1-health.sql');
  assert.match(sql, /create table if not exists public\.health_state/);
  assert.match(read('lib/observe/health-state.ts'), /no alert emails until it is/);
});

test('the scheduled check calls the deep route and fails on anything but 200 with "ok" — and never passes while switched off', () => {
  const wf = read('.github/workflows/health-alert.yml');
  assert.match(wf, /\/api\/health\/deep/);
  assert.doesNotMatch(wf, /\/api\/health\/alert\$\{/);
  assert.match(wf, /if \[ "\$status" != "200" \] \|\| \[ "\$health" != "ok" \]; then/);
  assert.doesNotMatch(wf, /::notice::Health alerts are off[\s\S]*exit 0/, 'missing secrets no longer pass quietly');
  const nightly = read('.github/workflows/e2e-nightly.yml');
  assert.match(nightly, /tests\/reach\.spec\.ts tests\/two-person\.spec\.ts/);
  assert.match(nightly, /if: failure\(\)[\s\S]*\/api\/health\/notify/);
});

test('error reports carry a plan id and a step, and nothing personal or secret', () => {
  assert.deepEqual(safeTags({ plan_id: '0aad4001-e9a2-4d36-95e5-a8d71b206f7c', step: 'home:vote' }), { plan_id: '0aad4001-e9a2-4d36-95e5-a8d71b206f7c', step: 'home:vote' });
  assert.deepEqual(safeTags({ plan_id: 'ada@example.com', step: 'Ada Lovelace voted Lisbon' }), {}, 'an email is not a plan id; a sentence is not a step');
  assert.deepEqual(whereAmI({ pathname: '/invite/8f3k2j5h7g9d1s2a4q6w8e0r', search: '?x=1' }), { plan_id: null, step: 'invite' }, 'an invite token never becomes a tag');
  assert.deepEqual(whereAmI({ pathname: '/home', search: '?vote=0aad4001-e9a2-4d36-95e5-a8d71b206f7c&group=x&tab=vote' }), { plan_id: '0aad4001-e9a2-4d36-95e5-a8d71b206f7c', step: 'home:vote' });
  const route = read('app/api/report/route.ts');
  assert.match(route, /const path = `\/\$\{cut\(body\.path, 200\)\.split\(\/\[\?#\]\/\)\[0\]\.split\('\/'\)\[1\]/);
  assert.match(route, /\[A-Za-z0-9_-\]\{24,\}/, 'long tokens in a message or stack are removed');
  assert.match(read('lib/report.ts'), /SENTRY_DSN is not set — errors are written to the function logs only/);
  assert.match(read('middleware.ts'), /const section = pathname\.split\('\/'\)\[1\] \|\| 'home';/);
});

test('every screen has an error boundary with plain words and one next step', () => {
  for (const p of ['app/error.tsx', 'app/global-error.tsx']) {
    const s = read(p);
    assert.match(s, /sendReport\('boundary', error\)/, p);
    assert.equal((s.match(/<button/g) ?? []).length, 1, `${p}: one next step`);
    assert.match(s, />\s*Try again\s*</);
    assert.doesNotMatch(s, /We've been told|nothing (you entered )?was lost/i, 'no claim the screen cannot know');
  }
  assert.match(read('app/layout.tsx'), /<ErrorReporter \/>/);
});
