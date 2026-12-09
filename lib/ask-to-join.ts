// ─── Asking somebody into a group ────────────────────────────────────────
// REACH-TESTER-FEEDBACK-2026-12-02, item 4: people are findable by name.
//
// Anybody's id used to be enough to put them straight into a group. That was
// tolerable while search only found people you already shared one with; with
// search open, a stranger could add anybody. So somebody you share a group
// with is added as before, and anybody else is asked: an invitation in their
// Reach notifications, and nothing happens unless they take it.
//
// The invitation is an ordinary group_invites row whose `email` is
// "user:<id>". No real address looks like that, so signing in never claims
// it (lib/invites.ts), and the group is never shown the person's address.
import type { SupabaseClient } from '@supabase/supabase-js';
import { newInviteToken, INVITE_TTL_DAYS } from './invites.ts';
import { notifyUsers, type Sender } from './notify-user.ts';

const PREFIX = 'user:';
export const askAddress = (userId: string) => `${PREFIX}${userId}`;
/** Who an invitation is for, when it was made to an account and not an address. */
export const askedUser = (email: unknown): string | null =>
  typeof email === 'string' && email.startsWith(PREFIX) ? email.slice(PREFIX.length) : null;

/** Everybody who shares a group with this person. Null when it could not be read. */
export async function circleOf(db: SupabaseClient, userId: string): Promise<Set<string> | null> {
  const mine = await db.from('group_members').select('group_id').eq('user_id', userId);
  if (mine.error) { console.error('[circle] could not read your groups', { code: mine.error.code }); return null; }
  const ids = (mine.data ?? []).map(r => r.group_id);
  if (!ids.length) return new Set();
  const all = await db.from('group_members').select('user_id').in('group_id', ids);
  if (all.error) { console.error('[circle] could not read group members', { code: all.error.code }); return null; }
  return new Set((all.data ?? []).map(r => String(r.user_id)).filter(id => id !== userId));
}

/**
 * Invites people who can be found by name. Anybody who has turned that off
 * is skipped, as if the id were nobody's. Answers with who was asked, or
 * null when it could not be saved.
 */
export async function askToJoin(
  db: SupabaseClient, p: { groupId: string; by: string; userIds: string[] }, send: Sender | null,
): Promise<string[] | null> {
  if (!p.userIds.length) return [];
  const { data: people, error } = await db.from('users').select('id')
    .in('id', p.userIds).eq('findable_by_name', true).is('deletion_requested_at', null);
  if (error) { console.error('[ask] could not check who can be asked', { code: error.code }); return null; }
  const asked: string[] = [];
  const [{ data: group }, { data: inviter }] = await Promise.all([
    db.from('groups').select('name').eq('id', p.groupId).maybeSingle(),
    db.from('users').select('name').eq('id', p.by).maybeSingle(),
  ]);
  for (const { id } of people ?? []) {
    const token = newInviteToken();
    const { error: insertErr } = await db.from('group_invites').insert({
      group_id: p.groupId, email: askAddress(id), invited_by: p.by, token,
      expires_at: new Date(Date.now() + INVITE_TTL_DAYS * 86400000).toISOString(),
    });
    // Asked already, and still waiting: once is enough, and they are not told twice.
    if (insertErr?.code === '23505') { asked.push(id); continue; }
    if (insertErr) { console.error('[ask] could not save the invitation', { group: p.groupId, code: insertErr.code }); return null; }
    asked.push(id);
    await notifyUsers(db, [id], {
      kind: 'group_invited',
      title: `${String(inviter?.name ?? '').trim() || 'Somebody'} invited you to ${String(group?.name ?? '').trim() || 'a group'}`,
      body: "Open it to join. If you don't know them, ignore it and nothing happens.",
      url: `/invite/${token}`,
    }, send);
  }
  return asked;
}
