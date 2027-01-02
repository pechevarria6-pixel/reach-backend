// ─── POST /api/report — a fault a browser saw ───────────────────────────
// The browser half of error tracking (lib/report.ts is the server half).
// The app's screens and its error boundary send what broke here, and this
// forwards it through report(), so SENTRY_DSN never has to reach a browser.
//
// body { where: 'browser' | 'boundary', name?, message, stack?, path?, plan_id?, step? }
// → 204 always: a reporter that answers with an error is a second fault.
//
// Same-origin only, small, and tagged with a plan id and a step and nothing
// else — no names, emails, query strings (an invite link carries a token) or
// anything about a vote.
import { NextRequest, NextResponse } from 'next/server';
import { report } from '@/lib/report';

const WHERE = new Set(['browser', 'boundary']);
const cut = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');
/** A message or stack can quote an address with a token in it; long opaque strings go. */
const unkeyed = (v: string) => v.replace(/[A-Za-z0-9_-]{24,}/g, '[removed]').replace(/([?&][a-z_]*(token|key|code|secret)=)[^&\s]+/gi, '$1[removed]');

export async function POST(req: NextRequest) {
  const origin = req.headers.get('origin');
  if (origin && origin !== req.nextUrl.origin) return new NextResponse(null, { status: 204 });
  const raw = await req.text().catch(() => '');
  if (!raw || raw.length > 8000) return new NextResponse(null, { status: 204 });
  let body: Record<string, unknown>;
  try { body = JSON.parse(raw); } catch { return new NextResponse(null, { status: 204 }); }

  const where = WHERE.has(String(body.where)) ? String(body.where) : 'browser';
  const err = new Error(unkeyed(cut(body.message, 500)) || 'unknown browser error');
  err.name = cut(body.name, 60) || 'Error';
  if (typeof body.stack === 'string') err.stack = `${err.name}: ${err.message}\n${unkeyed(cut(body.stack, 3000))}`;
  // The first segment only, without a query: an invitation or quiz link
  // carries a token in its path.
  const path = `/${cut(body.path, 200).split(/[?#]/)[0].split('/')[1] ?? ''}`;

  report(err, {
    where: `client/${where}`,
    extra: { path, agent: cut(req.headers.get('user-agent'), 160) },
    tags: { plan_id: cut(body.plan_id, 40) || null, step: cut(body.step, 60) || null },
  });
  return new NextResponse(null, { status: 204 });
}
