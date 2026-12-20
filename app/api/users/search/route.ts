// ─── GET /api/users/search?q= — find somebody by name ────────────────────
// This once answered any signed-in caller with every account whose name or
// address matched, address included, two letters at a time. It was then cut
// down to people who already share a group with the caller, and testers
// could not find their friends (2026-12-02, item 4).
//
// Now: people you share a group with, from two letters; everybody else from
// three, by the start of a name, unless they have turned it off in Privacy.
// A name and a photo, never an address, and only so many searches an hour.
// Finding somebody does not put them in a group — lib/ask-to-join.ts.
import { NextRequest, NextResponse } from 'next/server';
import { requireUser, isFail } from '@/lib/auth';
import { circleOf } from '@/lib/ask-to-join';
import { allowance } from '@/lib/rate-limit';

const SEARCHES_PER_HOUR = 200;
const LIMIT = 10;

async function recent(db: import('@supabase/supabase-js').SupabaseClient, me: string) {
  const mine = await db.from('group_members').select('group_id').eq('user_id', me);
  if (mine.error) {
    console.error('[users/search] could not read your groups for recent people', { code: mine.error.code });
    return NextResponse.json({ error: 'Could not load the people you travel with' }, { status: 500 });
  }
  const groupIds = (mine.data ?? []).map(r => String(r.group_id));
  if (!groupIds.length) return NextResponse.json({ users: [] });
  const [plans, members] = await Promise.all([
    db.from('plans').select('group_id, created_at').in('group_id', groupIds).order('created_at', { ascending: false }).limit(200),
    db.from('group_members').select('group_id, user_id, users(id, name, avatar_url)').in('group_id', groupIds),
  ]);
  if (plans.error || members.error) {
    console.error('[users/search] could not read recent people', { code: plans.error?.code ?? members.error?.code });
    return NextResponse.json({ error: 'Could not load the people you travel with' }, { status: 500 });
  }
  // Groups in the order of their latest plan; groups with none after those.
  const order = [...new Set([...(plans.data ?? []).map(p => String(p.group_id)), ...groupIds])];
  const seen = new Set<string>([me]);
  const users: { id: string; name: string | null; avatar_url: string | null; knows: true }[] = [];
  for (const g of order) {
    for (const m of (members.data ?? []).filter(r => String(r.group_id) === g)) {
      const u = (Array.isArray(m.users) ? m.users[0] : m.users) as { id?: string; name?: string | null; avatar_url?: string | null } | null;
      const id = String(m.user_id);
      if (seen.has(id) || !u?.name?.trim()) continue;
      seen.add(id);
      users.push({ id, name: u.name ?? null, avatar_url: u.avatar_url ?? null, knows: true });
    }
  }
  return NextResponse.json({ users: users.slice(0, 12) });
}

export async function GET(req: NextRequest) {
  const ctx = await requireUser();
  if (isFail(ctx)) return ctx.error;

  // With nothing typed: the people you have travelled with, most recent
  // trip first (item 7). Your own circle, so nothing anybody else can't see.
  if (req.nextUrl.searchParams.get('recent') === '1') return recent(ctx.db, ctx.user.id);

  const raw = req.nextUrl.searchParams.get('q') || '';
  // PostgREST parses .or() as an expression: an unescaped comma, paren, quote
  // or backslash rewrites the filter, and % _ * are wildcards, so "___"
  // would be three letters that match everybody.
  const q = raw.trim().replace(/[,()\\%*_".:]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (q.length < 2) return NextResponse.json({ users: [] });

  const circle = await circleOf(ctx.db, ctx.user.id);
  if (!circle) {
    console.error('[users/search] could not read who the caller shares a group with');
    return NextResponse.json({ error: 'Could not search just now' }, { status: 500 });
  }

  let known: { id: string; name: string | null; avatar_url: string | null }[] = [];
  if (circle.size) {
    const { data, error } = await ctx.db.from('users').select('id, name, avatar_url')
      .in('id', [...circle]).ilike('name', `%${q}%`).limit(LIMIT);
    if (error) {
      console.error('[users/search] query failed', { code: error.code });
      return NextResponse.json({ error: 'Could not search just now' }, { status: 500 });
    }
    known = data ?? [];
  }
  const inCircle = known.map(u => ({ ...u, knows: true }));
  if (q.length < 3 || known.length >= LIMIT) return NextResponse.json({ users: inCircle });

  // Counted before it is answered. If it cannot be counted, the wider search
  // is not run: a limit that gives way is no limit on reading out names.
  const used = await allowance(ctx.db, ctx.user.id, 'people_search', SEARCHES_PER_HOUR);
  const { error: uncounted } = used.allowed
    ? await ctx.db.from('audit_logs').insert({ user_id: ctx.user.id, action: 'people_search', resource: 'users', success: true })
    : { error: null };
  if (!used.allowed || uncounted) {
    if (uncounted) console.error('[users/search] could not count the search', { code: uncounted.code });
    return NextResponse.json({ users: inCircle });
  }

  const { data: others, error: othersErr } = await ctx.db.from('users').select('id, name, avatar_url')
    .eq('findable_by_name', true).is('deletion_requested_at', null).neq('id', ctx.user.id)
    .or(`name.ilike.${q}%,name.ilike.% ${q}%`).limit(LIMIT * 2);
  // Before sql/findable-by-name-2026-12-08.sql nobody has been able to say
  // no, so nobody outside the circle is shown.
  if (othersErr) console.error('[users/search] the wider search failed — has sql/findable-by-name-2026-12-08.sql run?', { code: othersErr.code });
  const rest = (others ?? []).filter(u => !circle.has(String(u.id))).map(u => ({ ...u, knows: false }));
  return NextResponse.json({ users: [...inCircle, ...rest].slice(0, LIMIT) });
}
