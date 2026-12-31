// The AI key was revoked on 2026-12-19 and the scheduled check stayed green.
// The request that meets the refusal now sends the alert itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { alertKeyRefused, ALERT_EVERY_HOURS } from '../../lib/observe/key-alert.ts';

function fakeDb(recent: unknown[] | null, readError: unknown = null) {
  const inserted: unknown[] = [];
  const chain: any = {
    select: () => chain, eq: () => chain, gte: () => chain,
    limit: async () => ({ data: recent, error: readError }),
    insert: async (row: unknown) => { inserted.push(row); return { error: null }; },
  };
  return { db: { from: () => chain } as any, inserted };
}

test('the first refusal sends an alert and records it', async () => {
  const { db, inserted } = fakeDb([]);
  const sent: unknown[] = [];
  const r = await alertKeyRefused(db, { userId: 'u', provider: 'Anthropic', detail: 'd' }, new Date(), async f => { sent.push(f); return { sent: true }; });
  assert.equal(r, 'sent');
  assert.equal(sent.length, 1);
  assert.equal((inserted[0] as any).action, 'key_refused_alert');
});

test('a second refusal inside the window sends nothing', async () => {
  const { db } = fakeDb([{ id: 1 }]);
  let calls = 0;
  const r = await alertKeyRefused(db, { userId: 'u', provider: 'Anthropic', detail: 'd' }, new Date(), async () => { calls++; return { sent: true }; });
  assert.equal(r, 'recent');
  assert.equal(calls, 0);
  assert.equal(ALERT_EVERY_HOURS, 6);
});

test('if the log cannot be read, it sends anyway', async () => {
  const { db } = fakeDb(null, { code: 'x' });
  const r = await alertKeyRefused(db, { userId: 'u', provider: 'Anthropic', detail: 'd' }, new Date(), async () => ({ sent: true }));
  assert.equal(r, 'sent');
});

test('both of generate\'s our-side failures raise the alert', () => {
  const src = readFileSync('app/api/trips/generate/route.ts', 'utf8');
  assert.equal(src.match(/if \(status === 503\) await alertKeyRefused\(/g)?.length, 2);
});
