// ─── The deep health check's probes (app/api/health/deep) ────────────────
// Each makes the cheapest real, authenticated call the app itself makes.
import Anthropic from '@anthropic-ai/sdk';
import Stripe from 'stripe';
import { createServerClient } from '../supabase.ts';
import { TRIP_MODELS } from '../ai-models.ts';
import { probeFetch, type Probe, type ProbeResult, type HealthStatus } from './probes.ts';

class MissingKey extends Error {
  constructor(what: string) { super(`${what} is not set`); this.name = `Missing${what}`; }
}
class ModeMismatch extends Error {
  constructor(expected: string) { super(`Stripe is not in ${expected} mode`); this.name = `StripeNot${expected === 'live' ? 'Live' : 'Test'}Mode`; }
}

/** What the probes talk through; replaced in tests so nothing leaves the machine. */
export type ProbeDeps = { db?: { from: ReturnType<typeof createServerClient>['from'] }; fetch?: typeof fetch };

export function deepProbes(env: Record<string, string | undefined> = process.env, deps: ProbeDeps = {}): Probe[] {
  const { db } = deps;
  const f = deps.fetch ?? fetch;
  const probes: Probe[] = [
    {
      name: 'database', critical: true,
      run: async () => {
        const { error } = await (db ?? createServerClient()).from('plans').select('id').limit(1);
        if (error) throw Object.assign(new Error('read failed'), { name: 'DatabaseError', code: error.code });
      },
    },
    {
      name: 'ai', critical: true,
      run: async (signal) => {
        if (!env.ANTHROPIC_API_KEY) throw new MissingKey('AnthropicKey');
        const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 0, fetch: f });
        // Every model the trip planner calls, because a model can be retired
        // or refused on its own while the key still works.
        await Promise.all(TRIP_MODELS.map(model =>
          client.messages.create({ model, max_tokens: 1, messages: [{ role: 'user', content: 'ok' }] }, { signal })));
      },
    },
    {
      name: 'stripe', critical: true,
      run: async () => {
        if (!env.STRIPE_SECRET_KEY) throw new MissingKey('StripeKey');
        const expected = env.STRIPE_EXPECTED_MODE === 'live' ? 'live' : 'test';
        const balance = await new Stripe(env.STRIPE_SECRET_KEY, { maxNetworkRetries: 0, timeout: 7000, httpClient: Stripe.createFetchHttpClient(f) }).balance.retrieve();
        if (balance.livemode !== (expected === 'live')) throw new ModeMismatch(expected);
      },
    },
  ];
  if (env.DUFFEL_API_KEY) probes.push({
    name: 'duffel', critical: false,
    run: async (signal) => { await probeFetch('Duffel', 'https://api.duffel.com/air/airlines?limit=1', { headers: { Authorization: `Bearer ${env.DUFFEL_API_KEY}`, 'Duffel-Version': 'v2', Accept: 'application/json' } }, signal, f); },
  });
  if (env.LITEAPI_KEY) probes.push({
    name: 'liteapi', critical: false,
    run: async (signal) => { await probeFetch('LiteAPI', `${env.LITEAPI_BASE || 'https://api.liteapi.travel/v3.0'}/data/countries`, { headers: { 'X-API-Key': env.LITEAPI_KEY ?? '', accept: 'application/json' } }, signal, f); },
  });
  if (env.RESEND_API_KEY) probes.push({
    name: 'email', critical: false,
    run: async (signal) => { await probeFetch('Resend', 'https://api.resend.com/domains', { headers: { Authorization: `Bearer ${env.RESEND_API_KEY}` } }, signal, f); },
  });
  if (env.KAYAK_API_KEY && env.KAYAK_API_BASE) probes.push({
    name: 'kayak', critical: false,
    run: async (signal) => {
      const q = new URLSearchParams({ apiKey: env.KAYAK_API_KEY ?? '', searchTerm: 'Nashville' });
      await probeFetch('Kayak', `${env.KAYAK_API_BASE!.replace(/\/+$/, '')}/api/affiliate/autocomplete/v1/cars?${q}`, { headers: { accept: 'application/json', 'user-agent': 'Reach health check' } }, signal, f);
    },
  });
  return probes;
}

/** The email's lines. Probe names and safe details only. */
export function noticeLines(kind: 'alert' | 'recovered', status: HealthStatus, results: ProbeResult[], when: Date): string[] {
  const failed = results.filter(r => !r.ok);
  if (kind === 'recovered') return [`Reach is healthy again as of ${when.toISOString()}. Every check passed.`];
  return [
    `Reach is ${status === 'down' ? 'DOWN' : 'degraded'} as of ${when.toISOString()}.`,
    ...failed.map(r => `${r.name}${r.critical ? ' (critical)' : ''}: ${r.detail ?? 'failed'}`),
    "You'll hear again in 6 hours if it stays this way, and once when it recovers.",
    'Full report: GET /api/health/deep with the cron secret.',
  ];
}

