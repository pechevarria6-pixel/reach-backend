// ─── Where in the app a browser fault happened: ids and step names only ─
// Used by components/error-reporter.tsx; here so it can be tested.

/** The plan and step a fault happened on, from the address: ids only. */
export function whereAmI(loc: Pick<Location, 'pathname' | 'search'>): { plan_id: string | null; step: string } {
  const q = new URLSearchParams(loc.search);
  const id = ['plan', 'planId', 'vote'].map(k => q.get(k)).find(v => v && /^[0-9a-f-]{36}$/i.test(v)) ?? null;
  const tab = q.get('tab');
  // The first path segment only: /invite/<token> and /quiz/<code> carry secrets.
  const section = loc.pathname.split('/')[1] || 'home';
  const step = [section, tab && /^[a-z_-]{1,20}$/i.test(tab) ? tab : null].filter(Boolean).join(':');
  return { plan_id: id, step: step.slice(0, 60) };
}
