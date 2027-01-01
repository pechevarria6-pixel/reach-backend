# Design refresh — 2026-12-31 (branch `design/refresh-2026-12-31`)

PR description for `REACH-DESIGN-REFRESH-2026-12-31.md`. Screenshots of Home,
the ballot and the trip card in Midnight and Daybreak, at 390×844 and at
desktop width, are linked from the owner's report.

## 1. Inventory: where colour lived, and the hard-coded colours on these screens

**Before.** One token system already existed: `PALETTE` in
`components/reach-app.jsx` held hex values for a maroon/gold dark theme and a
green/orange light theme, emitted as `--c-*` custom properties; ~1,000 call
sites use the `C.*` names. `styles/theme.css` aliased a few of them. The front
door (`app/page.tsx`), onboarding and the invite page each carried their own
copy of the old hexes. `lib/brand.ts` held a third copy for emails and the
loading state.

**Hard-coded colours in the components these screens use (before):**

| Where | Value(s) |
|---|---|
| global CSS `.hd-ov` (back button on a photo) | `rgba(0,0,0,.45)`, `#fff` |
| global CSS `.bp` (primary button) | gradient, `rgba(255,255,255,.32)` inset |
| global CSS `.av`, `.av-lg` | `white` |
| `AVATAR_COLORS` | 8 hexes |
| Home: draft banner | `rgba(108,99,255,.05)` (old indigo) |
| Home: upcoming-trip card | `#1a1060` gradient, scrims `rgba(0,0,0,.28/.78/.55)`, `white`, `rgba(255,255,255,.65/.16/.55/.92)` |
| Vote (`TripIdeas`, plan-screen vote) | veto `rgba(239,68,68,.4/.18/.08)`; ready chips `rgba(16,185,129,.15)`, `rgba(255,255,255,.08)` |
| `HEADER_CHIP` | `rgba(16,185,129,.30)`, `#ecfdf5`, `rgba(245,158,11,.32)`, `#fffbeb`, `rgba(255,255,255,.18)`, `white` |
| `WaitFace` | `#fff` |
| Plan hero | `#1a1060` gradient, `rgba(255,255,255,.15/.65)`, `white` |

Whole file, outside `PALETTE`: 102 colour literals (46 hex, 56 rgb/rgba) plus
15 `white`.

**After.** The directive's 17 tokens are written once, in `styles/theme.css`
(`:root[data-theme="light"]` Daybreak, `:root[data-theme="dark"]` Midnight).
`PALETTE`'s names are now `var(--…)` links to them; only status colours and
shadows, which the table does not cover, keep values there. The rebuilt
screens (`HomeScreen`, `TripIdeas`, `OptionRow`, `VoteDots`, `Banner`) and the
restyled shared classes hold no colour literals (enforced by
`tests/unit/design-refresh.test.ts`). The front door, onboarding, invite page
and `BRAND` now point at the same tokens.

## 2. What changed

- **Tokens and theme.** Midnight/Daybreak tokens; theme follows the device by
  default; Profile has one three-way control (Match device / Light / Dark),
  persisted; the pre-paint script stamps `data-theme` before first paint; the
  browser chrome is tinted `--bg`. `check:contrast` reads the new tokens.
- **Components.** Primary button (52px, `--primary`), quiet button, status
  chip, location chip, card, option row (select + chevron), option switch,
  progress dots, text input, bottom nav (Home, Discover, Trips, You), the SVG
  illustration banner (stars in dark, clouds in light, hidden from screen
  readers).
- **Home.** One next step: greeting, the heading from `lib/next-action.ts`,
  the active trip's card (banner, name, status chip, dates · people · budget,
  anonymous vote dots, one primary button), "Plan something new". No feeds.
  With no active trip, the input is the hero. A quiet line picks up a draft;
  a quiet link starts a night out. Vote goes straight to the ballot.
- **The ballot.** Header with trip name and "3 of 5 voted"; "Pick one. Your
  vote is anonymous."; three option rows; the lock line; "Cast my vote"
  disabled until a row is chosen; "Rule one out instead" switches to veto.
- **The trip card.** From a row's chevron: option switch, large card with
  banner, title, three highlights, price "per person, all in · estimated",
  "Your vote is anonymous", the budget line, "Vote for <name>", "Veto this
  one", and a quiet "See everything in this trip" that opens the full idea.
- **Anonymous voting.** `GET /vote`, `GET /plans/[id]` and the reminder
  route send members only how many voted, how many members, their own vote
  and vetoes, and the status (`lib/vote-anon.ts`). After everyone has voted:
  the winner only. Reminders for a vote go to everyone still to vote, never
  one named person. The organiser's notice says the winner, never counts or
  vetoes. No "X voted for Y" notice anywhere.
- **No tiers.** Saver / on budget / stretch removed from prompts, schema,
  types, ranking, copy and tests. Every option is asked to fit the budget
  (60–100% of it) and carries a short `kind` tag. One travel standard
  (`TRAVEL`) replaces the three tier rules.

## 3. What is left

- **Hard-coded colours, follow-up done (2027-01-01):** the plan header, the
  celebration, the paid/pending face, veto reds, the old indigo and gold tints
  and translucent-white fills now use tokens (101 literals → 79, about 30 of
  them the status colours in `PALETTE`). What stays on purpose: dark scrims
  and white text over photographs, avatar colours, the dark map and the
  Google mark — none is a surface that changes with the theme.
- **The Moment card** ("Memorial Day is 5 weeks away… See ideas") is not
  built: nothing in the app produces moments yet. Home shows none rather than
  an invented one.
- **The wordmark** stays in the app's top bar rather than repeating on Home.
- **Removed from Home:** Trip picks, watches, "Near you" and the upcoming
  strip (no feeds). Discover and Trips still carry their content.
- **Runoff ballots** show which ideas are still in a runoff (the list to vote
  on), which says those were level. Necessary for "the trip is chosen only by
  vote". The owner decided only the winner is ever shown (2027-01-01); the
  runoff list stays, as the ballot itself.
- **Playbook budget bands** (`lib/playbooks.ts`, `saver/fair/stretch`) are a
  city playbook's price ranges, not trip options, stored in saved playbooks;
  renaming them would orphan saved data. Not shown to members.

## 4. What did not fit the code

- **"per person, all in"**: prices are estimates (CLAUDE.md), so the card
  says "per person, all in · estimated".
- **"Fits the $420 budget"**: said only when the idea is at or under the
  budget; otherwise "About $X over the $Y budget". "All three fit the budget"
  is likewise said only when true.
- **Set-place vote ties** are settled by the organiser (existing rule), so
  once everyone has voted on a set place and it is level, the tied options
  are named to them.
- **The ballot's header** sits under the group screen's own back header, so
  there is one back control, not two.

## 5. Owner decisions (2027-01-01)

1. After everyone has voted, the group sees **only the winning trip** — never
   the totals. This is what `lib/vote-anon.ts` already does.
2. The theme control keeps **three choices: Match device, Light, Dark**.
