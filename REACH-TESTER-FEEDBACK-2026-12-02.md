# REACH — Tester Feedback Directive (2026-12-02)

Save in the repo root next to the other REACH-*.md directives. Standing rules still apply: Reach never charges the group a fee or markup; never automate logins or scrape booking platforms; redirect-first when a platform exists; say "priced", never "costed".

## How to work this list

1. For each item, reproduce or locate the behavior in code first and report what you found before changing anything.
2. Fix P0 items first, one commit per item, with a test that fails before the fix and passes after.
3. For P1 and P2, propose the change (files touched, schema or API impact) and wait for approval on anything that alters the schema or a user-facing flow.
4. Items under "Needs Peter's answer" are not to be built until answered.

## P0 — Broken behavior (bugs)

### 1. Pricing is wrong in the booking stages
- Symptom: prices shown during the booking steps are incorrect or inconsistent.
- Do: trace the price from source (provider quote) through per-person split to each booking screen. Find where totals, per-person amounts, or currency/rounding diverge between steps. Report the root cause before fixing.
- Done when: the same trip shows the same total and per-person amount on every booking screen, and a test covers the split math (uneven splits, rounding remainder).

### 2. Quiz is asked again after it was already completed
- Symptom: a user who finished the quiz is sent back through it when planning a trip.
- Do: find where quiz completion is stored and where the trip-planning flow checks it. Likely a missing or per-trip completion flag, or state lost between sessions.
- Done when: a completed quiz is never re-prompted; the user can still choose to retake or edit answers from settings or the trip screen.

### 3. No notification when someone is added to a group
- Symptom: users added to a group get no notification.
- Do: check whether the event fires, whether a notification record is created, and whether delivery (push/in-app) fails. Report which stage breaks.
- Done when: the added user gets a notification, and existing members see that someone joined.

### 4. People do not appear in search
- Symptom: searching for a person returns nothing even though they have an account.
- Do: check the search query, indexing of new accounts, and any privacy or filter condition excluding them.
- Done when: an existing user is findable by name, with a test covering a newly created account.

## P1 — Flow changes

### 5. Voting only — no one picks the trip unilaterally
- Remove any control that lets a single member select the trip for the group. Members vote; the trip is chosen by the vote result.
- Define and surface the rule for closing a vote and for ties (propose one and wait for approval).

### 6. Booking and reservations should go through Reach
- Problem: too much of the booking and reservation work is still left to each individual.
- Do: audit every point where the user is sent off to book on their own. List them in a table: step, what the user must do today, which lane could handle it inside Reach (native lane, AGENT lane, redirect).
- Constraint: this must stay consistent with the standing rules above (no automated logins, no scraping, redirect-first where a platform exists). Propose the plan before building.

### 7. Adding people: phone number, name, and remembered friends
- Add members by phone number or by name.
- Suggest people from the user's previous trips when creating a group or adding members.
- Depends on item 4 (search) being fixed first.

### 8. Date range selection
- Problem: there are redundant date range selectors and the flow is not intuitive.
- Do: list every place a date range is entered. Collapse to a single selector per flow, carry the chosen dates forward instead of asking again.

### 9. Input errors must be explained
- Any invalid input must show which field is wrong, why, and how to fix it, next to the field, in plain language. No silent failures and no generic "something went wrong".
- Do: audit all forms and the API validation errors behind them; make sure server-side validation messages reach the UI.

## P2 — Enhancements

### 10. Per-person amount shown as a budget
- Present the per-person number as a budget for each member rather than a bare "costing each of you" figure. Wording uses "priced"/"budget", never "costed".

### 11. Hotel visuals
- Each hotel option shows photos so the group can see what it looks like before voting.
- Photos must come from a licensed provider feed or API, not scraping.

### 12. Flexible flight dates for lower prices
- Offer a flexible-dates option (for example plus or minus a few days) and show the cheaper alternatives alongside the original dates.

### 13. Adjustable radius
- Let the user adjust the search radius with a control instead of a fixed value.

## Needs Peter's answer before building

- Item 13: radius of what — destination distance from home, activities/restaurants around the lodging, or finding nearby people?
- Item 11: the note was cut off ("what each hotel looks like and how to ..."). How to what — get there, book it, something else?
- Item 10: is "budget" only a label change, or should each member set their own budget cap that filters options?
- Item 5: how does a vote close — deadline, majority reached, or organizer closes it? What breaks a tie?
