// ─── "You're in the group", and "Sam joined" ─────────────────────────────
// Testers, 2026-12-02: somebody added to a group heard nothing, and nor did
// the people already in it. No notification was ever written: adding a
// person with an account inserted the membership and returned.
//
// Called after a membership row has really been written, from every way in:
// an admin adding somebody, a group made with people in it, an invite link,
// and an invite claimed at sign-in. Telling people never undoes a join.
import type { SupabaseClient } from '@supabase/supabase-js';
import { notifyUsers, type Sender } from './notify-user.ts';

const first = (name: unknown) => String(name ?? '').trim().split(/\s+/)[0] || null;

export function listed(names: string[]): string {
  if (names.length <= 1) return names[0] ?? 'Somebody';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

export async function tellJoined(
  db: SupabaseClient,
  input: {
    groupId: string;
    joined: string[];
    /** Who added them. Null when they let themselves in with an invite. */
    by: string | null;
  },
  send: Sender | null,
): Promise<void> {
  const joined = [...new Set(input.joined.filter(Boolean))];
  if (!joined.length) return;
  try {
    const [group, members] = await Promise.all([
      db.from('groups').select('name').eq('id', input.groupId).maybeSingle(),
      db.from('group_members').select('user_id, users(name)').eq('group_id', input.groupId),
    ]);
    if (group.error || members.error) {
      console.error('[joined] could not read the group', { group: input.groupId, code: group.error?.code ?? members.error?.code });
      return;
    }
    const groupName = String(group.data?.name ?? '').trim() || 'your group';
    const rows = (members.data ?? []) as unknown as { user_id: string; users?: { name?: string | null } | { name?: string | null }[] | null }[];
    const nameOf = new Map(rows.map(r => [String(r.user_id), first((Array.isArray(r.users) ? r.users[0] : r.users)?.name)]));
    const url = `/home?group=${encodeURIComponent(input.groupId)}`;
    const adder = input.by ? nameOf.get(input.by) : null;

    await notifyUsers(db, joined, {
      kind: 'group_joined',
      title: adder ? `${adder} added you to ${groupName}` : `You're in ${groupName}`,
      body: "Open it to see who's in and what's planned.",
      url,
    }, send);

    const others = rows.map(r => String(r.user_id)).filter(id => id !== input.by && !joined.includes(id));
    await notifyUsers(db, others, {
      kind: 'group_joined',
      title: `${listed(joined.map(id => nameOf.get(id) ?? 'Somebody new'))} joined ${groupName}`,
      url,
    }, send);
  } catch (e) {
    console.error('[joined] could not tell the group', { group: input.groupId, error: e instanceof Error ? e.message : e });
  }
}
