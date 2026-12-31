# REACH-DESIGN-REFRESH-2026-12-31

For Claude Code. Save this file in the repo root beside the other `REACH-*.md` directives and read all of it before changing anything.

## What to do

Apply the new Reach look to the app in two themes, dark and light, and rebuild three screens to match the approved designs: Home, the vote, and the trip card.

The owner's bar: attractive and approachable to the end user, and easy to use. Reach should always feel welcoming, fun and warm.

Designs (owner-only link, six artboards, dark row and light row): https://claude.ai/artifact/AbvE8cbpdwRG5ab4ZwUAaY
Everything needed to build is written below. Trip names, people and prices in the designs are sample data.

## Rules that do not bend

1. **Voting is anonymous.** No screen, API response, notification or analytics event that a member can see says who voted for what. While voting is open, show only how many have voted ("3 of 5 have voted"). Do not show per-option counts while voting is open.
2. **Reach is not a group chat.** No message threads, chat bubbles, typing indicators or member-to-member messages on these screens.
3. **Three different trips, not three price points.** Remove Saver, Fair and Stretch, and any other tier naming, from UI copy, generation prompts, types and tests. Each option is named for what it is (a place or an idea). All three should fit the group's budget.
4. **One primary action per screen.** Everything else is quiet.
5. Existing rules still hold: the vocabulary guard, "priced" and never "costed", the per-person amount is shown as the budget, the trip is chosen only by vote, and Reach adds no fees.

## Themes

Two themes share every component: **Midnight** (dark) and **Daybreak** (light). Define the tokens once as CSS custom properties and use them everywhere. No hard-coded colors in components.

| Token | Midnight (dark) | Daybreak (light) | Use |
|---|---|---|---|
| `--bg` | `#0F1B36` | `#FBF5E6` | Page ground |
| `--surface` | `#1A2A4F` | `#FFFFFF` | Cards, option rows |
| `--surface-selected` | `#22335C` | `#FDF0CC` | Selected option row |
| `--chrome` | `#14244A` | `#FFFDF7` | Bottom nav, inputs |
| `--line` | `#2B3F70` | `#E8DCBD` | Hairlines, card borders |
| `--line-strong` | `#3A4F82` | `#D9CBA6` | Input and chip borders |
| `--control-outline` | `#6A80B6` | `#6F7BA0` | Unselected radio rings, outline pills |
| `--ink` | `#FBF3DC` | `#14213D` | Text |
| `--ink-muted` | `#B3BEDA` | `#55607A` | Secondary text |
| `--accent` | `#E3B755` | `#E9A320` | Decorative gold fills: sun, progress dots |
| `--accent-ink` | `#E3B755` | `#8A6410` | Gold used as text, icon or border |
| `--primary` | `#E3B755` | `#14213D` | Primary button, selected pill |
| `--on-primary` | `#0F1B36` | `#FBF5E6` | Text on primary |
| `--sky` | `#22335C` | `#FCE7B8` | Illustration sky |
| `--ridge-far` | `#2C4275` | `#9AAAD0` | Illustration far ridge |
| `--ridge-near` | `#3A5490` | `#5F78AE` | Illustration near ridge |
| `--building` | `#14244A` | `#2A3B6B` | Illustration buildings |

Light theme rule: gold is never text and never a button fill on the light ground, because it fails contrast. Gold text uses `--accent-ink`. Buttons use `--primary`, which is navy in light.

Contrast, computed (WCAG ratio):

| Pair | Midnight | Daybreak |
|---|---|---|
| `--ink` on `--bg` / `--surface` | 15.4 / 12.7 | 14.7 / 16.0 |
| `--ink-muted` on `--bg` / `--surface` / `--surface-selected` | 9.2 / 7.6 / 6.7 | 5.8 / 6.3 / 5.5 |
| `--accent-ink` on `--bg` / `--surface` / `--surface-selected` | 9.1 / 7.5 / 6.6 | 4.9 / 5.4 / 4.7 |
| `--on-primary` on `--primary` | 9.1 | 14.7 |
| `--control-outline` on `--bg` / `--surface` | 4.4 / 3.6 | 3.8 / 4.2 |

Text stays at 4.5:1 or better. Control outlines stay at 3:1 or better.

### Choosing the theme

- Default follows the device (`prefers-color-scheme`).
- Profile gets one control with three choices: Match device, Light, Dark. Persist the choice.
- Set `data-theme` on `<html>` before first paint so there is no flash, and set `<meta name="theme-color">` to `--bg`.

### Type and shape

