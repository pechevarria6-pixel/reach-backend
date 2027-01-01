// ─── /api/groups/[id]/members ────────────────────────────────────────────
// POST   { userId } | { email }  → add a member, or invite them if they have
//                                  no account yet
// DELETE { userId }              → remove a member (admin, or yourself)
import { NextRequest, NextResponse } from 'next/server';
import { appUrl } from '@/lib/app-url';
import { requireGroupMember, isFail } from '@/lib/auth';
import { normalizeEmail, newInviteToken, INVITE_TTL_DAYS } from '@/lib/invites';
import { sendGroupInvite } from '@/lib/email';
import { beforeJoining, afterJoining } from '@/lib/joining';
import { tellJoined } from '@/lib/joined-note';
import { circleOf, askToJoin } from '@/lib/ask-to-join';
import { normalPhone, phoneAddress, inviteText } from '@/lib/phone-invite';
import { tellWhereLeavingCompletesTheVote } from '@/lib/vote-complete';
import { announceWhereLeavingCompletesAnswers } from '@/lib/everyone-in';
import { pushSender } from '@/lib/push';
import { dressPlan } from '@/lib/vote-dress';

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const ctx = await requireGroupMember(params.id);
  if (isFail(ctx)) return ctx.error;
  if (ctx.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden — admin only' }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const email = normalizeEmail(body.email);
  const userId = typeof body.userId === 'string' ? body.userId : null;
  const supabase = ctx.db;
  if (body.phone !== undefined) return byPhone(req, supabase, params.id, ctx.user.id, body.phone);
  if (!userId && !email) {
    return NextResponse.json({ error: 'Search for somebody by name, or type their email address or phone number.' }, { status: 400 });
  }

  // ── Someone who already has an account joins immediately ───────────────
  let targetUser: { id: string } | null = null;
  if (userId) {
    const { data } = await supabase.from('users').select('id').eq('id', userId).maybeSingle();
    if (!data) return NextResponse.json({ error: 'User not found' }, { status: 404 });
    targetUser = data;
  } else {
    const { data } = await supabase.from('users').select('id').eq('email', email).maybeSingle();
    targetUser = data;
  }

  if (targetUser) {
    const { data: existing } = await supabase
      .from('group_members').select('id')
      .eq('group_id', params.id).eq('user_id', targetUser.id).maybeSingle();
    if (existing) return NextResponse.json({ error: 'Already a member' }, { status: 409 });

    // Never in a group with the person adding them: they are asked, not
    // added — by name or by email alike. An email was once let straight in
    // ("somebody who has it was given it"), which meant anybody could put any
    // account into their group and read its name and photo, split expenses
    // onto it and email it (API review, 2027-01-01).
    if (targetUser.id !== ctx.user.id) {
      const circle = await circleOf(supabase, ctx.user.id);
      if (!circle) {
        console.error('[members POST] not added — could not read who they share a group with', { group: params.id });
        return NextResponse.json({ error: "We couldn't add them just now. Try again in a moment." }, { status: 503 });
      }
      if (!circle.has(targetUser.id)) {
        const asked = await askToJoin(supabase, { groupId: params.id, by: ctx.user.id, userIds: [targetUser.id] }, pushSender());
        if (!asked) {
          console.error('[members POST] the invitation was not saved', { group: params.id });
          return NextResponse.json({ error: "That invitation didn't send. Try again in a moment." }, { status: 503 });
        }
        if (!asked.length) return NextResponse.json({ error: "We can't find that person. Invite them by email instead." }, { status: 404 });
        return NextResponse.json({ asked: true }, { status: 201 });
      }
    }

    // Whatever the trip already holds was booked without them, so they are
    // kept off it before they are let in — see lib/joining.ts.
    const prepared = await beforeJoining(supabase, params.id, targetUser.id);
    if (!prepared.ok) {
      console.error('[members POST] not added — existing bookings could not be kept off their share', { group: params.id });
      return NextResponse.json({ error: prepared.error }, { status: 503 });
    }

    const { error } = await supabase
      .from('group_members')
      .insert({ group_id: params.id, user_id: targetUser.id, role: 'member' });
    if (error) {
      console.error('[members POST] insert failed', error);
      return NextResponse.json({ error: 'Could not add that member' }, { status: 500 });
    }
    // Two people now, so no plan in this group is a solo trip any more.
    const { soloEnded } = await afterJoining(supabase, params.id);
    await tellJoined(supabase, { groupId: params.id, joined: [targetUser.id], by: ctx.user.id }, pushSender());
    return NextResponse.json({ added: true, userId: targetUser.id, soloEnded }, { status: 201 });
  }

  // ── Nobody by that address yet: invite them ────────────────────────────
  // This used to be a flat 404, so a group could only ever contain people who
  // had already signed up. The invite is claimed automatically the first time
  // they authenticate with this address.
  const { data: existingInvite } = await supabase
    .from('group_invites')
    .select('id, token, expires_at')
    .eq('group_id', params.id)
    .eq('email', email)
    .eq('status', 'pending')
    .maybeSingle();

  const token = existingInvite?.token || newInviteToken();
  let invite = existingInvite;

  if (!existingInvite) {
    const { data, error } = await supabase.from('group_invites').insert({
      group_id: params.id,
      email,
      invited_by: ctx.user.id,
      token,
      expires_at: new Date(Date.now() + INVITE_TTL_DAYS * 86400000).toISOString(),
    }).select('id, token, expires_at').single();
    if (error) {
      console.error('[members POST] invite insert failed', error);
      return NextResponse.json({ error: 'Could not create that invite' }, { status: 500 });
    }
    invite = data;
  }

  // Email delivery is best-effort. The invite is already valid without it,
  // and the caller gets a link it can share by other means.
  const base = appUrl(req);
  const acceptUrl = `${base.replace(/\/$/, '')}/invite/${token}`;
  let emailed = false;

  if (process.env.RESEND_API_KEY) {
    try {
      const [{ data: group }, { data: inviter }] = await Promise.all([
        supabase.from('groups').select('name, emoji').eq('id', params.id).single(),
        supabase.from('users').select('name').eq('id', ctx.user.id).maybeSingle(),
      ]);
      // The result, not the absence of a throw. lib/email reports a failure
      // by returning { sent: false } — it deliberately never throws into a
      // request that was doing something more important — so this said
      // emailed: true whenever the key was rejected, and the screen told
      // somebody an invitation had gone out that never left the building.
      const result = await sendGroupInvite(email, {
        groupName: group?.name || 'a group',
        groupEmoji: group?.emoji,
        inviterName: inviter?.name,
        acceptUrl,
      });
      emailed = result.sent;
      if (!result.sent) {
        console.error('[members POST] invite not sent', { reason: result.reason, detail: result.detail });
      }
    } catch (e) {
      console.error('[members POST] invite email failed', e);
    }
  }

  return NextResponse.json(
    { invited: true, email, emailed, acceptUrl, expiresAt: invite?.expires_at },
    { status: 201 }
  );
}

