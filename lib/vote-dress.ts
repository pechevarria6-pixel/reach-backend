// What a decided trip is given besides its name: a photograph and a map pin.
// Apart from lib/vote-settle.ts, which the unit tests load without these.
import { createServerClient } from '@/lib/supabase';
import { cachedDestinationPhoto } from '@/lib/discovery/destination-photo';
import { pinPlan } from '@/lib/trip-map';
import { within } from '@/lib/deadline';
import type { Dress } from '@/lib/vote-settle';

export const dressPlan: Dress = async plan => {
  const db = createServerClient();
  const where = [plan.destination_city, plan.destination_country].filter(Boolean).join(', ');
  if (!plan.destination_city) return;
  const photo = await within(cachedDestinationPhoto(db, where), 3000, 'the destination photo').catch(() => null);
  if (photo) {
    // Never the picture without the credit: a photograph is somebody's work.
    const { error } = await db.from('plans')
      .update({ image_url: photo.url, image_credit: photo.credit, image_source: photo.source }).eq('id', String(plan.id));
    if (error) console.error('[vote-dress] could not save the photo', { planId: plan.id, code: error.code });
  }
  await within(pinPlan(db, plan as unknown as Parameters<typeof pinPlan>[1]), 2500, 'placing the plan on the map');
};
