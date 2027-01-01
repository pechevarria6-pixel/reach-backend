// NOTE: this is the original single-charge payment path. The live flow is
// collect-then-approve via /api/plans/[planId]/funding, which the app calls
// instead. It is kept because it is a public API surface, but it must not
// disagree with funding about what a member owes.
import { NextRequest, NextResponse } from 'next/server';
import { requirePlanMember, groupMemberIds, isFail } from '@/lib/auth';
import { shareFor } from '@/lib/money';
import { stripe } from '@/lib/stripe';
import { z } from 'zod';
import { refusal } from '@/lib/field-errors';
import { paymentsPaused, pausedAnswer } from '@/lib/rail/kill-switch';

const Schema = z.object({
  plan_id: z.string().uuid(),
  split_method: z.enum(['personal', 'wallet', 'split']),
});

// POST /api/payments — create Stripe PaymentIntent
export async function POST(req: NextRequest) {
  // The payments kill switch covers every route that can start a charge.
  if (paymentsPaused()) { const p = pausedAnswer(); return NextResponse.json(p.body, { status: p.status }); }
  // safeParse, not parse: a throw here surfaces as an opaque 500 and the
  // client cannot tell bad input from a server fault.
  const parsed = Schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { ...refusal(parsed.error), details: parsed.error.flatten() },
      { status: 400 }
    );
  }
  const body = parsed.data;

  const ctx = await requirePlanMember(body.plan_id);
  if (isFail(ctx)) return ctx.error;
  const { db: supabase, plan } = ctx;

  const { data: user } = await supabase
    .from('users').select('id, email, name, stripe_customer_id, is_minor').eq('id', ctx.user.id).single();
  if (!user) return NextResponse.json({ error: 'User not found' }, { status: 404 });
  if (user.is_minor) return NextResponse.json({ error: 'Payments not available for users under 13' }, { status: 403 });

  // Prevent double charging
  const { data: existing } = await supabase
    // Reads `payments` deliberately: this route owns that table. It is the
    // legacy path, replaced by /api/plans/[id]/funding which writes
    // contributions, and nothing in the client calls it. Kept coherent
    // rather than half-removed.
    .from('payments').select('stripe_payment_intent_id, status').eq('plan_id', body.plan_id).eq('user_id', user.id).eq('status', 'succeeded').single();
  if (existing) return NextResponse.json({ error: 'Already paid' }, { status: 409 });

  // Get or create Stripe customer. A customer saved while Stripe was in test
  // mode does not exist in live mode (and the other way round): Stripe
  // answers resource_missing, and a fresh one is made in the mode in use.
  let customerId = user.stripe_customer_id;
  if (customerId) {
    try { await stripe.customers.retrieve(customerId); }
    catch (e) {
      if ((e as { code?: string })?.code === 'resource_missing') {
        console.error('[payments] the saved Stripe customer is not in this mode — making a new one', { user: user.id });
        customerId = null;
      } else throw e;
    }
  }
  if (!customerId) {
    const customer = await stripe.customers.create({
      email: user.email, name: user.name || undefined,
      metadata: { clerk_id: ctx.user.clerk_id, supabase_user_id: user.id },
    });
    customerId = customer.id;
    const { error: linked } = await supabase.from('users').update({ stripe_customer_id: customerId }).eq('id', user.id);
    if (linked) console.error('[payments] created a Stripe customer but could not save the id — the next payment will make another', { user: user.id, code: linked.code });
  }

  // This charged the entire plan budget to whoever called it, so a four-person
  // trip billed each member for the full trip. Charge one even share instead,
  // matching how /funding splits the same plan.
  const memberIds = await groupMemberIds(supabase, plan.group_id as string);
  const amountCents = shareFor(Number(plan.budget_cents) || 0, memberIds, user.id);

  if (amountCents < 50) {
    return NextResponse.json(
      { error: 'Plan budget is too small to charge a share' }, { status: 400 }
    );
  }

  const requiresMFA = amountCents > 50000; // $500

  // Create PaymentIntent — secret key stays server-side.
  //
  // Keyed, like /funding, so two requests in the same instant cannot make
  // two intents for one share. This route is the legacy path and nothing in
  // the client calls it, which is not a reason to leave a charge unguarded:
  // it is reachable, and an endpoint that can take somebody's money gets the
  // same care as the one that does.
  const intent = await stripe.paymentIntents.create({
    amount: amountCents,
    currency: 'usd',
    // Card only, named: with neither this nor automatic_payment_methods,
    // Stripe defaults to the account's automatic methods, which can include
    // Klarna — and the owner decided no buy-now-pay-later (2026-11-08).
    payment_method_types: ['card'],
    customer: customerId,
    payment_method_options: { card: { request_three_d_secure: requiresMFA ? 'any' : 'automatic' } },
    setup_future_usage: 'on_session',
    metadata: { plan_id: body.plan_id, user_id: user.id, clerk_id: ctx.user.clerk_id, split_method: body.split_method },
    description: `Reach: ${plan.title}`,
    receipt_email: user.email,
    statement_descriptor_suffix: 'REACH TRAVEL',
  }, { idempotencyKey: `reach_payment_${body.plan_id}_${user.id}_${amountCents}` });

  // Record pending payment
  const { error: logged } = await supabase.from('payments').insert({
    plan_id: body.plan_id, user_id: user.id,
    stripe_payment_intent_id: intent.id,
    amount_cents: amountCents, currency: 'usd',
    status: 'pending', split_method: body.split_method,
  });
  // The intent exists at Stripe either way. Without this row nothing here
  // knows the payment was ever started, so the webhook that confirms it will
  // have nothing to update — loud, because the money is already in flight.
  if (logged) console.error('[payments] a Stripe intent exists with no payment row', { intent: intent.id, code: logged.code });

  // An audit trail that loses entries silently is how nine plans once

  // vanished with nothing to read afterwards. Never fails the request; it

  // does have to leave a mark.

  const { error: audit } = await supabase.from('audit_logs').insert({
    user_id: user.id, action: 'payment_initiated', resource: 'payments', success: true,
    metadata: { stripe_pi: intent.id, amount_cents: amountCents, plan_id: body.plan_id },
  });
  if (audit) console.error('[audit] could not record payment_initiated', { code: audit.code });

  // Return client_secret — browser uses this with Stripe.js
  return NextResponse.json({ client_secret: intent.client_secret, payment_intent_id: intent.id, requires_mfa: requiresMFA });
}