// A link to text, never a lookup: see lib/phone-invite.ts.
async function byPhone(req: NextRequest, db: import('@supabase/supabase-js').SupabaseClient, groupId: string, by: string, typed: unknown) {
  const phone = normalPhone(typed);
  if (!phone) {
    return NextResponse.json({ error: "That isn't a full phone number. Include the area code, like 555 123 4567, or a + and the country code.", fields: { phone: 'Include the area code.' } }, { status: 400 });
  }
  const address = phoneAddress(phone);
  const { data: open } = await db.from('group_invites').select('token')
    .eq('group_id', groupId).eq('email', address).eq('status', 'pending').maybeSingle();
  let token = open?.token as string | undefined;
  if (!token) {
    token = newInviteToken();
    const { error } = await db.from('group_invites').insert({
      group_id: groupId, email: address, invited_by: by, token,
      expires_at: new Date(Date.now() + INVITE_TTL_DAYS * 86400000).toISOString(),
    });
    if (error) {
      console.error('[members POST] could not make the invite to text', { group: groupId, code: error.code });
      return NextResponse.json({ error: "That invite didn't save. Try again in a moment." }, { status: 500 });
    }
  }
  const { data: group } = await db.from('groups').select('name').eq('id', groupId).maybeSingle();
  const link = `${appUrl(req).replace(/\/$/, '')}/invite/${token}`;
  return NextResponse.json({ texting: true, phone, link, text: inviteText({ groupName: String(group?.name ?? '').trim() || 'our group', link }) }, { status: 201 });
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const ctx = await requireGroupMember(params.id);
  if (isFail(ctx)) return ctx.error;

  const body = await req.json().catch(() => ({}));
  const targetUserId = body.userId;
  if (!targetUserId) return NextResponse.json({ error: 'userId required' }, { status: 400 });

  // Admins can remove anyone; everyone else can only remove themselves.
  if (ctx.role !== 'admin' && ctx.user.id !== targetUserId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  // Don't strand a group with no admin.
  if (ctx.role === 'admin') {
    const { data: admins } = await ctx.db
      .from('group_members').select('user_id').eq('group_id', params.id).eq('role', 'admin');
    const adminIds = (admins || []).map(a => a.user_id);
    if (adminIds.length === 1 && adminIds[0] === targetUserId) {
      return NextResponse.json(
        { error: 'Promote another admin before leaving — a group needs one.' },
        { status: 409 }
      );
    }
  }

  const { error: removed } = await ctx.db.from('group_members')
    .delete().eq('group_id', params.id).eq('user_id', targetUserId);
  if (removed) {
    console.error('[groups] could not remove the member', { group: params.id, code: removed.code });
    return NextResponse.json({ error: "We couldn't remove them just now" }, { status: 500 });
  }
  // Their vote no longer counts and nobody waits on it: if they were the
  // last one still to vote, the vote is complete now, and the organiser is
  // told as they would have been by a vote (lib/vote-complete.ts). Named as
  // the one who left, so an organiser removing them hears it too.
  // And a trip that was waiting only on them now has everybody's answers.
  // Both at once: each is a courtesy, and the person leaving waits on them.
  const send = pushSender();
  await Promise.all([
    tellWhereLeavingCompletesTheVote(ctx.db, params.id, String(targetUserId), send, dressPlan),
    announceWhereLeavingCompletesAnswers(ctx.db, params.id, String(targetUserId), send),
  ]);
  return NextResponse.json({ success: true });
}
