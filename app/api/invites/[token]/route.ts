// ─── /api/invites/[token] ────────────────────────────────────────────────
// GET  → who is inviting you, and to what (used by the /invite/[token] page
//        before sign-in, so the address is never revealed)
// POST → accept as the signed-in user
//
// The email-matching claim in lib/invites.ts covers the normal case. This
// exists for the link a person opens directly, including when they sign up
// with a different address than the one that was invited.
import { tellJoined } from '@/lib/joined-note';
import { pushSender } from '@/lib/push';
import { askedUser } from '@/lib/ask-to-join';
import { NextRequest, NextResponse } from 'next/server';
import { requireUser, isFail } from '@/lib/auth';
import { createServerClient } from '@/lib/supabase';
import { beforeJoining, afterJoining } from '@/lib/joining';

export async function GET(_req: NextRequest, { params }: { params: { token: string } }) {
  const db = createServerClient();
  const { data: invite } = await db
    .from('group_invites')
    .select('status, expires_at, group_id, groups(name, emoji), users:invited_by(name)')
    .eq('token', params.token)
    .maybeSingle();

  if (!invite) return NextResponse.json({ error: "We can't find that invite. Ask whoever sent it for a fresh link." }, { status: 404 });

  const expired = new Date(invite.expires_at).getTime() <= Date.now();
  const group = Array.isArray(invite.groups) ? invite.groups[0] : invite.groups;
  const inviter = Array.isArray(invite.users) ? invite.users[0] : invite.users;

  // Somebody signed in who is already in the group — most often because
  // signing up with the invited address claimed it (lib/invites.ts) — is
  // told they are in, not that "this invite has already been used"
  // (2026-11-06). Signed out, this is skipped and nothing changes.
  let member = false;
  const me = await requireUser().catch(() => null);
  if (me && !isFail(me)) {
    const { data: row } = await db.from('group_members').select('id')
      .eq('group_id', invite.group_id).eq('user_id', me.user.id).maybeSingle();
    member = !!row;
  }

  // Deliberately no email address in this response — the token is shareable
  // and the page is viewable before sign-in. The group's id only to a member.
  return NextResponse.json({
    member,
    groupId: member ? invite.group_id : null,
    status: expired ? 'expired' : invite.status,
    groupName: group?.name || null,
    groupEmoji: group?.emoji || null,
    invitedBy: inviter?.name || null,
  });
}

export async function POST(_req: NextRequest, { params }: { params: { token: string } }) {
  const ctx = await requireUser();
  if (isFail(ctx)) return ctx.error;

  const { data: invite } = await ctx.db
    .from('group_invites')
    .select('id, group_id, role, status, expires_at, email')
    .eq('token', params.token)
    .maybeSingle();

  if (!invite) return NextResponse.json({ error: "We can't find that invite. Ask whoever sent it for a fresh link." }, { status: 404 });
  // Asked by name: it is that person's to take, and not a link to pass on.
  const asked = askedUser(invite.email);
  if (asked && asked !== ctx.user.id) {
    return NextResponse.json({ error: 'This invitation is for somebody else. Ask whoever sent it for one of your own.' }, { status: 403 });
  }
  if (invite.status !== 'pending') {
    return NextResponse.json({ error: `This invite was already ${invite.status}` }, { status: 409 });
  }
  if (new Date(invite.expires_at).getTime() <= Date.now()) {
    const { error: expired } = await ctx.db.from('group_invites').update({ status: 'expired' }).eq('id', invite.id);
    if (expired) console.error('[invites] could not mark an invite expired', { invite: invite.id, code: expired.code });
    return NextResponse.json({ error: 'This invite has expired' }, { status: 409 });
  }

  const { data: existing } = await ctx.db
    .from('group_members').select('id')
    .eq('group_id', invite.group_id).eq('user_id', ctx.user.id).maybeSingle();

  if (!existing) {
    // Kept off whatever the trip already holds before being let in, so
    // joining never re-prices a booking somebody else has paid for.
    const prepared = await beforeJoining(ctx.db, invite.group_id, ctx.user.id);
    if (!prepared.ok) {
      console.error('[invite accept] not joined — existing bookings could not be kept off their share', { group: invite.group_id });
      return NextResponse.json({ error: prepared.error }, { status: 503 });
    }

    const { error } = await ctx.db.from('group_members').insert({
      group_id: invite.group_id,
      user_id: ctx.user.id,
      role: invite.role || 'member',
    });
    if (error && !String(error.code).startsWith('23')) {
      console.error('[invite accept] join failed', error);
      return NextResponse.json({ error: 'Could not join that group' }, { status: 500 });
    }
    await afterJoining(ctx.db, invite.group_id);
    // Not when a second tap found the row already there: the first told them.
    if (!error) await tellJoined(ctx.db, { groupId: invite.group_id, joined: [ctx.user.id], by: null }, pushSender());
  }

  // They are in the group either way — that insert above is the part that
  // matters and it is checked. An invite left reading 'pending' is a link
  // that still works after it has been used, which is worth knowing about.
  const { error: notClosed } = await ctx.db.from('group_invites').update({
    status: 'accepted',
    accepted_at: new Date().toISOString(),
    accepted_by: ctx.user.id,
  }).eq('id', invite.id);
  if (notClosed) console.error('[invite accept] invite still open after use', { invite: invite.id, code: notClosed.code });

  return NextResponse.json({ joined: true, groupId: invite.group_id });
}