- Fraunces 600 for screen headings, trip names and prices. Inter 400, 500 and 600 for everything else. Both should already load through `next/font`; confirm.
- Sizes: screen heading 28 to 30 at 1.15 line height, card title 22, option name 20, body 14 to 15, small 13, never under 12.
- Radius: 24 for cards, 20 for option rows and secondary cards, 16 for buttons, inputs and pills, 22 for chips.
- Touch targets are 44px or larger. Primary button is 52px tall and full width.

## Components

- **Primary button**: `--primary` fill, `--on-primary` text, 16/600.
- **Quiet button**: text only, `--ink`, 14/500, 44px tall.
- **Status chip**: 12/600, `--accent-ink` text and 1px `--accent-ink` border ("Voting").
- **Location chip**: 44px outline pill with a pin icon.
- **Card**: `--surface`, radius 24, 14 to 16 padding.
- **Option row**: a card holding two buttons. The main button selects (radio ring, name, one-line description, "$410 each" plus a kind tag in `--accent-ink`). The chevron button opens the trip card. Selected: 2px `--accent-ink` border, `--surface-selected`, filled ring.
- **Option switch**: three equal pills, 48px tall, one per trip name. Selected pill uses `--primary`.
- **Progress dots**: one dot per member, filled for each vote in. Dots are never tied to a person.
- **Text input**: 48px, `--chrome`, `--line-strong` border, placeholder in `--ink-muted`.
- **Bottom nav**: Home, Discover, Trips, You. Active item in `--accent-ink`. 48px targets.
- **Illustration banner**: flat layered ridges and a sun, drawn in SVG with the illustration tokens. Stars in dark, clouds in light. Decorative, so hide it from screen readers.

## Screens

### 1. Home: one next step

Top to bottom: wordmark and location chip; a greeting line; one heading that states the next step ("Your crew is waiting on your vote."); the active trip card; at most one Moment card with a "See ideas" link; a "Plan something new" input; bottom nav.

The trip card holds the illustration, trip name, status chip, "dates · people · budget $420 each", progress dots with "3 of 5 have voted" and "Votes are anonymous", and one primary button whose label is the next action.

- Home shows no feeds.
- The heading and the button label come from the same next-action logic the plan screen already uses. Restyle it; do not write a second copy.
- With no active trip, the "Plan something new" input becomes the hero.

### 2. The vote: private ballot

Header with back, trip name and "3 of 5 voted". Heading "Pick one. Your vote is anonymous." Subline "The group only sees the winning trip." Three option rows. A lock line: "Votes stay private. All three fit the budget." Primary button "Cast my vote", disabled until a row is selected. Quiet button "Rule one out instead" for the veto.

### 3. The trip card

Opened from a row's chevron. Header as above. Heading "Three ways to go. Tap the one you'd pick." Option switch with the three trip names. One large card: illustration, title, three highlights with check icons, the price "per person, all in", a lock with "Your vote is anonymous", and "Fits the $420 budget. Reach adds no fees." Primary button "Vote for Asheville" (the selected trip's name). Quiet button "Veto this one".

## Voting data

- Check what the vote endpoints return to members today. While voting is open they may return only: how many have voted, how many members there are, the caller's own choice, and the voting status. No voter ids per option and no per-option counts.
- Check client state, notifications and analytics events for the same leak and remove it.
- Do not change who can vote or when. The existing gate and the membership check stay.

## Work plan

Work on a branch named `design/refresh-2026-12-31`. Do not merge to `main` or deploy until the owner approves the screenshots. Do not touch payments, bookings or the Stripe mode.

1. **Inventory.** Find where colors and themes live now and list every hard-coded color in the components these screens use. Done when the list is in the PR description.
2. **Tokens and theme control.** Add the token table and the three-way theme control. Done when both themes switch with no flash and no component holds a hard-coded color.
3. **Components.** Build or restyle the components above. Done when each renders correctly in both themes.
4. **Screens.** Home, the ballot, the trip card. Done when they match the designs at 390 by 844 and hold up on desktop.
5. **Voting and options.** Enforce anonymity in data and UI, and remove tier naming from UI, prompts, types and tests. Done when the checks below pass.
6. **Check and report.**

## Checks

- `npm run verify` and the e2e suite pass.
- New or updated tests: the voting UI never renders a member's name; the vote response to a member carries no voter ids and no per-option counts while voting is open; no option is labeled Saver or Stretch and no tier field is rendered; the theme choice persists and both themes render.
- Screenshots of the three screens in both themes, at 390 by 844 and at desktop width, attached to the PR.
- Report what changed, what is left, and anything in this file that did not fit the code.

## Open questions for the owner

Do not decide these yourself.

1. After everyone has voted, show the totals for each trip, or only the winning trip? Until answered, show only the winner.
2. Wording of the three theme choices in Profile. Until answered, use Match device, Light and Dark.
