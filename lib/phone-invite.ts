// ─── Inviting somebody by phone number ──────────────────────────────────
// REACH-TESTER-FEEDBACK-2026-12-02, item 7. Reach sends no texts, so the
// invitation is a link the person adding them texts from their own phone.
//
// The number is never matched against accounts. People gave Reach their
// number for airlines, not so they could be looked up by it, and saying
// whether a number belongs to somebody would tell a stranger that it does.
// Whoever opens the link and signs in joins, as with any invite link.
//
// Kept as an ordinary group_invites row whose `email` is "phone:+<digits>",
// which no address matches, so signing in never claims it (lib/invites.ts).

const PREFIX = 'phone:';

/** "+15551234567" from what was typed, or null when it is not a phone number. Ten digits is a US number. */
export function normalPhone(typed: unknown): string | null {
  if (typeof typed !== 'string') return null;
  const t = typed.trim();
  if (!/^\+?[\d\s().-]+$/.test(t)) return null;
  const typedDigits = t.replace(/\D/g, '');
  // All one digit is a placeholder, checked before a country code is added to it.
  if (/^(\d)\1+$/.test(typedDigits)) return null;
  const digits = !t.startsWith('+') && typedDigits.length === 10 ? `1${typedDigits}` : typedDigits;
  if (digits.length < 8 || digits.length > 15) return null;
  return `+${digits}`;
}

export const phoneAddress = (phone: string) => `${PREFIX}${phone}`;

/** The number an invite was texted to, or null. */
export const phoneOf = (email: unknown): string | null =>
  typeof email === 'string' && email.startsWith(PREFIX) ? email.slice(PREFIX.length) : null;

/** How an invite by text is shown to the group: the last four digits only. */
export const phoneShown = (phone: string) => `Invited by text · •••${phone.slice(-4)}`;

/** The message the person adding them sends from their own phone. */
export function inviteText(p: { groupName: string; link: string }): string {
  return `Join ${p.groupName} on Reach so we can plan together: ${p.link}`;
}

/** An sms: link that opens the phone's own messages app with the text filled in. */
export function smsHref(phone: string, body: string): string {
  // "?&body=" is the form both iPhone and Android read.
  return `sms:${phone}?&body=${encodeURIComponent(body)}`;
}
