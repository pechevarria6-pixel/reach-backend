// ─── What a member may see of a vote ─────────────────────────────────────
// REACH-DESIGN-REFRESH-2026-12-31, rule 1: voting is anonymous. Nothing a
// member can read says who voted for what. While the vote is open a member
// gets only how many have voted, how many there are, their own choice (and
// their own vetoes) and the status. No per-option counts, no leader, no tie,
// no list of who has or has not voted.
//
// Once everyone has voted, only the winner: the owner decided (2027-01-01)
// that totals are never shown, after the vote as well. A level vote on a set place names
// the options level at the top, because the organiser settles it.
//
// Every response that reaches a member goes through this, so a new field
// cannot leak by being added to a tally somewhere upstream.

export interface MemberVoteInput {
  voted: number;
  total: number;
  myVote: string | null;
  myVetoes: string[];
  /** The option ahead, and the options level at the top — held back until
   *  everyone has voted. */
  leader?: string | null;
  tied?: string[];
}

export interface MemberVoteView {
  voted: number;
  members: number;
  everyoneVoted: boolean;
  myVote: string | null;
  myVetoes: string[];
  /** Once everyone has voted: the option that won. Null before. */
  winner: string | null;
  /** Once everyone has voted on a set place and it is level: the options to
   *  settle between (the organiser's call). Empty before. */
  tied: string[];
}

export function memberVoteView(v: MemberVoteInput): MemberVoteView {
  const everyoneVoted = v.total > 0 && v.voted >= v.total;
  return {
    voted: v.voted,
    members: v.total,
    everyoneVoted,
    myVote: v.myVote ?? null,
    myVetoes: [...(v.myVetoes ?? [])],
    winner: everyoneVoted ? (v.leader ?? null) : null,
    tied: everyoneVoted && !v.leader ? [...(v.tied ?? [])] : [],
  };
}

/** Field names that would say how the group is leaning or who voted. A test
 *  holds every member-facing vote response to this list. */
export const LEAKY_FIELDS = [
  'tally', 'counts', 'vetoes', 'leader', 'stillToVote', 'people', 'votes', 'notVoted', 'totalVotes',
] as const;
