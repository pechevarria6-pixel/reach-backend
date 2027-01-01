// REACH-DESIGN-REFRESH-2026-12-31: the checks the directive asks for.
//   1. The voting UI never renders a member's name.
//   2. A member's vote response carries no voter ids and no per-option
//      counts while voting is open.
//   3. No option is labelled Saver or Stretch, and no tier field is rendered.
//   4. The theme choice persists, and both themes render (every token, at
//      the contrast the directive computed).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { memberVoteView, LEAKY_FIELDS } from '../../lib/vote-anon.ts';
import { THEME_SCRIPT, THEME_CHOICES, DEFAULT_THEME, THEME_KEY } from '../../lib/brand.ts';

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const APP = read('components/reach-app.jsx');
function fn(name: string): string {
  const at = APP.indexOf(`function ${name}(`);
  assert.ok(at >= 0, `${name} is in the app`);
  const end = APP.indexOf('\nfunction ', at + 10);
  return APP.slice(at, end < 0 ? undefined : end);
}

// ── 1. The voting UI never renders a member's name ───────────────────────

test('the ballot and trip card read no member names, faces or who-voted lists', () => {
  const ballot = fn('TripIdeas');
  for (const leak of [/\bum\?*\.?\[/, /<WaitFaces/, /stillToVote/, /\.people\b/, /v\.counts/, /v\.vetoes\b/, /v\.leader/, /namesList\(/, /<Av\b|<AvCluster/]) {
    assert.doesNotMatch(ballot, leak, `ballot: ${leak}`);
  }
  assert.match(ballot, /Pick one\. Your vote is anonymous\./);
  assert.match(ballot, /The group only sees the winning trip\./);
  assert.match(ballot, /Votes stay private\./);
  assert.match(ballot, /Your vote is anonymous/);
});

test('the vote dots are tied to nobody: one per member, filled for the first N', () => {
  const dots = fn('VoteDots');
  assert.match(dots, /aria-hidden="true"/);
  assert.match(dots, /className=\{i<voted\?"in":""\}/);
  assert.doesNotMatch(dots, /userId|name|um\[/);
});

test('Home shows how many have voted, never who', () => {
  const home = fn('HomeScreen');
  assert.match(home, /\{tally\.voted\} of \{tally\.members\} have voted/);
  assert.match(home, /Votes are anonymous/);
  assert.doesNotMatch(home, /stillToVote|<WaitFaces|kind="vote"/);
});

test('the set-place vote on the plan screen shows counts, then the winner — no bars, no per-option numbers', () => {
  const plan = fn('PlanDetailScreen');
  const vote = plan.slice(plan.indexOf('atab==="vote"&&!plan.hasIdeas'), plan.indexOf('atab==="budget"'));
  assert.doesNotMatch(vote, /pb-f|vote\{v!==1|plan\.votes\[/);
  assert.doesNotMatch(vote, /<WaitFaces/);
  assert.match(vote, /have voted\. Votes are anonymous\./);
});

test('no screen or notice says who voted for what', () => {
  assert.doesNotMatch(APP, /voted for \$\{option\}/);
  const settle = read('lib/vote-settle.ts');
  assert.doesNotMatch(settle, /are level\. One more vote/);
  assert.doesNotMatch(settle, /The vote was a tie, so the cheaper one wins/);
});

// ── 2. The vote response to a member ─────────────────────────────────────

test('memberVoteView: while open, only the count, the members, your own choice', () => {
  const open = memberVoteView({ voted: 3, total: 5, myVote: 'Asheville', myVetoes: ['Outer Banks'], leader: 'Asheville', tied: [] });
  assert.deepEqual(open, { voted: 3, members: 5, everyoneVoted: false, myVote: 'Asheville', myVetoes: ['Outer Banks'], winner: null, tied: [] });
  for (const k of LEAKY_FIELDS) assert.ok(!(k in open), k);
  // A tie while open is not said either.
  assert.deepEqual(memberVoteView({ voted: 2, total: 5, myVote: null, myVetoes: [], leader: null, tied: ['A', 'B'] }).tied, []);
});

test('memberVoteView: once everyone has voted, the winner only', () => {
  const done = memberVoteView({ voted: 5, total: 5, myVote: 'A', myVetoes: [], leader: 'A', tied: [] });
  assert.equal(done.winner, 'A');
  assert.deepEqual(done.tied, []);
  const level = memberVoteView({ voted: 4, total: 4, myVote: 'A', myVetoes: [], leader: null, tied: ['A', 'B'] });
  assert.equal(level.winner, null);
  assert.deepEqual(level.tied, ['A', 'B'], 'a level vote on a set place is the organiser\'s to settle');
});

test('the vote route answers members through memberVoteView, with no tally, ids or names', () => {
  const route = read('app/api/plans/[planId]/vote/route.ts');
  const get = route.slice(route.indexOf('export async function GET'));
  const body = get.slice(get.lastIndexOf('return NextResponse.json({'));
  assert.match(body, /\.\.\.memberVoteView\(/);
  const sent = body.replace(/\.\.\.memberVoteView\([^)]*\)/, '');
  for (const k of ['tally', 'counts', 'vetoes', 'leader', 'stillToVote', 'people', 'total']) {
    assert.doesNotMatch(sent, new RegExp(`(^|[\\s{,])${k}:`), `GET /vote must not send ${k}`);
  }
  assert.doesNotMatch(body, /how:/, 'how a vote was settled is not said');
});

test('the plan route sends how many voted, never votes by option', () => {
  const route = read('app/api/plans/[planId]/route.ts');
  const get = route.slice(route.indexOf('export async function GET'), route.indexOf('export async function PATCH'));
  const body = get.slice(get.indexOf('return NextResponse.json({'));
  assert.match(body, /votedCount: totalVotes/);
  assert.doesNotMatch(body, /votes: tally/);
  assert.match(get, /winnerOnly\(/, 'the saved result keeps the winner only');
});

test('the reminder route names nobody for a vote, and reminds nobody one by one', () => {
  const route = read('app/api/plans/[planId]/notify/route.ts');
  assert.match(route, /if \(kind\.data === 'vote'\) \{[\s\S]*?done: [\s\S]*?total: [\s\S]*?\}\);/);
  assert.match(route, /if \(kind === 'vote' && target\)/);
  assert.match(route, /kind === 'vote' \? \{ nudgedCount:/);
});

// ── 3. Three different trips, not three price points ─────────────────────

test('no option is labelled Saver or Stretch, and no tier field is rendered', () => {
  // Loyalty programmes have tiers of their own; those lines are not options.
  const lines = APP.split('\n')
    .filter(l => !/^\s*(\/\/|\/\*|\{\/\*|\*)/.test(l))
    .filter(l => !/loy|Loyalty|bad-tier|"Tier \(optional\)"|No tier recorded/.test(l));
  for (const raw of lines) {
    // The CSS keyword is layout, not a price.
    const l = raw.replace(/align-?items:\s*"?stretch"?/gi, '');
    // "Stretch" as a label, or a quoted tier value; "a stretch of dates" is not one.
    assert.doesNotMatch(l, /\bsaver\b|on_budget|\bon budget\b|\.tier\b|\btier:/i, raw.trim().slice(0, 120));
    assert.doesNotMatch(l, /\bStretch\b|["'`]stretch["'`]|a stretch\./, raw.trim().slice(0, 120));
  }
  for (const f of ['app/api/trips/generate/route.ts', 'lib/away-lines.ts', 'lib/trip-vote.ts', 'lib/generation-rules.ts', 'app/api/trips/preview/route.ts']) {
    const src = read(f).split('\n').filter(l => !l.trim().startsWith('//'));
    assert.doesNotMatch(src.join('\n'), /['"`](saver|stretch|on_budget)['"`]|TIER_TRAVEL|TIERS\b/, f);
  }
});

test('the ballot row shows the price and a kind tag, named for what the trip is', () => {
  const row = fn('OptionRow');
  assert.match(row, /\$\{price\} each/);
  assert.match(row, /className="r-tag">\{kind\}/);
});

test('every option is asked to fit the budget', () => {
  const gen = read('app/api/trips/generate/route.ts');
  assert.match(gen, /Three different trips, not three price points\. Every option must fit the\s+budget/);
  assert.doesNotMatch(gen, /effectiveBudget \* 1\.15/, 'nothing priced above the budget on purpose');
});

// ── 4. Themes ────────────────────────────────────────────────────────────

const TOKENS = ['bg', 'surface', 'surface-selected', 'chrome', 'line', 'line-strong', 'control-outline', 'ink', 'ink-muted',
  'accent', 'accent-ink', 'primary', 'on-primary', 'sky', 'ridge-far', 'ridge-near', 'building'];
const css = read('styles/theme.css');
function block(sel: string) {
  const at = css.indexOf(sel);
  const b = css.slice(css.indexOf('{', at), css.indexOf('}', at));
  const out: Record<string, string> = {};
  for (const m of b.matchAll(/--([\w-]+):\s*(#[0-9A-Fa-f]{6})/g)) out[m[1]] = m[2].toUpperCase();
  return out;
}
const DAYBREAK = block(':root[data-theme="light"]');
const MIDNIGHT = block(':root[data-theme="dark"]');

test('both themes define every token, with the directive\'s values', () => {
  for (const t of TOKENS) {
    assert.ok(DAYBREAK[t], `Daybreak --${t}`);
    assert.ok(MIDNIGHT[t], `Midnight --${t}`);
  }
  assert.equal(MIDNIGHT.bg, '#0F1B36');
  assert.equal(DAYBREAK.bg, '#FBF5E6');
  assert.equal(DAYBREAK.primary, '#14213D', 'navy, never gold, as a fill on the light ground');
  assert.equal(DAYBREAK['accent-ink'], '#8A6410');
});

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test('text clears 4.5:1 and control outlines 3:1, in both themes', () => {
  for (const [name, t] of [['Midnight', MIDNIGHT], ['Daybreak', DAYBREAK]] as const) {
    for (const [fg, bgs] of [['ink', ['bg', 'surface']], ['ink-muted', ['bg', 'surface', 'surface-selected']],
      ['accent-ink', ['bg', 'surface', 'surface-selected']]] as const) {
      for (const bg of bgs) assert.ok(ratio(t[fg], t[bg]) >= 4.5, `${name} ${fg} on ${bg}: ${ratio(t[fg], t[bg]).toFixed(2)}`);
    }
    assert.ok(ratio(t['on-primary'], t.primary) >= 4.5, `${name} on-primary`);
    for (const bg of ['bg', 'surface']) {
      assert.ok(ratio(t['control-outline'], t[bg]) >= 3, `${name} control-outline on ${bg}: ${ratio(t['control-outline'], t[bg]).toFixed(2)}`);
    }
  }
});

function runScript(stored: string | null, deviceDark: boolean, throws = false): string | null {
  let set: string | null = null;
  const g = globalThis as Record<string, unknown>;
  const saved = { localStorage: g.localStorage, window: g.window, document: g.document };
  g.localStorage = { getItem: (k: string) => { if (throws) throw new Error('private'); return k === THEME_KEY ? stored : null; } };
  g.window = { matchMedia: (q: string) => ({ matches: deviceDark && q.includes('dark') }) };
  g.document = { documentElement: { setAttribute: (k: string, v: string) => { if (k === 'data-theme') set = v; } } };
  try { new Function(THEME_SCRIPT)(); } finally { Object.assign(g, saved); }
  return set;
}

test('the pre-paint script: a stored choice wins, otherwise the device decides', () => {
  assert.equal(runScript('dark', false), 'dark');
  assert.equal(runScript('light', true), 'light');
  assert.equal(runScript('system', true), 'dark');
  assert.equal(runScript('system', false), 'light');
  assert.equal(runScript(null, true), 'dark', 'nothing stored follows the device');
  assert.equal(runScript(null, false), 'light');
  assert.equal(runScript(null, true, true), 'light', 'storage that throws still stamps a theme');
  assert.equal(DEFAULT_THEME, 'system');
  assert.deepEqual([...THEME_CHOICES], ['system', 'light', 'dark']);
});

test('the choice is persisted, offered as three, and the shell runs the script before paint', () => {
  assert.match(APP, /const chooseTheme=t=>\{\s*if\(!THEME_CHOICES\.includes\(t\)\)return;\s*setThemeChoice\(t\);\s*try\{localStorage\.setItem\(THEME_KEY,t\);\}catch\(e\)\{\}/);
  assert.match(APP, /\{ v: "system", label: "Match device" \},\s*\{ v: "light", label: "Light" \},\s*\{ v: "dark", label: "Dark" \}/);
  assert.match(fn('ProfileScreen'), /role="radiogroup" aria-label="Theme"/);
  const layout = read('app/layout.tsx');
  assert.match(layout, /<script dangerouslySetInnerHTML=\{\{ __html: THEME_SCRIPT \}\} \/>/);
});

test('components hold no hard-coded colours in the refreshed screens', () => {
  const HEX = /#[0-9a-fA-F]{3,8}\b|rgba?\(|"white"|"#fff"/;
  for (const name of ['HomeScreen', 'TripIdeas', 'OptionRow', 'VoteDots', 'Banner', 'Celebration']) {
    assert.doesNotMatch(fn(name).replace(/\/\/.*$/gm, ''), HEX, name);
  }
  // The plan header: the selected surface and the status chip, no gradient.
  const plan = fn('PlanDetailScreen');
  const hero = plan.slice(plan.indexOf('background:"var(--surface-selected)",padding:"calc(18px'), plan.indexOf('<div style={{display:"flex",borderBottom:'));
  assert.ok(hero.length > 100);
  assert.doesNotMatch(hero, HEX, 'plan header');
  // What is left on purpose: dark scrims and white text over photographs,
  // avatar colours, the dark map and the Google mark — none of them a
  // surface that changes with the theme.
  assert.doesNotMatch(APP, /#1a1060|rgba\(108,99,255|rgba\(212,168,67|rgba\(239,68,68|#064E3B/, 'old-palette leftovers');
  // The app's colour names are links to theme.css, not values.
  const palette = APP.slice(APP.indexOf('const PALETTE = {'), APP.indexOf('const THEME_KEY'));
  for (const name of ['bg', 's1', 't1', 't2', 'accent', 'accentText', 'onAccent', 'border', 'navBg']) {
    assert.match(palette, new RegExp(`\\b${name}: "var\\(--`), name);
  }
});

test('ideas are priced for the trip\'s own budget when the request names none', () => {
  // Found live 2027-01-01: a $600 trip was priced for the $2,000 fallback.
  const gen = read('app/api/trips/generate/route.ts');
  assert.match(gen, /budget_cents'\)/);
  assert.match(gen, /planBudget = Math\.round\(Number\(row\.budget_cents\) \/ 100\)/);
  assert.match(gen, /return budgetPerPerson\s*\|\| planBudget\s*\|\|/);
});

test('Home shows trips picked from what the person likes, under the one next step', () => {
  const home = fn('HomeScreen');
  assert.match(home, /<TripPicks push=\{push\} userLocation=\{userLocation\} toast=\{toast\} groups=\{groups\}\/>/);
  assert.ok(home.indexOf('<TripPicks') > home.indexOf('className="r-card"'), 'below the active trip card');
});
