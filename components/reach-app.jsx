import { useState, useEffect, useRef } from "react";
import { formatDates, nightsBetween, toDateOrNull } from "@/lib/dates";
import { itineraryDays } from "@/lib/itinerary";
import { namesList } from "@/lib/group-answers";
import { shownTitle, isOrganiser, waitingTripIn } from "@/lib/trip-vote";
import { lockedIn, bookedBy } from "@/lib/itinerary-change";
import { itemsFromRows, typeForKind, itemNote } from "@/lib/contracts/itinerary-item";
import { lineWhen, labelWithClock, whenSaid } from "@/lib/line-when";
import { planSections, daysAway, today, countdown, groupSchedule, byName, monthGrid, monthLabel, monthOf, addMonths, weekBars, nextAfter, tripTiming, isLive, dayWhere } from "@/lib/calendar";
// The two page colours the browser chrome is tinted with, shared with the
// shell so the toggle and the no-flash script cannot disagree.
import { SURFACE, DEFAULT_THEME, THEME_CHOICES } from "@/lib/brand";
import { ownPhoto } from "@/lib/avatar";
// Pilot instrumentation (REACH-PILOT-GATE-2026-11-08 A7): the organiser's
// post-trip debrief and "When did you last see this group in person?".
import DebriefForm from "@/components/pilot/DebriefForm";
import ReconnectionQuestion from "@/components/pilot/ReconnectionQuestion";
import { checkoutState, itemTitle, bookedClaim, bookedWording, supportMailto, refundWords, termsFor, namesMe, SUPPORT_EMAIL, PRICE_CHECK_WORDS, bookEverythingLabel, moneyChip, shareDueCents } from "@/lib/checkout";
import { approveOutcome, nextStepFor, stillProblems } from "@/lib/booking/approve-outcome";
import { bookingFactsFrom } from "@/lib/contracts/booking";
import { afterRebuild, afterAwayRebuild } from "@/lib/itinerary-rebuild";
import { awayLines, awayCardRows, oldIdeaLines, previewFlying, rowOf } from "@/lib/away-lines";
import { ticketSources } from "@/lib/tickets";
import { findLinks } from "@/lib/find-links";
import { pollWhileVisible } from "@/lib/poll";
import { dateRangeProblem } from "@/lib/field-errors";
import { normalPhone, smsHref } from "@/lib/phone-invite";
import { byDay, dearestDay, linesYoureOff, lineCosts, budgetSplit, budgetLine } from "@/lib/budget";
import { fetchWithin, isTimeout, stalled } from "@/lib/deadline";
import { groupPills, categoryGroup } from "@/lib/discovery/category";
import { upcomingSections, dayRoll, capSections, rowsIn, milesOf } from "@/lib/discovery/upcoming";
import { kindWord, withKindWord } from "@/lib/discovery/kind-word";
import { priceLabel } from "@/lib/discovery/price-label";
import { createPlanSteps } from "@/lib/create-plan-steps";
import { picksFrom, seedFromPick } from "@/lib/contracts/trip-pick";
import { howIsIt, climateLine, bestMonthsLine, climateCredit, fahrenheitFirst, climateIsFor, CLIMATE_CREDIT, CLIMATE_SOURCE_URL } from "@/lib/climate";
import { ideaClimateFrom } from "@/lib/contracts/idea-climate";
import { pushState, turnOnPush, forgetThisDevice, registerServiceWorker } from "@/lib/push-client";
import { walletsToKeep } from "@/lib/offline-trips";
import { answersFromGoal, summarise, modeFromGoal } from "@/lib/goal";
import { stepsFor, stepCounter } from "@/lib/quiz-steps";
import { waitingFor, planStandsLine, failureFrom, datesTally, voteHeading, tieWords, waitRefusal, changeRefusal, planCalled } from "@/lib/plan-words";
import { QUIZ_SCREENS, QUIZ_COUNT_WORD, needsDone, onOptionPress, stepAfter } from "@/lib/quiz-screens";
import { mayGoAhead as mayGoAheadRule, organiserWaitCopy } from "@/lib/group-answers";
import { offeredNoGos, isWeatherNoGo, savedWeatherNoGo, CLIMATE_CHECKS_ENABLED, CANT_CHECK_WEATHER } from "@/lib/weather-no-go";
import { RESULT_COPY, EVERYTHING_COPY, DIALS, DIAL_COPY, dialLabel, headline, Q2_TILES, DIETARY, DISLIKES, DRINKS, SEATING, NOT_DRINKING, revealCards, publicProfile, shareCode, answersFromV2, hasV2Answers, applyDialOverride } from "@/lib/traveler-profile";
import { quizFromMe, withinQuietPeriod } from "@/lib/contracts/traveler-profile";
import { knownFromProfile, carry } from "@/lib/profile-carry";
import { pickDrip, localKey } from "@/lib/drip";
import { departureFrom, airportMismatch, airportForCity } from "@/lib/airports";
import { isJourney } from "@/lib/travel-slot";
import { bookingTracker } from "@/lib/plan-steps";
import { getNextAction } from "@/lib/next-action";
import { lockInReport } from "@/lib/integrity/lock-in";
import { parityOf, directLink, CHEAPER_DIRECTLY } from "@/lib/integrity/price-parity";
import { confirmQuestion, BOOKED_IT } from "@/lib/integrity/redirect-words";
import { readTableAnswer, feeSaid, holdLeft, leftSaid, callShown, callWords, timeLabel, tableControls, answerShown, bookItCovers } from "@/lib/reservations/table-screen";
import { buildIcs } from "@/lib/ics";
import { inTimeOrder, bookingFor, referenceLine, whereOf, calendarEvents, calendarFileName, moneyLines, celebrationTitle, claimWasFirst, celebratedKey, bookedDetail, bookedContacts, bookedForMe, celebrationDue, mapEmptyLine } from "@/lib/booked-trip";
import { kindOf as planKind } from "@/lib/one-active";
import { bringAlongNote, tripHolds, notOnSentence } from "@/lib/joining";
import { facesShown, othersPending, nudgeOutcome, waitWords, retryAfter, askNote as askNoteFor } from "@/lib/group-wait";
import { nameFor, lineWords, openLines, settleHeadline, pendingWords, settledWords, nextBlockedWords, CLOSE_PENDING_LINE, dollars as settleDollars, venmoHref, hasWayToPay, lineKeyPart, settleRefusal, closeSettleLine, CLOSE_SCORES, SETTLE_FOOTER } from "@/lib/settle-view";
import Sheet from "@/components/Sheet";
import { haptic, prefersReducedMotion, revertWords } from "@/lib/feel";
import { createUndoQueue, UNDO_MS } from "@/lib/undo";
import { away as awayOf } from "@/lib/away";

// ─── Design tokens ───────────────────────────────────────────────────────
// The single source of truth for colour. Anything hardcoded in a style block
// is a bug: the file used to carry three different golds (#D4A843, #D4AF37,
// #C49A38) plus leftovers from an earlier indigo palette, so the same element
// changed shade depending on which screen drew it.
//
// Every name below resolves to a CSS custom property rather than a hex value,
// so the ~1,000 call sites never need to know which theme is showing. The real
// values live in PALETTE and are swapped by setting data-theme on <html>,
// which repaints the whole app without a re-render.
//
// Contrast is measured against `bg` for body surfaces and `s2` for cards.
// Every text pairing below clears 4.5:1 in BOTH themes.
const TOKENS = [
  "page", "bg", "s1", "s2", "s3", "border", "borderLight",
  "accent", "accentDeep", "accentHover", "accentDim", "accentBorder",
  // `accent` is the gold FILL and stays bright in both themes so buttons keep
  // their identity. `accentText` is gold used AS TEXT, and has to darken in
  // the light theme: #D4A843 on white is 2.0:1 and unreadable.
  "accentText", "onAccent", "onGreen",
  "green", "greenDim", "amber", "amberDim", "red", "redDim", "blue", "blueDim",
  "t1", "t2", "t3", "t4",
  // Surfaces that are translucent or shadowed, and so cannot be a flat token.
  "navBg", "overlay", "cardShadow", "cardShadowHover", "accentGlow",
  // Texture: a paper grain on the ground, and the hairline highlight along
  // the top edge of anything raised. Both sit behind content, so neither
  // can change how readable a word is.
  "grain", "edgeHi",
  "accentGlowHover", "focusRing", "frameShadow", "frameGlow",
];

const C = Object.fromEntries(
  TOKENS.map(t => [t, `var(--c-${t.replace(/[A-Z]/g, m => "-" + m.toLowerCase())})`])
);

const PALETTE = {
  // REACH-DESIGN-REFRESH-2026-12-31: the colours are written once, as the
  // Midnight/Daybreak custom properties in styles/theme.css. The names below
  // are the app's long-standing aliases for them, so the ~1,000 call sites
  // re-skin without each knowing the theme. Only the status colours and the
  // effects that are not in the directive's table carry values here.
  // scripts/check-contrast.mjs resolves the var() links against theme.css.
  // ── Daybreak (light) ────────────────────────────────────────────────────
  light: {
    page: "var(--bg)", bg: "var(--bg)",
    s1: "var(--surface)", s2: "var(--surface)", s3: "var(--surface-selected)",
    border: "var(--line)", borderLight: "var(--line-strong)",
    // The action colour. Gold in Midnight, navy in Daybreak (gold fails as a
    // fill on the light ground). Decorative gold is var(--accent) directly.
    accent: "var(--primary)", accentDeep: "var(--primary)",
    accentHover: "color-mix(in srgb, var(--primary) 88%, var(--bg))",
    accentDim: "color-mix(in srgb, var(--accent-ink) 14%, transparent)",
    accentBorder: "color-mix(in srgb, var(--accent-ink) 40%, transparent)",
    accentText: "var(--accent-ink)",
    onAccent: "var(--on-primary)",
    t1: "var(--ink)", t2: "var(--ink-muted)", t3: "var(--ink-muted)", t4: "var(--ink-muted)",
    navBg: "var(--chrome)",
    edgeHi: "transparent", grain: "none",
    onGreen: "#FFFFFF",
    green: "#2F7D43", greenDim: "rgba(47,125,67,0.12)",
    amber: "#6F4B00", amberDim: "rgba(111,75,0,0.12)",
    red: "#B3261E", redDim: "rgba(179,38,30,0.10)",
    blue: "#1E62C4", blueDim: "rgba(30,98,196,0.10)",
    overlay: "rgba(20,33,61,0.45)",
    cardShadow: "0 1px 2px rgba(20,33,61,0.06), 0 4px 14px rgba(20,33,61,0.06)",
    cardShadowHover: "0 10px 28px rgba(20,33,61,0.12)",
    accentGlow: "none", accentGlowHover: "0 6px 18px rgba(20,33,61,0.18)",
    focusRing: "rgba(138,100,16,0.35)",
    frameShadow: "0 60px 140px rgba(20,33,61,0.20)",
    frameGlow: "rgba(233,163,32,0.10)",
  },

  // ── Midnight (dark) ─────────────────────────────────────────────────────
  dark: {
    page: "var(--bg)", bg: "var(--bg)",
    s1: "var(--surface)", s2: "var(--surface)", s3: "var(--surface-selected)",
    border: "var(--line)", borderLight: "var(--line-strong)",
    // The action colour. Gold in Midnight, navy in Daybreak (gold fails as a
    // fill on the light ground). Decorative gold is var(--accent) directly.
    accent: "var(--primary)", accentDeep: "var(--primary)",
    accentHover: "color-mix(in srgb, var(--primary) 88%, var(--bg))",
    accentDim: "color-mix(in srgb, var(--accent-ink) 14%, transparent)",
    accentBorder: "color-mix(in srgb, var(--accent-ink) 40%, transparent)",
    accentText: "var(--accent-ink)",
    onAccent: "var(--on-primary)",
    t1: "var(--ink)", t2: "var(--ink-muted)", t3: "var(--ink-muted)", t4: "var(--ink-muted)",
    navBg: "var(--chrome)",
    edgeHi: "transparent", grain: "none",
    onGreen: "#0C2A17",
    green: "#7FC79A", greenDim: "rgba(127,199,154,0.14)",
    amber: "#E8B04D", amberDim: "rgba(232,176,77,0.14)",
    red: "#F08A8A", redDim: "rgba(240,138,138,0.14)",
    blue: "#8DB4E8", blueDim: "rgba(141,180,232,0.14)",
    overlay: "rgba(6,12,28,0.72)",
    cardShadow: "0 2px 10px rgba(0,0,0,0.25)",
    cardShadowHover: "0 8px 26px rgba(0,0,0,0.35)",
    accentGlow: "none", accentGlowHover: "0 6px 20px rgba(227,183,85,0.22)",
    focusRing: "rgba(227,183,85,0.40)",
    frameShadow: "0 80px 200px rgba(0,0,0,.8)",
    frameGlow: "rgba(227,183,85,0.08)",
  },
};


// The type scale, in rem so it follows the reader's own text size. Discover
// measured fourteen sizes, half of them half-pixels, all fixed in px — so a
// phone set to large text changed nothing. Nothing here is under .75rem.
const T = {
  largeTitle: { fontFamily: "var(--font-display)", fontSize: "2.125rem", lineHeight: 1.1, fontWeight: 400 },
  title2: { fontFamily: "var(--font-display)", fontSize: "1.375rem", lineHeight: 1.2, fontWeight: 400 },
  title3: { fontFamily: "var(--font-display)", fontSize: "1.25rem", lineHeight: 1.25, fontWeight: 400 },
  headline: { fontFamily: "var(--font-body)", fontSize: "1.0625rem", lineHeight: 1.3, fontWeight: 600 },
  body: { fontFamily: "var(--font-body)", fontSize: "1.0625rem", lineHeight: 1.45, fontWeight: 400 },
  subhead: { fontFamily: "var(--font-body)", fontSize: ".9375rem", lineHeight: 1.4, fontWeight: 500 },
  footnote: { fontFamily: "var(--font-body)", fontSize: ".8125rem", lineHeight: 1.4, fontWeight: 400 },
  caption: { fontFamily: "var(--font-body)", fontSize: ".75rem", lineHeight: 1.3, fontWeight: 500 },
};
// REF6 is the app's face: maroon and gold. Light is the alternative, not the
// starting point. DEFAULT_THEME lives in lib/brand.ts so the shell agrees.
// Must match the key the no-flash script in app/layout.tsx reads.
const THEME_KEY = "reach-theme";
// The three theme choices, in Profile's order.
const THEME_OPTIONS = [
  { v: "system", label: "Match device" },
  { v: "light", label: "Light" },
  { v: "dark", label: "Dark" },
];

// One of these opens Home each day, the accent word carrying the colour.
// Each asks about a person, not a feature: the app exists to get somebody in
// front of somebody else. Nothing here promises what the app cannot do.
const GREETING_QUESTIONS = [
  { before: "Who's on your ", word: "mind", after: " today?" },
  { before: "Who are you ", word: "showing up", after: " for today?" },
  { before: "Who's overdue for a good ", word: "night out", after: "?" },
  { before: "Who have you been ", word: "meaning", after: " to see?" },
  { before: "Who would make this week ", word: "better", after: "?" },
];

// Days since the epoch. The same for everybody on the same day, and it cannot
// drift between two renders the way a random pick would.
const dayIndex = (now = new Date()) =>
  Math.floor((now.getTime() - now.getTimezoneOffset() * 60000) / 86400000);

// kebab-cases the token names to match the var() references built above.
const paletteVars = theme =>
  Object.entries(PALETTE[theme])
    .map(([k, v]) => `--c-${k.replace(/[A-Z]/g, m => "-" + m.toLowerCase())}:${v};`)
    .join("");

const THEME_CSS = `
:root{color-scheme:light;${paletteVars("light")}}
:root[data-theme="dark"]{color-scheme:dark;${paletteVars("dark")}}
`;

const CSS = `
${THEME_CSS}
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0;-webkit-tap-highlight-color:transparent;}
body{background:${C.page};background-image:${C.grain};display:flex;justify-content:center;min-height:100vh;font-family:var(--font-body);color:${C.t1};-webkit-font-smoothing:antialiased;}
/* Inline styles don't inherit a font, which is why the family string was
   repeated dozens of times across the file. Set it once for every control. */
button,input,textarea,select{font-family:inherit;font-size:inherit;color:inherit;}
button{min-height:44px;}
/* Small pill buttons and icon-only controls opt out of the 44px floor but
   keep a generous tap area via padding. */
.bsm,.nb-btn,.cb{min-height:0;}
/* The app used to be a fixed 393x852 bezel with no media queries at all, so
   on an actual phone the frame was wider than the viewport and taller than
   the screen: it overflowed sideways and got clipped at the bottom. Phones
   now get the real viewport; the decorative frame is a desktop affordance. */
.aw{width:100%;max-width:520px;min-height:100dvh;background:${C.bg};background-image:${C.grain};position:relative;display:flex;flex-direction:column;overflow:hidden;
  padding-top:env(safe-area-inset-top);}
@media (min-width:560px) and (min-height:900px){
  body{padding:20px 0 40px;}
  .aw{width:393px;max-width:393px;height:852px;min-height:0;border-radius:50px;padding-top:0;
    border:1.5px solid ${C.accentBorder};
    box-shadow:${C.frameShadow},0 0 80px ${C.frameGlow};}
}
.sb{display:flex;justify-content:space-between;align-items:center;padding:10px 18px;min-height:64px;flex-shrink:0;font-size:12px;font-weight:600;color:${C.t2};letter-spacing:.02em;background:${C.bg};}
.sb-fake{display:none;}
@media (min-width:560px) and (min-height:900px){.sb-fake{display:inline;}}
@media (max-width:559px){.sb{justify-content:center;}}
.sb-logo{font-family:var(--font-display);font-size:22px;color:${C.accentText};letter-spacing:-.01em;line-height:1;}
/* The white circle holding the reaching hands, exactly as REF6 has it. White
   in both themes: it is the logo's own ground, not a surface. */
.sb-mark{width:40px;height:40px;border-radius:50%;background:var(--surface);border:1px solid ${C.border};display:flex;align-items:center;justify-content:center;flex-shrink:0;overflow:hidden;}
.sb-mark img{width:70%;height:auto;display:block;}
.sb-left{display:flex;align-items:center;gap:10px;}
.sb-right{display:flex;align-items:center;gap:4px;}
/* 44px targets on a 64px bar, per the accessibility rule. */
.sb-act{width:44px;height:44px;min-height:44px;display:flex;align-items:center;justify-content:center;background:none;border:none;cursor:pointer;color:${C.accentText};border-radius:12px;transition:background .15s;}
.sb-act:hover{background:${C.accentDim};}
.ma{flex:1;overflow:hidden;position:relative;}
.sc{position:absolute;inset:0;overflow-y:auto;overflow-x:hidden;scrollbar-width:none;-webkit-overflow-scrolling:touch;overscroll-behavior-y:contain;padding-bottom:calc(90px + env(safe-area-inset-bottom));}
.sc::-webkit-scrollbar{display:none;}
.nb{position:absolute;bottom:0;left:0;right:0;display:flex;align-items:center;background:${C.navBg};backdrop-filter:blur(24px);-webkit-backdrop-filter:blur(24px);border-top:1px solid ${C.accentBorder};padding:10px 0 max(24px,env(safe-area-inset-bottom));z-index:100;}
.nb-btn{flex:1;display:flex;flex-direction:column;align-items:center;gap:3px;background:none;border:none;cursor:pointer;font-family:var(--font-body);font-size:min(.75rem,14px);font-weight:500;color:${C.t2};transition:color .15s;padding:4px 0;}
.nb-btn.active{color:${C.accentText};font-weight:600;}
.nb-btn svg{width:22px;height:22px;transition:transform .15s;}
.nb-btn.active svg{transform:translateY(-1px);}
.nb-dot{width:4px;height:4px;border-radius:50%;background:${C.accent};margin:0 auto;opacity:0;transition:opacity .15s;}
.nb-btn.active .nb-dot{opacity:1;}
.pt{font-family:var(--font-display);font-size:30px;color:${C.t1};line-height:1.1;}
.hd{padding:8px 20px 16px;flex-shrink:0;}
.hd-row{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:44px;}
.hd-back{display:inline-flex;align-items:center;gap:4px;background:none;border:none;cursor:pointer;color:${C.t2};font-size:13px;font-weight:500;padding:10px 14px 10px 0;margin-left:-2px;transition:color .15s;flex-shrink:0;}
.hd-back:hover{color:${C.t1};}
.hd-back:active{opacity:.6;}
.hd-back svg{width:18px;height:18px;}
.hd-ov{position:absolute;top:calc(16px + env(safe-area-inset-top));left:16px;width:44px;height:44px;border-radius:50%;background:rgba(0,0,0,.45);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border:none;cursor:pointer;display:flex;align-items:center;justify-content:center;color:#fff;z-index:10;}
.hd-ov:active{transform:scale(.94);}
.sl{font-size:12.5px;font-weight:600;letter-spacing:0;text-transform:none;color:${C.t2};}
.card{background:linear-gradient(145deg,${C.s1},${C.s2});border:1px solid ${C.border};border-radius:24px;overflow:hidden;transition:all .2s;cursor:pointer;box-shadow:${C.cardShadow},inset 0 1px 0 ${C.edgeHi};}
.card:hover{border-color:${C.accentBorder};transform:translateY(-2px);box-shadow:${C.cardShadowHover};}
.card:active{transform:scale(.98);}
.pill{display:inline-flex;align-items:center;gap:4px;padding:4px 11px;border-radius:20px;font-size:11.5px;font-weight:600;}
.pill-g{background:${C.greenDim};color:${C.green};}
.pill-a{background:${C.amberDim};color:${C.amber};}
.pill-r{background:${C.redDim};color:${C.red};}
.pill-p{background:${C.accentDim};color:${C.accentText};}
.pill-m{background:${C.s3};color:${C.t2};}
.bp{width:100%;min-height:52px;padding:16px 20px;background:linear-gradient(135deg,${C.accentDeep},${C.accent});color:${C.onAccent};border:none;border-radius:18px;font-family:var(--font-body);font-size:15px;font-weight:600;cursor:pointer;transition:all .2s;letter-spacing:.01em;box-shadow:${C.accentGlow},inset 0 1px 0 rgba(255,255,255,.32);}
.bp:hover{transform:translateY(-1px);box-shadow:${C.accentGlowHover};}
.bp:active{transform:scale(.98);}
.bp:disabled{opacity:.35;cursor:not-allowed;}
.bs{width:100%;padding:15px 20px;background:${C.s2};color:${C.t1};border:1px solid ${C.border};border-radius:18px;font-family:var(--font-body);font-size:15px;font-weight:500;cursor:pointer;transition:border-color .15s;}
.bs:hover{border-color:${C.borderLight};}
.bsm{padding:7px 14px;border-radius:10px;font-family:var(--font-body);font-size:12px;font-weight:600;cursor:pointer;border:none;transition:opacity .15s;}
.bsm:hover{opacity:.85;}
.bsm-p{background:${C.accent};color:${C.onAccent};}
.bsm-g{background:${C.s3};color:${C.t2};}
.bsm-r{background:${C.redDim};color:${C.red};}
.bsm-gr{background:${C.greenDim};color:${C.green};}
.inp{width:100%;padding:15px 16px;background:${C.s2};border:1.5px solid ${C.border};border-radius:16px;color:${C.t1};font-family:var(--font-body);font-size:14px;outline:none;transition:all .2s;}
.inp:focus{border-color:${C.accentText};box-shadow:0 0 0 3px ${C.focusRing};background:${C.s1};}
/* Keyboard focus was visible on text inputs and nowhere else: not on buttons,
   cards, nav or the two bare inputs that set outline:none with no replacement.
   Anyone navigating by keyboard had no idea where they were. :focus-visible
   keeps it off mouse clicks. */
:focus-visible{outline:2px solid ${C.accentText};outline-offset:2px;border-radius:6px;}
button:focus-visible,.card:focus-visible,[role="button"]:focus-visible{outline:2px solid ${C.accentText};outline-offset:3px;}
.inp:focus-visible{outline:none;}
/* Respect someone who has asked their system for less movement. Spinners,
   slide-ups and the progress bar all animate by default. */
@media (prefers-reduced-motion:reduce){
  *,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;
    transition-duration:.01ms!important;scroll-behavior:auto!important;}
}
.inp::placeholder{color:${C.t3};}
.ov{position:absolute;inset:0;background:${C.overlay};backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);z-index:200;display:flex;align-items:flex-end;animation:fi .2s ease;}
.sh{width:100%;max-height:90%;background:${C.s1};background-image:${C.grain};border-radius:28px 28px 0 0;border-top:1px solid ${C.border};box-shadow:inset 0 1px 0 ${C.edgeHi};overflow-y:auto;scrollbar-width:none;animation:su .2s cubic-bezier(.32,.72,0,1);padding-bottom:30px;outline:none;}
.sh::-webkit-scrollbar{display:none;}
.sh-hdl{width:36px;height:4px;border-radius:2px;background:${C.border};margin:12px auto 0;}
/* The handle is what a thumb drags down (components/Sheet.jsx): a strip
   tall enough to catch, that never scrolls the page under it. */
.sh-drag{padding:0 0 10px;margin-bottom:-4px;touch-action:none;cursor:grab;}
.sh-drag:active{cursor:grabbing;}
/* Undo, beside what it undoes, for as long as it can still be undone. */
.toast-undo{display:flex;align-items:center;justify-content:space-between;gap:12px;text-align:left;
  animation:ti .3s ease,to .3s ease ${(UNDO_MS-300)/1000}s forwards;}
.toast-undo button{background:none;border:none;color:inherit;font:inherit;font-weight:700;text-decoration:underline;cursor:pointer;padding:4px 2px;flex-shrink:0;}
.toast-warn{background:${C.amberDim};color:${C.t1};border:1px solid ${C.amber};}
/* The pin that drops when something is booked, paid or joined. */
.pin-drop{display:inline-block;color:${C.accent};transform-origin:50% 100%;animation:pindrop .55s cubic-bezier(.3,1.4,.5,1) both;}
.pin-drop-shadow{display:block;width:14px;height:4px;margin:2px auto 0;border-radius:50%;background:${C.accent};opacity:.35;animation:pinshadow .55s ease both;}
/* Discover. A card is one control: it gives under a press, and under
   reduced motion only its fill changes. Text is clamped with an ellipsis,
   never cut with .slice(). */
.dsc-press{transition:transform .12s ease,background-color .12s ease;}
.dsc-press:active{transform:scale(.98);background-color:${C.s2}!important;}
.dsc-fade{animation:fi .15s ease both;}
.dsc-clamp2{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:break-word;}
.dsc-roll::-webkit-scrollbar{display:none;}
.sr-only{position:absolute!important;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0;}
@media (prefers-reduced-motion:reduce){
  .dsc-press:active{transform:none;}
  .dsc-fade{animation:none;}
}
/* What is coming, drawn where it will be, while it is worked out. */
.skel{background:${C.s2};border:1px solid ${C.border};border-radius:20px;overflow:hidden;position:relative;}
.skel-bar{background:${C.s3};border-radius:6px;height:12px;}
.skel::after{content:"";position:absolute;inset:0;transform:translateX(-100%);
  background:linear-gradient(90deg,transparent,${C.edgeHi},transparent);animation:shimmer 1.4s ease-in-out infinite;}
@media (prefers-reduced-motion:reduce){
  .skel::after{display:none;}
  .pin-drop,.pin-drop-shadow{animation:none;}
}
.sh-hdr{padding:20px 20px 16px;border-bottom:1px solid ${C.border};display:flex;align-items:center;justify-content:space-between;}
.sh-ttl{font-size:17px;font-weight:600;color:${C.t1};}
.toast{position:absolute;top:70px;left:16px;right:16px;background:${C.green};color:${C.onGreen};border-radius:14px;padding:12px 16px;font-size:13px;font-weight:600;z-index:500;text-align:center;animation:ti .3s ease,to .3s ease 2.2s forwards;}
.ri{display:flex;align-items:center;gap:13px;padding:15px 20px;cursor:pointer;transition:background .1s;}
.ri:hover{background:${C.s2};}
.ri-ic{width:36px;height:36px;border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:18px;flex-shrink:0;}
.ri-inf{flex:1;}
.ri-t{font-size:14px;font-weight:500;color:${C.t1};}
.ri-s{font-size:12px;color:${C.t2};margin-top:1px;}
.av-cl{display:flex;}
.av{width:26px;height:26px;border-radius:50%;border:2px solid ${C.bg};margin-left:-6px;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;flex-shrink:0;color:white;}
.av:first-child{margin-left:0;}
.av-lg{width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:18px;font-weight:700;flex-shrink:0;color:white;}
.cb-row{display:flex;align-items:center;gap:12px;padding:12px 20px;cursor:pointer;transition:background .1s;}
.cb-row:hover{background:${C.s2};}
.cb{width:22px;height:22px;border-radius:7px;border:2px solid ${C.border};flex-shrink:0;display:flex;align-items:center;justify-content:center;transition:all .15s;}
.cb.ck{background:${C.accent};border-color:${C.accentText};color:${C.onAccent};}
.pb-t{height:3px;background:${C.s3};border-radius:2px;}
.pb-f{height:100%;border-radius:2px;background:${C.accent};transition:width .3s;}
.sd{display:flex;gap:6px;}
.sd-d{height:3px;border-radius:2px;flex:1;background:${C.s3};transition:background .3s;}
.sd-d.active{background:${C.accent};}
.it-item{display:flex;gap:14px;padding:12px 20px;}
.it-time{font-size:11px;color:${C.t2};width:42px;flex-shrink:0;padding-top:2px;text-align:right;}
.it-lc{display:flex;flex-direction:column;align-items:center;width:20px;flex-shrink:0;}
.it-dot{width:10px;height:10px;border-radius:50%;border:2px solid ${C.accentText};background:${C.bg};flex-shrink:0;margin-top:3px;}
.it-dot.fi{background:${C.accent};}
.it-cn{flex:1;width:2px;background:${C.border};margin:4px 0;min-height:20px;}
.it-cont{flex:1;}
.it-tt{font-size:14px;font-weight:500;color:${C.t1};}
.it-sb{font-size:12px;color:${C.t2};margin-top:2px;}
.it-cf{font-size:10px;color:${C.green};margin-top:3px;font-weight:500;}
.bk-row{display:flex;justify-content:space-between;align-items:flex-start;padding:11px 20px;border-bottom:1px solid ${C.border};}
.bk-k{font-size:13px;color:${C.t2};}
.bk-v{font-size:13px;color:${C.t1};font-weight:500;text-align:right;max-width:200px;}
@keyframes fi{from{opacity:0}to{opacity:1}}
@keyframes su{from{transform:translateY(100%)}to{transform:translateY(0)}}
@keyframes ti{from{opacity:0;transform:translateY(-10px)}to{opacity:1;transform:translateY(0)}}
@keyframes to{to{opacity:0;transform:translateY(-10px)}}
@keyframes pindrop{0%{transform:translateY(-22px) scale(.9);opacity:0}55%{transform:translateY(0) scale(1.06,.92);opacity:1}75%{transform:translateY(-3px) scale(.98,1.02)}100%{transform:translateY(0) scale(1)}}
@keyframes pinshadow{0%{transform:scale(.3);opacity:0}55%{transform:scale(1.1);opacity:.4}100%{transform:scale(1);opacity:.35}}
@keyframes shimmer{to{transform:translateX(100%)}}
`;

const ALL_CONTACTS = [];

// Avatars need { id, name, handle, color, initials }. The API returns raw
// `users` rows, so adapt them here. Without this every member avatar rendered
// blank, because the user map was built only from ALL_CONTACTS — which is empty.
// Eight hues held at a similar, deliberately muted luminance so no single
// avatar shouts louder than the others, and all dark enough that the white
// initials clear 4.5:1. The previous set was bright and fully saturated,
// every one of them failing contrast and fighting the warm noir surface.
const AVATAR_COLORS = ["#8C6D1F","#9E4B57","#3F7D63","#8A5A2B","#3D6389","#6B4A80","#A0563C","#4A7A52"];
function initialsFor(name,email){
  const src=(name||"").trim()||(email||"").split("@")[0]||"";
  const parts=src.split(/[\s._-]+/).filter(Boolean);
  if(parts.length===0)return "??";
  if(parts.length===1)return parts[0].slice(0,2).toUpperCase();
  return (parts[0][0]+parts[parts.length-1][0]).toUpperCase();
}
function colorFor(id){
  const key=String(id||"");
  let h=0;
  for(let i=0;i<key.length;i++)h=(h*31+key.charCodeAt(i))>>>0;
  return AVATAR_COLORS[h%AVATAR_COLORS.length];
}
// The one place that decides what to call somebody. `name` can legitimately
// be a full name, a bare first name, or — when Clerk knows nothing about the
// account — an email address, and an address must never reach the screen.
function firstNameOf(u,fallback="there"){
  const first=(u?.firstName||"").trim();
  if(first)return first;
  const name=(u?.name||"").trim();
  if(!name||name.includes("@"))return fallback;
  // With no real name the server falls back to the address's local part,
  // which for Apple private relay is "ntzc6jh94w". That is not a name either.
  const local=(u?.email||"").split("@")[0].trim();
  if(local&&name.toLowerCase()===local.toLowerCase())return fallback;
  return name.split(/\s+/)[0];
}

function toContact(u){
  if(!u||!u.id)return null;
  const name=u.name||u.email?.split("@")[0]||"Member";
  return {
    id:u.id,
    name,
    // No address means no handle to show. It used to read "@member" for
    // everybody, which is a label that identifies nobody — and search answers
    // carry no address at all now.
    handle:u.email?"@"+u.email.split("@")[0]:"",
    email:u.email||"",
    avatar:ownPhoto(u.avatar_url||u.avatar||null),
    color:colorFor(u.id),
    initials:initialsFor(u.name,u.email),
  };
}

const INIT_GROUPS = [];


// Icons
const Ic = {
  // The header's three: the theme in each direction, and the way out. Sized
  // here because they sit in a 44px button rather than a nav column.
  Sun:()=><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" width="20" height="20"><circle cx="12" cy="12" r="4.2"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>,
  Moon:()=><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" width="20" height="20"><path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z"/></svg>,
  SignOut:()=><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" width="20" height="20"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>,
  Home:()=><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>,
  Compass:()=><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>,
  Users:()=><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/></svg>,
  User:()=><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>,
  ChevL:()=><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" width="18" height="18"><polyline points="15 18 9 12 15 6"/></svg>,
  ChevR:()=><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" width="16" height="16"><polyline points="9 18 15 12 9 6"/></svg>,
  X:()=><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" width="18" height="18"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>,
  Check:()=><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" width="13" height="13"><polyline points="20 6 9 17 4 12"/></svg>,
  Trash:()=><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" width="15" height="15"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a1 1 0 011-1h4a1 1 0 011 1v2"/></svg>,
  Edit:()=><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" width="15" height="15"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>,
  Plus:()=><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" width="18" height="18"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>,
};

// ─── Screen chrome ───────────────────────────────────────────────────────
// Every screen used to hand-roll its own back button. There were six different
// implementations across twelve call sites, with four different bottom
// paddings, three different labels and tap targets as small as 24px. One
// component means one behaviour, and a 44px target everywhere.
function ScreenHeader({onBack,label="Back",title,right,overlay=false}){
  // Overlay: floats on a hero image, so it carries its own scrim.
  if(overlay){
    return(
      <button onClick={onBack} aria-label={label} className="hd-ov">
        <Ic.ChevL/>
      </button>
    );
  }
  // With a title, the component owns the whole header block including its
  // padding. Without one it is just the button, which is a drop-in for the
  // bare buttons that used to sit inside each screen's own padded wrapper.
  const back=(
    <button onClick={onBack} className="hd-back" aria-label={label}>
      <Ic.ChevL/>{label?<span>{label}</span>:null}
    </button>
  );
  if(!title)return back;
  return(
    <div className="hd">
      <div className="hd-row">{back}{right}</div>
      <div className="pt" style={{fontSize:24}}>{title}</div>
    </div>
  );
}

function Av({u,lg}){return <div className={lg?"av-lg":"av"} style={{background:u.color}}>{u.initials}</div>;}
function AvCluster({ids,um,max=4}){const shown=ids.slice(0,max);const extra=ids.length-max;return <div className="av-cl">{shown.map(id=>{const u=um[id];return u?<div key={id} className="av" style={{background:u.color}}>{u.initials}</div>:null;})}{extra>0&&<div className="av" style={{background:C.s3,color:C.t2}}>+{extra}</div>}</div>;}
// A toast is a string, or { msg, warn:true } for a change the screen had to
// take back. Only the plain one says ✓: a reverted change is not a success.
// { msg, undoId } — one that can still be taken back (lib/undo.ts) — never
// comes here: it has its own slot (UndoToast), so no later toast can cover
// the Undo while the change it would take back is still waiting to go.
function Toast({msg,onDone,below}){
  const o=typeof msg==="object"&&msg?msg:{msg};
  const ms=o.warn?4000:2500;
  useEffect(()=>{const t=setTimeout(onDone,ms);return()=>clearTimeout(t);},[msg]);
  const at=below?{top:128}:null;
  if(o.warn)return <div className="toast toast-warn" role="alert" style={{...at,animation:"ti .3s ease,to .3s ease 3.7s forwards"}}>{o.msg}</div>;
  return <div className="toast" role="status" style={at||undefined}>✓ {o.msg}</div>;
}

// Whether the last thing pressed was a key. A change made from the keyboard
// moves focus to its Undo, since otherwise the button sits after every other
// control on the screen and five seconds is not long enough to Tab to it.
let VIA_KEYS=false;
if(typeof window!=="undefined"){
  window.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" ")VIA_KEYS=true;},true);
  window.addEventListener("pointerdown",()=>{VIA_KEYS=false;},true);
}

// The Undo for the one change waiting (lib/undo.ts). It is there exactly as
// long as the change can still be taken back: it goes when the change is
// sent, undone or replaced, never on a timer of its own. A pointer over it or
// focus in it stops the clock (UNDO.hold), and leaving starts a fresh five
// seconds, so nobody loses the way back while reaching for it.
function UndoToast({msg,id,onGone}){
  const btn=useRef(null);
  const [held,setHeld]=useState(false);
  useEffect(()=>{
    const look=()=>{const p=UNDO.pending();if(!p||p.id!==id)onGone();else setHeld(p.held);};
    look();
    if(VIA_KEYS)btn.current?.focus();
    return UNDO.subscribe(look);
  },[id]);
  return(
    <div className="toast toast-undo" role="status" aria-live="polite"
      style={held?{animation:"none",opacity:1}:undefined}
      onPointerEnter={()=>UNDO.hold(id)} onPointerLeave={()=>UNDO.release(id)}
      onFocus={()=>UNDO.hold(id)} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))UNDO.release(id);}}>
      <span>{msg}</span>
      <button ref={btn} onClick={()=>UNDO.undo(id)}>Undo</button>
    </div>
  );
}

// The one change waiting on its Undo (lib/undo.ts). Module-wide, because a
// change made on one screen is still waiting after a tap to another — and
// leaving the page sends it rather than losing it.
const UNDO=createUndoQueue();
if(typeof window!=="undefined")window.addEventListener("pagehide",()=>UNDO.flush());

/**
 * The screen has already changed (`apply`); this offers Undo for five
 * seconds and then sends the one request (`commit(key)`, with the key as
 * its Idempotency-Key). A failed commit puts the screen back (`revert`) and
 * says so in words, never a status code.
 */
function undoable(toast,{msg,apply,revert,commit,what}){
  apply?.();
  const p=UNDO.schedule({
    commit,revert,
    onFail:e=>{console.error("[undo] the change did not save",e);toast({msg:revertWords(e?.message,what||"that"),warn:true});},
  });
  toast({msg,undoId:p.id});
}

// What a line says about its venue, all of it from that venue's own data.
// A Change stand-in clears every one: the old place's phone under the new
// place's name is a fact about a venue nobody checked.
const STAND_IN_CLEARS={venue_name:null,venue_website:null,venue_phone:null,venue_ref:null,venue_note:null,venue_note_credit:null,
  venue_image_url:null,venue_image_credit:null,venue_image_link:null,venue_image_of:null};

/** One request for an undoable change: the key makes a repeat the same request. */
async function sendOnce(url,{method="POST",body,key}){
  const r=await fetch(url,{method,keepalive:true,
    headers:{"Content-Type":"application/json","Idempotency-Key":key},
    ...(body!==undefined?{body:JSON.stringify(body)}:{})});
  if(!r.ok){const d=await r.json().catch(()=>({}));throw new Error(d.error||"");}
  return r.json().catch(()=>({}));
}

// The gold pin, dropped where something just became real: booked, paid,
// joined. Still for somebody who asked for less motion — the pin is there,
// it just doesn't fall.
function PinDrop({size=34,label}){
  return(
    <span role="img" aria-label={label||"Done"} style={{display:"inline-block",lineHeight:1}}>
      <span className="pin-drop" aria-hidden="true">
        <svg width={size} height={size*1.3} viewBox="0 0 24 31" fill="currentColor">
          <path d="M12 0C5.4 0 0 5.3 0 11.9 0 20.8 12 31 12 31s12-10.2 12-19.1C24 5.3 18.6 0 12 0zm0 16.6a4.7 4.7 0 1 1 0-9.4 4.7 4.7 0 0 1 0 9.4z"/>
        </svg>
      </span>
      <span className="pin-drop-shadow" aria-hidden="true"/>
    </span>
  );
}

// Three cards drawn where the options will be, while they are worked out.
function OptionSkeletons({count=3}){
  return(
    <div aria-busy="true" aria-label="Working out your options" style={{display:"flex",flexDirection:"column",gap:14}}>
      {Array.from({length:count},(_,i)=>(
        <div key={i} className="skel" aria-hidden="true">
          <div style={{height:120,background:C.s3,opacity:.6}}/>
          <div style={{padding:"14px 16px 18px",display:"flex",flexDirection:"column",gap:10}}>
            <div className="skel-bar" style={{width:"62%",height:16}}/>
            <div className="skel-bar" style={{width:"88%"}}/>
            <div className="skel-bar" style={{width:"40%"}}/>
          </div>
        </div>
      ))}
    </div>
  );
}

// The big fixed costs are events too: a flight is a thing that happens on a
// day and has a price. Making them itinerary items means the budget screen
// reads from one place, and they survive a reload.
//
// The server builds them now (lib/away-lines.ts awayLines, Task 6a): getting
// there, the car from the airport when the town has none, and a bed for
// every night — each labelled an estimate, and an unpriced one kept and said
// rather than dropped. The client used to build its own from the costs with
// `cents>0&&title`, so a model that wrote flights: 0 for a week in Lisbon
// gave a plan with no way of getting to Lisbon.
//
// `fixed` is the server's (the days stage's `fixed`), used whenever it came
// back. Without it — an idea whose days were written while they chose, so
// nothing was asked of the server — the same function is run here on the
// estimate the idea was saved with, which is exactly what the server's own
// "kept" branch does. An idea saved before away lines existed has no
// estimate and no distance, so nothing here can tell a flight from a drive:
// for one with nights, the distance from home is measured here and the
// server's drive rule decides (oldIdeaLines): a drive gets the road, unpriced,
// and no flight line, a long way gets the flight, and when either end cannot
// be placed the idea is said as it was saved — a flight it priced stays the
// flight, one it priced at 0 is theirs to arrange. Never a flight Reach would go and quote for a cabin
// down the road. A day trip with none carries no lines it can't vouch for.
async function awayRows(trip,{fixed,startDate,endDate,party=1,solo=false,from=null}={}){
  if(Array.isArray(fixed))return fixed;
  const nights=nightsBetween(startDate,endDate)||0;
  const opts={
    town:String(trip?.city||trip?.destination||"the town").split(",")[0].trim()||"the town",
    start:startDate||null,end:endDate||null,
    party:Math.max(1,party||1),solo,
  };
  if(trip?.away&&typeof trip.away==="object")return awayLines(trip.away,opts).map(rowOf);
  if(nights<1)return [];
  const km=await kmFromHome(from,trip);
  return oldIdeaLines(trip||{},{...opts,nights,km}).map(rowOf);
}

// Great-circle km from home to the idea's town, through our own /api/geo,
// or null when either end cannot be placed. lib/away.ts does the sum.
async function kmFromHome(from,trip){
  const place=async q=>{
    if(!q||!String(q).trim())return null;
    try{
      const r=await fetchWithin("/api/geo?limit=1&q="+encodeURIComponent(String(q).trim()),{},6000,"placing the town");
      if(!r.ok){console.error("[away] geo returned",r.status);return null;}
      const d=await r.json().catch(()=>({}));
      const h=(d.hits||[])[0];
      return h&&Number.isFinite(h.lat)&&Number.isFinite(h.lng)?{lat:h.lat,lng:h.lng}:null;
    }catch(e){console.error("[away] could not place",q,e);return null;}
  };
  const there=[trip?.city||trip?.destination,trip?.country_code].filter(Boolean).join(", ");
  const [home,dest]=await Promise.all([place(from),place(there)]);
  const km=awayOf({mode:"trip",home,destination:dest}).km;
  return typeof km==="number"&&Number.isFinite(km)?km:null;
}

/** What the days stage is told about the option, so its away lines carry the tier. */
function tripDataFor(trip,extra={}){
  return {
    destination:trip.destination,vibe:trip.vibe,costs:trip.costs,
    city:trip.city||null,country_code:trip.country_code||null,
    tier:trip.tier||null,total_per_person:trip.total_per_person??null,
    away:trip.away||null,
    ...extra,
  };
}

/** How many a plan is for, as the client holds it. */
function groupSizeOf(plan){return Math.max(1,(plan?.participants||[]).length||1);}

/** The headline per-person estimate: the away estimate's when it has one. */
function ideaPerPerson(trip){
  const a=trip?.away;
  return typeof a?.per_person==="number"&&a.per_person>0?a.per_person:(Number(trip?.total_per_person)||0);
}

// "1 people" and "1 travelers" both reached a screen somebody was about to
// pay on. One helper, used everywhere a count meets a noun.
function plural(n,one,many){return `${n} ${n===1?one:(many||one+"s")}`;}

// Travelling alone is a different product, not a group with one person in it.
// Members, wallets, shares, voting and "nothing books until everyone is in"
// are all meaningless on your own, and leaving them on screen made a solo
// trip feel like a group trip nobody else had joined yet.
function isSoloGroup(g){return (g?.memberIds||[]).length<=1;}

// ─── Itinerary rows ───────────────────────────────────────────────────────
// Turns generated days into the rows the itinerary tab and the API both use.
// Written once because two screens had their own copy and they disagreed: one
// read day.tips, which the model never returns — the field is insider_tip — so
// every second-visit tip was silently dropped.
/** The day around an evening, offered rather than assumed. */
// ─── One slot, one row ───────────────────────────────────────────────────
// Every line of a plan is built here. "Make a day of it" had its own
// hand-written copy, which dropped the venue's link, the ticket and what is
// on there — so the offer's lines named a verified place with no way to it.
// A slot is an object: what it is, how you get in, what they take. Older
// generations sent a bare string, so both are read.
const asSlot=(v)=>typeof v==="string"?{plan:v,booking:null,payment:null,cost:null}:(v||{});
function slotRow(raw,{time:label,fallback,cost}){
  const sl=asSlot(raw);
  // The time somebody gave, on the slot it is about, kept in the words with
  // the part of the day: "The main event · 7:30 PM". Attached by the server
  // (stampStatedTime) from the time they set — never a guess from the slot.
  // Without one the line is "Evening" and nothing else.
  const time=labelWithClock(label,sl.time);
  // A slot carrying a ticket link IS the event, whichever part of the
  // evening it landed in, and carries the page that sells the ticket. A slot
  // that is the journey home is transport, and leaving is not reserved.
  // Otherwise it is what the place it cites is: `slot.kind` is the kind on
  // the row it named. This went straight to the position's fallback, so
  // every evening was a "restaurant" and a bar got a knife and fork and an
  // OpenTable search. The position decides only when nothing else does.
  const type=sl.ticket_url?"event":isJourney(sl.plan)?"transport":(typeForKind(sl.kind)||fallback);
  // The line under it is the slot's own tip, about this place — never the
  // day's title or the day's tip, which were about other lines and read as
  // a description of this one.
  // Stored without a 💡: that mark now means an old day note on the wrong
  // row, and itemNote keeps those off screen.
  const sub=typeof sl.tip==="string"?sl.tip.replace(/^\s*💡\s*/u,"").trim():"";
  return {
    time,title:sl.plan,sub,type,conf:null,filled:false,
    cost_cents:sl.cost!=null?Math.round(sl.cost*100):(cost??0),
    booking_mode:isJourney(sl.plan)?null:(sl.booking||null),
    payment_note:sl.payment||null,because:sl.because||null,
    // A ticket page for an event; the place's own site for everything else —
    // both are where you go to sort this out. And what is on there, from the
    // venue's own page, always carried.
    ...(sl.ticket_url
      ?{venue_website:sl.ticket_url,venue_name:sl.venue||null}
      :(sl.place_url?{venue_website:sl.place_url,venue_name:sl.venue||null}:{})),
    ...(sl.whats_on?{venue_note:sl.whats_on}:{}),
    ...(sl.place_phone&&!sl.ticket_url?{venue_phone:sl.place_phone}:{}),
    // The venue row the slot cites, by id — the only thing a table on this
    // line may be booked through (lib/reservations/table-venue.ts).
    ...(sl.place_venue&&!sl.ticket_url?{venue_ref:sl.place_venue}:{}),
    // A picture of the place or act this line names — attached by the
    // server from the row it cited or the listing that sold the ticket, and
    // only with whose it is. Both or neither.
    // What it is of travels with it: on a gig's line the venue is named and
    // the picture is the band.
    ...(sl.place_photo&&sl.place_photo_credit
      ?{venue_image_url:sl.place_photo,venue_image_credit:sl.place_photo_credit,venue_image_of:sl.place_photo_of||null,venue_image_link:sl.place_photo_link||null}:{}),
  };
}

// Each line's own date and clock, from its words and the plan's dates — the
// same reading the server does on load (lib/contracts/itinerary-item.ts), so a
// line built here and the same line read back are on the same night. Without
// it a line built on this device had no date until the next reload.
function withWhen(rows,dates){
  return rows.map(r=>{const w=lineWhen(r.time,dates||{});return {...r,date:w.date,clock:w.clock};});
}

function daytimeRows(days,dates){
  return withWhen((days||[]).flatMap(day=>(day.daytime||[]).map((raw,i)=>
    slotRow(raw,{time:i===0?"Earlier that day":"Then",fallback:"activity"})
  )).filter(r=>r.title),dates);
}

function itineraryRows(days,nightOut=false,dates){
  // A night out is one evening, not a day with an evening in it.
  //
  // The three slots are the shape the model answers in, and for a night out
  // the prompt already asks it to use them as the parts of an evening:
  // where you meet, the main event, what follows. This labelled them
  // "Morning", "Afternoon" and "Evening" regardless, so somebody who asked
  // for a night out with a friend was handed a full day and told the first
  // thing happened in the morning.
  const SLOTS=nightOut
    ?["To start","The main event","After"]
    :["Morning","Afternoon","Evening"];
  const label=(day,i)=>nightOut?SLOTS[i]:`Day ${day.day} · ${SLOTS[i]}`;

  return withWhen((days||[]).flatMap(day=>{
    const cost=Math.round((day.cost_today||0)*100);
    // Each event carries its own cost so the budget screen can itemise;
    // anything generated before per-event costs spreads the day's figure.
    const each=Math.round(cost/3);
    // Each slot carries its own tip now. The day's title used to sit under
    // the morning row and the day's insider_tip under the evening one, and
    // on f979c880 that captioned SPIN with advice about walking between the
    // monuments — saved as the bar's subtitle, so every screen read it as
    // a description of the bar. A day-level tip from an older generation
    // has no row it belongs to, and is left on the day in the preview.
    return [
      slotRow(day.morning,{time:label(day,0),fallback:nightOut?"restaurant":"activity",cost:each}),
      slotRow(day.afternoon,{time:label(day,1),fallback:"activity",cost:each}),
      slotRow(day.evening,{time:label(day,2),fallback:"restaurant",cost:each}),
    ].filter(r=>r.title);
  }),dates);
}

// Returning null from a screen paints nothing — no header, no way back, just
// an empty app. A group or plan can legitimately be missing for a moment while
// it saves or refreshes, so every screen that can hit that case shows this
// instead of a blank.
function NotLoaded({what="This",onBack}){
  return(
    <div className="sc">
      <ScreenHeader onBack={onBack} label="Back"/>
      <div style={{padding:"48px 28px",textAlign:"center"}}>
        <div style={{fontSize:40,marginBottom:12}}>🧭</div>
        <div style={{fontSize:16,fontWeight:600,color:C.t1,marginBottom:6}}>{what} isn't loaded yet</div>
        <div style={{fontSize:13,color:C.t2,lineHeight:1.5,marginBottom:20}}>
          It may still be saving. Go back and open it again.
        </div>
        <button className="bs" onClick={onBack}>Back</button>
      </div>
    </div>
  );
}

// Cards, rows and text links that behave as buttons but are not buttons. The
// stylesheet has drawn a focus ring for [role="button"] since the keyboard
// audit, and nothing could ever show it: none of these was reachable by
// keyboard at all. Enter and space press the element itself, so the click
// handler beside this stays the only description of what the control does.
const pressable={
  role:"button",tabIndex:0,
  onKeyDown:e=>{
    if(e.key==="Enter"||e.key===" "){e.preventDefault();e.currentTarget.click();}
  },
};

// Every sheet in the app closes by tapping the dark area behind it, and that
// was the only way out: on a keyboard there was none at all. The handler is
// read through a ref so the listener is attached once per opening rather than
// on every render.
function useEscape(open,onClose){
  const latest=useRef(onClose);
  latest.current=onClose;
  useEffect(()=>{
    if(!open)return;
    const onKey=e=>{ if(e.key==="Escape")latest.current(); };
    window.addEventListener("keydown",onKey);
    return()=>window.removeEventListener("keydown",onKey);
  },[open]);
}

// "2026-10-09" as somebody would say it out loud. Anything that is not a
// date renders nothing at all rather than the words "Invalid Date".
function dayLabel(iso){
  const t=Date.parse(`${iso}T12:00:00`);
  if(!Number.isFinite(t))return null;
  return new Date(t).toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric"});
}

// A client-made id that the server has never seen. Hitting an API with one of
// these is always a 404, so the callers that can hold one check first.
function isTempId(id){
  return typeof id==="string"&&(/^g_local_/.test(id)||/^p\d{10,}$/.test(id));
}

// ─── HOME ────────────────────────────────────────────────────────────────────
// ─── The bell ─────────────────────────────────────────────────────────────
// What Reach has told this person: a nudge to answer, "everyone's in". And
// the one place to let Reach notify their phone — asked only when they tap,
// and on an iPhone in Safari, told plainly that Apple only allows it once
// Reach is on the Home Screen, rather than a button that does nothing.
// ─── A photograph of the thing on the card ───────────────────────────────
// Every picture here was attached on the server from the row it sits on —
// the venue's own map entry, its own website, the listing that sells the
// ticket, the destination's encyclopaedia page — and arrives with whose it
// is (lib/discovery/place-photo.ts). Nothing on this side looks one up.
//
// The frame is a render prop so a card's picture and its credit, which sit
// in different parts of the card, fail together: a photo that will not load
// takes its credit with it, and the card underneath is the gradient it has
// always been. Absolutely positioned inside a box whose size the card
// already fixed, so a photo arriving late never moves anything.
function PhotoFrame({src,alt,children}){
  const [bad,setBad]=useState(null);
  const ok=!!src&&/^https:\/\//.test(String(src))&&bad!==src;
  const img=ok?(
    <img src={src} alt={alt||""} loading="lazy" decoding="async" referrerPolicy="no-referrer"
      onError={()=>setBad(src)}
      style={{position:"absolute",inset:0,width:"100%",height:"100%",objectFit:"cover",display:"block"}}/>
  ):null;
  return children({ok,img});
}

/**
 * "Photo: Jane Doe / Wikimedia Commons, CC BY-SA 4.0", linked where it can be followed.
 *
 * Wrapped, never cut short. It was one line with an ellipsis, and the licence
 * comes last — so on a phone the part the licence requires was the part cut
 * off, and a title attribute is nothing on a touch screen.
 */
function PhotoCredit({credit,link,style}){
  if(!credit)return null;
  const text=`Photo: ${credit}`;
  const base={fontSize:".75rem",color:C.t2,lineHeight:1.35,whiteSpace:"normal",overflowWrap:"anywhere",maxWidth:"100%",...style};
  // 44pt tall in its own space. It reached 44 by spilling 12px either side,
  // and the spill above lay over the bottom of the card it credits: as the
  // later box it won the tap, so the foot of every card with a photo opened
  // Wikimedia instead of the card.
  return link&&/^https:\/\//.test(String(link))
    ?<a href={link} target="_blank" rel="noopener noreferrer" onClick={e=>e.stopPropagation()}
        style={{...base,display:"flex",alignItems:"center",minHeight:44,boxSizing:"border-box",
          paddingTop:0,paddingBottom:0,marginTop:0,marginBottom:0,textDecoration:"none"}}>{text}</a>
    :<div style={base}>{text}</div>;
}

/** What a photo is of, for its alt text. Said plainly: a hall is not the band. */
function photoAlt(of,title){
  const what=String(of||title||"").trim();
  return what?`Photo of ${what}`:"Photo";
}

// OpenStreetMap's licence (ODbL) asks for a credit wherever its data is
// shown, and every venue Reach names comes from it. The duty applied from the
// first sweep; the credit was never there.
function OsmCredit({style}){
  return(
    <div style={{fontSize:".75rem",color:C.t2,textAlign:"center",padding:"8px 20px 0",...style}}>
      Venue data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer"
        style={{color:C.t2,textDecoration:"underline",display:"inline-block",padding:"15px 0",margin:"-15px 0"}}>OpenStreetMap contributors</a>
    </div>
  );
}

function NotificationsBell(){
  const [open,setOpen]=useState(false);
  const [data,setData]=useState({available:false,unread:0,items:[]});
  const [push,setPush]=useState(null);   // PushState, once known
  const [turning,setTurning]=useState(false);
  const load=async()=>{
    try{
      const r=await fetch("/api/notifications");
      // Signed out (or the session lapsed in an old tab): nobody to ask for.
      if(r.status===401)return "stop";
      if(r.ok)setData(await r.json());
    }catch(e){console.error("[bell] could not load",e);}
  };
  useEffect(()=>{
    // Once a minute while the page is on screen, never two at once, and not
    // at all after a 401 (lib/poll.ts).
    const stop=pollWhileVisible(load,60000);
    pushState().then(setPush).catch(()=>setPush("unsupported"));
    return stop;
  },[]);
  const openBell=async()=>{
    setOpen(true);
    if(data.unread>0){
      setData(d=>({...d,unread:0,items:d.items.map(n=>({...n,read_at:n.read_at||new Date().toISOString()}))}));
      try{
        const r=await fetch("/api/notifications",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"});
        if(!r.ok)console.error("[bell] could not mark read",r.status);
      }catch(e){console.error("[bell] could not mark read",e);}
    }
  };
  const turnOn=async()=>{
    if(turning)return;
    setTurning(true);
    try{setPush(await turnOnPush());}catch(e){console.error("[bell] could not turn on notifications",e);setPush("off");}
    setTurning(false);
  };
  const ago=iso=>{
    const m=Math.max(1,Math.round((Date.now()-new Date(iso).getTime())/60000));
    return m<60?`${m}m`:m<1440?`${Math.round(m/60)}h`:`${Math.round(m/1440)}d`;
  };
  const PUSH_LINE={
    on:null,
    off:"Get these on your phone, even when Reach is closed.",
    denied:"Notifications are blocked for Reach in this browser's settings — allow them there to get these on your phone.",
    install_first:"On iPhone, add Reach to your Home Screen first: tap Share, then “Add to Home Screen”, and open it from there. Apple only allows notifications that way.",
    unsupported:"This browser can't show notifications — they'll still be here in Reach.",
    not_configured:"Phone notifications aren't switched on yet — they'll still be here in Reach.",
  };
  return(
    <>
      <button onClick={openBell} aria-label={data.unread?`${data.unread} new notifications`:"Notifications"}
        style={{position:"relative",background:"none",border:"none",cursor:"pointer",fontSize:22,padding:4,lineHeight:1}}>
        🔔
        {data.unread>0&&(
          <span style={{position:"absolute",top:0,right:0,minWidth:17,height:17,borderRadius:9,background:C.accent,
            color:C.onAccent,fontSize:10.5,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center",padding:"0 4px"}}>
            {data.unread>9?"9+":data.unread}
          </span>
        )}
      </button>
      {open&&(
        <Sheet fixed onClose={()=>setOpen(false)} label="Notifications"
          style={{maxHeight:"75vh",borderRadius:"20px 20px 0 0",padding:"0 20px 28px"}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
              <div style={{fontSize:17,fontWeight:700,color:C.t1}}>Notifications</div>
              <button onClick={()=>setOpen(false)} style={{background:"none",border:"none",color:C.t2,fontSize:14,cursor:"pointer"}}>Done</button>
            </div>
            {push&&PUSH_LINE[push]&&(
              <div style={{padding:"12px 14px",borderRadius:14,background:C.s2,border:`1px solid ${C.border}`,marginBottom:14}}>
                <div style={{fontSize:12.5,color:C.t2,lineHeight:1.5}}>{PUSH_LINE[push]}</div>
                {push==="off"&&(
                  <button className="bs" style={{marginTop:10}} disabled={turning} onClick={turnOn}>
                    {turning?"Asking…":"Turn on notifications"}
                  </button>
                )}
              </div>
            )}
            {push==="on"&&<div style={{fontSize:11.5,color:C.green,marginBottom:12}}>✓ This device gets these as notifications.</div>}
            {!data.items.length?(
              <div style={{fontSize:13,color:C.t2,padding:"18px 0",textAlign:"center"}}>
                {data.available?"Nothing yet. When a plan needs you, it shows up here.":"Nothing here yet."}
              </div>
            ):data.items.map(n=>(
              <a key={n.id} href={n.url||"/home"} style={{display:"block",textDecoration:"none",padding:"11px 0",borderTop:`1px solid ${C.border}`}}>
                <div style={{display:"flex",justifyContent:"space-between",gap:10}}>
                  <div style={{fontSize:13.5,fontWeight:n.read_at?500:700,color:C.t1}}>{n.title}</div>
                  <div style={{fontSize:11,color:C.t3,flexShrink:0}}>{ago(n.created_at)}</div>
                </div>
                {n.body&&<div style={{fontSize:12.5,color:C.t2,marginTop:2,lineHeight:1.45}}>{n.body}</div>}
              </a>
            ))}
        </Sheet>
      )}
    </>
  );
}

// ─── Ideas for you: trips Reach can stand behind ─────────────────────────
// A few towns we hold checked venues for, ranked on the server from counts
// and quiz answers (lib/recommendations/trip-picks.ts) — no model, so every
// line is a number we hold, something they told us, or an estimate that
// says it is one. One action per card: start that plan, already pointed at
// the town. The × is "not for me", the same verdict Discover's cards use,
// and it can be taken back while the card is still on screen.
const BAND_PILL={night:"🌙 Night out",weekend:"🚗 Weekend",away:"✈️ Fly away"};
// When a forecast was fetched, on this phone's clock: "fetched Thu 4:18 PM".
const fetchedAtWords=(iso)=>{
  const t=Date.parse(String(iso||""));
  if(!Number.isFinite(t))return "fetched recently";
  return "fetched "+new Date(t).toLocaleString("en-US",{weekday:"short",hour:"numeric",minute:"2-digit"});
};
/**
 * One forecast line on a card — a trip option's, or a Discover place's on a
 * spoiled evening or weekend — labelled "Forecast", with every source's
 * credit and when it was fetched, which the sources' terms ask for. Nothing
 * when there is no line: a fine or unknown forecast says nothing.
 */
function ForecastNote({f,style}){
  if(!f?.line)return null;
  const sources=Array.isArray(f.sources)?f.sources:f.source?[f.source]:[];
  return(
    <div style={{fontSize:".8125rem",color:C.t1,lineHeight:1.4,background:C.s2,borderRadius:10,padding:"6px 8px",...style}}>
      <span style={{fontSize:".75rem",fontWeight:700,color:C.t2,textTransform:"uppercase",letterSpacing:.4,marginRight:4}}>{f.label||"Forecast"}</span>
      {f.line}
      <div style={{fontSize:".75rem",color:C.t2,marginTop:2}}>
        {sources.map((s,i)=>(
          <span key={s.name||i}>{i?" · ":""}<a href={s.link} target="_blank" rel="noopener noreferrer" onClick={e=>e.stopPropagation()} style={{color:C.t2,display:"inline-block",padding:"15px 0",margin:"-15px 0"}}>{s.credit}</a></span>
        ))}
        {" · "}{fetchedAtWords(f.fetchedAt)}
      </div>
    </div>
  );
}
// A request that was answered but could not be used: the problem is on our
// side, not the person's connection.
// What is wrong with a field, under that field. The input points at it with
// aria-describedby, so a screen reader reads the reason with the field.
function FieldNote({id,text}){
  return text?<div id={id} role="alert" style={{fontSize:12,color:C.red,marginTop:6,marginBottom:8,lineHeight:1.45}}>{text}</div>:null;
}
// A night out has one date, and the only thing wrong with it is the past.
const nightProblem=d=>d&&d<today()?{field:"start",text:"That date has already passed. Pick today or later."}:null;
const fieldProps=(id,text)=>text?{"aria-invalid":true,"aria-describedby":id}:{};
const OUR_SIDE="Something went wrong on our side — try again in a moment.";
function TripPicks({push,userLocation,toast,groups}){
  const [state,setState]=useState("loading"); // loading|ready|error
  const [data,setData]=useState({picks:[],reason:null,from:null});
  // Refs hidden on this screen, so a card can say "Hidden" and offer undo.
  const [hidden,setHidden]=useState(()=>new Set());
  const [busy,setBusy]=useState(null);
  // What went wrong, in the server's words. "Couldn't put ideas together
  // just now. Try again shortly." was said over every refusal — including a
  // 503 that said exactly what it was doing ("Still checking the towns near
  // you") and when to ask again — with nothing to press.
  const [failure,setFailure]=useState(null);
  // Bumped by "Try again", and once on its own when the server said when.
  const [attempt,setAttempt]=useState(0);
  const autoRetried=useRef(false);
  const [retrySet,setRetrySet]=useState(false); // a retry is waiting to go
  useEffect(()=>{
    let live=true;
    let timer=null;
    setRetrySet(false);
    const lat=userLocation?.lat, lng=userLocation?.lng;
    const city=userLocation?.city||userLocation?.formatted||"";
    // The airport of this same place, so a flight card never measures from
    // here and names the airport at home. None known: the card says "a
    // flight away" rather than guess.
    const air=userLocation?.airport||"";
    const q=lat!=null&&lng!=null?`?lat=${lat}&lng=${lng}&city=${encodeURIComponent(city)}${air?`&airport=${encodeURIComponent(air)}`:""}`:"";
    setState("loading");
    (async()=>{
      // Whether the request got an answer: a throw before it is the
      // connection, a throw after it (an unreadable body, a card that would
      // not build) is ours, and blaming the person's signal for it was wrong.
      let answered=false;
      try{
        const r=await fetch("/api/recommendations/trips"+q);
        answered=true;
        if(!live)return;
        if(!r.ok){
          console.error("[home] trip ideas returned",r.status);
          const body=await r.json().catch(()=>null);
          if(!live)return;
          const f=failureFrom(r.status,body,r.headers.get("Retry-After"),"Couldn't put ideas together just now.");
          setFailure(f);setState("error");
          // Once, on its own, when the server said when to come back.
          // Spent only when it fires. The effect re-runs as the location
          // settles and its cleanup cancels this timer; spent on scheduling,
          // the screen kept saying "Asking again" and never asked.
          if(f.retryIn!=null&&!autoRetried.current){
            setRetrySet(true);
            timer=setTimeout(()=>{if(!live)return;autoRetried.current=true;setRetrySet(false);setAttempt(a=>a+1);},f.retryIn*1000);
          }
          return;
        }
        setData(picksFrom(await r.json()));
        setFailure(null);
        setState("ready");
      }catch(e){
        console.error("[home] trip ideas failed",e);
        if(live){setFailure({message:answered?OUR_SIDE:"Couldn't reach Reach — check your connection.",retryIn:null});setState("error");}
      }
    })();
    return()=>{live=false;if(timer)clearTimeout(timer);};
  },[userLocation?.lat,userLocation?.lng,userLocation?.airport,attempt]);

  const dismiss=async(p)=>{
    if(busy)return;
    setBusy(p.ref);
    try{
      const r=await fetch("/api/recommendations/feedback",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({itemRef:p.ref,verdict:"not_interested",vertical:"trip",title:p.title})});
      if(!r.ok){const e=await r.json().catch(()=>({}));toast(e.error||"Couldn't hide that just now");return;}
      setHidden(h=>new Set([...h,p.ref]));
    }catch(e){console.error("[home] could not hide a trip idea",e);toast("Couldn't hide that — check your connection");}
    finally{setBusy(null);}
  };
  const undo=async(p)=>{
    if(busy)return;
    setBusy(p.ref);
    try{
      const r=await fetch("/api/recommendations/feedback?itemRef="+encodeURIComponent(p.ref),{method:"DELETE"});
      if(!r.ok){toast("Couldn't bring it back just now");return;}
      setHidden(h=>{const n=new Set(h);n.delete(p.ref);return n;});
    }catch(e){console.error("[home] could not undo",e);toast("Couldn't bring it back — check your connection");}
    finally{setBusy(null);}
  };
  // Starts the plan already pointed at the town. The group it was chosen
  // for is only pre-selected if this device still has it.
  const start=(p)=>{
    const seed=seedFromPick(p);
    const gid=seed.groupId&&groups.some(g=>g.id===seed.groupId)?seed.groupId:null;
    push("createPlan",{fresh:true,seed,...(gid?{defaultGroupId:gid}:{})});
  };

  // Near you already says Reach does not know where you are, with the way
  // to fix it. Saying it twice on one screen is the redundancy rule.
  if(state==="ready"&&data.reason==="no_location")return null;
  const money=n=>"$"+Number(n).toLocaleString("en-US");
  return(
    <>
      <div style={{padding:"4px 20px 10px",display:"flex",alignItems:"center",justifyContent:"space-between",gap:10}}>
        <span className="sl">Ideas for you</span>
        {data.from&&<span style={{fontSize:11,color:C.t3,textAlign:"right"}}>From {data.from}</span>}
      </div>
      {/* A no-go nothing we hold can check (cold weather, crowds), said as
          plainly as the ones we did apply so "No nightclubs" on a card never
          reads as if every no-go was honoured. Once, above the row: it is
          the same sentence for every drive and flight in it. */}
      {state==="ready"&&[...new Set(data.picks.filter(p=>!hidden.has(p.ref)).map(p=>p.unchecked).filter(Boolean))].map(u=>(
        <div key={u} style={{margin:"-4px 20px 10px",fontSize:12,color:C.t2,lineHeight:1.5}}>⚠︎ {u}</div>
      ))}
      {state!=="ready"||!data.picks.length?(
        <div style={{margin:"0 20px 18px",padding:"14px 16px",background:C.s1,border:`1px solid ${C.border}`,borderRadius:14,fontSize:12.5,color:C.t2,lineHeight:1.5}}>
          {state==="loading"?"Looking at the towns we've checked…"
            :state==="error"?(
              <>
                {failure?.message||"Couldn't put ideas together just now."}
                {retrySet?" Asking again in a moment.":""}
                <div style={{marginTop:10}}>
                  <button className="bsm" onClick={()=>setAttempt(a=>a+1)}>Try again</button>
                </div>
              </>
            )
            :data.reason==="all_dismissed"?"You've passed on every town we'd suggest for now. New ones appear as Reach checks more places."
            :"Nothing we've checked closely enough to suggest yet. Reach checks more towns every week."}
        </div>
      ):(
        <div style={{display:"flex",gap:12,padding:"0 20px 18px",overflowX:"auto",scrollbarWidth:"none"}}>
          {data.picks.map(p=>hidden.has(p.ref)?(
            <div key={p.ref} style={{minWidth:250,maxWidth:250,flexShrink:0,background:C.s1,border:`1px dashed ${C.border}`,borderRadius:20,padding:16,display:"flex",flexDirection:"column",justifyContent:"center",gap:8}}>
              <div style={{fontSize:13,color:C.t2}}>Hidden — {p.destination.city} won't be suggested again.</div>
              <button className="bsm" disabled={busy===p.ref} onClick={()=>undo(p)} style={{alignSelf:"flex-start"}}>Undo</button>
            </div>
          ):(
            <div key={p.ref} style={{minWidth:250,maxWidth:250,flexShrink:0,background:C.s1,border:`1px solid ${C.border}`,borderRadius:20,padding:16,display:"flex",flexDirection:"column",gap:6,overflow:"hidden"}}>
              {/* The photo slot. Empty until the destination-photo work fills
                  p.photo; a card without one simply has no picture, never a
                  stand-in of somewhere else. The credit travels with it. */}
              {p.photo?.url&&(
                <div style={{margin:"-16px -16px 6px",position:"relative"}}>
                  <img src={p.photo.url} alt={p.photo.alt} loading="lazy"
                    style={{display:"block",width:"100%",height:120,objectFit:"cover"}}
                    onError={e=>{e.currentTarget.parentElement.style.display="none";}}/>
                  {/* One line on a scrim: it wrapped over the sky in two lines of
                      white nobody could read (new-user walk, 2026-11-06). The
                      whole credit stays in the title and for screen readers. */}
                  {p.photo.credit&&<div title={`Photo: ${p.photo.credit}`} aria-label={`Photo: ${p.photo.credit}`}
                    style={{position:"absolute",left:0,right:0,bottom:0,padding:"14px 10px 5px",
                      background:"linear-gradient(to top,rgba(0,0,0,.55),rgba(0,0,0,0))",
                      fontSize:9.5,lineHeight:1.2,color:"rgba(255,255,255,.92)",
                      whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",textAlign:"right"}}>📷 {p.photo.credit}</div>}
                </div>
              )}
              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8}}>
                <span className="pill pill-p">{BAND_PILL[p.band]}</span>
                <button aria-label={`Not for me: ${p.title}`} disabled={busy===p.ref} onClick={()=>dismiss(p)}
                  style={{background:"none",border:"none",color:C.t3,fontSize:18,lineHeight:1,cursor:"pointer",padding:4}}>×</button>
              </div>
              <div style={{fontFamily:"var(--font-display)",fontSize:19,color:C.t1,lineHeight:1.2,marginTop:2}}>{p.title}</div>
              <div style={{fontSize:11.5,color:C.t3}}>{p.who} · {p.howFar}</div>
              <div style={{fontSize:13,color:C.t1,lineHeight:1.45}}>{p.held}.</div>
              {p.matched&&<div style={{fontSize:12,color:C.t2,lineHeight:1.45}}>{p.matched}</div>}
              {p.leftOut&&<div style={{fontSize:11.5,color:C.t3,lineHeight:1.45}}>{p.leftOut}</div>}
              {/* The forecast, for tonight or this weekend, when the pick is
                  out of doors and the forecast spoils it — with each source's
                  credit and when it was fetched, which the terms ask for. */}
              <ForecastNote f={p.forecast}/>
              {/* When the weather is usually best — averages, said as averages. */}
              {p.weather?.line&&(
                <div style={{fontSize:11.5,color:C.t2,lineHeight:1.45}} title={p.weather.credit}>
                  🌤 {p.weather.line}
                  <div style={{fontSize:9.5,color:C.t3,marginTop:1}}>{p.weather.credit}</div>
                </div>
              )}
              <div style={{marginTop:"auto",paddingTop:6}}>
                <div style={{fontSize:13,color:C.t1,fontWeight:600}}>
                  About {money(p.cost.low)}–{money(p.cost.high)}{p.cost.each?" each":""}
                </div>
                <div style={{fontSize:10.5,color:C.t3,lineHeight:1.4,marginTop:2}}>{p.cost.label}</div>
                <button className="bsm bsm-p" style={{marginTop:10,width:"100%"}} onClick={()=>start(p)}>{p.cta}</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

// ─── One active trip and one active night out per group ──────────────────
// The owner's rule (a), 2026-09-25. Every path that makes a plan asks this
// first, so nothing is created on the phone only to be refused by the
// server. Same reading as the server (lib/one-active.ts): a concert is a
// night out, a group of one is never held up, a plan past its dates does not
// count. The server still answers 409 one_active for a group read stale.
function activePlanIn(g,type,ignore){
  if((g?.memberIds?.length??1)<=1)return null;
  return (g?.plans||[]).find(p=>p.id!==ignore&&!isTempId(p.id)
    &&planKind(p.type||"trip")===planKind(type)&&(p.status==="planning"||p.status==="voting")&&isLive(p,today()))||null;
}
function alreadyPlanningLine(p,g){
  return `You're already planning ${p.title||"one"} with ${g?.name||"this group"} — here it is`;
}

function HomeScreen({groups,um,push,toast,loading,loadFailed,onRetry,user,setTab,userLocation,goToProfileSection}){
  // The server has no idea what time it is where you are. Anything that reads
  // the clock waits for the browser rather than guessing and being corrected.
  const [mounted,setMounted]=useState(false);
  const [hour,setHour]=useState(12);
  useEffect(()=>{ setHour(new Date().getHours()); setMounted(true); },[]);
  // These were three San Francisco events hardcoded as the default, shown to
  // everyone everywhere until the API answered — and left standing forever if
  // it never did. An empty list that says so is more honest than a fixture.
  const [nearbyEvents,setNearbyEvents]=useState([]);
  const [nearbyState,setNearbyState]=useState("loading"); // loading|ready|denied|none
  const [nearbyReason,setNearbyReason]=useState(null);
  // Where "near you" is: the app's own answer, the one Discover uses —
  // a place somebody picked, then this device, then their home city. Home
  // used to ask the browser for itself, label the list with the profile's
  // home city whatever the coordinates said, and answer a refusal with
  // "reload". Now a refusal falls back to the home city on its own.
  const [hiddenRefs,setHiddenRefs]=useState(()=>new Set());
  useEffect(()=>{(async()=>{
    try{
      const r=await fetch("/api/recommendations/feedback");
      if(r.ok){const d=await r.json();setHiddenRefs(new Set(d.hidden||[]));}
    }catch(e){console.error("[home] could not read what you've ruled out",e);}
  })();},[]);
  useEffect(()=>{
    let live=true;
    const lat=userLocation?.lat, lng=userLocation?.lng;
    const city=userLocation?.city||userLocation?.formatted||"";
    if(lat==null&&!city){setNearbyState("denied");return;}
    setNearbyState("loading");
    (async()=>{
      try{
        const q=lat!=null&&lng!=null
          ?`lat=${lat}&lng=${lng}&city=${encodeURIComponent(city)}`
          :`city=${encodeURIComponent(city)}`;
        const res=await fetch("/api/nearby?"+q);
        if(!live)return;
        if(res.ok){
          const data=await res.json();
          setNearbyEvents(data.events||[]);
          setNearbyReason(data.reason||null);
          setNearbyState(data.events?.length?"ready":"none");
        }else{
          console.error("[home] nearby returned",res.status);
          setNearbyReason("provider_error");
          setNearbyState("none");
        }
      }catch(e){
        console.error("[home] nearby failed",e);
        if(live){setNearbyReason("provider_error");setNearbyState("none");}
      }
    })();
    return()=>{live=false;};
  },[userLocation?.lat,userLocation?.lng,userLocation?.city]);
  const allPlans=groups.flatMap(g=>g.plans.map(p=>({...p,group:g})));
  // "Where next?" is a title, not something to say what you want from.
  const tripCalled=p=>p.title&&p.title!=="Where next?"
    ?p.title
    :`${p.group?.name||"the group"}'s next ${p.type==="restaurant"?"night out":"trip"}`;
  // What is ahead, by date. This used to be chosen by status — booked, voting
  // or approved — so a plan still being planned, which is every plan when it
  // is first made, never appeared here, while a trip booked for last month
  // stayed forever. Soonest first; a plan nobody has dated yet follows,
  // because it is still coming even if nobody knows when.
  const todayISO=today();
  const upcoming=[
    ...groupSchedule(groups,todayISO,500).map(r=>({...r.plan,group:r.group})),
    ...allPlans.filter(p=>!p.startDate&&p.status!=="completed"&&p.status!=="cancelled"),
  ].filter(p=>isLive(p,todayISO));
  // Only plans still on. The vote, pay and plan actions had no date check,
  // so a dinner last Sunday still asked for votes and money here.
  const live=allPlans.filter(p=>isLive(p,todayISO));
  // What now, for each plan on this screen, from lib/next-action.ts — the
  // same answer the plan's own screen and its checkout give. This list was
  // five hand-written rules over plans.status, and said "Moab is ready to
  // book" over a trip whose checkout said there was nothing to pay, and
  // "Everyone's in" to a trip of one.
  const onScreen=[...new Map([...live,...upcoming].map(p=>[p.id,{plan:p,group:p.group}])).values()];
  const nexts=useNextActions(onScreen,user?.id);
  // Waiting on YOU: the states with something for the reader to do. A wait
  // on other people, a booking with the provider and a trip that is booked
  // are not, and are left to the plan's own screen and its chip.
  const FOR_YOU=["needs_trip_input","vote_open","lock_in","pay_share","needs_travel_details","ready_to_book","finish_elsewhere","needs_attention"];
  // Ordered by how close the trip is to finished: the one nearly done pulls
  // hardest, and the top item is always the one to do first.
  const actions=live.map(p=>({plan:p,na:nexts[p.id]}))
    .filter(a=>a.na&&a.na.cta&&FOR_YOU.includes(a.na.state))
    .map(a=>({...a,rank:-a.na.rail.findIndex(d=>d.state==="current")}))
    .sort((x,y)=>x.rank-y.rank).slice(0,4);
  const shownKey=actions.map(a=>`${a.plan.id}:${a.na.state}`).join(",");
  useEffect(()=>{
    for(const a of actions)trackEvent("checkout_state_shown",{state:a.na.state,cta:ctaId(a.na.cta),screen:"home"},{planId:a.plan.id,groupId:a.plan.group?.id});
  },[shownKey]);
  const doNext=async(a)=>{
    const changed=await runNextCta(a.na.cta,{na:a.na,screen:"home",planId:a.plan.id,groupId:a.plan.group?.id,push,toast,goToProfileSection});
    if(changed)forgetNext(a.plan.id);
  };

  // A trip is named once on this screen.
  //
  // "4 things waiting on you" and "Upcoming trips" were drawn from the same
  // plans, so Moab and the Raleigh dinner each appeared twice, a few inches
  // apart, under two headings. The top list is the one with something to do
  // in it — it says what is waiting and carries the button — so anything it
  // names comes out of the strip below rather than the other way round.
  const spokenFor=new Set(actions.map(a=>a.plan?.id).filter(Boolean));
  const alsoComing=upcoming.filter(p=>!spokenFor.has(p.id));
  return(
    <div style={{padding:"12px 0 0"}}>
      <div style={{padding:"14px 20px 12px"}}>
        {/* Rendered after mount, and empty before it. The hour and the day are
            the browser's, not the server's: rendering them server-side meant
            "Good afternoon" from a machine in UTC against "Good morning" in
            the browser, which is a text mismatch, which fails hydration —
            React then replaced the document on every single load. The space is
            held so nothing jumps when it arrives. */}
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:5,minHeight:18}}>
          <div style={{fontSize:13.5,color:C.t2,fontWeight:500}}>
            {mounted?(<>
              {hour<12?"Good morning":hour<17?"Good afternoon":"Good evening"}
              {firstNameOf(user,"")&&`, ${firstNameOf(user)}`}
            </>):null}
          </div>
          {mounted&&<NotificationsBell/>}
        </div>
        {/* A question rather than a greeting, because the answer is the whole
            point of the app. One word carries the accent, and the question
            changes by the day so opening Reach on Tuesday does not feel like
            Monday. The date decides it, so it cannot flicker between renders
            or disagree with what was on screen a second ago. */}
        {(()=>{
          // Same reason: which day it is depends on where you are standing.
          const q=GREETING_QUESTIONS[(mounted?dayIndex():0)%GREETING_QUESTIONS.length];
          return(
            <div className="display" style={{fontSize:34,color:C.t1,lineHeight:1.15,fontWeight:600,letterSpacing:"-.01em"}}>
              {q.before}<span style={{color:C.accent}}>{q.word}</span>{q.after}
            </div>
          );
        })()}
        <div style={{fontSize:13.5,color:C.t2,marginTop:8,lineHeight:1.55}}>
          The best plans start with one person saying when.
        </div>
        {/* Nothing to call them by. Say where to fix it rather than greeting
            "there" forever. Waits for /api/me so it cannot flash on load. */}
        {user?.id&&firstNameOf(user,"")===""&&(
          <div {...pressable} onClick={()=>setTab("profile")}
            style={{fontSize:12.5,color:C.accentText,marginTop:6,fontWeight:600,cursor:"pointer"}}>
            What should we call you? Add your name →
          </div>
        )}
      </div>

      {/* Draft resume banner */}
      {(()=>{
        try{
          if(typeof window==="undefined")return null;
          const d=window.localStorage.getItem("reach_plan_draft");
          if(!d)return null;
          const dr=JSON.parse(d);
          if(!dr?.planType&&!dr?.gid)return null;
          const typeLabel=dr.planType==="restaurant"?"dinner out":dr.planType==="concert"?"concert night":dr.planType==="weekend"?"weekend away":"trip";
          // The flow's own list of screens, so this says the same "of N" the
          // flow does — it was 4, 5 or 6 written here while the flow had 5, 6 or 7.
          // Before a kind is picked there is no total to say: the flow shows
          // none either, and "of 7" was the trip's count for a draft that may
          // turn out to be a five-screen dinner.
          const totalSteps=dr.planType?createPlanSteps(dr.planType).length:null;
          return(
            <div style={{margin:"0 20px 14px",background:`linear-gradient(135deg,${C.accentDim},rgba(108,99,255,.05))`,border:`1px solid ${C.accentBorder}`,borderRadius:16,padding:"12px 14px",display:"flex",alignItems:"center",gap:12,cursor:"pointer"}} onClick={()=>push("createPlan",{})}>
              <div style={{fontSize:26,flexShrink:0}}>{dr.planType==="restaurant"?"🍽️":dr.planType==="concert"?"🎵":dr.planType==="weekend"?"🏡":"✈️"}</div>
              <div style={{flex:1}}>
                <div style={{fontSize:13,fontWeight:600,color:C.t1}}>Resume your draft</div>
                <div style={{fontSize:12,color:C.t2,marginTop:2}}>
                  {dr.planName||`New ${typeLabel}`} · Step {(dr.step||0)+1}{totalSteps?` of ${totalSteps}`:""}
                </div>
                {totalSteps&&(
                  <div style={{marginTop:6,display:"flex",gap:3}}>
                    {Array.from({length:totalSteps}).map((_,i)=>(
                      <div key={i} style={{flex:1,height:2,borderRadius:1,background:i<=(dr.step||0)?C.accent:C.s3}}/>
                    ))}
                  </div>
                )}
              </div>
              <div style={{fontSize:18,color:C.accentText,fontWeight:600}}>→</div>
            </div>
          );
        }catch{return null;}
      })()}

      {actions.length>0&&(
        <div style={{margin:"0 20px 18px",background:C.accentDim,border:`1px solid ${C.accentBorder}`,borderRadius:20,padding:16}}>
          <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:12}}>
            <div style={{width:8,height:8,borderRadius:"50%",background:C.accent}}/>
            <span style={{fontSize:11,fontWeight:700,textTransform:"uppercase",letterSpacing:".08em",color:C.accentText}}>
              {actions.length===1?"Waiting on you":`${actions.length} things waiting on you`}
            </span>
          </div>
          {actions.map((a,i)=>(
            <div key={a.plan.id} {...pressable} onClick={()=>push("planDetail",{planId:a.plan.id,groupId:a.plan.group.id})} style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,padding:"9px 0",borderTop:i?"1px solid "+C.accentBorder:"none",cursor:"pointer"}}>
              <div style={{flex:1,minWidth:0}}>
                <div style={{fontSize:13,color:C.t1,fontWeight:500}}>{a.na.title}</div>
                <div style={{fontSize:11,color:C.t2,marginTop:2}}>{tripCalled(a.plan)}</div>
              </div>
              <button className="bsm bsm-p" onClick={e=>{e.stopPropagation();doNext(a);}}>{a.na.cta.label}</button>
            </div>
          ))}
        </div>
      )}
      {(alsoComing.length>0||groups.length>0)&&(
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"0 20px 10px"}}>
        <span className="sl">Upcoming trips</span>
        <span style={{fontSize:12,color:C.accentText,cursor:"pointer"}} onClick={()=>setTab("groups")}>See all →</span>
      </div>
      )}
      {(alsoComing.length>0||groups.length>0)&&(
      <div style={{display:"flex",gap:12,padding:"0 20px 18px",overflowX:"auto",scrollbarWidth:"none"}}>
        {alsoComing.map(plan=>(
          <PhotoFrame key={plan.id} src={plan.imageUrl&&plan.imageCredit?plan.imageUrl:null}
            alt={photoAlt(plan.destinationCity,plan.title)}>{({ok:hasPhoto,img})=>(
          <div {...pressable} onClick={()=>push("planDetail",{planId:plan.id,groupId:plan.group.id,...(nexts[plan.id]?.bookedForMe?{initialTab:"bookings"}:{})})}
            style={{minWidth:200,background:`linear-gradient(145deg,#1a1060,${C.accent})`,borderRadius:20,border:`1px solid ${C.border}`,cursor:"pointer",flexShrink:0,transition:"transform .15s",
              // A picture of the place they are actually going. The gradient
              // stays underneath, so a photo that fails to load leaves the
              // card as it always looked rather than a white rectangle.
              position:"relative",overflow:"hidden"}}>
            {img}
            {/* Dark enough to read white text on any photograph. */}
            {hasPhoto&&(
              <div style={{position:"absolute",inset:0,
                background:"linear-gradient(160deg,rgba(0,0,0,.28),rgba(0,0,0,.78))"}}/>
            )}
            <div style={{padding:16,position:"relative"}}>
              {/* Where it stands, from the same answer as the plan's own
                  screen. Nothing until that is known, never a guess from
                  plans.status. */}
              {nexts[plan.id]&&(
                <span className={`pill ${nextTone(nexts[plan.id])}`} style={{marginBottom:10,display:"inline-flex"}}>
                  {nexts[plan.id].chip}
                </span>
              )}
              <div style={{fontFamily:"var(--font-display)",fontSize:20,color:"white",marginBottom:4}}>{plan.title}</div>
              <div style={{fontSize:12,color:"rgba(255,255,255,.65)",marginBottom:10}}>{plan.startDate?plan.dates:"No date yet"} · {plan.group.name}</div>
              {/* How long until it. Counted between calendar days rather
                  than between instants, so a trip on Friday reads "In 2
                  days" all Wednesday instead of ticking over at eight in the
                  evening when UTC rolls. A plan with no real date carries no
                  countdown — a number for a date nobody set would be one the
                  app invented. */}
              {countdown(plan)&&(
                <div style={{display:"inline-flex",alignItems:"center",gap:5,marginBottom:10,
                  padding:"3px 9px",borderRadius:20,background:"rgba(255,255,255,.16)",
                  fontSize:11,fontWeight:700,color:"white",letterSpacing:".01em"}}>
                  {countdown(plan)}
                </div>
              )}
              <AvCluster ids={plan.participants} um={um} max={4}/>
              {/* Booked: the card opens on the trip itself, and says so. The
                  card is the one way in — this is its label, not a second
                  button beside it. */}
              {nexts[plan.id]?.bookedForMe&&(
                <div style={{fontSize:12,fontWeight:700,color:"white",marginTop:10}}>See your trip →</div>
              )}
              {/* Whose photograph it is. A picture is somebody's work, and
                  the licence it is free under asks for the credit — so it
                  travels with the picture or the picture is not shown. */}
              {hasPhoto&&(
                <div style={{fontSize:9.5,color:"rgba(255,255,255,.55)",marginTop:8,lineHeight:1.3}}>
                  Photo: {plan.imageCredit}
                </div>
              )}
            </div>
          </div>
          )}</PhotoFrame>
        ))}
        <div {...pressable} onClick={()=>push("createPlan",{fresh:true})} style={{minWidth:130,background:"transparent",border:`2px dashed ${C.border}`,borderRadius:20,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:8,padding:20,cursor:"pointer",flexShrink:0}}>
          <div style={{fontSize:24,color:C.t3}}>＋</div>
          <div style={{fontSize:12,color:C.t2,fontWeight:500,textAlign:"center"}}>New plan</div>
        </div>
      </div>
      )}
      {/* Trips worth taking, from towns we hold checked venues for. Each
          card's one action starts a plan already pointed at that town, which
          nothing else on Home does: "＋ New plan" and "Sort one evening"
          start a blank one. */}
      <TripPicks push={push} userLocation={userLocation} toast={toast} groups={groups}/>
      {/* The tables Reach is watching for them, with Stop. Nothing when there are none. */}
      <WatchesCard toast={toast}/>
      {/* Answering this makes every other screen better, so it sits above
          the ways in rather than buried in a settings list. It goes away the
          moment it is answered. */}
      {user&&user.quizComplete===false&&(
        <div {...pressable} onClick={()=>push("taste")}
          style={{margin:"0 20px 14px",background:C.accentDim,border:`1px solid ${C.accentBorder}`,
            borderRadius:18,padding:16,display:"flex",gap:12,cursor:"pointer",alignItems:"center"}}>
          <span style={{fontSize:28}}>✨</span>
          <div style={{flex:1}}>
            <div style={{fontSize:14,fontWeight:600,color:C.t1,marginBottom:3}}>
              What kind of traveller are you?
            </div>
            <div style={{fontSize:12.5,color:C.t2,lineHeight:1.55}}>
              {QUIZ_COUNT_WORD} taps, about a minute. Then the places we've checked near you that fit,
              wherever we've mapped so far — and what Discover shows you is aimed at you.
            </div>
            <div style={{fontSize:12,color:C.accentText,marginTop:6,fontWeight:600}}>Start →</div>
          </div>
        </div>
      )}
      {/* "Jump back in" is gone. It offered a way into the first group and a
          way to start another, and the screen already carries both: the
          actions list at the top names every trip waiting on somebody, the
          Upcoming trips row is right there, and the Groups tab is one tap
          away in the nav. A returning person does not need a fourth door
          into the same rooms.
          The first visit is a different screen with a different problem, and
          "Three ways to start" is the answer to it — nothing to jump back
          into, and the most committing thing in the app is not a good first
          move. That stays. */}
      {/* Only once we know. `groups` is empty while it is still being
          fetched, so a returning person was shown "Three ways to start" —
          the first-visit screen, telling them they have nothing — for as
          long as the request took, and then it was replaced by their trips.
          Telling somebody they have no plans is not a loading state. */}
      {/* Nor is a failed load (F19-03): "Three ways to start" over a 500
          tells somebody with trips that they have none. */}
      {groups.length===0&&!loading&&loadFailed&&<TripsLoadFailed why={loadFailed} onRetry={onRetry}/>}
      {groups.length===0&&!loading&&!loadFailed&&(<>
      <div style={{padding:"0 20px 10px"}}>
        <span className="sl">Three ways to start</span>
      </div>
      {([

        // A first visit used to offer exactly one thing, and it was the most
        // committing thing in the app: name a group, pick people, start a
        // plan. Nobody's first move should cost that much. These are ordered
        // by what they ask of you — look at something real, book one evening,
        // then plan the whole thing.
        {emoji:"🧭",text:"Have a look at what's on near you tonight. Costs nothing to browse.",cta:"Open Discover →",action:()=>setTab("discover")},
        {emoji:"🍽️",text:"Just booking one dinner or one gig? That counts as a plan.",cta:"Sort one evening →",action:()=>push("createPlan",{fresh:true,evening:true})},
        {emoji:"✈️",text:"Or do the whole thing — solo, or with everyone.",cta:"Plan a trip →",action:()=>push("createGroup")},
      ]).filter(Boolean).map((ins,i)=>(
        <div key={i} {...pressable} onClick={ins.action} style={{margin:"0 20px 10px",background:C.s1,border:"1px solid "+C.border,borderRadius:16,padding:14,display:"flex",gap:12,cursor:"pointer"}}>
          <span style={{fontSize:24}}>{ins.emoji}</span>
          <div>
            <div style={{fontSize:13,color:C.t1,lineHeight:1.5}}>{ins.text}</div>
            <div style={{fontSize:12,color:C.accentText,marginTop:4,fontWeight:500}}>{ins.cta}</div>
          </div>
        </div>
      ))}
      </>)}
      <div style={{padding:"14px 20px 6px",display:"flex",alignItems:"center",justifyContent:"space-between"}}>
        <span className="sl">Near you</span>
        {(userLocation?.city||userLocation?.formatted)&&<span style={{fontSize:11,color:C.t3}}>📍 {userLocation.city||userLocation.formatted}</span>}
      </div>
      {/* Three, and the rest on Discover. Home showing the whole list was a
          second, worse copy of Discover — and it ignored everything somebody
          had said "not for me" to there. Same key Discover hides by. */}
      {nearbyEvents.filter(n=>!hiddenRefs.has(`${String(n.source||"unknown").toLowerCase()}:local_${n.id}`)).slice(0,3).map((n,i)=>(
        <div key={i}
          onClick={()=>{ if(n.url)window.open(n.url,"_blank","noopener,noreferrer"); }}
          style={{margin:"0 20px 8px",background:C.s1,border:`1px solid ${C.border}`,borderRadius:14,padding:"11px 14px",display:"flex",alignItems:"center",gap:12,cursor:n.url?"pointer":"default"}}>
          <span style={{fontSize:26,flexShrink:0}}>{n.emoji}</span>
          <div style={{flex:1}}>
            <div style={{fontSize:14,fontWeight:500,color:C.t1}}>{n.title}</div>
            <div style={{fontSize:11,color:C.t2,marginTop:2}}>{n.meta}</div>
            <ForecastNote f={n.weather} style={{marginTop:6}}/>
          </div>
          <div style={{textAlign:"right",flexShrink:0}}>
            {n.price&&<div style={{fontSize:12,color:C.accentText,fontWeight:600}}>{n.price}</div>}
            {n.dist&&<div style={{fontSize:11,color:C.t3,marginTop:1}}>{n.dist}</div>}
          </div>
        </div>
      ))}
      {nearbyState!=="ready"&&(
        <div style={{margin:"0 20px",padding:"14px 16px",background:C.s1,border:`1px solid ${C.border}`,borderRadius:14,fontSize:12.5,color:C.t2,lineHeight:1.5}}>
          {nearbyState==="loading"?"Looking for things to do near you…"
            :nearbyState==="denied"?<>Reach doesn't know where you are yet. <button onClick={()=>setTab("discover")} style={{background:"none",border:"none",padding:0,color:C.accentText,fontWeight:600,cursor:"pointer"}}>Pick a place →</button></>
            :nearbyReason==="no_key"?"Event listings aren't switched on for this deployment yet."
            :nearbyReason==="provider_error"?"Couldn't reach the listings just now. Try again shortly."
            :"Nothing close by just yet. Reach looks again every night."}
        </div>
      )}
      {nearbyState==="ready"&&nearbyEvents.length>3&&(
        <button onClick={()=>setTab("discover")}
          style={{margin:"2px 20px 0",background:"none",border:"none",padding:0,color:C.accentText,fontSize:12.5,fontWeight:600,cursor:"pointer"}}>
          More near you on Discover →
        </button>
      )}
      {nearbyState==="ready"&&<OsmCredit/>}
      <div style={{height:20}}/>
    </div>
  );
}


// ─── Waiting for an itinerary ─────────────────────────────────────────────
// Building a week of real places takes about 25 seconds. The whole wait used
// to be a button reading "Building… ✨", which gives someone no idea whether
// it is working, how long is left, or whether to walk away.
//
// Every line below describes something the request is genuinely doing, paced
// against the measured runtime. No invented steps and no fake percentage that
// sticks at 90.
// Not rendered anywhere today — grep says this component has no call site.
// Left in place rather than deleted because it is somebody's work and the
// simpler "Building your days…" button is what ships instead; but its copy is
// written to be true whether one person is travelling or eight, so that
// wiring it up later cannot quietly ship group copy to a solo trip.
function BuildingItinerary({destination,nights,onCancel}){
  // Still describes exactly what the request is doing — the warmth is in the
  // wording, not in inventing steps that are not happening.
  const steps=[
    {at:0,  t:"Reading the room — what you told us you wanted"},
    {at:4,  t:`Working out where to put you in ${destination||"your destination"}`},
    {at:9,  t:"Finding dinners worth the trip"},
    {at:15, t:`Writing all ${nights||7} days, breakfast to last orders`},
    {at:22, t:"Arguing with ourselves about the second evening"},
    {at:28, t:"Adding the bits you'd only know the second time round"},
    {at:36, t:"Checking nothing has you in two places at once"},
  ];
  const [secs,setSecs]=useState(0);
  useEffect(()=>{
    const id=setInterval(()=>setSecs(s=>s+1),1000);
    return ()=>clearInterval(id);
  },[]);
  const current=steps.filter(s=>s.at<=secs).slice(-1)[0]||steps[0];
  // Eases toward 95% over ~35s and waits there rather than claiming completion.
  const pct=Math.min(95,Math.round((1-Math.exp(-secs/12))*100));
  const over=secs>45;

  return(
    <div style={{position:"absolute",inset:0,background:C.bg,zIndex:300,
      display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:"0 32px"}}>
      <div style={{fontSize:44,marginBottom:18}}>🗺️</div>
      <div style={{fontFamily:"var(--font-display)",fontSize:26,color:C.t1,textAlign:"center",lineHeight:1.2,marginBottom:8}}>
        Building your {destination||"trip"}
      </div>
      <div style={{fontSize:13.5,color:C.t2,textAlign:"center",marginBottom:26,minHeight:38,lineHeight:1.5}}>
        {over
          ? "Taking its time. Still going — a few more seconds."
          : current.t}
      </div>
      <div style={{width:"100%",maxWidth:280,height:6,background:C.s3,borderRadius:3,overflow:"hidden",marginBottom:10}}>
        <div style={{width:`${pct}%`,height:"100%",background:`linear-gradient(90deg,${C.accentDeep},${C.accent})`,
          borderRadius:3,transition:"width 1s linear"}}/>
      </div>
      <div style={{fontSize:11.5,color:C.t3,marginBottom:28}}>
        {secs}s · usually about 25
      </div>
      {onCancel&&(
        <button onClick={onCancel}
          style={{background:"none",border:"none",color:C.t2,fontSize:13,cursor:"pointer",padding:"8px 0"}}>
          Cancel
        </button>
      )}
    </div>
  );
}

// ─── DISCOVER ────────────────────────────────────────────────────────────────
// ─── Saying where you actually are ──────────────────────────────────────
// The app being wrong about somebody's location has happened twice —
// Aberdeen shown Pittsburgh, and before that San Francisco — so every screen
// that plans around a place has to let the person correct it, and the
// correction has to stick. Detection can be wrong; this is how you say so.
//
// Shared by Discover and by the night out, which are the two screens whose
// whole answer depends on where you are standing. A trip is different: it
// departs from where you live, which is a profile setting and not a GPS
// reading.
function PlaceLine({userLocation,setPlaceOverride,toast,prefix,fallback,hint}){
  const [picking,setPicking]=useState(false);
  const [query,setQuery]=useState("");
  const [hits,setHits]=useState([]);
  const [searching,setSearching]=useState(false);

  const city=userLocation?.city||userLocation?.formatted;

  const search=async(q)=>{
    const term=(q||"").trim();
    if(term.length<3){setHits([]);return;}
    setSearching(true);
    try{
      // Through our own server: a browser cannot set the User-Agent the
      // map's usage policy requires, and calling it from the page was
      // blocked by CORS in production — so this search never worked at all.
      const r=await fetch("/api/geo?limit=6&q="+encodeURIComponent(term));
      if(!r.ok)throw new Error(String(r.status));
      const found=await r.json();
      setHits((found.hits||[]).map(h=>({
        label:h.label, lat:h.lat, lng:h.lng,
      })).filter(h=>Number.isFinite(h.lat)&&Number.isFinite(h.lng)));
    }catch(e){
      console.error("[place] search failed",e);
      toast&&toast("Couldn't search for that just now — try again in a moment");
    }
    setSearching(false);
  };

  return(
    <>
      {/* The whole line is the control, 44pt tall: "change ▾" alone was 16pt. */}
      <div {...pressable} data-place-line="" onClick={()=>setPicking(true)}
        style={{fontSize:".9375rem",color:C.t2,minHeight:44,margin:"-4px 0",display:"flex",alignItems:"center",flexWrap:"wrap",cursor:setPlaceOverride?"pointer":"default"}}>
        <span>{city?prefix+" "+city:fallback}</span>
        {setPlaceOverride?<span style={{color:C.accentText,marginLeft:6,fontWeight:600,whiteSpace:"nowrap"}}>· change <span aria-hidden="true">▾</span></span>:null}
      </div>
      {picking&&setPlaceOverride&&(
        <div style={{marginTop:10,padding:"12px 14px",background:C.s2,
          border:`1px solid ${C.border}`,borderRadius:14,textAlign:"left"}}>
          <div style={{fontSize:12.5,color:C.t2,marginBottom:8,lineHeight:1.5}}>
            {hint||"Where should we look? This sticks until you clear it."}
          </div>
          <input className="inp" autoFocus value={query} placeholder="Aberdeen, Scotland"
            onChange={e=>{setQuery(e.target.value);search(e.target.value);}}/>
          {searching&&<div style={{fontSize:12,color:C.t3,marginTop:8}}>Looking…</div>}
          {hits.map((h,i)=>(
            <div key={i} {...pressable}
              onClick={()=>{
                const label=h.label.split(",")[0].trim();
                setPlaceOverride({lat:h.lat,lng:h.lng,city:label,formatted:label});
                setPicking(false);setQuery("");setHits([]);
                toast&&toast("Showing "+label);
              }}
              style={{padding:"9px 2px",borderTop:`1px solid ${C.border}`,fontSize:13,
                color:C.t1,cursor:"pointer",lineHeight:1.4}}>
              {h.label}
            </div>
          ))}
          <div style={{display:"flex",gap:8,marginTop:10}}>
            {userLocation?.source==="override"&&(
              <button className="bs" style={{flex:1}}
                onClick={()=>{setPlaceOverride(null);setPicking(false);toast&&toast("Back to where you are");}}>
                Use my location
              </button>
            )}
            <button className="bs" style={{flex:1}} onClick={()=>{setPicking(false);setHits([]);}}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </>
  );
}

// ─── Discover's cards ────────────────────────────────────────────────────
// One style per list, one action per card. Each card was a 175px hero of the
// same orange gradient — 43 of 66 in Raleigh — with the price line set as a
// headline, a date chip repeating the line under the title, a "Near you" that
// repeated the 📍 chip, and a "Take a look →" doing what tapping the card
// already did. Now the card is the one control; the ⋯ beside it holds the
// two verdicts; every line on it is a field we hold.

// A card with no photo is tinted by what it is, not painted the same orange.
const DISCOVER_TINT={"Music":C.accentDim,"Food & drink":C.amberDim,"Outdoors":C.greenDim,
  "Arts & stage":C.blueDim,"Sport":C.redDim,"Other":C.s2};

/** "12 mi" as it is said aloud. Null when no distance is held. */
function milesSpoken(dist){
  const m=milesOf(dist);
  if(m==null)return null;
  const n=Math.round(m*10)/10;
  return `${n} ${n===1?"mile":"miles"}`;
}

/**
 * The price line: a held price as listed, else where to find it (priceLabel)
 * — a caption, never a headline. A listing whose title says it is sold out
 * says so, and that the detail has other places to look (ticketSources).
 */
function discoverPrice(exp){
  if(/\bsold[\s-]*out\b/i.test(String(exp.title||"")))
    return {text:`Sold out on ${exp.provider==="ticketmaster"?"Ticketmaster":"their site"} · other sellers inside`,known:false};
  const p=priceLabel(exp);
  return p.known?{text:`${p.line} as listed`,known:true}:{text:p.line,known:false};
}

// The stacking of a Discover list: a card's ⋯ above the cards, an open menu
// one above that, and the pinned day header above them all.
const DISCOVER_MENU_Z=1;
const DISCOVER_DAY_Z=3;

/**
 * The ⋯ beside a card: "Already done it" and "Not for me". A menu in the
 * accessible sense — focus moves into it, arrows move within it, Escape or a
 * tap outside closes it and puts focus back on ⋯.
 */
function DiscoverHide({title,open,onToggle,onClose,onRule,onPhoto}){
  const wrap=useRef(null);
  const btn=useRef(null);
  const menu=useRef(null);
  const latest=useRef(onClose);
  latest.current=onClose;
  useEffect(()=>{
    if(!open)return;
    menu.current?.querySelector('[role="menuitem"]')?.focus();
    const close=()=>{latest.current();btn.current?.focus();};
    const onKey=e=>{
      if(e.key==="Escape"){e.preventDefault();close();return;}
      if(e.key!=="ArrowDown"&&e.key!=="ArrowUp")return;
      const items=[...(menu.current?.querySelectorAll('[role="menuitem"]')||[])];
      if(!items.length)return;
      e.preventDefault();
      const i=items.indexOf(document.activeElement);
      items[(i+(e.key==="ArrowDown"?1:-1)+items.length)%items.length].focus();
    };
    const onDown=e=>{ if(wrap.current&&!wrap.current.contains(e.target))close(); };
    document.addEventListener("keydown",onKey);
    document.addEventListener("pointerdown",onDown);
    return()=>{document.removeEventListener("keydown",onKey);document.removeEventListener("pointerdown",onDown);};
  },[open]);
  const item={display:"flex",alignItems:"center",width:"100%",minHeight:44,textAlign:"left",padding:"0 16px",
    border:"none",background:"none",cursor:"pointer",...T.subhead,color:C.t1};
  return(
    // Under the pinned day header (DISCOVER_DAY_Z), so a card scrolling
    // beneath it does not draw its ⋯ over the header and take its taps; an
    // open menu one above the next card's ⋯.
    <div ref={wrap} style={{position:"absolute",top:4,right:4,zIndex:open?DISCOVER_MENU_Z+1:DISCOVER_MENU_Z}}>
      <button ref={btn} aria-label={`Options for ${title}`} aria-haspopup="menu" aria-expanded={open}
        onClick={onToggle}
        style={{width:44,height:44,minHeight:44,padding:0,border:"none",background:"none",cursor:"pointer",
          display:"flex",alignItems:"center",justifyContent:"center"}}>
        <span aria-hidden="true" style={{width:32,height:32,borderRadius:16,display:"flex",alignItems:"center",
          justifyContent:"center",fontSize:"1.125rem",lineHeight:1,
          ...(onPhoto
            ?{background:"rgba(0,0,0,.5)",color:"#fff",backdropFilter:"blur(6px)",WebkitBackdropFilter:"blur(6px)"}
            :{background:C.s2,color:C.t1,border:`1px solid ${C.border}`})}}>⋯</span>
      </button>
      {open&&(
        <div ref={menu} role="menu" aria-label={title}
          style={{position:"absolute",top:44,right:4,zIndex:5,background:C.s1,border:`1px solid ${C.border}`,
            borderRadius:14,overflow:"hidden",minWidth:188,boxShadow:"0 10px 28px rgba(0,0,0,.22)"}}>
          <button role="menuitem" tabIndex={-1} onClick={()=>onRule("done")} style={item}>Already done it</button>
          <button role="menuitem" tabIndex={-1} onClick={()=>onRule("not_interested")}
            style={{...item,borderTop:`1px solid ${C.border}`}}>Not for me</button>
        </div>
      )}
    </div>
  );
}

/** "Red Hat Amphitheater · 1 mi", with the distance kept on one line. */
function WhereLine({exp}){
  return <>{exp.venue}{exp.venue&&exp.dist?" · ":""}{exp.dist&&<span style={{whiteSpace:"nowrap"}}>{exp.dist}</span>}</>;
}

/** A thing on: its time, its title, where and how far, its price, the forecast's word. */
function DiscoverEventCard({exp,when:computed,day,visited,open,onToggle,onClose,onRule,onOpen}){
  const price=discoverPrice(exp);
  const where=[exp.venue,exp.dist].filter(Boolean).join(" · ");
  // The listing's own words when it gave them ("Wednesdays, 7:30pm" says
  // more than "Every Wed"); else the time or weekly night worked out.
  const when=exp.whenText||computed;
  const spoken=[exp.title,[day,when].filter(Boolean).join(", "),
    [exp.venue,milesSpoken(exp.dist)].filter(Boolean).join(", "),price.text,visited?"You've been":null]
    .filter(Boolean).join(". ");
  return(
    <PhotoFrame src={exp.image&&exp.imageCredit?exp.image:null} alt={photoAlt(exp.imageOf,exp.title)}>{({ok,img})=>(
      <div style={{position:"relative",margin:"0 16px 8px"}}>
        <div style={{background:C.s1,border:`1px solid ${C.border}`,borderRadius:16,boxShadow:C.cardShadow,overflow:"hidden"}}>
          {/* Named, so it can be found: the end-to-end test opens the first. */}
          <button id={`dsc-card-${exp.id}`} className="exp-card dsc-press" aria-label={spoken} onClick={onOpen}
            style={{display:"flex",gap:12,alignItems:"flex-start",width:"100%",textAlign:"left",
              padding:"16px 56px 16px 16px",background:C.s1,border:"none",cursor:"pointer",color:C.t1}}>
            <span aria-hidden="true" style={{width:"4rem",height:"4rem",maxWidth:72,maxHeight:72,flexShrink:0,borderRadius:12,overflow:"hidden",
              position:"relative",background:DISCOVER_TINT[categoryGroup(exp.category)],
              display:"flex",alignItems:"center",justifyContent:"center",fontSize:"min(2rem,36px)",lineHeight:1}}>
              {ok?img:(exp.emoji||"🎟️")}
            </span>
            <span style={{flex:1,minWidth:0,display:"block"}}>
              {(when||visited)&&(
                <span style={{display:"block",...T.footnote,fontWeight:600,color:C.t2}}>
                  {[when,visited?"✓ You've been":null].filter(Boolean).join(" · ")}
                </span>
              )}
              <span className="dsc-clamp2" style={{...T.title3,color:C.t1,marginTop:2}}>{exp.title}</span>
              {where&&<span style={{display:"block",...T.subhead,color:C.t2,marginTop:4}}><WhereLine exp={exp}/></span>}
              <span style={{display:"block",...T.footnote,marginTop:4,color:price.known?C.t1:C.t2,fontWeight:price.known?600:400}}>
                {price.text}
              </span>
            </span>
          </button>
          {/* Its links are the sources' own, so it sits beside the card's
              button rather than inside it. */}
          {exp.weather?.line&&<div style={{padding:"0 16px 12px calc(16px + 4rem + 12px)"}}><ForecastNote f={exp.weather}/></div>}
        </div>
        <DiscoverHide title={exp.title} open={open} onToggle={onToggle} onClose={onClose} onRule={onRule} onPhoto={false}/>
        {ok&&<PhotoCredit credit={exp.imageCredit} link={exp.imageLink} style={{padding:"4px 4px 0"}}/>}
      </div>
    )}</PhotoFrame>
  );
}

// The shade under a place card's words on its photo. It was laid over the
// whole hero, clear until 35% of the way down — but the words are anchored to
// the bottom of a hero only 9rem tall, so they started near 17% and the label
// and first line of the title sat on bare photo (2.2:1 on a pale museum).
// Now it belongs to the words' own block: clear at its top edge, at .6 by
// the time the first word starts, so white over the palest pixel is 5.8:1.
const PLACE_SCRIM_TEXT_TOP=28;
const PLACE_SCRIM="linear-gradient(180deg,rgba(0,0,0,0) 0px,rgba(0,0,0,.6) 24px,rgba(0,0,0,.85) 100%)";

/** A place to go: what it is, its name, where and how far, where its price is. */
function DiscoverPlaceCard({exp,visited,open,onToggle,onClose,onRule,onOpen}){
  const price=discoverPrice(exp);
  const kind=kindWord(exp.kind)||exp.category||null;
  const where=[exp.venue,exp.dist].filter(Boolean).join(" · ");
  const because=exp.because?`Because you like ${String(exp.because).toLowerCase()}`:null;
  // "6-9 pm": a listing with no date of its own may still say when it is.
  const when=exp.whenText||null;
  const spoken=[exp.title,kind,when,[exp.venue,milesSpoken(exp.dist)].filter(Boolean).join(", "),
    price.text,because,visited?"You've been":null].filter(Boolean).join(". ");
  return(
    <PhotoFrame src={exp.image&&exp.imageCredit?exp.image:null} alt={photoAlt(exp.imageOf,exp.title)}>{({ok,img})=>{
      const soft=ok?"rgba(255,255,255,.88)":C.t2;
      return(
      <div style={{position:"relative",margin:"0 16px 8px"}}>
        <div style={{background:C.s1,border:`1px solid ${C.border}`,borderRadius:16,boxShadow:C.cardShadow,overflow:"hidden"}}>
          <button id={`dsc-card-${exp.id}`} className="exp-card dsc-press" aria-label={spoken} onClick={onOpen}
            style={{display:"block",width:"100%",padding:0,border:"none",background:C.s1,textAlign:"left",cursor:"pointer",color:C.t1}}>
            <span style={{position:"relative",display:"flex",flexDirection:"column",justifyContent:"flex-end",minHeight:"9rem",
              background:ok?"#1a1a1a":DISCOVER_TINT[categoryGroup(exp.category)],overflow:"hidden"}}>
              {img}
              <span style={{position:"relative",display:"block",padding:`${PLACE_SCRIM_TEXT_TOP}px 56px 14px 16px`,
                background:ok?PLACE_SCRIM:"none"}}>
                <span style={{display:"flex",gap:6,alignItems:"center",flexWrap:"wrap",...T.caption,color:soft}}>
                  <span aria-hidden="true">{exp.emoji}</span>
                  {kind&&<span>{kind}</span>}
                  {visited&&<span style={{fontWeight:600,color:ok?"#fff":C.t1}}>· ✓ You've been</span>}
                </span>
                <span className="dsc-clamp2" style={{...T.title2,color:ok?"#fff":C.t1,marginTop:4}}>{exp.title}</span>
                {where&&<span style={{display:"block",...T.subhead,color:soft,marginTop:2}}><WhereLine exp={exp}/></span>}
              </span>
            </span>
            <span style={{display:"block",padding:"12px 16px",borderTop:`1px solid ${C.border}`}}>
              {when&&<span style={{display:"block",...T.footnote,fontWeight:600,color:C.t1,marginBottom:2}}>{when}</span>}
              <span style={{display:"block",...T.footnote,color:price.known?C.t1:C.t2,fontWeight:price.known?600:400}}>{price.text}</span>
              {because&&<span style={{display:"block",...T.footnote,color:C.t2,marginTop:2}}>{because}</span>}
            </span>
          </button>
          {exp.weather?.line&&<div style={{padding:"0 16px 12px"}}><ForecastNote f={exp.weather}/></div>}
        </div>
        <DiscoverHide title={exp.title} open={open} onToggle={onToggle} onClose={onClose} onRule={onRule} onPhoto={ok}/>
        {ok&&<PhotoCredit credit={exp.imageCredit} link={exp.imageLink} style={{padding:"4px 4px 0"}}/>}
      </div>
      );
    }}</PhotoFrame>
  );
}

/** Three rows shaped like the cards they stand for, while the list is worked out. */
function DiscoverSkeleton(){
  return(
    <div aria-hidden="true">
      {[0,1,2].map(i=>(
        <div key={i} className="skel" style={{margin:"0 16px 8px",borderRadius:16,padding:16,display:"flex",gap:12}}>
          <div style={{width:"4rem",height:"4rem",borderRadius:12,background:C.s3,flexShrink:0}}/>
          <div style={{flex:1,display:"flex",flexDirection:"column",gap:8,paddingTop:4}}>
            <div className="skel-bar" style={{width:"30%"}}/>
            <div className="skel-bar" style={{width:"85%",height:16}}/>
            <div className="skel-bar" style={{width:"55%"}}/>
          </div>
        </div>
      ))}
    </div>
  );
}

function DiscoverScreen({push,groups,toast,user,userLocation,setPlaceOverride,onQuizChange}){
  // Whether the browser has actually been refused, or has simply never
  // answered. Both leave us without a location and they are not the same
  // thing: only one of them is the person's to fix, and telling somebody to
  // allow a permission they have already allowed is the app being wrong
  // about them in a way they cannot act on.
  //
  // Measured on production: with permission granted, getCurrentPosition
  // returned neither callback for over twenty seconds, past its own timeout.
  // That person was being told to allow location.
  const [geoAllowed,setGeoAllowed]=useState(null);   // null = not yet known
  const [geoDenied,setGeoDenied]=useState(false);
  useEffect(()=>{
    let live=true;
    navigator?.permissions?.query?.({name:"geolocation"})
      .then(p=>{ if(live){setGeoAllowed(p.state==="granted");setGeoDenied(p.state==="denied");} })
      .catch(()=>{});                                 // Safari, older browsers
    return ()=>{ live=false; };
  },[]);
  // A fresh load asks /api/nearby before the device has said where it is,
  // and the answer is no_location — which flashed "Allow location" at
  // somebody who had. Six seconds of skeleton first, unless refused outright.
  const [geoWaitOver,setGeoWaitOver]=useState(false);
  useEffect(()=>{const t=setTimeout(()=>setGeoWaitOver(true),6000);return()=>clearTimeout(t);},[]);
  const [filter,setFilter]=useState("All");
  const [localRecs,setLocalRecs]=useState([]);
  // What is on day by day for the week ahead — quizzes, karaoke, a festival
  // — gathered from listings that were never on the same calendar.
  const [week,setWeek]=useState([]);
  const [loading,setLoading]=useState(false);
  const [loaded,setLoaded]=useState(false);
  const [reason,setReason]=useState(null);
  const [thin,setThin]=useState(false);
  const [sources,setSources]=useState([]);
  // Whether anything here was found because of what they told us. When not,
  // the screen is a bit of everything and says so, once, quietly.
  const [personal,setPersonal]=useState(true);

  useEffect(()=>{
    if(loaded)return;
    // Show cached results instantly, refresh in background
    const hasCached=loadFromCache();
    if(!hasCached){
      loadLocalRecs();
    } else {
      // Refresh in background after showing cached
      setTimeout(loadLocalRecs, 100);
    }
  },[]);
  
  // Reload when location becomes available
  useEffect(()=>{
    if(userLocation&&!loaded)loadLocalRecs();
    if(userLocation&&loaded){
      // Location just became available, refresh
      setLoaded(false);
      setLocalRecs([]);
      loadLocalRecs();
    }
  },[userLocation?.lat]);

  const loadLocalRecs=async()=>{
    setLoading(true);
    try{
      const lat=userLocation?.lat;
      const lng=userLocation?.lng;
      const city=encodeURIComponent(userLocation?.city||userLocation?.formatted||"");
      let url="/api/nearby";
      if(lat&&lng)url+=`?lat=${lat}&lng=${lng}&city=${city}`;
      else if(city)url+=`?city=${city}`;

      // A request that hangs is asked once more rather than waited on: a cold
      // server counting Home's towns held Discover on skeletons for over
      // twenty-five seconds (e2e, 2026-11-06), and the second ask lands on a
      // warm one. Twelve seconds is five times its usual answer.
      const ask=async(ms)=>{
        const ctl=new AbortController();
        const timer=setTimeout(()=>ctl.abort(),ms);
        try{return await fetch(url,{signal:ctl.signal});}finally{clearTimeout(timer);}
      };
      let res;
      try{res=await ask(12000);}
      catch(e){
        if(e?.name!=="AbortError")throw e;
        console.warn("[discover] nearby took over 12s; asking again");
        res=await ask(20000);
      }
      if(res.ok){
        const data=await res.json();
        setReason(data.reason||null);
        // Which providers answered. A screen that cannot tell a quiet week
        // from a dead key tells everybody their city is boring.
        setSources(data.sources||[]);
        setPersonal(data.personal!==false);
        // How much there is here at all. A thin list shuffled daily is still
        // a thin list, and saying so beats implying a deep catalogue.
        setThin(!!data.thin);
        setWeek(data.week||[]);
        // What came back is the answer, empty or not. An empty answer used to
        // leave the last list on screen — another session's, or another
        // city's — under this place's name.
        setLocalRecs(data.events||[]);
        try{
          if(data.events?.length)sessionStorage.setItem("reach_nearby",JSON.stringify({
            // The week too: without it a cached list has no weekly nights.
            events:data.events,week:data.week||[],city:data.city,ts:Date.now(),
            // Where it was for, so a cached list is only reused for the same place.
            lat:lat!=null?Math.round(lat*100)/100:null,lng:lng!=null?Math.round(lng*100)/100:null,
          }));
          else sessionStorage.removeItem("reach_nearby");
        }catch(e){}
      }else{
        console.error("[discover] nearby returned",res.status);
        setReason("provider_error");
      }
    }catch(e){
      console.error("[discover] nearby failed",e);
      setReason("provider_error");
    }
    setLoaded(true);
    setLoading(false);
  };

  // Load from cache immediately, then refresh in background
  const loadFromCache=()=>{
    try{
      const cached=sessionStorage.getItem("reach_nearby");
      if(!cached)return false;
      const {events,week:cachedWeek,ts,lat,lng,city}=JSON.parse(cached);
      // Only for the place it was fetched for. A list cached in Raleigh was
      // shown as "near you" in Aberdeen until the refresh landed.
      const here=userLocation||{};
      const samePlace=here.lat!=null&&lat!=null
        ?Math.abs(Math.round(here.lat*100)/100-lat)<0.02&&Math.abs(Math.round(here.lng*100)/100-lng)<0.02
        :!!city&&city===(here.city||here.formatted);
      if(samePlace&&Date.now()-ts<7200000&&events?.length){
        setLocalRecs(events);
        setWeek(Array.isArray(cachedWeek)?cachedWeek:[]);
        setLoaded(true);
        return true;
      }
    }catch(e){}
    return false;
  };

  // Real inventory only. This used to append six hardcoded experiences —
  // Northern Lights, Nobu Malibu, a Beyoncé date in 2026 — which were the same
  // six for everyone, everywhere, and could not be bought. It also dropped the
  // booking url the API had already returned for every real event.
  // Places this person has ruled on. Loaded once; the server decides what
  // stays hidden, so Discover and trip generation hide the same things
  // rather than each having its own opinion.
  const [hidden,setHidden]=useState(()=>new Set());
  // Places they have been. Shown, not hidden — "already done it" is keeping
  // track, and a studio somebody liked is somewhere to go back to.
  const [visited,setVisited]=useState(()=>new Set());
  const [asking,setAsking]=useState(null);     // the card whose × is open
  const [undo,setUndo]=useState(null);         // {ref,title} for the toast

  useEffect(()=>{(async()=>{
    try{
      const r=await fetch("/api/recommendations/feedback");
      if(!r.ok)return;                         // nothing hidden is the old behaviour
      const d=await r.json();
      setHidden(new Set(d.hidden||[]));
      setVisited(new Set(d.visited||[]));
    }catch(e){ console.error("[discover] could not read what you've ruled out",e); }
  })();},[]);

  /** The stable name for a card, whichever source found it. */
  const refOfExp=(exp)=>`${String(exp.source||"unknown").toLowerCase()}:${exp.id}`;

  const rule=async(exp,verdict)=>{
    const ref=refOfExp(exp);
    // Gone from the screen straight away. A dismissal that waits for a round
    // trip reads as a button that did not work.
    // Only a refusal takes it off the screen. Done is a note on the card.
    if(verdict==="not_interested")setHidden(h=>new Set([...h,ref]));
    else setVisited(v=>new Set([...v,ref]));
    setAsking(null);
    setUndo({ref,title:exp.title,verdict});
    try{
      const r=await fetch("/api/recommendations/feedback",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({itemRef:ref,verdict,vertical:exp.category||"unknown",title:exp.title}),
      });
      void fetch("/api/track",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({name:"recommendation_dismissed",
          props:{reason:verdict==="done"?"done":"not_for_me",kind:String(exp.category||"unknown").slice(0,40)}})}).catch(()=>{});
      if(!r.ok){
        const d=await r.json().catch(()=>({}));
        // Put it back rather than leave the screen saying something the
        // server does not know.
        setHidden(h=>{const n=new Set(h);n.delete(ref);return n;});
        setVisited(v=>{const n=new Set(v);n.delete(ref);return n;});
        setUndo(null);
        toast(d.error||"Couldn't save that");
      }
    }catch(e){
      console.error("[discover] could not save that",e);
      setHidden(h=>{const n=new Set(h);n.delete(ref);return n;});
      setVisited(v=>{const n=new Set(v);n.delete(ref);return n;});
      setUndo(null);
      toast("Couldn't save that — try again in a moment");
    }
  };

  const undoRule=async()=>{
    if(!undo)return;
    const {ref}=undo;
    setHidden(h=>{const n=new Set(h);n.delete(ref);return n;});
    setVisited(v=>{const n=new Set(v);n.delete(ref);return n;});
    setUndo(null);
    try{
      const r=await fetch(`/api/recommendations/feedback?itemRef=${encodeURIComponent(ref)}`,{method:"DELETE"});
      if(!r.ok)toast("Couldn't undo that — it should still be where you left it");
    }catch(e){ console.error("[discover] could not undo",e); toast("Couldn't undo that — it should still be where you left it"); }
  };

  // One mapping for a finding, shared with the quiz reveal (expFromFinding):
  // the source, the booking url, the date and the venue each went missing
  // once when a copy of this list forgot them.
  const allItems=localRecs.map(expFromFinding);

  // Filters come from what actually came back, so a filter can never be empty.
  // filter(Boolean) kept the string "undefined", because a non-empty string
  // is truthy — which is how a pill reading "Undefined" reached Discover
  // between "Sports" and "Wine tasting". Ticketmaster sends that word for an
  // unclassified event. Guarded at the source too; guarded here as well
  // because any provider can send one and a nameless tab is a dead end.
  // Filtered before anything counts it, so "23 places nearby" is the number
  // of places you would actually be shown rather than the number we found.
  // Hiding at render time only would have left the count, the filters and
  // the "still learning your area" note all describing a different screen.
  const visible=allItems.filter(e=>!hidden.has(`${String(e.source||"unknown").toLowerCase()}:${e.id}`));

  // One drip question at most, and only once the list is in. A v2 account's
  // two-tap upgrade comes first; then the drink question when a bar is on
  // screen; then the camera roll on a third visit.
  const quiz=user?quizFromMe(user):null;
  const [visits]=useState(()=>{
    const n=(Number(readLocal(DISCOVER_VISITS,0))||0)+1;
    writeLocal(DISCOVER_VISITS,n);
    return n;
  });
  const upgradeDue=!!quiz&&quiz.stored&&quiz.version!==3&&hasV2Answers(v2FromUser(user))&&!withinQuietPeriod(quiz.skippedAt);
  const barOnScreen=visible.some(e=>/\b(bar|pub|brewer|wine|cocktail)/i.test(`${e.category} ${e.title}`));
  // Pace and late nights come after the upgrade card, a session at a time:
  // a v2 account's two taps ask the first move and the restaurant, and
  // section 7 sends the other two here rather than leaving them at 50.
  const drip=useDripChoice([
    ...(upgradeDue?["upgrade"]:[]),...(barOnScreen?["drinks"]:[]),
    ...(quiz?.version===3?["late","plan"]:[]),...(visits>=3?["camera_roll"]:[]),
  ],"discover",user,loaded);
  // An answer changes what is here: Discover reads it on the next look.
  const afterDrip=()=>loadLocalRecs();

  // ─── Two lists, not one ──────────────────────────────────────────────
  // What is on (by day) and where to go (nearest first) were one list, and
  // the dated things sat behind forty venue cards. Each card is in exactly
  // one of the two (lib/discovery/upcoming.ts).
  //
  // The reader's own day: the device's, or the chosen place's when they are
  // looking somewhere else — never UTC's (lib/calendar.ts).
  const placeLng=userLocation?.lng;
  const elsewhere=userLocation?.source==="override"&&Number.isFinite(placeLng);
  const nowAt=new Date();
  const todayISO=elsewhere?dayWhere(placeLng,nowAt):today(nowAt);
  const hourNow=elsewhere
    ?(((nowAt.getUTCHours()+Math.max(-12,Math.min(14,Math.round(placeLng/15))))%24)+24)%24
    :nowAt.getHours();

  const {sections:allSections,candidates}=upcomingSections(visible,week,todayISO,hourNow);
  const upcomingItems=allSections.flatMap(s=>[...s.near,...s.further].map(r=>r.item));
  const places=visible.filter(e=>!candidates.has(e.id));

  // Upcoming when it holds anything, else Places; a choice made here sticks.
  const [chosen,setChosen]=useState(null);
  const [remembered]=useState(()=>readLocal(DISCOVER_SEGMENT,null));
  const has={upcoming:upcomingItems.length>0,places:places.length>0};
  const segment=chosen
    ||(remembered&&has[remembered]?remembered:has.upcoming||!has.places?"upcoming":"places");
  const chooseSegment=(key)=>{
    if(key===segment)return;
    setChosen(key);writeLocal(DISCOVER_SEGMENT,key);
    setFilter("All");setShowAll(false);
  };

  const segItems=segment==="upcoming"?upcomingItems:places;
  const pills=groupPills(segItems);
  const activeFilter=filter!=="All"&&pills.some(p=>p.group===filter)?filter:"All";
  const inFilter=e=>activeFilter==="All"||categoryGroup(e.category)===activeFilter;
  const sections=activeFilter==="All"?allSections
    :upcomingSections(visible.filter(inFilter),week,todayISO,hourNow).sections;
  const placesShown=places.filter(inFilter);

  // Past thirty rows the rest is one tap away, with its real count.
  const [showAll,setShowAll]=useState(false);
  const capped=showAll?{sections,more:0}:capSections(sections,30);
  const roll=dayRoll(sections,todayISO);
  const [openFurther,setOpenFurther]=useState(()=>new Set());
  const toggleFurther=day=>setOpenFurther(cur=>{const n=new Set(cur);n.has(day)?n.delete(day):n.add(day);return n;});

  // A day on the roll goes to its header, and focus with it.
  const [jump,setJump]=useState(null);
  useEffect(()=>{
    if(!jump)return;
    document.getElementById("dsc-at-"+jump)?.scrollIntoView({behavior:prefersReducedMotion()?"auto":"smooth",block:"start"});
    document.getElementById("dsc-day-"+jump)?.focus({preventScroll:true});
    setJump(null);
  },[jump]);
  const goToDay=day=>{
    if(!day)return;
    if(!capped.sections.some(s=>s.day===day))setShowAll(true);
    setJump(day);
  };
  const [focusId,setFocusId]=useState(null);
  useEffect(()=>{
    if(!focusId)return;
    document.getElementById(focusId)?.focus();
    setFocusId(null);
  },[focusId]);
  const showMore=()=>{
    const shownIds=new Set(capped.sections.flatMap(s=>s.near.map(r=>r.item.id)));
    const first=sections.flatMap(s=>s.near).find(r=>!shownIds.has(r.item.id));
    setShowAll(true);
    if(first)setFocusId("dsc-card-"+first.item.id);
  };

  // A dismissal takes the card away, and focus with it: it goes to Undo.
  useEffect(()=>{ if(undo)document.getElementById("dsc-undo")?.focus({preventScroll:true}); },[undo]);

  // Skeletons until there is something to say. A fresh load asks before the
  // device has answered, and "Allow location" flashed at people who had.
  const waitingForPlace=!userLocation&&!geoWaitOver&&!geoDenied;
  const busy=visible.length===0&&(loading||!loaded||(reason==="no_location"&&waitingForPlace));
  const emptyNote=busy?null
    :reason==="no_key"?"Event listings aren't switched on for this deployment yet."
    :reason==="no_location"?(geoAllowed
        ? "Your device hasn't said where it is. Pick a place above and we'll look there."
        : "Allow location in your browser to see what's on near you.")
    :reason==="provider_error"?"Couldn't reach the listings just now. Try again shortly."
    :visible.length===0?"Nothing close by just yet. Reach looks again every night."
    :null;

  const city=userLocation?.city||userLocation?.formatted;
  // Short enough to sit on one line with "· change" at phone width: "Based on
  // your location in Southern Pines" pushed it onto a line of its own
  // (new-user walk, 2026-11-06).
  const placePrefix=userLocation?.source==="override"?"Showing"
    :userLocation?.source==="home"?"Near your home in"
    :"Near you in";
  // Said once, only when there is genuinely little here. Not an error and
  // not an apology: the sweep runs nightly and this fills in.
  const learningNote=!busy&&thin&&visible.length>0
    ?`We're still learning ${city||"your area"} — ${visible.length} ${visible.length===1?"place":"places"} so far, and more each night.`
    :null;

  const lookAgain=()=>{setLoaded(false);setLocalRecs([]);loadLocalRecs();};
  const action=(primary)=>({minHeight:44,padding:"0 16px",borderRadius:12,cursor:"pointer",...T.subhead,fontWeight:600,
    border:primary?"none":`1px solid ${C.border}`,background:primary?C.accent:C.s2,color:primary?C.onAccent:C.t1});
  const note=(text,buttons)=>(
    <div style={{margin:"0 16px 8px",padding:16,background:C.s1,border:`1px solid ${C.border}`,borderRadius:16,boxShadow:C.cardShadow}}>
      <div style={{...T.body,color:C.t2}}>{text}</div>
      {buttons&&<div style={{display:"flex",gap:8,marginTop:12,flexWrap:"wrap"}}>{buttons}</div>}
    </div>
  );

  const dripCard=drip==="upgrade"
    ?<UpgradeCard userId={user?.id} toast={toast} onChange={onQuizChange} onAnswered={afterDrip}/>
    :drip?<DripCard id={drip} userId={user?.id} toast={toast} onChange={onQuizChange} onAnswered={afterDrip}/>:null;

  const refOf=exp=>`${String(exp.source||"unknown").toLowerCase()}:${exp.id}`;
  const cardProps=exp=>({
    exp,visited:visited.has(refOf(exp)),
    open:asking===exp.id,onToggle:()=>setAsking(a=>a===exp.id?null:exp.id),onClose:()=>setAsking(a=>a===exp.id?null:a),
    onRule:verdict=>rule(exp,verdict),
    onOpen:()=>push("expDetail",{exp,groups}),
  });

  const daySection=s=>(
        <div key={s.day} style={{marginBottom:16}}>
          <div id={`dsc-at-${s.day}`}/>
          <h2 id={`dsc-day-${s.day}`} tabIndex={-1}
            style={{position:"sticky",top:0,zIndex:DISCOVER_DAY_Z,minHeight:44,margin:0,padding:"0 16px",
              display:"flex",alignItems:"center",gap:8,background:C.navBg,
              backdropFilter:"blur(16px)",WebkitBackdropFilter:"blur(16px)"}}>
            <span style={{...T.headline,color:C.t1}}>{s.label}</span>
            {/^(Today|Tonight|Tomorrow)$/.test(s.label)&&<span style={{...T.footnote,color:C.t2}}>{s.dateWords}</span>}
          </h2>
          {s.near.map(row=><DiscoverEventCard key={row.item.id} {...cardProps(row.item)} when={row.when} day={s.label}/>)}
          {s.further.length>0&&(
            <>
              <button aria-expanded={openFurther.has(s.day)} onClick={()=>toggleFurther(s.day)}
                style={{margin:"0 16px 8px",minHeight:44,padding:"0 4px",background:"none",border:"none",cursor:"pointer",
                  ...T.subhead,fontWeight:600,color:C.accentText,display:"flex",alignItems:"center",gap:6}}>
                Further out · {s.further.length} <span aria-hidden="true">{openFurther.has(s.day)?"▴":"▾"}</span>
              </button>
              {openFurther.has(s.day)&&s.further.map(row=><DiscoverEventCard key={row.item.id} {...cardProps(row.item)} when={row.when} day={s.label}/>)}
            </>
          )}
        </div>
  );

  // Each list in two parts, the drip card and the quiz invitation between
  // them: after the first day, or the third place. They sit between the two
  // parts, never inside either, because each part is keyed on the segment
  // and filter so it fades in afresh — and a card inside it was remounted on
  // every pill tap, so a question dismissed with ✕ came back on "Music", one
  // answered was asked again on Places, and the two-tap upgrade restarted.
  const PLACES_BEFORE_DRIP=3;
  const listHead=segment==="upcoming"
    ?capped.sections.slice(0,1).map(daySection)
    :<><h2 className="sr-only">Places</h2>{placesShown.slice(0,PLACES_BEFORE_DRIP).map(exp=><DiscoverPlaceCard key={exp.id} {...cardProps(exp)}/>)}</>;
  const listTail=segment==="upcoming"
    ?<>
      {capped.sections.slice(1).map(daySection)}
      {capped.more>0&&(
        <button onClick={showMore}
          style={{display:"block",margin:"0 16px 16px",width:"calc(100% - 32px)",...action(false)}}>
          Show {capped.more} more
        </button>
      )}
    </>
    :placesShown.slice(PLACES_BEFORE_DRIP).map(exp=><DiscoverPlaceCard key={exp.id} {...cardProps(exp)}/>);

  // An invitation, not a gate: everything here works without it. Kept out of
  // the head of the screen, where its 44pt line pushed the first card of a
  // first-run account below the fold.
  const invite=loaded&&!personal&&(
    <button onClick={()=>push("taste")}
      style={{display:"block",minHeight:44,margin:"0 16px 8px",padding:0,background:"none",border:"none",textAlign:"left",cursor:"pointer",...T.footnote,color:C.accentText}}>
      A bit of everything near you. Tell us what you're into and it gets personal <span aria-hidden="true">→</span>
    </button>
  );

  const segmentEmpty=!busy&&!emptyNote&&(segment==="upcoming"?sections.length===0:placesShown.length===0);

  return(
    <div style={{padding:"4px 0 0"}}>
      <div style={{padding:"0 16px"}}>
        <h1 className="pt" style={{...T.largeTitle,color:C.t1}}>Discover</h1>
        <PlaceLine userLocation={userLocation} setPlaceOverride={setPlaceOverride}
          toast={toast} prefix={placePrefix} fallback="Curated for you"/>
        {!userLocation&&!waitingForPlace&&reason!=="no_location"&&(
          // Said, not a control: tapping it only ever showed a toast, and the
          // way to act on it is "change" on the line above.
          <div style={{...T.footnote,color:C.t2,marginBottom:4}}>
            <span aria-hidden="true">📍 </span>{geoAllowed?"Your device hasn't said where it is — pick a place above":"Allow location in your browser for things near you, or pick a place above"}
          </div>
        )}
      </div>

      {/* Upcoming | Places. Shown while loading, so the screen does not
          jump when the answer lands; counts are the rows held. */}
      {(busy||visible.length>0)&&(
        <div role="tablist" aria-label="What to show"
          onKeyDown={e=>{if(busy)return;if(e.key==="ArrowRight"||e.key==="ArrowLeft"){e.preventDefault();const k=segment==="upcoming"?"places":"upcoming";chooseSegment(k);document.getElementById("dsc-tab-"+k)?.focus();}}}
          style={{display:"flex",gap:2,margin:"2px 16px 0",padding:2,background:C.s2,borderRadius:12,border:`1px solid ${C.border}`}}>
          {[["upcoming","Upcoming",upcomingItems.length],["places","Places",places.length]].map(([key,label,n])=>{
            const on=segment===key;
            return(
              <button key={key} role="tab" id={`dsc-tab-${key}`} aria-selected={on} aria-controls="dsc-panel"
                tabIndex={on?0:-1} disabled={busy} onClick={()=>chooseSegment(key)}
                style={{flex:1,minHeight:44,borderRadius:10,border:"none",cursor:busy?"default":"pointer",
                  background:on&&!busy?C.s1:"transparent",boxShadow:on&&!busy?C.cardShadow:"none",
                  color:on&&!busy?C.t1:C.t2,opacity:busy?.6:1,...T.subhead,fontWeight:on&&!busy?600:500}}>
                {label}{!busy&&<span style={{color:C.t2,fontWeight:500}}>{` · ${n}`}</span>}
              </button>
            );
          })}
        </div>
      )}

      {/* Grouped pills for this list only; none when there is one group. */}
      {!busy&&pills.length>1&&(
        <div role="group" aria-label="Filter" className="dsc-roll"
          style={{display:"flex",gap:4,padding:"8px 16px 0",overflowX:"auto",scrollbarWidth:"none",alignItems:"center"}}>
          {[{group:"All"},...pills].map(p=>{
            const on=activeFilter===p.group;
            return(
              <button key={p.group} aria-pressed={on}
                onClick={()=>{setFilter(p.group);setShowAll(false);}}
                style={{minHeight:44,margin:"-4px 0",padding:0,background:"none",border:"none",flexShrink:0,cursor:"pointer",display:"flex",alignItems:"center"}}>
                <span style={{display:"inline-flex",alignItems:"center",gap:4,padding:"6px 14px",borderRadius:999,whiteSpace:"nowrap",
                  border:`1px solid ${on?C.accentText:C.border}`,background:on?C.accentDim:C.s1,
                  color:on?C.accentText:C.t2,...T.subhead,fontWeight:600}}>
                  {on&&<span aria-hidden="true">✓</span>}{p.group}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* The day-roll: every one of the seven days, so a quiet one reads as
          quiet rather than missing — and "nothing we've found", because the
          pool is what our sources returned and a quiet day in it is our gap,
          not a fact about the city. */}
      {!busy&&segment==="upcoming"&&sections.length>0&&(
        <div className="dsc-roll" role="group" aria-label="Jump to a day"
          style={{display:"flex",gap:8,padding:"8px 16px 0",overflowX:"auto",scrollbarWidth:"none"}}>
          {[...roll.days.map((d,i)=>({...d,cap:i===0?"Today":d.weekday,key:d.day,
              label:d.count?`${i===0?"Today":d.weekday+" "+d.date}, ${plural(d.count,"thing","things")}`:`${d.weekday} ${d.date}, nothing we've found yet`})),
            ...(roll.later>0?[{key:"later",day:roll.laterDay,cap:"Later",date:roll.laterDay?Number(roll.laterDay.slice(8,10)):"",count:roll.later,
              label:`Later, ${plural(roll.later,"thing","things")}`}]:[])].map(d=>(
            <button key={d.key} disabled={!d.count} aria-label={d.label} onClick={()=>goToDay(d.day)}
              style={{minWidth:"3.5rem",minHeight:"4rem",flexShrink:0,borderRadius:14,padding:"6px 4px",
                border:`1px solid ${d.count?C.accentBorder:C.border}`,background:d.count?C.s1:"transparent",
                opacity:d.count?1:.5,cursor:d.count?"pointer":"default",color:C.t1,
                display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:2}}>
              <span style={{...T.caption,color:C.t2}}>{d.cap}</span>
              <span style={{...T.title3,color:C.t1}}>{d.date}</span>
              <span aria-hidden="true" style={{display:"flex",gap:3,height:5}}>
                {Array.from({length:Math.min(3,d.count)}).map((_,i)=>(
                  <span key={i} style={{width:5,height:5,borderRadius:3,background:C.accent}}/>
                ))}
              </span>
            </button>
          ))}
        </div>
      )}

      <div style={{height:4}}/>

      {learningNote&&(
        <div style={{margin:"0 16px 12px",...T.footnote,color:C.t2}}>{learningNote}</div>
      )}

      {/* Undo, because a dismissal is only as safe as the way back from a
          mistap. The row is deleted rather than reversed, so the place is
          offered again exactly as though nothing had been said. */}
      {undo&&(
        <div role="status" style={{margin:"0 16px 12px",padding:"4px 4px 4px 16px",background:C.s2,
          border:`1px solid ${C.border}`,borderRadius:14,display:"flex",alignItems:"center",gap:8}}>
          <div style={{flex:1,...T.footnote,color:C.t2}}>
            {undo.verdict==="done"
              ?`${undo.title} is marked as one you've done.`
              :`We won't suggest ${undo.title} again.`}
          </div>
          <button id="dsc-undo" onClick={undoRule}
            style={{border:"none",background:"none",minHeight:44,padding:"0 12px",...T.subhead,fontWeight:700,
              color:C.accentText,cursor:"pointer",whiteSpace:"nowrap"}}>
            Undo
          </button>
        </div>
      )}

      <div className="sr-only" role="status" aria-live="polite">{busy?"Finding things near you…":""}</div>

      <section id="dsc-panel" role="tabpanel" aria-labelledby={`dsc-tab-${segment}`} aria-busy={busy}>
        {busy&&<DiscoverSkeleton/>}

        {emptyNote&&note(emptyNote,(
          <>
            {reason==="no_location"&&setPlaceOverride&&(
              <button style={action(true)} onClick={()=>{const line=document.querySelector("[data-place-line]");line?.scrollIntoView?.({block:"center"});line?.click();}}>
                <span aria-hidden="true" className="pin-drop">📍</span> Pick a place
              </button>
            )}
            {reason!=="no_key"&&reason!=="no_location"&&(
              <button style={action(false)} onClick={lookAgain}>
                {reason==="provider_error"?"Try again":"Look again"}
              </button>
            )}
            {reason!=="no_location"&&(
              <button style={action(true)} onClick={()=>push("createPlan",{})}>
                Plan something instead <span aria-hidden="true">→</span>
              </button>
            )}
          </>
        ))}
        {!busy&&!emptyNote&&(
          <div key={`${segment}|${activeFilter}|head`} className="dsc-fade">
            {segmentEmpty&&(segment==="upcoming"
              ?note(`Nothing dated we've found yet${city?` for ${city}`:""}. Reach looks again every night.`,
                  places.length>0&&<button style={action(true)} onClick={()=>chooseSegment("places")}>See places</button>)
              :note(`No places we hold yet${city?` for ${city}`:""}. Reach looks again every night.`,
                  upcomingItems.length>0&&<button style={action(true)} onClick={()=>chooseSegment("upcoming")}>See what's on</button>))}
            {listHead}
          </div>
        )}
        {/* The one place the drip card is drawn: outside both keyed parts. */}
        {!busy&&(invite||dripCard)&&(
          <div key="dsc-between" style={{marginTop:16}}>
            {invite}
            {dripCard}
          </div>
        )}
        {!busy&&!emptyNote&&(
          <div key={`${segment}|${activeFilter}|tail`} className="dsc-fade">
            {listTail}
          </div>
        )}
      </section>

      {!busy&&sources.some(s=>s.status==="error")&&visible.length>0&&(
        <div style={{margin:"8px 16px 8px",...T.footnote,color:C.t2}}>
          One of our sources isn't answering, so there may be more on than this.
        </div>
      )}
      {visible.length>0&&<OsmCredit style={{padding:"8px 16px 12px"}}/>}

      <div style={{height:20}}/>
    </div>
  );
}

// ─── EXPERIENCE DETAIL ───────────────────────────────────────────────────────
function ExpDetailScreen({onBack,exp,groups,push,toast,updateGroup,savePlanToServer,user,onQuizChange}){
  const [planPicker,setPlanPicker]=useState(false);
  const [saving,setSaving]=useState(false);
  const [quizDone,setQuizDone]=useState(false);
  const [booking,setBooking]=useState(false);
  const [bookStep,setBookStep]=useState(0); // 0=details 1=confirm 2=done
  const [bookDate,setBookDate]=useState("");
  const [bookTime,setBookTime]=useState("");
  const [bookGuests,setBookGuests]=useState("2");
  const [bookNotes,setBookNotes]=useState("");
  // Handing someone to Ticketmaster is where a one-stop shop stops being one.
  // We cannot take that payment, but we can close the loop: when they come
  // back, ask whether it happened and put it where the rest of their plans
  // live, so nobody is keeping half their trip in a confirmation email.
  const [bookedPlan,setBookedPlan]=useState(null);
  const [sentOff,setSentOff]=useState(false);
  const [askIfBooked,setAskIfBooked]=useState(false);
  useEscape(planPicker,()=>setPlanPicker(false));
  useEscape(booking,()=>{setBooking(false);setBookStep(0);});
  useEscape(askIfBooked,()=>setAskIfBooked(false));
  useEffect(()=>{
    if(!sentOff)return;
    const onBack2=()=>{if(!document.hidden)setAskIfBooked(true);};
    document.addEventListener("visibilitychange",onBack2);
    return()=>document.removeEventListener("visibilitychange",onBack2);
  },[sentOff]);

  // Detect what type of experience this is
  const isLocal=exp.isLocal||exp.tags?.includes("Nearby");
  // A real event knows when it happens. Asking for a date, and then storing
  // today's instead, was the bug: exp.date is the ISO date the API returns.
  const fixedDate=exp.date||null;
  const isRestaurant=exp.category==="Restaurant"||exp.title?.toLowerCase().includes("restaurant")||exp.title?.toLowerCase().includes("dinner")||exp.title?.toLowerCase().includes("brunch");
  const isConcert=exp.category==="Concert"||exp.category==="Music"||exp.tags?.includes("Concerts");
  const isBar=exp.category==="Bar"||exp.title?.toLowerCase().includes("bar")||exp.title?.toLowerCase().includes("rooftop");
  // A drip question where it plainly matters: seating on somewhere to eat,
  // how big a night on a show or a game.
  const dripHay=`${exp.category||""} ${exp.title||""}`;
  const drip=useDripChoice([
    ...(isRestaurant||/restaurant|places to eat|cafe|food/i.test(dripHay)?["seating"]:[]),
    ...(isConcert||exp.source==="ticketmaster"||/concert|music|sport|game|stadium/i.test(dripHay)?["night_out"]:[]),
  ],"expDetail",user);

  const getType=()=>{
    if(isRestaurant)return"restaurant";
    if(isConcert)return"concert";
    return"restaurant"; // default for local experiences
  };

  // Only what the listing holds. Chips promising a full experience, a group
  // booking or a group reservation were said on every detail page and
  // nothing vouched for any of them — Reach cannot book a group into most.
  // Where it is, only from a field that says where. The last "·" of the sub
  // was read as the place, and it is not always one: a map venue with no
  // street or town is just its kind ("📍 Park"), and a page's event with no
  // venue is just its when ("📍 Thursdays 7pm"). An event says where by its
  // venue; a place by its street or town, the part after its kind.
  const getIncludes=()=>{
    const parts=String(exp.sub||"").split("·").map(x=>x.trim()).filter(Boolean);
    const venue=String(exp.venue||"").trim();
    const where=venue&&venue!==exp.title?venue
      :!exp.date&&!exp.whenText&&parts.length>1?parts[parts.length-1]:null;
    return where?["📍 "+where]:[];
  };

  // Add this experience directly to a group as a plan
  const addToGroup=async(group)=>{
    setSaving(true);
    const eventDateStr=fixedDate?formatDates(fixedDate):(exp.meta?.split("·")[0]?.trim()||"");
    const np={
      id:"p"+Date.now(),
      title:exp.title,
      status:"planning",
      dates:eventDateStr||(bookDate||today())+(bookTime?" at "+bookTime:""),
      startDate:fixedDate||bookDate||today(),
      endDate:null,
      budget:parseInt((exp.price||"0").replace(/[^0-9]/g,""))||0,
      type:getType(),
      participants:group.memberIds||[],
      itinerary:[{
        time:exp.meta?.split("·")[0]?.trim()||"",
        title:exp.title,
        sub:exp.sub||"",
        type:isRestaurant?"restaurant":isConcert?"activity":"activity",
        conf:null,filled:false,
      }],
      votes:{},options:[],
      fromDiscover:true,
      expData:exp,
    };
    const live=activePlanIn(group,np.type);
    if(live){
      setSaving(false);setPlanPicker(false);
      toast(alreadyPlanningLine(live,group));
      push("planDetail",{planId:live.id,groupId:group.id});
      return;
    }
    updateGroup(group.id,g=>({...g,plans:[...g.plans,np]}));
    let other=null;
    const _sp1=savePlanToServer?savePlanToServer(group.id,np,{onOneActive:id=>{other=id;}}):Promise.resolve(null);
    setSaving(false);
    setPlanPicker(false);
    _sp1.then(_rid=>{
      if(other){push("planDetail",{planId:other,groupId:group.id});return;}
      toast(exp.title+" added to "+group.name+" 🎉");
      push("planDetail",{planId:_rid||np.id,groupId:group.id});
    }).catch(()=>push("planDetail",{planId:np.id,groupId:group.id}));
  };

  // "Confirm Booking Request" used to call setBookStep(2) and a toast. That
  // was the whole implementation. The screen then told the traveller their
  // request had been sent to the venue, that a card would be charged on
  // confirmation, that it was in their calendar and that the group had been
  // told — none of which had happened or could happen. Somebody could have
  // turned up at a restaurant on the strength of it.
  //
  // It now does what it says: the reservation becomes a real plan they can
  // open, and a concierge booking record the team can act on.
  const [submitting,setSubmitting]=useState(false);
  const submitBooking=async(group)=>{
    if(submitting)return;
    setSubmitting(true);
    const when=fixedDate||bookDate||today();
    const np={
      id:"p"+Date.now(),
      title:exp.title,
      status:"planning",
      dates:formatDates(when)+(bookTime?" at "+bookTime:""),
      startDate:when,endDate:null,
      budget:parseInt((exp.price||"0").replace(/[^0-9]/g,""))||0,
      type:getType(),
      participants:group.memberIds||[],
      itinerary:[{
        time:bookTime||exp.meta?.split("·")[0]?.trim()||"",
        title:exp.title,sub:exp.sub||"",
        type:isRestaurant?"restaurant":"activity",
        conf:null,filled:false,
        booking_mode:"reach",
        payment_note:bookNotes||"",
      }],
      votes:{},options:[],fromDiscover:true,expData:exp,
    };
    const live=activePlanIn(group,np.type);
    if(live){
      setSubmitting(false);
      toast(alreadyPlanningLine(live,group));
      push("planDetail",{planId:live.id,groupId:group.id});
      return;
    }
    updateGroup(group.id,g=>({...g,plans:[...g.plans,np]}));
    let planId=np.id;
    let other=null;
    try{
      planId=(savePlanToServer?await savePlanToServer(group.id,np,{onOneActive:id=>{other=id;}}):null)||np.id;
      // Refused: this group is already planning one. savePlanToServer took the
      // copy off and said so; open theirs, and ask no venue for a table.
      if(other){setSubmitting(false);push("planDetail",{planId:other,groupId:group.id});return;}
      if(!isTempId(planId)){
        const r=await fetch("/api/bookings",{
          method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({planId,items:[{vertical:"restaurant",restaurant:{
            name:exp.title,city:exp.city||exp.sub||"",date:when,
            time:bookTime||"19:00",
            partySize:bookGuests==="8+"?8:(parseInt(bookGuests)||2),
            notes:bookNotes||undefined,externalUrl:exp.url||undefined,
          }}]}),
        });
        if(!r.ok)console.error("[expDetail] booking request failed",r.status,await r.text().catch(()=>""));
      }
    }catch(e){console.error("[expDetail] booking request failed",e);}
    setBookedPlan({planId,groupId:group.id,groupName:group.name});
    setSubmitting(false);
    setBookStep(2);
  };

  return(
    <div className="sc" style={{paddingBottom:0}}>
      {/* Header */}
      <PhotoFrame src={exp.image&&exp.imageCredit?exp.image:null} alt={photoAlt(exp.imageOf,exp.title)}>{({ok:hasPhoto,img})=>(<>
      <div style={{height:200,background:exp.bg||`linear-gradient(135deg,#1a1060,${C.accent})`,position:"relative",flexShrink:0,overflow:"hidden"}}>
        {img}
        <ScreenHeader onBack={onBack} overlay/>
        <div style={{position:"absolute",inset:0,background:"linear-gradient(to bottom,transparent 40%,rgba(0,0,0,.9))",display:"flex",flexDirection:"column",justifyContent:"flex-end",padding:20}}>
          <div style={{fontSize:40,marginBottom:8}}>{exp.emoji||"🎯"}</div>
          <div style={{fontFamily:"var(--font-display)",fontSize:24,color:"white",lineHeight:1.2}}>{exp.title}</div>
          <div style={{fontSize:13,color:"rgba(255,255,255,.65)",marginTop:4}}>{exp.sub}</div>
        </div>
        {exp.dist&&(
          <div style={{position:"absolute",top:16,right:16,background:"rgba(0,0,0,.5)",borderRadius:20,padding:"4px 12px",fontSize:12,color:"white"}}>
            📍 {exp.dist}
          </div>
        )}
      </div>
      {hasPhoto&&<PhotoCredit credit={exp.imageCredit} link={exp.imageLink} style={{padding:"6px 20px 0"}}/>}
      </>)}</PhotoFrame>

      <div style={{padding:20,overflowY:"auto",flex:1}}>
        {/* Price + type. The price only where the listing holds one: a
            place with none read "PRICE — per person", a box with nothing in it. */}
        <div style={{display:"flex",gap:10,marginBottom:20}}>
          {exp.price&&(
            <div style={{flex:1,background:C.s2,borderRadius:14,padding:14,border:"1px solid "+C.border}}>
              <div style={{fontSize:11,color:C.t3,marginBottom:4,textTransform:"uppercase",letterSpacing:".06em"}}>Price</div>
              <div style={{fontFamily:"var(--font-display)",fontSize:22,color:C.t1}}>{exp.price}</div>
              {/* Their price as they wrote it (lib/discovery/price-label.ts).
                  "per person" was ours: Yelp's price is a level ("$$") and a
                  Ticketmaster price is per ticket, and neither says per head. */}
              <div style={{fontSize:11,color:C.t2}}>as listed</div>
            </div>
          )}
          <div style={{flex:1,background:C.s2,borderRadius:14,padding:14,border:"1px solid "+C.border}}>
            <div style={{fontSize:11,color:C.t3,marginBottom:4,textTransform:"uppercase",letterSpacing:".06em"}}>Type</div>
            <div style={{fontFamily:"var(--font-display)",fontSize:22,color:C.t1}}>{exp.category||exp.tags?.[0]||"Experience"}</div>
            <div style={{fontSize:11,color:C.t2}}>{exp.sub?.split("·")[0]?.trim()}</div>
          </div>
        </div>

        {drip&&<div style={{margin:"0 -20px"}}><DripCard id={drip} userId={user?.id} toast={toast} onChange={onQuizChange}/></div>}

        {/* Where it is, when the listing says. */}
        {getIncludes().length>0&&<div style={{fontSize:11,color:C.t3,textTransform:"uppercase",letterSpacing:".06em",marginBottom:10}}>Where</div>}
        {getIncludes().map((it,i)=>(
          <div key={i} style={{fontSize:13,color:C.t2,padding:"6px 0",borderBottom:i<getIncludes().length-1?"1px solid "+C.border:"none"}}>
            {it}
          </div>
        ))}

        <div style={{height:1,background:C.border,margin:"20px 0"}}/>

        {/* A real event carries the link that actually sells the ticket.
            Ticketmaster's booking API is invite-only, so the purchase and the
            confirmation happen on their site — the button says so rather than
            implying Reach takes the payment. The in-app form below is for
            restaurants, which Reach does handle. */}
        {exp?.url?(()=>{
          // Whose link this is, said correctly. The condition used to be
          // "has a url", so a wine bar found on Yelp — a place you walk into
          // — was offered as "Get tickets", with "Tickets are sold by
          // Ticketmaster" underneath. Nobody sells tickets to a wine bar,
          // and sending somebody off expecting a checkout that does not
          // exist is worse than saying nothing.
          const ticketed=exp.provider==="ticketmaster";
          const soldOut=/\bsold[\s-]*out\b/i.test(String(exp.title||""));
          const seller=ticketed?"Ticketmaster":null;
          return(
          <>
            <button className="bp" style={{marginBottom:8,width:"100%",background:`linear-gradient(135deg,${C.accentDeep},${C.accent})`}}
              onClick={()=>{
                window.open(exp.url,"_blank","noopener,noreferrer");
                setSentOff(true);
                toast(seller?`Handing you over to ${seller}`:"Opening their page");
              }}>
              {ticketed?"🎟️ Get tickets":"🔗 See their page"}
            </button>
            <div style={{fontSize:11.5,color:C.t3,marginBottom:12,lineHeight:1.5,textAlign:"center"}}>
              {ticketed
                ?"Tickets are sold by Ticketmaster. You'll pay and get your confirmation there."
                :"Opens their own page. Hours and prices are theirs, not ours."}
            </div>
            {/* One seller is a single point of failure: a sold-out show on
                Ticketmaster had only its ↗ and nowhere else to look. These
                are searches, said as searches — Reach has not asked StubHub
                what it has. The exact link stays the button above. */}
            {(ticketed||soldOut)&&(()=>{
              const more=ticketSources({title:exp.title,venueName:exp.venue,primaryUrl:exp.url}).filter(s=>!s.exact);
              if(!more.length)return null;
              return(
                <div style={{marginBottom:12}}>
                  <div style={{fontSize:".8125rem",color:C.t2,marginBottom:6,textAlign:"center"}}>
                    {soldOut?"Sold out there? Other sellers may still have some — we haven't checked.":"Other places to look — searches, not checked by us."}
                  </div>
                  <div style={{display:"flex",gap:8,justifyContent:"center",flexWrap:"wrap"}}>
                    {more.map(src=>(
                      <a key={src.url} href={src.url} target="_blank" rel="noopener noreferrer"
                        style={{display:"inline-flex",alignItems:"center",minHeight:44,border:`1px solid ${C.border}`,
                          color:C.t1,fontSize:".8125rem",fontWeight:600,padding:"0 14px",borderRadius:999,textDecoration:"none"}}>
                        {src.label.replace(/^Also try /,"Search ")} <span aria-hidden="true" style={{marginLeft:4}}>↗</span>
                      </a>
                    ))}
                  </div>
                </div>
              );
            })()}
          </>
          );
        })():(
          <button className="bp" style={{marginBottom:10,width:"100%",background:`linear-gradient(135deg,${C.accentDeep},${C.accent})`}}
            onClick={()=>setBooking(true)}>
            🎯 Book Now
          </button>
        )}
        {/* A restaurant this card is a venue row for: watched for a table
            on the nights picked, where Reach really can (WatchTable). */}
        {exp.venueRef&&(isRestaurant||/restaurant|food|brunch|dinner|bistro/i.test(exp.category||""))&&<div style={{marginBottom:12}}><WatchTable venueRef={exp.venueRef} restaurant={exp.title} toast={toast}/></div>}
        {/* The one real way to put this in front of people: it becomes a
            plan in the group, which everybody can open. The button beside
            it used to say "Share with a Group" and only showed a toast. */}
        <button className="bs" style={{marginBottom:10,width:"100%"}}
          onClick={()=>setPlanPicker(true)}>
          ➕ Put this in front of a group
        </button>

      </div>

      {/* Welcome back — did that actually happen? */}
      {askIfBooked&&!planPicker&&(
        <Sheet onClose={()=>setAskIfBooked(false)} label="Did you get them?">
            <div style={{padding:"18px 20px 24px",textAlign:"center"}}>
              <div style={{fontSize:30,marginBottom:10}}>🎟️</div>
              <div style={{fontFamily:"var(--font-display)",fontSize:22,color:C.t1,marginBottom:6}}>
                Did you get them?
              </div>
              <div style={{fontSize:13.5,color:C.t2,lineHeight:1.6,marginBottom:18}}>
                If you did, we'll put {exp.title} alongside everything else you
                have planned, so it isn't living in an email on its own.
              </div>
              <button className="bp" style={{width:"100%",marginBottom:8}}
                onClick={()=>{setAskIfBooked(false);setSentOff(false);setPlanPicker(true);}}>
                Got them — add to a plan
              </button>
              <button className="bs" style={{width:"100%"}}
                onClick={()=>{setAskIfBooked(false);setSentOff(false);}}>
                Not yet
              </button>
            </div>
        </Sheet>
      )}

      {/* Add to group picker */}
      {planPicker&&(
        <Sheet onClose={()=>setPlanPicker(false)} label="Add to which group?">
            <div className="sh-hdr">
              <span className="sh-ttl">Add to which group?</span>
              <button style={{background:"none",border:"none",cursor:"pointer",color:C.t2}} onClick={()=>setPlanPicker(false)}><Ic.X/></button>
            </div>
            <div style={{padding:"0 0 12px",fontSize:13,color:C.t2}}>
              This creates a plan in the group so everyone can see it and RSVP.
            </div>
            {groups.length===0&&(
              <div style={{textAlign:"center",padding:"20px 0",color:C.t3,fontSize:13}}>
                No groups yet. Start one from the Groups tab, then add this to it.
              </div>
            )}
            {groups.map(g=>(
              <div key={g.id} className="ri" {...pressable} onClick={()=>!saving&&addToGroup(g)}
                style={{opacity:saving?.6:1,cursor:saving?"not-allowed":"pointer"}}>
                <div className="ri-ic" style={{background:C.s3,fontSize:20}}>{g.emoji}</div>
                <div className="ri-inf">
                  <div className="ri-t">{g.name}</div>
                  <div className="ri-s">{g.memberIds?.length||0} members</div>
                </div>
                {saving?<div style={{fontSize:12,color:C.t3}}>Adding…</div>:<Ic.ChevR/>}
              </div>
            ))}
        </Sheet>
      )}

      {/* Book Now sheet */}
      {booking&&(
        <Sheet onClose={()=>{setBooking(false);setBookStep(0);}} label={`Book ${exp.title}`} style={{maxHeight:"85vh",overflowY:"auto"}}>
            {bookStep===0&&(
              <>
                <div className="sh-hdr">
                  <span className="sh-ttl">Book {exp.title}</span>
                  <button style={{background:"none",border:"none",cursor:"pointer",color:C.t2}} onClick={()=>{setBooking(false);setBookStep(0);}}><Ic.X/></button>
                </div>
                <div style={{padding:"0 0 8px"}}>
                  <div style={{background:C.accentDim,border:"1px solid "+C.accentBorder,borderRadius:14,padding:14,marginBottom:16,display:"flex",alignItems:"center",gap:12}}>
                    <span style={{fontSize:28}}>{exp.emoji||"🎯"}</span>
                    <div>
                      <div style={{fontSize:14,fontWeight:600,color:C.t1}}>{exp.title}</div>
                      <div style={{fontSize:12,color:C.t2}}>{exp.sub}</div>
                      {exp.price&&<div style={{fontSize:13,color:C.accentText,fontWeight:600,marginTop:2}}>{exp.price} · as listed</div>}
                    </div>
                  </div>

                  {fixedDate?(
                    <div style={{marginBottom:14}}>
                      <div style={{fontSize:12,color:C.t3,textTransform:"uppercase",letterSpacing:".08em",marginBottom:6}}>When</div>
                      <div style={{padding:"14px 16px",background:C.s2,border:`1px solid ${C.border}`,borderRadius:16,fontSize:14,color:C.t1}}>
                        {formatDates(fixedDate)}
                      </div>
                    </div>
                  ):(
                    <div style={{marginBottom:14}}>
                      <div style={{fontSize:12,color:C.t3,textTransform:"uppercase",letterSpacing:".08em",marginBottom:6}}>Date</div>
                      <input aria-label="Date you booked" type="date" className="inp" value={bookDate}
                        min={today()}
                        onChange={e=>setBookDate(e.target.value)} style={{color:C.t1}}/>
                    </div>
                  )}

                  {(isRestaurant||isBar)&&(
                    <div style={{marginBottom:14}}>
                      <div style={{fontSize:12,color:C.t3,textTransform:"uppercase",letterSpacing:".08em",marginBottom:6}}>Time</div>
                      <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
                        {["6:00 PM","6:30 PM","7:00 PM","7:30 PM","8:00 PM","8:30 PM","9:00 PM"].map(t=>(
                          <button key={t} onClick={()=>setBookTime(t)}
                            style={{padding:"8px 14px",borderRadius:20,border:"1px solid "+(bookTime===t?C.accentText:C.border),
                              background:bookTime===t?C.accentDim:C.s2,color:bookTime===t?C.accentText:C.t2,
                              fontSize:13,cursor:"pointer"}}>
                            {t}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div style={{marginBottom:14}}>
                    <div style={{fontSize:12,color:C.t3,textTransform:"uppercase",letterSpacing:".08em",marginBottom:6}}>Party size</div>
                    <div style={{display:"flex",gap:8}}>
                      {["1","2","3","4","5","6","7","8+"].map(n=>(
                        <button key={n} onClick={()=>setBookGuests(n)}
                          style={{width:40,height:40,borderRadius:10,border:"1px solid "+(bookGuests===n?C.accentText:C.border),
                            background:bookGuests===n?C.accentDim:C.s2,color:bookGuests===n?C.accentText:C.t2,
                            fontSize:14,fontWeight:600,cursor:"pointer"}}>
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div style={{marginBottom:20}}>
                    <div style={{fontSize:12,color:C.t3,textTransform:"uppercase",letterSpacing:".08em",marginBottom:6}}>Special requests (optional)</div>
                    <input aria-label="Anything worth remembering" className="inp" value={bookNotes} onChange={e=>setBookNotes(e.target.value)}
                      placeholder="Allergies, celebrations, seating preferences..."/>
                  </div>

                  <button className="bp" style={{width:"100%",marginBottom:8}}
                    disabled={(!fixedDate&&!bookDate)||(isRestaurant&&!bookTime)}
                    onClick={()=>setBookStep(1)}>
                    Continue →
                  </button>
                </div>
              </>
            )}

            {bookStep===1&&(
              <>
                <div className="sh-hdr">
                  <button style={{background:"none",border:"none",cursor:"pointer",color:C.t2,fontSize:13}} onClick={()=>setBookStep(0)}>← Back</button>
                  <span className="sh-ttl">Confirm booking</span>
                  <div style={{width:48}}/>
                </div>
                <div style={{padding:"0 0 8px"}}>
                  {/* Booking summary */}
                  <div style={{background:C.s2,border:"1px solid "+C.border,borderRadius:14,padding:16,marginBottom:16}}>
                    <div style={{fontSize:13,fontWeight:600,color:C.t1,marginBottom:12}}>{exp.title}</div>
                    {[
                      {l:"📅 Date",v:bookDate?new Date(bookDate+"T12:00:00").toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric"}):"—"},
                      bookTime?{l:"🕐 Time",v:bookTime}:null,
                      {l:"👥 Party",v:bookGuests==="8+"?"8+ people":plural(parseInt(bookGuests)||2,"person","people")},
                      {l:"💰 Total est.",v:exp.price&&bookGuests?((parseInt(exp.price.replace(/[^0-9]/g,""))||0)*(parseInt(bookGuests)||2))>0?"$"+((parseInt(exp.price.replace(/[^0-9]/g,""))||0)*(parseInt(bookGuests)||2))+" est.":"—":"—"},
                      bookNotes?{l:"📝 Notes",v:bookNotes}:null,
                    ].filter(Boolean).map((row,i)=>(
                      <div key={i} style={{display:"flex",justifyContent:"space-between",padding:"6px 0",borderTop:i?"1px solid "+C.border:"none"}}>
                        <div style={{fontSize:13,color:C.t2}}>{row.l}</div>
                        <div style={{fontSize:13,color:C.t1,fontWeight:500,textAlign:"right",maxWidth:"55%"}}>{row.v}</div>
                      </div>
                    ))}
                  </div>

                  <div style={{background:"rgba(108,99,255,.08)",border:"1px solid "+C.accentBorder,borderRadius:12,padding:12,marginBottom:16,fontSize:12,color:C.t2,lineHeight:1.6}}>
                    💡 Reach takes it from here and confirms with {exp.title}. It lands in your plans straight away, so you can see it whatever happens. Nothing is charged until it's confirmed.
                  </div>

                  {groups.length===0?(
                    <>
                      <div style={{fontSize:12.5,color:C.t2,lineHeight:1.6,marginBottom:12,textAlign:"center"}}>
                        Your bookings live inside a plan. Make one first — it takes a moment, and you can go solo.
                      </div>
                      <button className="bp" style={{width:"100%",marginBottom:8}}
                        onClick={()=>{setBooking(false);setBookStep(0);push("createGroup");}}>
                        Set that up →
                      </button>
                    </>
                  ):groups.length===1?(
                    <button className="bp" style={{width:"100%",marginBottom:8}} disabled={submitting}
                      onClick={()=>submitBooking(groups[0])}>
                      {submitting?"Sending…":"✓ Send this to Reach"}
                    </button>
                  ):(
                    <>
                      <div style={{fontSize:11,color:C.t3,textTransform:"uppercase",letterSpacing:".08em",marginBottom:8}}>Put it with</div>
                      {groups.map(g=>(
                        <button key={g.id} className="bp" disabled={submitting}
                          style={{width:"100%",marginBottom:8,display:"flex",alignItems:"center",gap:10,justifyContent:"center"}}
                          onClick={()=>submitBooking(g)}>
                          <span>{g.emoji}</span>{submitting?"Sending…":g.name}
                        </button>
                      ))}
                    </>
                  )}
                  <button className="bs" style={{width:"100%"}} onClick={()=>setBookStep(0)}>Edit details</button>
                </div>
              </>
            )}

            {bookStep===2&&(
              <div style={{padding:"20px 0 30px",textAlign:"center"}}>
                <div style={{fontSize:60,marginBottom:16}}>🎉</div>
                {/* "We're on it" said Reach was doing something. Reach is
                    not: there is no confirmation path in this codebase and
                    nobody rings a venue. What actually happened is that it
                    was saved, which is worth saying plainly and is not the
                    same claim. */}
                <div style={{fontFamily:"var(--font-display)",fontSize:26,color:C.t1,marginBottom:8}}>Saved to your plans</div>
                <div style={{fontSize:14,color:C.t2,lineHeight:1.7,marginBottom:24}}>
                  {exp.title}, {formatDates(fixedDate||bookDate)}{bookTime?" at "+bookTime:""}, {bookGuests==="8+"?"8+ people":plural(parseInt(bookGuests)||2,"person","people")}. It's saved in {bookedPlan?.groupName||"your plans"} — open it whenever you like.
                </div>
                <div style={{background:C.s2,border:"1px solid "+C.border,borderRadius:14,padding:14,marginBottom:20,textAlign:"left"}}>
                  {/* Only things that actually happen. This list used to
                      promise a calendar entry and an automatic group
                      notification, neither of which exists. */}
                  <div style={{fontSize:12,color:C.t3,marginBottom:8,textTransform:"uppercase",letterSpacing:".08em"}}>What happens next</div>
                  {/* The middle line used to read "Someone at Reach confirms
                      it with the venue". Nobody does. There is no
                      confirmation path in this codebase — the request is
                      written as a pending row and sits there — so it
                      promised a person who does not exist, on the screen
                      somebody reads before walking away satisfied.
                      The link below is the thing that actually books it. */}
                  {["📋 It's in your plans already — nothing to keep track of",
                    "🤙 The booking itself is yours to make — the link is below",
                    "💳 Reach charges you nothing for this"].map((s,i)=>(
                    <div key={i} style={{fontSize:13,color:C.t2,padding:"4px 0"}}>{s}</div>
                  ))}
                </div>
                {/* Where it is actually booked. Every venue we hold carries
                    its own address, and until now not one of them reached a
                    screen — so somebody was told it was handled, and given
                    nothing to handle it with. */}
                {exp?.url&&(
                  <a href={exp.url} target="_blank" rel="noopener noreferrer"
                    className="bp" style={{width:"100%",marginBottom:8,display:"block",textAlign:"center",textDecoration:"none"}}>
                    Book it{exp.venue?` at ${exp.venue}`:""} →
                  </a>
                )}
                {bookedPlan&&(
                  <button className="bp" style={{width:"100%",marginBottom:8,background:"none",border:`1px solid ${C.border}`,color:C.t1}}
                    onClick={()=>{setBooking(false);setBookStep(0);push("planDetail",{planId:bookedPlan.planId,groupId:bookedPlan.groupId});}}>
                    Open the plan →
                  </button>
                )}
                <button className="bs" style={{width:"100%"}} onClick={()=>{setBooking(false);setBookStep(0);onBack();}}>
                  Done
                </button>
              </div>
            )}
        </Sheet>
      )}

    </div>
  );
}

// ─── GROUPS LIST ─────────────────────────────────────────────────────────────
/**
 * A group row you can swipe to delete.
 *
 * Deleting a group takes its trips with it, so it asks twice: the swipe
 * reveals the word, and the word has to be pressed before anything happens.
 * The confirmation is in the row rather than a dialog over the screen —
 * a sheet that covers what you are deleting is a sheet you can agree to
 * without looking at it.
 *
 * Touch only for the gesture, with a visible control once it is open, so it
 * works on a trackpad and to a screen reader as well as to a thumb.
 */
function SwipeToDelete({group,onDelete,children}){
  const [dx,setDx]=useState(0);
  const [asking,setAsking]=useState(false);
  const [busy,setBusy]=useState(false);
  const start=useRef(null);
  const WIDTH=96;                       // how far it opens

  const onTouchStart=e=>{ start.current=e.touches[0].clientX; };
  const onTouchMove=e=>{
    if(start.current==null)return;
    const moved=e.touches[0].clientX-start.current;
    // Left only. A right-swipe on a list is the browser's back gesture on
    // some platforms and not ours to take.
    setDx(Math.max(-WIDTH,Math.min(0,moved)));
  };
  const onTouchEnd=()=>{
    // Past a third of the way opens it; anything less snaps shut, so a
    // scroll that drifted sideways does not leave a delete button sitting
    // open under somebody's thumb.
    setDx(d=>d<-WIDTH/3?-WIDTH:0);
    start.current=null;
  };

  const confirm=async()=>{
    haptic();
    setBusy(true);
    const gone=await onDelete(group.id);
    // On failure the row comes back rather than vanishing optimistically:
    // the server refuses when a trip is holding a booking, and a row that
    // disappeared and returned would read as a bug rather than a refusal.
    setBusy(false);
    if(!gone){ setAsking(false); setDx(0); }
  };

  return(
    <div style={{position:"relative",margin:"0 20px 12px",overflow:"hidden",borderRadius:20}}>
      {/* Behind the card. Only reachable once the row is open. */}
      <div style={{position:"absolute",inset:0,display:"flex",justifyContent:"flex-end",alignItems:"stretch"}}>
        {asking
          ?<div style={{display:"flex",alignItems:"center",gap:8,padding:"0 14px",background:C.s1,width:"100%",justifyContent:"flex-end"}}>
            <span style={{fontSize:12.5,color:C.t2,marginRight:"auto"}}>Delete {group.name} and its trips?</span>
            <button onClick={()=>{setAsking(false);setDx(0);}} disabled={busy}
              style={{background:"none",border:`1px solid ${C.border}`,color:C.t2,fontSize:12.5,fontWeight:600,padding:"7px 12px",borderRadius:999}}>
              Keep it</button>
            <button onClick={confirm} disabled={busy}
              style={{background:C.red,border:"none",color:"#fff",fontSize:12.5,fontWeight:700,padding:"7px 12px",borderRadius:999,opacity:busy?.6:1}}>
              {busy?"…":"Delete"}</button>
          </div>
          :<button aria-label={`Delete ${group.name}`} onClick={()=>setAsking(true)}
            style={{width:WIDTH,background:C.red,border:"none",color:"#fff",fontSize:13,fontWeight:700,cursor:"pointer"}}>
            Delete</button>}
      </div>
      <div style={{transform:`translateX(${asking?-9999:dx}px)`,transition:start.current==null?"transform .18s ease":"none",
        visibility:asking?"hidden":"visible"}}
        onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
        {children}
      </div>
    </div>
  );
}

// ─── The trips list could not be loaded (UX F19-03) ──────────────────────
// Shown in place of an empty state, never beside one. Deliberately no "Start
// planning": the person may well have trips, and a new one made now would be
// a duplicate of something we simply failed to fetch.
function TripsLoadFailed({why,onRetry}){
  const [trying,setTrying]=useState(false);
  return(
    <div role="alert" style={{margin:"0 20px 16px",padding:"24px",background:C.s1,border:`1px solid ${C.border}`,borderRadius:20,textAlign:"center"}}>
      <div style={{fontSize:16,fontWeight:600,color:C.t1,marginBottom:6}}>We couldn't load your trips</div>
      <div style={{fontSize:13,color:C.t2,lineHeight:1.6,marginBottom:16}}>
        {/* Which it was: a 500 is ours, and "check your connection" would
            send somebody to fix a phone that is working. */}
        {why==="offline"?"You're offline. Check your connection, then try again.":"Something went wrong on our side. It's usually brief."}
      </div>
      <button className="bp" disabled={trying} onClick={async()=>{setTrying(true);try{await onRetry?.();}finally{setTrying(false);}}}>
        {trying?"Trying again…":"Try again"}
      </button>
    </div>
  );
}

function GroupsScreen({groups,um,push,loading,loadFailed,onRetry,onDeleteGroup}){
  // Two different questions, and they want two different orders. "What is
  // next" is a date, and it belongs at the top where it can be answered at a
  // glance. "Which group was that" is a name, and a list you search by name
  // has to be in name order to be searchable at all.
  const todayISO=today();
  const [month,setMonth]=useState(monthOf(todayISO));
  // The calendar pages backwards as well as forwards, so it draws every dated
  // plan rather than only what is ahead — a month you cannot see last week in
  // is not a month. A day before all of them lets the same helper gather and
  // order them.
  const dated=groupSchedule(groups,"0000-01-01",500);
  const weeks=monthGrid(month,todayISO);
  // The grid opens on this month. A trip in October drew nothing in
  // September, and a blank month read as "you have nothing planned" to
  // somebody with a trip three weeks out. So a month with nothing on it says
  // what is next, and takes you there.
  const monthEmpty=weeks.every(w=>weekBars(dated,w).length===0);
  const next=monthEmpty?nextAfter(dated,weeks,todayISO):null;
  const named=[...groups].sort(byName);
  return(
    <div style={{padding:"12px 0 0"}}>
      <div style={{padding:"10px 20px 14px",display:"flex",justifyContent:"space-between",alignItems:"flex-end"}}>
        <div><div className="pt">Your trips</div><div style={{fontSize:13,color:C.t2,marginTop:2}}>Solo and together</div></div>
        {/* Not beside the empty state's own button, which does the same
            thing: two ways to the one screen on an empty page (2026-11-06). */}
        {(loading||groups.length>0)&&!(loadFailed&&groups.length===0)&&<button className="bsm bsm-p" onClick={()=>push("createGroup")}>+ New</button>}
      </div>
      {/* With no groups this screen rendered a heading and nothing else — a
          blank page on the tab a new person opens first. */}
      {loading&&groups.length===0&&(
        <div style={{padding:"20px",display:"flex",alignItems:"center",gap:10,color:C.t2,fontSize:13}}>
          <div style={{width:16,height:16,border:`2px solid ${C.accentText}`,borderTopColor:"transparent",borderRadius:"50%",animation:"spin .8s linear infinite"}}/>
          Loading your groups…
        </div>
      )}
      {!loading&&groups.length===0&&loadFailed&&<TripsLoadFailed why={loadFailed} onRetry={onRetry}/>}
      {!loading&&groups.length===0&&!loadFailed&&(
        <div style={{margin:"0 20px",padding:"32px 24px",background:C.s1,border:`1px solid ${C.border}`,borderRadius:20,textAlign:"center"}}>
          <div style={{fontSize:40,marginBottom:12}}>👋</div>
          <div style={{fontSize:16,fontWeight:600,color:C.t1,marginBottom:6}}>Nothing planned yet</div>
          <div style={{fontSize:13,color:C.t2,lineHeight:1.6,marginBottom:20}}>
            Start with whoever is going — family, the usual suspects, or just you.
            Reach plans around what everybody actually wants, not the loudest voice.
          </div>
          <button className="bp" onClick={()=>push("createGroup")}>Start planning</button>
          <div style={{fontSize:12,color:C.t3,marginTop:14,lineHeight:1.5}}>
            Going solo? That works too. Nobody has to vote against you.
          </div>
        </div>
      )}
      {/* A month at a glance. A list says what is next; a calendar says what
          the month looks like — that two trips overlap, that the weekend after
          next is still free. Those are shapes, and a list cannot show one. */}
      {groups.length>0&&(
        <div style={{margin:"0 20px 18px"}}>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:10}}>
            <span className="sl">Coming up</span>
            <div style={{display:"flex",alignItems:"center",gap:2}}>
              <button aria-label="Previous month" onClick={()=>setMonth(m=>addMonths(m,-1))}
                style={{background:"none",border:"none",color:C.t2,fontSize:17,lineHeight:1,cursor:"pointer",padding:"5px 9px",borderRadius:8}}>‹</button>
              <span style={{fontSize:12.5,color:C.t1,minWidth:108,textAlign:"center"}}>{monthLabel(month)}</span>
              <button aria-label="Next month" onClick={()=>setMonth(m=>addMonths(m,1))}
                style={{background:"none",border:"none",color:C.t2,fontSize:17,lineHeight:1,cursor:"pointer",padding:"5px 9px",borderRadius:8}}>›</button>
            </div>
          </div>
          <div style={{background:C.s1,border:`1px solid ${C.border}`,borderRadius:16,overflow:"hidden"}}>
            <div style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",padding:"9px 0 5px"}}>
              {["S","M","T","W","T","F","S"].map((d,i)=>(
                <div key={i} style={{fontSize:10,color:C.t3,textAlign:"center",letterSpacing:".05em"}}>{d}</div>
              ))}
            </div>
            {weeks.map(week=>{
              const bars=weekBars(dated,week);
              const lanes=bars.length?Math.max(...bars.map(b=>b.lane))+1:0;
              return(
                <div key={week[0].day} style={{borderTop:`1px solid ${C.border}`,padding:"5px 0 7px"}}>
                  <div style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)"}}>
                    {week.map(d=>(
                      <div key={d.day} style={{textAlign:"center",fontSize:11,padding:"1px 0",
                        color:d.isToday?C.accentText:d.inMonth?C.t2:C.t3,fontWeight:d.isToday?700:400}}>
                        {Number(d.day.slice(8))}
                      </div>
                    ))}
                  </div>
                  {/* Blocks sit over the week rather than inside a day, so a
                      trip runs across the days it actually covers. */}
                  <div style={{position:"relative",height:lanes?lanes*16:2,marginTop:3}}>
                    {bars.map(b=>(
                      <div key={b.plan.id} {...pressable}
                        onClick={()=>push("planDetail",{planId:b.plan.id,groupId:b.group.id})}
                        title={`${b.plan.title} — ${b.group.name}`}
                        style={{position:"absolute",top:b.lane*16,
                          left:`calc(${(b.col/7)*100}% + 2px)`,width:`calc(${(b.span/7)*100}% - 4px)`,
                          height:14,lineHeight:"14px",cursor:"pointer",
                          background:C.accentDim,color:C.accentText,
                          borderRadius:4,
                          borderTopLeftRadius:b.fromEarlier?0:4,borderBottomLeftRadius:b.fromEarlier?0:4,
                          borderTopRightRadius:b.toLater?0:4,borderBottomRightRadius:b.toLater?0:4,
                          fontSize:9.5,padding:"0 4px",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>
                        {b.group.emoji} {b.plan.title}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
            {/* The one part of the app that could turn up unexplained: a new
                group means an empty grid, and an empty grid says nothing about
                what it is for. It needs no dismissing and no remembering —
                the first plan takes it away. */}
            {next&&(
              <div {...pressable} onClick={()=>setMonth(monthOf(next.day))}
                style={{borderTop:`1px solid ${C.border}`,padding:"12px 18px",textAlign:"center",fontSize:12.5,color:C.t2,lineHeight:1.55,cursor:"pointer"}}>
                Nothing this month. Next up: <span style={{color:C.t1,fontWeight:600}}>{next.group.emoji} {next.plan.title}</span>, {formatDates(next.day)}{" "}
                <span style={{color:C.accentText,fontWeight:600}}>Show →</span>
              </div>
            )}
            {dated.length===0&&(
              <div style={{borderTop:`1px solid ${C.border}`,padding:"13px 18px",textAlign:"center",fontSize:12,color:C.t3,lineHeight:1.55}}>
                Plans you make show up here, so you can see your month at a glance.
              </div>
            )}
          </div>
        </div>
      )}
      {groups.length>0&&(
        <div style={{padding:"0 20px 8px"}}><span className="sl">All groups</span></div>
      )}
      {named.map(g=>{
        // Still on, by date as well as status: nothing ever marks a plan
        // completed, and this counted cancelled plans too.
        const active=g.plans.filter(p=>isLive(p,today()));
        return(
          <SwipeToDelete key={g.id} group={g} onDelete={onDeleteGroup}>
          <div className="card" style={{cursor:"pointer"}} {...pressable} onClick={()=>push("groupDetail",{groupId:g.id})}>
            <div style={{padding:16}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:10}}>
                <div style={{display:"flex",alignItems:"center",gap:10}}>
                  <div style={{fontSize:28}}>{g.emoji}</div>
                  <div>
                    <div style={{fontFamily:"var(--font-display)",fontSize:20,color:C.t1}}>{g.name}</div>
                    <div style={{fontSize:12,color:C.t2}}>{isSoloGroup(g)?"Just you":plural(g.memberIds.length,"person","people")}</div>
                  </div>
                </div>
                {!isSoloGroup(g)&&<span className="pill pill-g">💰 ${g.wallet.toLocaleString()}</span>}
              </div>
              {!isSoloGroup(g)&&<AvCluster ids={g.memberIds} um={um} max={5}/>}
              {/* Who is in the group is already said under its name, and what
                  is happening is said by the calendar above. What is left worth
                  saying here is whether anything is live, so that is all this
                  says — and when nothing is, the rule goes too rather than
                  ruling off an empty line. */}
              {active.length>0&&(
                <>
                  <div style={{height:1,background:C.border,margin:"12px 0"}}/>
                  <div style={{display:"flex",justifyContent:"flex-end",alignItems:"center"}}>
                    <span className="pill pill-p">{plural(active.length,"plan")} on</span>
                  </div>
                </>
              )}
            </div>
          </div>
          </SwipeToDelete>
        );
      })}
      <div style={{height:20}}/>
    </div>
  );
}

// ─── GROUP DETAIL ────────────────────────────────────────────────────────────
function GroupDetailScreen({onBack,groupId,groups,um,updateGroup,push,toast,setGroups,refreshGroup,removeGroupMember,leaveGroup,me,initialTab,justJoined=false}){
  const group=groups.find(g=>g.id===groupId);
  // "See your group's mix" from the quiz reveal opens on Members, where it is.
  const [tab,setTab]=useState(initialTab==="members"?"members":"plans");
  const [refreshing,setRefreshing]=useState(false);
  const [busyId,setBusyId]=useState(null);
  // Removing somebody, or walking out yourself, was a one-tap change to
  // other people's plans that nothing could undo; then it asked "are you
  // sure?" and still couldn't be undone. Now it is Undo for five seconds
  // before anything is sent (lib/undo.ts). Deleting a group still makes you
  // type its name.
  const isAdmin=group?.role==="admin";
  const isAlone=isSoloGroup(group);
  // Read off this person's clock, not Greenwich's, and read once — so the
  // section a plan sits under and the chip on it cannot disagree.
  const todayISO=today();
  // Each plan's chip, from the same answer its own screen gives
  // (lib/next-action.ts). Only for plans still on: one that has been and
  // gone sits under "Been and gone", which says so.
  // The plans still on, by the same rule as the chips (isLive): not called
  // off, not been and gone.
  const livePlans=(group?.plans||[]).filter(p=>isLive(p,todayISO));
  const nexts=useNextActions(livePlans.map(p=>({plan:p,group})),me);

  // Removing somebody: gone from the list at once, Undo for five seconds,
  // then the one request (lib/undo.ts). The server refuses to strand a group
  // with no admin; that refusal puts them back and says so.
  const doRemove=(uid,name)=>{
    if(busyId)return;
    if(isTempId(groupId)){toast("That group is still saving — try again in a moment");return;}
    const at=(group.memberIds||[]).indexOf(uid);
    const without=g=>g.id!==groupId?g:{...g,memberIds:(g.memberIds||[]).filter(id=>id!==uid)};
    undoable(toast,{
      msg:`${name} removed`,
      what:`${name}'s place in ${group.name}`,
      apply:()=>setGroups(gs=>gs.map(without)),
      revert:()=>{
        setGroups(gs=>gs.map(g=>{
          if(g.id!==groupId||(g.memberIds||[]).includes(uid))return g;
          const ids=[...(g.memberIds||[])];ids.splice(Math.max(0,at),0,uid);
          return {...g,memberIds:ids};
        }));
        if(refreshGroup)refreshGroup(groupId);
      },
      commit:key=>sendOnce(`/api/groups/${groupId}/members`,{method:"DELETE",body:{userId:uid},key}),
    });
  };
  // Walking out yourself: the same, aimed at you (ReachApp's leaveGroup).
  const doLeave=()=>{
    if(busyId)return;
    leaveGroup(groupId);
  };

  useEffect(()=>{
    if(!groupId||!refreshGroup)return;
    setRefreshing(true);
    refreshGroup(groupId).finally(()=>setRefreshing(false));
  },[groupId]);

  if(!group)return <NotLoaded what="This group" onBack={onBack}/>;
  return(
    <div className="sc">
      {/* Asked once, on joining from an invite; skippable; never for a trip of one. */}
      {justJoined&&!isAlone&&<ReconnectionQuestion groupId={groupId} groupName={group.name} solo={isAlone}/>}
      <div style={{padding:"12px 20px 0"}}>
        <ScreenHeader onBack={onBack} label="Groups"/>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
          <div>
            <div style={{fontSize:32,marginBottom:4}}>{group.emoji}</div>
            <div className="pt">{group.name}</div>
            <div style={{fontSize:13,color:C.t2,marginTop:2}}>
              {isAlone?"Travelling on your own":`${plural(group.memberIds.length,"person","people")} · $${group.wallet.toLocaleString()} wallet`}
            </div>
          </div>
          {isAdmin&&<button className="bsm bsm-g" onClick={()=>push("editGroup",{groupId})}>Edit</button>}
        </div>
        {/* Straight from the invite: the pin drops where you landed. */}
        {justJoined&&!isAlone&&(
          <div style={{display:"flex",alignItems:"center",gap:12,marginTop:14,padding:"12px 14px",borderRadius:14,
            background:C.accentDim,border:`1px solid ${C.accentBorder}`}}>
            <PinDrop size={22} label="Joined"/>
            <div style={{fontSize:13.5,color:C.t1,lineHeight:1.45}}>
              {/* Live plans only: a group whose plans were all called off sent a
                  new member to "open a plan" that was over (2026-11-06). */}
              You're in {group.name}. {livePlans.length?"Open a plan below to see where it stands.":"Nothing's planned right now — start one below."}
            </div>
          </div>
        )}
        {/* A solo trip can stop being one. Adding somebody is the same invite
            the Members tab uses on a group — one way in — and this is where a
            group of one sees it, because it has no Members tab. Once they
            join, isAlone goes false on the next refresh and every line on
            this screen switches to group wording with it. */}
        {isAlone&&isAdmin&&(
          <div style={{marginTop:14}}>
            {/* Straight to the add field: "Edit" beside it goes to the same
                screen for the name, and both landing on the name field made
                this a second Edit button. */}
            <button className="bs" onClick={()=>push("editGroup",{groupId,focus:"add"})}>+ Bring someone along</button>
            <div style={{fontSize:12,color:C.t2,marginTop:8,lineHeight:1.5}}>
              {/* This screen holds no bookings and no payments, and a plan's
                  status says neither: a paid solo plan reads "approved" and one
                  with quotes on it "planning". So any plan at all gets the
                  sentence that is true whichever way they fall. */}
              {bringAlongNote(group.plans.length?{known:false,bought:false,unbought:false,paidCents:0}:{bought:false,unbought:false,paidCents:0})}
            </div>
          </div>
        )}
        <div style={{display:"flex",gap:0,marginTop:16,borderBottom:`1px solid ${C.border}`}}>
          {(isAlone?["plans"]:["plans","members","wallet"]).map(t=>(
            <button key={t} onClick={()=>setTab(t)} style={{flex:1,padding:"10px 0",background:"none",border:"none",borderBottom:`2px solid ${tab===t?C.accentText:"transparent"}`,color:tab===t?C.accentText:C.t2,fontSize:13,fontWeight:600,cursor:"pointer",textTransform:"capitalize",transition:"all .15s"}}>{t}</button>
          ))}
        </div>
      </div>
      {tab==="plans"&&(
        <div style={{padding:"14px 0"}}>
          {/* Shown whenever nothing is live, above any history: the empty
              state used to need zero plans ever, so a group of called-off
              plans offered no way to start the next one at the top. */}
          {livePlans.length===0&&(
            <div style={{padding:"40px 20px",textAlign:"center"}}>
              <div style={{fontSize:40,marginBottom:12}}>🗺️</div>
              <div style={{fontSize:16,fontWeight:600,color:C.t1,marginBottom:6}}>{group.plans.length?"Nothing on right now":"Nothing planned yet"}</div>
              <div style={{fontSize:13,color:C.t2,marginBottom:20}}>Pick a night out or somewhere to go. We'll work out the plan, the costs and who owes what.</div>
              <button className="bp" onClick={()=>push("groupTrip",{groupId})}>Plan a trip together</button>
              <button style={{background:"none",border:"none",color:C.t2,fontSize:13,cursor:"pointer",marginTop:10,padding:"8px 0"}} onClick={()=>push("createPlan",{defaultGroupId:groupId})}>+ Add plan manually</button>
            </div>
          )}
          {planSections(group.plans,todayISO).map(section=>(
          <div key={section.key}>
            <div style={{padding:"6px 20px 10px",display:"flex",alignItems:"baseline",justifyContent:"space-between"}}>
              <span className="sl">{section.label}</span>
              <span style={{fontSize:11.5,color:C.t3}}>{plural(section.plans.length,"plan")}</span>
            </div>
          {section.plans.map(plan=>(
            <div key={plan.id} className="card" style={{margin:"0 20px 12px",...(plan.status==="cancelled"?{opacity:.62}:{})}} {...pressable} onClick={()=>push("planDetail",{planId:plan.id,groupId,...(nexts[plan.id]?.bookedForMe?{initialTab:"bookings"}:{})})}>
              <div style={{padding:16}}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:8}}>
                  <div style={{fontFamily:"var(--font-display)",fontSize:20,color:C.t1}}>{plan.title}</div>
                  {/* Under its own "Called off" heading a called-off plan says
                      nothing more: the pill was the heading twice. Anywhere
                      else it would still need saying. */}
                  {plan.status==="cancelled"
                    ?section.key==="off"?null:<span className="pill pill-m">Called off</span>
                    :nexts[plan.id]?<span className={`pill ${nextTone(nexts[plan.id])}`}>{nexts[plan.id].chip}</span>:null}
                </div>
                <div style={{fontSize:13,color:C.t2,marginBottom:10,display:"flex",alignItems:"center",gap:6,flexWrap:"wrap"}}>
                  <span>{[plan.dates,moneyChip(null,plan.budget,(plan.participants||[]).length<=1)].filter(Boolean).join(" · ")}</span>
                  {/* How near it is, only while that is worth saying. */}
                  {daysAway(plan,todayISO)&&(
                    <span className="pill pill-p" style={{fontSize:10.5}}>
                      {daysAway(plan,todayISO)}
                    </span>
                  )}
                </div>
                {/* A group trip's ideas: named, not counted. The group list
                    does not carry the votes, and a row of zeros under a
                    vote that has votes in it would be a count that is wrong.
                    The count is on the trip's Vote tab. */}
                {plan.status==="voting"&&plan.hasIdeas&&plan.options.length>0&&(
                  <div style={{background:C.s2,borderRadius:12,padding:10,marginBottom:10,fontSize:12.5,color:C.t2,lineHeight:1.5}}>
                    <span style={{color:C.t1,fontWeight:600}}>Voting on: </span>{plan.options.join(" · ")}
                  </div>
                )}
                {/* The group list never carries the counts (plan.votes is the
                    plan screen's), so this drew 0 / 0 / 0 over a vote with
                    real votes in it. The options are named, as the ideas
                    vote above them is; the count is on the vote itself. */}
                {plan.status==="voting"&&!plan.hasIdeas&&plan.options.length>0&&(
                  <div style={{background:C.s2,borderRadius:12,padding:10,marginBottom:10,fontSize:12.5,color:C.t2,lineHeight:1.5}}>
                    <span style={{color:C.t1,fontWeight:600}}>Vote in progress: </span>{plan.options.join(" · ")}
                  </div>
                )}
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                  <AvCluster ids={plan.participants} um={um} max={4}/>
                  <div style={{fontSize:12,color:C.accentText,fontWeight:600,display:"flex",alignItems:"center",gap:4}}>{nexts[plan.id]?.bookedForMe?"See your trip":"View"} <span style={{fontSize:16}}>→</span></div>
                </div>
              </div>
            </div>
          ))}
          </div>
          ))}
          <div style={{padding:"4px 20px 20px"}}>
            <button className="bs" onClick={()=>push("createPlan",{defaultGroupId:groupId})}>+ Add plan manually</button>
          </div>
        </div>
      )}
      {tab==="members"&&(
        <div style={{padding:"14px 0"}}>
          {/* Only on a real group: the card needs two people who have done the quiz. */}
          {!isAlone&&<GroupMixCard groupId={groupId}/>}
          <div style={{padding:"0 20px 12px",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
            <span className="sl">{group.memberIds.length} Members</span>
            {isAdmin&&<button className="bsm bsm-p" onClick={()=>push("editGroup",{groupId,focus:"add"})}>Add someone</button>}
          </div>
          {group.memberIds.map(uid=>{
            const u=um[uid];if(!u)return null;
            return(
              <div key={uid} className="ri">
                <Av u={u} lg/>
                <div className="ri-inf"><div className="ri-t">{u.name}</div><div className="ri-s">{u.handle}</div></div>
                {/* No "are you sure?": the toast that follows has Undo for
                    five seconds, and nothing is sent until it runs out. */}
                {uid===me
                  ? <button className="bsm bsm-r" disabled={!!busyId} onClick={doLeave}>Leave</button>
                  : isAdmin
                    ? <button className="bsm bsm-r" disabled={!!busyId} onClick={()=>doRemove(uid,u.name)}>Remove</button>
                    : null}
              </div>
            );
          })}
          {!isAdmin&&(
            <div style={{padding:"12px 20px"}}>
              <div style={{fontSize:12,color:C.t2,marginBottom:8,lineHeight:1.5}}>
                Leaving takes you off {group.name}'s plans. You get five seconds to undo it, and after that someone in the group can add you back.
              </div>
              <button className="bs" disabled={!!busyId} onClick={doLeave}
                style={{color:C.red,borderColor:C.redDim}}>
                {`Leave ${group.name}`}
              </button>
            </div>
          )}
        </div>
      )}
      {tab==="wallet"&&(
        <div style={{padding:"18px 20px"}}>
          <div style={{background:C.accentDim,border:`1px solid ${C.accentBorder}`,borderRadius:20,padding:20,marginBottom:18,textAlign:"center"}}>
            <div style={{fontSize:12,color:C.accentText,textTransform:"uppercase",letterSpacing:".08em",marginBottom:8}}>Group wallet</div>
            <div style={{fontFamily:"var(--font-display)",fontSize:44,color:C.t1}}>${group.wallet.toLocaleString()}</div>
            <div style={{fontSize:12,color:C.t2,marginTop:4}}>Shared · {group.memberIds.length} members</div>
          </div>
          <div style={{marginBottom:18,padding:"12px 14px",background:C.s2,border:`1px solid ${C.border}`,borderRadius:14,fontSize:12.5,color:C.t2,lineHeight:1.5}}>
            The wallet fills from what members contribute at checkout. Paying into it
            directly isn't built yet, so there is nothing here that would take your money.
          </div>
          {/* This mapped over a literal empty array, so the heading was
              permanent and what sat under it never was. A heading over
              nothing reads as a section that failed to load. */}
          <div className="sl" style={{marginBottom:12}}>Recent transactions</div>
          <div style={{padding:"18px 0",textAlign:"center",fontSize:13,color:C.t3,lineHeight:1.6}}>
            Nothing yet. Shares paid at checkout show up here.
          </div>
        </div>
      )}
    </div>
  );
}

// The people somebody has travelled with, most recent trip first: what the
// add box offers before anything is typed (tester item 7). Read once per
// screen; a failed read shows nothing rather than "nobody".
function useRecentPeople(){
  const [people,setPeople]=useState([]);
  useEffect(()=>{
    let live=true;
    fetch("/api/users/search?recent=1").then(r=>r.ok?r.json():null)
      .then(d=>{if(live&&Array.isArray(d?.users))setPeople(d.users);})
      .catch(e=>console.error("[people] could not load who you travel with",e));
    return()=>{live=false;};
  },[]);
  return people;
}

// One quiet row per person, the way a recents list reads. `action` is the
// button's word; the whole row presses.
function PersonRow({u,action,onPress,disabled}){
  const c=toContact(u);
  return(
    <div className="ri" {...pressable} onClick={disabled?undefined:onPress} aria-disabled={disabled||undefined}>
      <Av u={c} lg/>
      <div className="ri-inf"><div className="ri-t">{c.name}</div><div className="ri-s">{u.knows===false?"On Reach — they'll be asked to join":"You've travelled together"}</div></div>
      <button className="bsm bsm-p" disabled={disabled}>{action}</button>
    </div>
  );
}

// ─── EDIT GROUP ───────────────────────────────────────────────────────────────
function EditGroupScreen({onBack,groupId,groups,um,updateGroup,toast,refreshGroup,leaveGroup,deleteGroup,saveGroupToServer,me,focus}){
  const group=groups.find(g=>g.id===groupId);
  // "+ Bring someone along" comes here to add somebody, not to rename the
  // group: the add field is scrolled to and focused.
  const addRef=useRef(null);
  useEffect(()=>{
    if(focus!=="add"||!addRef.current)return;
    addRef.current.scrollIntoView?.({block:"center"});
    addRef.current.focus({preventScroll:true});
  },[focus]);
  const [name,setName]=useState(group?.name||"");

  const members=group?.memberIds||[];
  const [invites,setInvites]=useState([]);
  const [q,setQ]=useState("");
  const [results,setResults]=useState([]);
  const [searching,setSearching]=useState(false);
  const [searchFailed,setSearchFailed]=useState(false);
  const [busy,setBusy]=useState(false);
  // One tap used to remove somebody from the group with nothing in between;
  // now it is Undo for five seconds before anything is sent (lib/undo.ts).

  const isEmail=v=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((v||"").trim());
  const phone=normalPhone(q);
  const recent=useRecentPeople().filter(u=>!members.includes(u.id));

  // Reach sends no texts. The invite is a link, and their own messages app
  // opens with it written, to send or not (lib/phone-invite.ts).
  const textInvite=async()=>{
    if(busy||!phone)return;
    if(isTempId(groupId)){toast("This group is still saving — try again in a moment");return;}
    setBusy(true);
    try{
      const r=await fetch(`/api/groups/${groupId}/members`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({phone:q.trim()})});
      const d=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error(d.error||"That invite didn't save — try again");
      loadInvites();setQ("");setResults([]);
      window.location.href=smsHref(d.phone,d.text);
    }catch(e){toast(e.message);}
    finally{setBusy(false);}
  };

  const loadInvites=async()=>{
    try{
      const r=await fetch(`/api/groups/${groupId}/invites`);
      if(r.ok){const d=await r.json();setInvites(d.invites||[]);}
      else console.error("[editGroup] invites returned",r.status);
    }catch(e){console.error("[editGroup] invites failed",e);}
  };
  useEffect(()=>{loadInvites();},[groupId]);

  const search=async v=>{
    setQ(v);
    if(!v||v.length<2){setResults([]);return;}
    setSearching(true);
    try{
      const r=await fetch("/api/users/search?q="+encodeURIComponent(v));
      if(!r.ok)throw new Error(`search returned ${r.status}`);
      const d=await r.json();
      setResults((d.users||[]).filter(u=>!members.includes(u.id)));
      setSearchFailed(false);
    }catch(e){
      // An empty list read as "they are not on Reach", so people invited by
      // email somebody who already had an account.
      console.error("[editGroup] user search failed",e);
      setResults([]);setSearchFailed(true);
    }
    finally{setSearching(false);}
  };

  // Membership changes hit the server immediately. They used to be collected
  // in local state and dropped on Save, which only ever sent name and emoji.
  const addMember=async payload=>{
    if(busy)return;
    if(isTempId(groupId)){toast("This group is still saving — try again in a moment");return;}
    setBusy(true);
    try{
      const r=await fetch(`/api/groups/${groupId}/members`,{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify(payload),
      });
      const d=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error(d.error||"Couldn't add them");
      if(d.asked){
        toast("Invited — they join when they say yes");
        loadInvites();
      }else if(d.invited){
        toast(d.emailed?`Invite sent to ${d.email}`:`Invite ready for ${d.email}`);
        if(!d.emailed&&d.acceptUrl){try{await navigator.clipboard?.writeText(d.acceptUrl);toast("Link copied — go on, paste it somewhere");}catch(e){}}
        loadInvites();
      }else{
        toast("They're in 🎉");
        if(refreshGroup)refreshGroup(groupId);
      }
      setQ("");setResults([]);
    }catch(e){toast(e.message);}
    finally{setBusy(false);}
  };

  const removeMember=uid=>{
    if(busy)return;
    if(isTempId(groupId)){toast("This group is still saving — try again in a moment");return;}
    const name=um[uid]?.name||"They";
    const at=members.indexOf(uid);
    undoable(toast,{
      msg:`${name} removed`,
      what:`${name}'s place in the group`,
      apply:()=>updateGroup(groupId,g=>({...g,memberIds:(g.memberIds||[]).filter(id=>id!==uid)})),
      revert:()=>{
        updateGroup(groupId,g=>{
          if((g.memberIds||[]).includes(uid))return g;
          const ids=[...(g.memberIds||[])];ids.splice(Math.max(0,at),0,uid);
          return {...g,memberIds:ids};
        });
        if(refreshGroup)refreshGroup(groupId);
      },
      commit:async key=>{
        await sendOnce(`/api/groups/${groupId}/members`,{method:"DELETE",body:{userId:uid},key});
        if(refreshGroup)refreshGroup(groupId);
      },
    });
  };

  const revokeInvite=async id=>{
    if(isTempId(groupId)){toast("This group is still saving — try again in a moment");return;}
    try{
      const r=await fetch(`/api/groups/${groupId}/invites`,{
        method:"DELETE",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({id}),
      });
      // Said "Invite withdrawn" whatever came back, so a refused withdrawal
      // left a live invite that the person believed was cancelled.
      if(!r.ok){
        const err=await r.json().catch(()=>({}));
        console.error("[invites] withdraw refused",r.status,err);
        toast(err.error||"Couldn't withdraw that invite");
        return;
      }
      toast("Invite pulled back");loadInvites();
    }catch(e){console.error("[invites] withdraw failed",e);toast("Couldn't withdraw that invite — try again, it is still active");}
  };

  const [savingName,setSavingName]=useState(false);
  const save=async()=>{
    if(savingName||!name.trim())return;
    setSavingName(true);
    const renamed={...group,name:name.trim(),emoji:inferGroupEmoji(name)};
    updateGroup(groupId,()=>renamed);
    // updateGroup's sync branch fires and forgets, so "Saved — looking good"
    // appeared whether or not the rename reached the server, sometimes right
    // before the failure did. Wait for the answer before giving one.
    const saved=saveGroupToServer?await saveGroupToServer(renamed):true;
    setSavingName(false);
    if(saved)toast("Saved — looking good");
    onBack();
  };

  // ── Leaving and deleting ───────────────────────────────────────────────
  // Deleting cascades in the database: the group's plans, members and pending
  // invites all go with it, and nothing restores them. That is why it asks the
  // name to be typed rather than showing a single confirm button.
  const [danger,setDanger]=useState(null); // null | "leave" | "delete"
  const [typed,setTyped]=useState("");
  const [working,setWorking]=useState(false);
  const isAdmin=group?.role==="admin";
  const nameMatches=typed.trim().toLowerCase()===(group?.name||"").trim().toLowerCase();
  // Every hook above runs on every render; the guard belongs here, below them.
  if(!group)return <NotLoaded what="This group" onBack={onBack}/>;

  // Undo for five seconds, then sent (ReachApp's leaveGroup, lib/undo.ts).
  const doLeave=()=>{
    if(working)return;
    leaveGroup(groupId);
  };
  const doDelete=async()=>{
    if(working||!nameMatches)return;setWorking(true);
    try{ await deleteGroup(groupId); toast(`${group.name} deleted`); }
    catch(e){ toast(e.message); setWorking(false); }
  };

  return(
    <div className="sc">
      <ScreenHeader onBack={onBack} label="Back" title={members.length<=1?"Edit details":"Edit group"}/>
      <div style={{padding:"0 20px",display:"flex",gap:12,alignItems:"center",marginBottom:18}}>
        <div style={{fontSize:44,minWidth:52,textAlign:"center"}}>{inferGroupEmoji(name)}</div>
        <input aria-label="Group name" maxLength={100} className="inp" value={name} onChange={e=>setName(e.target.value)} placeholder="Group name" style={{flex:1}} {...fieldProps("bad-groupname",!name.trim())}/>
      </div>
      {!name.trim()&&<div style={{padding:"0 20px"}}><FieldNote id="bad-groupname" text="A group needs a name. Type one to save."/></div>}
      <div style={{padding:"0 20px 14px",fontSize:12,color:C.t3,lineHeight:1.5}}>
        The icon follows the name.
      </div>

      <div style={{height:1,background:C.border,margin:"6px 0 14px"}}/>

      <div style={{padding:"0 20px 10px"}}>
        <span className="sl">Add someone</span>
        <input ref={addRef} aria-label="Search people by name or email" className="inp" value={q} onChange={e=>search(e.target.value)}
          placeholder="Name, email or phone number"
          style={{width:"100%",marginTop:8}}/>
        {searching&&<div style={{fontSize:12,color:C.t2,marginTop:8}}>Searching…</div>}
        {!searching&&phone&&(
          <button className="bsm bsm-p" style={{marginTop:10}} disabled={busy} onClick={textInvite}>
            {busy?"One moment…":`Text ${q.trim()} an invite`}
          </button>
        )}
        {!searching&&results.length===0&&isEmail(q)&&(
          <button className="bsm bsm-p" style={{marginTop:10}} disabled={busy}
            onClick={()=>addMember({email:q.trim()})}>
            {busy?"Sending…":`Invite ${q.trim()}`}
          </button>
        )}
        {!searching&&results.length===0&&q.length>=2&&!isEmail(q)&&!phone&&(
          <div style={{fontSize:12,color:searchFailed?C.red:C.t2,marginTop:8,lineHeight:1.5}}>
            {searchFailed
              ? "Couldn't search just now. Check your connection — they may well have an account."
              : "Nobody found. Type their email address or phone number to invite them."}
          </div>
        )}
      </div>

      {!q&&recent.length>0&&(
        <>
          <div style={{padding:"6px 20px 4px"}}><span className="sl">People you've travelled with</span></div>
          {recent.map(u=><PersonRow key={u.id} u={u} action="+ Add" disabled={busy} onPress={()=>addMember({userId:u.id})}/>)}
        </>
      )}

      {results.map(u=>{
        const c=toContact(u);
        return(
          <div key={u.id} className="ri" {...pressable} onClick={()=>addMember({userId:u.id})}>
            <Av u={c} lg/>
            <div className="ri-inf"><div className="ri-t">{c.name}</div><div className="ri-s">{c.handle}</div></div>
            <button className="bsm bsm-p">{u.knows===false?"Invite":"+ Add"}</button>
          </div>
        );
      })}

      <div style={{padding:"14px 20px 10px"}}>
        <span className="sl">{members.length<=1?"Bring someone along":`Members (${members.length})`}</span>
      </div>
      {members.map(uid=>{
        const u=um[uid];if(!u)return null;
        return(
          <div key={uid} className="ri">
            <Av u={u} lg/>
            <div className="ri-inf"><div className="ri-t">{u.name}</div><div className="ri-s">{u.handle}</div></div>
            {uid===me
              ? <span style={{fontSize:11,color:C.t3,fontWeight:600}}>You</span>
              : <button className="bsm bsm-r" disabled={busy} onClick={()=>removeMember(uid)}>Remove</button>}
          </div>
        );
      })}

      {invites.length>0&&(
        <>
          <div style={{padding:"14px 20px 10px"}}>
            <span className="sl">Invited ({invites.length})</span>
          </div>
          {invites.map(inv=>(
            <div key={inv.id} className="ri">
              <div className="av-lg" style={{background:C.s3,color:C.t2,fontSize:18}}>✉️</div>
              <div className="ri-inf">
                <div className="ri-t">{inv.name||inv.email}</div>
                <div className="ri-s">{inv.byText?"Waiting for them to open the link":inv.name?"Waiting for them to say yes":"Waiting for them to sign in"}</div>
              </div>
              <button className="bsm bsm-r" onClick={()=>revokeInvite(inv.id)}>Withdraw</button>
            </div>
          ))}
        </>
      )}

      <div style={{padding:"18px 20px 10px"}}>
        <button className="bp" onClick={save}>Save changes</button>
      </div>

      <div style={{height:1,background:C.border,margin:"10px 20px 16px"}}/>
      <div style={{padding:"0 20px 6px"}}><span className="sl" style={{color:C.red}}>Danger zone</span></div>

      <div style={{margin:"0 20px 30px",background:C.s1,border:`1px solid ${C.border}`,borderRadius:16,overflow:"hidden"}}>
        {/* Leaving */}
        <div style={{padding:16}}>
          <div style={{fontSize:14,fontWeight:600,color:C.t1,marginBottom:3}}>Leave this group</div>
          <div style={{fontSize:12,color:C.t2,lineHeight:1.5,marginBottom:12}}>
            You stop seeing its plans. You get five seconds to undo it, and after that an admin can add you back.
          </div>
          <button className="bs" disabled={working} onClick={doLeave}
            style={{color:C.red,borderColor:C.redDim}}>Leave {group.name}</button>
          {isAdmin&&(
            <div style={{fontSize:11,color:C.t3,marginTop:8,lineHeight:1.5}}>
              You are an admin. If you are the only one, promote someone else first — a group cannot be left without one.
            </div>
          )}
        </div>

        {/* Deleting — admins only, and the server enforces that too. */}
        {isAdmin&&(
          <>
            <div style={{height:1,background:C.border}}/>
            <div style={{padding:16}}>
              <div style={{fontSize:14,fontWeight:600,color:C.t1,marginBottom:3}}>Delete this group</div>
              <div style={{fontSize:12,color:C.t2,lineHeight:1.5,marginBottom:12}}>
                Deletes the group for everyone, along with its {group.plans?.length||0} plan{(group.plans?.length||0)===1?"":"s"}, its members and any pending invites. This cannot be undone.
              </div>
              {danger!=="delete"
                ? <button className="bs" onClick={()=>{setDanger("delete");setTyped("");}}
                    style={{color:C.red,borderColor:C.redDim}}>Delete {group.name}</button>
                : (
                  <>
                    <div style={{fontSize:12,color:C.t2,marginBottom:8}}>
                      Type <strong style={{color:C.t1}}>{group.name}</strong> to confirm.
                    </div>
                    <input aria-label="Type the group name to confirm" className="inp" value={typed} onChange={e=>setTyped(e.target.value)}
                      placeholder={group.name} autoFocus style={{marginBottom:10}}/>
                    <div style={{display:"flex",gap:8}}>
                      <button className="bs" style={{flex:1}} disabled={working} onClick={()=>{setDanger(null);setTyped("");}}>Cancel</button>
                      <button className="bs" style={{flex:1,
                        color:nameMatches?C.onAccent:C.t3,
                        background:nameMatches?C.red:C.s2,
                        borderColor:nameMatches?C.red:C.border,
                        cursor:nameMatches?"pointer":"not-allowed"}}
                        disabled={working||!nameMatches} onClick={doDelete}>
                        {working?"Deleting…":"Delete forever"}
                      </button>
                    </div>
                  </>
                )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ─── CREATE GROUP ─────────────────────────────────────────────────────────────
const DEFAULT_GROUP_EMOJI="🎉";

// ─── What a booking's status is allowed to say ───────────────────────────
// Both checkout screens used to end their status ternary with a reassuring
// default, so every state nobody had thought about — failed, cancelled,
// redirected — rendered as "Booked ✓" in green, or as "We're on it". That is
// the worst sentence in the app to get wrong: it sits on the screen shown
// immediately after a real card has been charged.
//
// One map, read by both screens, so they cannot drift apart again. Only a
// confirmed booking is green, and anything unrecognised says it is not booked
// rather than inventing comfort — an unknown state is not good news.
// What a provider is called on a screen. The column holds our own short name
// for it, which is not what anybody would recognise on a button.
const PROVIDER_NAME={
  ticketmaster:"Ticketmaster",
  viator:"Viator",
  liteapi:"the hotel",
  kiwi:"Kiwi",
  duffel:"the airline",
  resy:"Resy",
  opentable:"OpenTable",
  tock:"Tock",
  concierge:"Reach",
};

// Why the member books the table rather than Reach: their card's dining
// benefits only apply to a reservation made on their own account. Advisory,
// from a fixed list — nobody's card is read to decide this.
const PLATFORM_PERK={
  resy:"American Express cards unlock Resy tables at some restaurants.",
  opentable:"Chase Sapphire cards unlock OpenTable Exclusive Tables at some restaurants.",
};

// How a booking happens, in words. Nothing here is an enum somebody reads:
// `mode` and `provider` are how this codebase talks to itself.
// No "concierge" line: nobody at Reach sorts anything out by hand, and the
// one row that said so was a flight the group paid for that nobody booked.
const BOOKING_MODE={
  native:"We book this for you",
  redirect:"You book it — takes two taps",
};

const BOOKING_STATE={
  confirmed:{label:"Booked ✓",tone:"green"},
  // Not "We're on it". Nobody at Reach is on it: a pending row is a table
  // the trip knows is wanted and that nobody has taken yet, and the person
  // who takes it is the one reading this. Saying we were working on it was a
  // promise with no path behind it in this codebase — and it survived every
  // run of the guard that bans exactly that phrase, because the guard could
  // not see a string with an apostrophe in it.
  pending:{label:"Yours to book",tone:"gold"},
  // Quoted and held, booked when somebody presses Book with the money in.
  // Not "Waiting for the group": solo plans come through this state too, and
  // there is no group to wait for.
  awaiting_approval:{label:"Ready to book",tone:"plain"},
  // Held back on purpose: priced, and left out of this booking and the total.
  quoted:{label:"Held — not booking yet",tone:"plain"},
  redirected:{label:"Finish on their site",tone:"gold"},
  failed:{label:"Couldn't book",tone:"red"},
  cancelled:{label:"Cancelled",tone:"red"},
};
function inferGroupEmoji(n){const s=(n||"").toLowerCase();const rules=[[/birthday|bday/,"🎂"],[/ski|snow|tahoe|aspen/,"🎿"],[/beach|cabo|cancun|island|bahamas|miami|playa|lake/,"🏝️"],[/concert|show|festival|music|tour/,"🎸"],[/dinner|food|restaurant|brunch|taco|pizza|omakase/,"🍕"],[/camp|hike|hiking|trail|mountain|yosemite|zion/,"🏕️"],[/vegas|party|bachelor|bachelorette/,"🎉"],[/golf/,"⛳"],[/wedding/,"💍"],[/road ?trip|drive/,"🚗"],[/europe|paris|tokyo|london|flight|abroad|trip|travel/,"✈️"]];for(const r of rules){if(r[0].test(s))return r[1];}return DEFAULT_GROUP_EMOJI;}
function CreateGroupScreen({onBack,setGroups,toast,um,saveGroupToServer,me,replace}){
  // Solo is a choice made here, before anything else, because everything
  // downstream changes: no inviting, no voting, and recommendations written
  // for one person rather than a committee. It used to be inferred from a
  // group that happened to have one member, which is why a solo trip still
  // got asked to put itself to a vote.
  const [mode,setMode]=useState(null);   // null | "solo" | "group"
  const [step,setStep]=useState(0);
  const [name,setName]=useState("");
  const [members,setMembers]=useState([]);
  const [inviteEmails,setInviteEmails]=useState([]);
  const [searchQuery,setSearchQuery]=useState("");
  const [searchResults,setSearchResults]=useState([]);
  // Distinguishes "nobody by that name" from "the search itself failed".
  const [searchFailed,setSearchFailed]=useState(false);
  const [searching,setSearching]=useState(false);
  const isEmail=v=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((v||"").trim());
  const recentPeople=useRecentPeople();
  const searchUsers=async(q)=>{
    setSearchQuery(q);
    if(!q||q.length<2){setSearchResults([]);return;}
    setSearching(true);
    try{
      const res=await fetch("/api/users/search?q="+encodeURIComponent(q));
      if(!res.ok)throw new Error(`search returned ${res.status}`);
      const d=await res.json();
      setSearchResults(d.users||[]);setSearchFailed(false);
    }catch(e){
      console.error("[createGroup] user search failed",e);
      setSearchResults([]);setSearchFailed(true);
    }
    finally{setSearching(false);}
  };
  const addInviteEmail=()=>{
    const e=searchQuery.trim().toLowerCase();
    if(!isEmail(e))return;
    setInviteEmails(list=>list.includes(e)?list:[...list,e]);
    setSearchQuery("");setSearchResults([]);
  };
  // A double-tap before navigation made two groups. Every create path now
  // refuses re-entry rather than relying on the person tapping once.
  const [creating,setCreating]=useState(false);
  const create=()=>{
    if(creating)return;
    setCreating(true);
    const tempId="g_local_"+Date.now();
    // A solo group is you and nobody else, and carries no pending invites —
    // everything downstream keys off a member count of one.
    const finalMembers=mode==="solo"?(me?[me]:[]):members;
    const finalInvites=mode==="solo"?[]:inviteEmails;
    const finalEmoji=mode==="solo"?"🧍":inferGroupEmoji(name);
    const newGroup={id:tempId,name,emoji:finalEmoji,memberIds:finalMembers,inviteEmails:finalInvites,wallet:0,tags:[],plans:[]};
    setGroups(gs=>[...gs,newGroup]);
    toast(mode==="solo"?`${name} — just you 🧍`:`${name} created!`);
    // Straight into planning rather than back to a list. Creating a group was
    // never the thing somebody came to do: it dropped them on the Groups tab
    // to find what they had just made and press another button. Nine screens
    // stood between opening the app and seeing a single suggestion, and most
    // of them were navigation.
    const goPlan=(id)=>replace&&replace("groupTrip",{groupId:id,askReconnection:mode!=="solo"});
    if(typeof saveGroupToServer==="function"){
      Promise.resolve(saveGroupToServer(newGroup))
        .then(realId=>goPlan(realId||tempId))
        .catch(()=>goPlan(tempId));
    }else{
      goPlan(tempId);
    }
    // The screen normally unmounts on onBack, so this rarely runs — but if it
    // ever does not, a flag that is never cleared leaves the button dead.
    setTimeout(()=>setCreating(false),1500);
  };
  return(
    <div className="sc">
      <div style={{padding:"12px 20px 18px"}}>
        <ScreenHeader onBack={onBack} label="Cancel"/>
        <div className="pt">
          {!mode?"Who's going?":mode==="solo"?"Name your trip":step===0?"Name your group":"Add people"}
        </div>
        {mode&&mode!=="solo"&&(
          <div className="sd" style={{marginTop:14}}>{[0,1].map(i=><div key={i} className={`sd-d ${i<=step?"active":""}`}/>)}</div>
        )}
      </div>

      {!mode&&(
        <div style={{padding:"0 20px"}}>
          <div style={{fontSize:13.5,color:C.t2,marginBottom:18,lineHeight:1.6}}>
            This changes everything after it, so it is worth getting right.
          </div>
          <button onClick={()=>{setMode("solo");setName("");}}
            style={{width:"100%",textAlign:"left",display:"flex",gap:14,alignItems:"flex-start",
              padding:16,borderRadius:16,border:`2px solid ${C.border}`,background:C.s2,
              cursor:"pointer",marginBottom:10}}>
            <span style={{fontSize:28,lineHeight:1}}>🧍</span>
            <span>
              <span style={{display:"block",fontSize:15,fontWeight:600,color:C.t1,marginBottom:3}}>Just me</span>
              <span style={{display:"block",fontSize:12.5,color:C.t2,lineHeight:1.5}}>
                Solo travel. Nobody to invite, nothing to vote on, and every suggestion
                written for one person travelling alone.
              </span>
            </span>
          </button>
          <button onClick={()=>setMode("group")}
            style={{width:"100%",textAlign:"left",display:"flex",gap:14,alignItems:"flex-start",
              padding:16,borderRadius:16,border:`2px solid ${C.border}`,background:C.s2,
              cursor:"pointer"}}>
            <span style={{fontSize:28,lineHeight:1}}>👥</span>
            <span>
              <span style={{display:"block",fontSize:15,fontWeight:600,color:C.t1,marginBottom:3}}>With other people</span>
              <span style={{display:"block",fontSize:12.5,color:C.t2,lineHeight:1.5}}>
                Family, friends, whoever. Everyone gets a say and the costs split themselves.
              </span>
            </span>
          </button>
        </div>
      )}

      {mode==="solo"&&(
        <div style={{padding:"0 20px"}}>
          <div style={{display:"flex",gap:12,alignItems:"center",marginBottom:10}}>
            <div style={{fontSize:44,minWidth:52,textAlign:"center"}}>{inferGroupEmoji(name)}</div>
            <input aria-label="Group name" maxLength={100} className="inp" value={name} onChange={e=>setName(e.target.value)}
              placeholder="e.g., Japan on my own" style={{flex:1}} autoFocus/>
          </div>
          <div style={{fontSize:12,color:C.t3,marginBottom:24,lineHeight:1.55}}>
            Give it a name so you can find it later. We pick the icon from what you type.
          </div>
          <button className="bp" disabled={!name.trim()||creating} onClick={create}>
            {creating?"Setting it up…":"Start planning →"}
          </button>
        </div>
      )}

      {mode==="group"&&step===0&&(
        <div style={{padding:"0 20px"}}>
          <div style={{display:"flex",gap:12,alignItems:"center",marginBottom:10}}>
            {/* The emoji is inferred from the name as you type — one fewer
                decision, and it updates live so it never feels imposed. */}
            <div style={{fontSize:44,minWidth:52,textAlign:"center"}}>{inferGroupEmoji(name)}</div>
            <input aria-label="Group name" maxLength={100} className="inp" value={name} onChange={e=>setName(e.target.value)} placeholder="e.g., Ski Trip Crew" style={{flex:1}} autoFocus/>
          </div>
          <div style={{fontSize:12,color:C.t3,marginBottom:24,lineHeight:1.5}}>
            We pick an icon from the name. Call it a ski trip and you get a ski trip.
          </div>
          <button className="bp" disabled={!name.trim()} onClick={()=>setStep(1)}>Continue →</button>
        </div>
      )}
      {mode==="group"&&step===1&&(
        <div>
          <div style={{padding:"0 20px 12px",fontSize:13,color:C.t2}}>Invite people to {name||"your group"}</div>
          <div style={{padding:"0 20px 12px"}}>
            <input aria-label="Search people by name or email" className="inp" value={searchQuery||""} onChange={e=>searchUsers(e.target.value)} placeholder="Name or email" style={{marginBottom:8}}/>
            {searching&&<div style={{fontSize:12,color:C.t3,padding:"4px 0"}}>Searching...</div>}
            {(searchQuery||"").length>=2&&searchResults.length===0&&!searching&&isEmail(searchQuery)&&(
              <>
                <button className="bsm bsm-p" onClick={addInviteEmail}>Add {searchQuery.trim()}</button>
                <div style={{fontSize:11.5,color:C.t3,padding:"6px 0 0",lineHeight:1.5}}>
                  They get their invitation when you create the group.
                </div>
              </>
            )}
            {(searchQuery||"").length>=2&&searchResults.length===0&&!searching&&!isEmail(searchQuery)&&!normalPhone(searchQuery)&&(
              <div style={{fontSize:12,color:searchFailed?C.red:C.t3,padding:"8px 0",lineHeight:1.5}}>
                {searchFailed
                  ? "Couldn't search just now. Check your connection — they may well have an account."
                  : "Nobody found. Type their full email address to invite them."}
              </div>
            )}
            {(searchQuery||"").length<2&&(
              <div style={{fontSize:12,color:C.t3,padding:"4px 0"}}>Search by name, or type an email address to invite somebody who isn't on Reach yet. To invite by phone, make the group first, then add them from it.</div>
            )}
            {normalPhone(searchQuery)&&(
              <div style={{fontSize:12,color:C.t2,padding:"4px 0",lineHeight:1.5}}>Make the group first, then add them from it — Reach opens your messages with the invite written.</div>
            )}
          </div>
          {!(searchQuery||"")&&recentPeople.length>0&&(
            <div style={{padding:"4px 20px 4px"}}><span className="sl">People you've travelled with</span></div>
          )}
          {[...searchResults,...(!(searchQuery||"")?recentPeople:[])].map(u=>{
            const sel=members.includes(u.id);
            // Search answers carry no address any more, and this row used to
            // print one under every name.
            const initials=(u.name||"?").split(" ").map(w=>w[0]).join("").slice(0,2).toUpperCase();
            return(
              <div key={u.id} className="cb-row" {...pressable} onClick={()=>setMembers(m=>sel?m.filter(id=>id!==u.id):[...m,u.id])}>
                <div className={"cb "+(sel?"ck":"")}>{sel&&<Ic.Check/>}</div>
                <div style={{width:36,height:36,borderRadius:"50%",background:C.accent,display:"flex",alignItems:"center",justifyContent:"center",color:C.onAccent,fontWeight:700,fontSize:14,flexShrink:0,overflow:"hidden"}}>
                  {ownPhoto(u.avatar_url)?<img src={u.avatar_url} style={{width:36,height:36,objectFit:"cover"}} alt=""/>:initials}
                </div>
                <div><div style={{fontSize:14,fontWeight:500,color:C.t1}}>{u.name||"Member"}</div><div style={{fontSize:12,color:C.t2}}>{u.knows===false?"On Reach — they'll be asked to join":"You share a group"}</div></div>
              </div>
            );
          })}
          {inviteEmails.map(e=>(
            <div key={e} className="ri">
              <div className="av-lg" style={{background:C.s3,color:C.t2,fontSize:18}}>✉️</div>
              <div className="ri-inf"><div className="ri-t">{e}</div><div className="ri-s">Will be invited by email</div></div>
              <button className="bsm bsm-r" onClick={()=>setInviteEmails(l=>l.filter(x=>x!==e))}>Remove</button>
            </div>
          ))}
          {(members.length>0||inviteEmails.length>0)&&(
            <div style={{padding:"0 20px 12px"}}>
              <div style={{fontSize:12,color:C.accentText,fontWeight:500,marginBottom:8}}>
                {members.length} member{members.length!==1?"s":""} selected
                {inviteEmails.length>0?` · ${inviteEmails.length} to invite`:""}
              </div>
            </div>
          )}
          <div style={{padding:"18px 20px 30px"}}>
            <button className="bp" disabled={creating} onClick={create}>Create {name||"group"}{members.length>0?" ("+members.length+" member"+(members.length!==1?"s":"")+"":""}{members.length>0?")":""}</button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── CREATE PLAN FLOW ─────────────────────────────────────────────────────────

// ─── YOUR TASTE ───────────────────────────────────────────────────────────
// The preference quiz. Every one of these columns already existed, the API
// already accepted them, trip generation already read them and the group
// screen already reported who had finished — and nothing anywhere in the app
// ever asked. So every group read "0 of N ready" forever, and the button
// offering to remind your crew to complete their quiz sent them to an app
// with nowhere to do it.
//
// It leads with what you are into rather than where you want to fly, because
// Reach is as much a Thursday evening as a fortnight away. "Pottery" and
// "cooking" are the answers that make a recommendation feel like it knows
// you, and no fixed list of six chips can hold what people are into — so
// every question that deserves one takes your own words too.
const TASTE_QUESTIONS=[
  {
    id:"favoriteActivities",icon:"✨",multi:true,
    title:"What are you into?",
    sub:"However you'd finish \"I've always fancied…\". Pick as many as you like.",
    customPlaceholder:"Something else you love? Type it",
    options:[
      {id:"cooking",e:"🍳",l:"Cooking"},
      {id:"pottery",e:"🏺",l:"Pottery & crafts"},
      {id:"livemusic",e:"🎸",l:"Live music"},
      {id:"bars",e:"🍸",l:"Bars & cocktails"},
      {id:"clubs",e:"🪩",l:"Clubs & dancing"},
      {id:"art",e:"🎨",l:"Art & galleries"},
      {id:"outdoors",e:"🥾",l:"Outdoors"},
      {id:"sport",e:"⚽",l:"Sport"},
      {id:"comedy",e:"🎤",l:"Comedy"},
      {id:"film",e:"🎬",l:"Film & theatre"},
      {id:"dancing",e:"💃",l:"Dancing"},
      {id:"wellness",e:"🧘",l:"Wellness"},
      {id:"books",e:"📚",l:"Books & talks"},
      {id:"photography",e:"📷",l:"Photography"},
      {id:"markets",e:"🧺",l:"Markets & food halls"},
      {id:"museums",e:"🏛️",l:"Museums & history"},
      {id:"wine",e:"🍷",l:"Wine tasting"},
      {id:"breweries",e:"🍺",l:"Breweries"},
      {id:"games",e:"🎲",l:"Trivia & board games"},
      {id:"gardens",e:"🌳",l:"Gardens & parks"},
    ],
  },
  {
    id:"cuisines",icon:"🍽️",multi:true,
    title:"What do you like to eat?",
    sub:"We'll aim dinner at this, wherever you are.",
    customPlaceholder:"A cuisine we've missed?",
    options:[
      {id:"italian",e:"🍝",l:"Italian"},
      {id:"japanese",e:"🍣",l:"Japanese"},
      {id:"mexican",e:"🌮",l:"Mexican"},
      {id:"indian",e:"🍛",l:"Indian"},
      {id:"thai",e:"🍜",l:"Thai"},
      {id:"seafood",e:"🦞",l:"Seafood"},
      {id:"steak",e:"🥩",l:"Steak"},
      {id:"vegetarian",e:"🥗",l:"Veggie"},
      {id:"bbq",e:"🔥",l:"Barbecue"},
    ],
  },
  {
    id:"musicGenres",icon:"🎧",multi:true,optional:true,
    title:"What's on when you're getting ready?",
    sub:"Shapes the gigs and the bars we put in front of you.",
    customPlaceholder:"Anything else on heavy rotation?",
    options:[
      {id:"pop",e:"🎤",l:"Pop & R&B"},
      {id:"rock",e:"🎸",l:"Rock & indie"},
      {id:"hiphop",e:"🎧",l:"Hip-hop"},
      {id:"edm",e:"🎛️",l:"Dance"},
      {id:"jazz",e:"🎷",l:"Jazz & soul"},
      {id:"country",e:"🤠",l:"Country"},
      {id:"latin",e:"💃",l:"Latin"},
      {id:"classical",e:"🎻",l:"Classical"},
      {id:"metal",e:"🤘",l:"Metal"},
    ],
  },
  {
    id:"nightlifeStyle",icon:"🌙",
    title:"How does a good night out end?",
    sub:"There's no wrong answer and home by ten is a real one.",
    options:[
      {id:"dinner",e:"🍷",l:"A long dinner"},
      {id:"pub",e:"🍺",l:"A proper pub"},
      {id:"livemusic",e:"🎶",l:"Something live"},
      {id:"dancing",e:"🕺",l:"Dancing"},
      {id:"lowkey",e:"🛋️",l:"Home by ten"},
      {id:"whatever",e:"🎲",l:"Wherever it goes"},
    ],
  },
  {
    id:"diningVibe",icon:"🪑",
    title:"Where would you rather sit?",
    options:[
      {id:"hole",e:"🥟",l:"A tiny place locals queue for"},
      {id:"buzzy",e:"🥂",l:"Somewhere buzzy"},
      {id:"tasting",e:"👨‍🍳",l:"A proper tasting menu"},
      {id:"outside",e:"🌤️",l:"Outside, always"},
      {id:"quiet",e:"🕯️",l:"Quiet enough to talk"},
      {id:"any",e:"🤷",l:"Wherever's good"},
    ],
  },
  {
    id:"drinkStyle",icon:"🥂",
    title:"And to drink?",
    options:[
      {id:"cocktails",e:"🍸",l:"Cocktails"},
      {id:"wine",e:"🍷",l:"Wine"},
      {id:"beer",e:"🍺",l:"Beer"},
      {id:"none",e:"🚫",l:"Not drinking"},
      {id:"coffee",e:"☕",l:"Coffee, honestly"},
      {id:"any",e:"🎲",l:"Whatever's good"},
    ],
  },
  {
    id:"budgetRange",icon:"💷",
    title:"A normal night out costs you about…",
    sub:"Per person, all in. Nothing is held to this — it just stops us suggesting silly things.",
    options:[
      {id:"under50",e:"🪙",l:"Under $50"},
      {id:"50to100",e:"💵",l:"$50 – $100"},
      {id:"100to200",e:"💳",l:"$100 – $200"},
      {id:"200to400",e:"✨",l:"$200 – $400"},
      {id:"over400",e:"💎",l:"$400+"},
      {id:"varies",e:"🎲",l:"Depends entirely"},
    ],
  },
  {
    id:"dietary",icon:"🌱",free:true,optional:true,
    title:"Anything you can't eat?",
    sub:"Allergies, intolerances, what you don't touch. We'll never suggest around it.",
    placeholder:"Coeliac, no shellfish, vegetarian…",
  },
  {
    id:"noWayJose",icon:"🚫",multi:true,optional:true,noWay:true,
    title:"No Way José",
    sub:"Absolute nos. We will never suggest these, however good they look.",
    customPlaceholder:"Anything else that's a hard no?",
    // Weather no-gos are hidden until something can check them (lib/weather-no-go.ts).
    options:offeredNoGos([
      {id:"crowds",e:"👥",l:"Big crowds"},
      {id:"loud",e:"🔊",l:"Loud rooms"},
      {id:"earlyMornings",e:"⏰",l:"Early mornings"},
      {id:"heights",e:"🧗",l:"Heights"},
      {id:"clubs",e:"🪩",l:"Clubs"},
      {id:"spicy",e:"🌶️",l:"Very spicy food"},
      {id:"coldWeather",e:"🥶",l:"Cold weather"},
      {id:"camping",e:"⛺",l:"Camping"},
      {id:"karaoke",e:"🎤",l:"Karaoke"},
    ],o=>o.id),
  },
  {
    // Last, and open. Everything above is a list somebody picks from, which
    // is quick and never says the one thing they actually want. This is where
    // "my sister is turning forty" and "I want to eat hot dogs" go, and both
    // are read: generation hears every member's answer, so the model hears
    // the whole group rather than whoever pressed the button — unnamed for a
    // group, and never said back to the others — and Discover matches the
    // words against what is on.
    id:"tripSummary",icon:"💭",free:true,optional:true,
    title:"What's this trip about?",
    sub:"Anything you're hoping happens. Skip it if nothing comes to mind.",
    placeholder:"Somewhere warm with my sister for her fortieth…",
  },
];

// The API takes snake_case columns; the quiz and /api/me speak camelCase.
const TASTE_COLUMN={
  favoriteActivities:"favorite_activities", cuisines:"cuisines",
  musicGenres:"music_genres", nightlifeStyle:"nightlife_style",
  diningVibe:"dining_vibe", drinkStyle:"drink_style",
  budgetRange:"budget_range", dietary:"dietary_needs", noWayJose:"no_way_jose",
  // Free text, in their own words. Read by trip generation — where every
  // member's goes in, so the model hears the group and not only whoever
  // pressed the button; unnamed for a group, never said back to the others —
  // and by Discover, where "hot dogs" should find National Hot Dog Day.
  tripSummary:"trip_summary",
};

// `required` is the first run: the account has answered nothing and nothing
// the app does works well without answers. There is no way back out of it —
// no header, no exit — because a half-set-up account is the state every empty
// screen and every bad suggestion comes from.
/** Set when the quiz has been worked through, whatever was answered. */
const QUIZ_DONE="reach_quiz_done";

// ─── WHAT I WANT FROM THIS TRIP ──────────────────────────────────────────
// The taste quiz is a standing profile and it is the right input for
// Discover, which answers "what is on near you" and has no trip to be about.
// It is the wrong input for a trip: what somebody wants from a week with
// their family in March is not what they want from a weekend with friends in
// October, and a profile cannot tell the two apart.
//
// So every trip asks its own members. Short on purpose — three questions,
// two of them skippable — because this is asked once per trip per person and
// a long form is one nobody fills in.
// ─── What each member wants from this trip ──────────────────────────────
// The same questions the organiser answered, from the same quiz, in the same
// order (TripQuiz, whose steps come from lib/quiz-steps). This used to be a
// three-box form of its own — what is it about, a must-do, a no — so the
// organiser's answers and everybody else's were about different things, and
// a group trip's options were in practice built from one person's quiz.
//
// The trip's kind and dates are already decided by whoever set it up, so
// those are not asked again. Everything else is, and it starts from what
// this person said last time rather than from blank.
function PlanPreferencesScreen({onBack,planId,groupId,groups,groupsLoading,refreshGroup,toast,replace,userLocation,departure,setPlaceOverride,saveDeparture,user=null}){
  const group=(groups||[]).find(g=>g.id===groupId)
    ||(groups||[]).find(g=>(g.plans||[]).some(p=>p.id===planId))||null;
  const plan=group?(group.plans||[]).find(p=>p.id===planId)||null:null;
  // Arriving from the email link, the trip may not be in what has loaded:
  // the groups may still be on their way, or this group's plans may have been
  // read before the trip was made. This screen used to say "One moment…" for
  // ever in that case. Once the groups are in, it asks the server which group
  // the trip is in and reloads that group; if that does not find it, it says
  // so, with the way back.
  const [lookup,setLookup]=useState("idle"); // idle · looking · missing
  useEffect(()=>{
    if(plan||groupsLoading||lookup!=="idle")return;
    if(!planId||isTempId(planId)){setLookup("missing");return;}
    setLookup("looking");
    (async()=>{
      try{
        const r=await fetch(`/api/plans/${planId}`);
        if(!r.ok)throw new Error(String(r.status));
        const d=await r.json();
        const gid=d.plan?.group_id;
        if(gid&&refreshGroup&&(groups||[]).some(g=>g.id===gid)){
          await refreshGroup(gid);
          // Found or not, the render after the refresh decides; if the plan
          // is still not there, the next pass lands on "missing".
          setLookup("refreshed");
          return;
        }
        setLookup("missing");
      }catch(e){
        console.error("[plan preferences] could not find the trip from the link",e);
        setLookup("missing");
      }
    })();
  },[plan,groupsLoading,planId,lookup]);
  const [initial,setInitial]=useState(null);
  // Kept whole, so an answer the old form collected (a must-do) is not
  // dropped by saving through the quiz, which does not ask it.
  const [previous,setPrevious]=useState({});
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [loadErr,setLoadErr]=useState(false);
  const [saveErr,setSaveErr]=useState(null);

  // Editing what you said starts from what you said.
  useEffect(()=>{
    let alive=true;
    // A trip that has not reached the server yet has a local id, and asking
    // about it is a guaranteed 404. It cannot have answers stored against it
    // either, so there is nothing to load.
    if(!planId||isTempId(planId)){setLoading(false);return()=>{alive=false;};}
    (async()=>{
      try{
        const r=await fetch(`/api/plans/${planId}/preferences`);
        if(!r.ok)throw new Error(String(r.status));
        const d=await r.json();
        if(!alive)return;
        const a=d.answers&&typeof d.answers==="object"?d.answers:{};
        setPrevious(a);
        // The old form's "rather we didn't" was free text: it goes in the
        // box for a typed hard no, so it is still on the screen to keep.
        setInitial({...a,goalBlurb:d.summary||a.goalBlurb||"",
          noWayText:typeof a.noWay==="string"?a.noWay:""});
      }catch(e){
        console.error("[plan preferences] could not load",e);
        if(alive)setLoadErr(true);
      }
      if(alive)setLoading(false);
    })();
    return()=>{alive=false;};
  },[planId]);

  const save=async(dates,budgetNum,prefs,extra={})=>{
    if(saving)return;
    // Saving against a local id would answer 404 and lose what they wrote.
    // Saying so is better than a generic failure they cannot act on.
    if(isTempId(planId)){toast("This trip is still saving — try again in a moment");return;}
    setSaving(true);setSaveErr(null);
    // The same shape the organiser's answers are stored in, so the server
    // reads everybody's the same way.
    const {nights:_n,...said}=prefs||{};
    const answers={...previous,...said,
      budgetPerPerson:parseInt(budgetNum)||null,
      ...(extra.mode==="night"&&extra.nightPrefs?.time?{nightTime:extra.nightPrefs.time,nightTimeOf:extra.nightPrefs.timeOf||"start"}:{})};
    // Typed into the hard-no box now, so not also kept as the old field.
    delete answers.noWay;
    try{
      const r=await fetch(`/api/plans/${planId}/preferences`,{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({summary:(said.goalBlurb||"").trim()||null,answers}),
      });
      if(!r.ok){
        const d=await r.json().catch(()=>({}));
        throw new Error(d.error||"Couldn't save that");
      }
      toast("Thanks — that's you in");
      // What's next for it has changed: Home and the group must not answer from the cached reads.
      forgetNext(planId);
      // A trip still waiting for its destination goes to the wait, where
      // this person can see who else it is waiting on — or, if they were
      // the last, find the trips.
      if(plan&&plan.destStyle==="undecided"&&replace)replace("groupTrip",{groupId:group.id,planId});
      else onBack();
    }catch(e){
      console.error("[plan preferences] save failed",e);
      setSaveErr(e.message);
    }
    setSaving(false);
  };

  if(!plan&&(groupsLoading||lookup==="idle"||lookup==="looking"))return(<div className="sc"><div style={{padding:"60px 20px",textAlign:"center",color:C.t2}}>One moment…</div></div>);
  if(!group||!plan)return(
    <div className="sc">
      <ScreenHeader onBack={onBack} label="Back"/>
      <div style={{padding:"48px 28px",textAlign:"center"}}>
        <div style={{fontSize:40,marginBottom:12}}>🧭</div>
        <div style={{fontSize:16,fontWeight:600,color:C.t1,marginBottom:6}}>We couldn't open this trip</div>
        <div style={{fontSize:13,color:C.t2,lineHeight:1.5,marginBottom:20}}>
          It may have been deleted, or you may not be in the group it belongs to.
          Ask whoever sent the link to check it, or find the trip from home.
        </div>
        <button className="bp" onClick={onBack}>Back to home</button>
      </div>
    </div>
  );
  if(loading)return(<div className="sc"><div style={{padding:"60px 20px",textAlign:"center",color:C.t2}}>One moment…</div></div>);

  const night=plan.type==="restaurant";
  return(
    <div className="sc">
      <ScreenHeader onBack={onBack} label="This trip" title="What do you want from it?"/>
      <div style={{padding:"0 20px 10px",fontSize:13,color:C.t2,lineHeight:1.55}}>
        The same questions everyone going answers{plan.dates?` for ${plan.dates}`:""}. About
        this trip only — your profile stays as it is. Everyone sees that you
        have answered, never what you said.
      </div>
      {loadErr&&(
        <div style={{margin:"0 20px 10px",padding:"11px 13px",background:C.amberDim,
          border:`1px solid ${C.amber}`,borderRadius:14,fontSize:12.5,color:C.t1,lineHeight:1.5}}>
          We could not load anything you had already said. Saving now will replace it.
        </div>
      )}
      <TripQuiz
        group={group}
        userLocation={userLocation}
        departure={departure}
        setPlaceOverride={setPlaceOverride}
        saveDeparture={saveDeparture}
        toast={toast}
        error={saveErr}
        isSolo={false}
        allComplete={true}
        // Nothing from a previous plan: that was somebody else's. What this
        // person said in their own profile quiz is theirs, and is not asked
        // twice. Coming back to change an answer shows every question.
        known={initial?null:knownFromProfile(user?quizFromMe(user):null)}
        fixed={{mode:night?"night":"trip",startDate:plan.startDate||"",endDate:night?(plan.startDate||""):(plan.endDate||"")}}
        initial={initial}
        finishLabel={saving?"Saving…":"That's me in"}
        finishNote="You can skip anything. Having been through it is what the group is waiting for."
        busy={saving}
        onGenerate={save}
      />
    </div>
  );
}

// ─── ONBOARDING QUIZ v3: "What kind of traveller are you?" ────────────────
// REACH-QUIZ-V3-2026-09-24.md. Six taps, about a minute, then a result and
// real places near you. Everything else the old quiz asked is now asked
// later, one question at a time, where it is obviously useful (DripCard), or
// is still there in Profile's full list (TasteQuizScreen, "tasteAll").
//
// This is the onboarding quiz only. The per-trip questions every member of a
// group answers (PlanPreferencesScreen, lib/group-answers) are a separate
// thing and are untouched by it.
//
// The browser scores nothing it keeps. The answers go to /api/me/quiz, which
// runs scoreQuiz itself; the result on screen is the one the server sent back.

/** Instrumentation must never delay or fail anything, so nothing awaits it. */
function trackEvent(name,props,{planId=null,groupId=null}={}){
  void fetch("/api/track",{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({name,props:props||{},...(planId?{planId}:{}),...(groupId?{groupId}:{})})}).catch(()=>{});
}

/** Save quiz answers. The server computes the profile and sends it back. */
async function postQuiz(body){
  try{
    const r=await fetch("/api/me/quiz",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
    const d=await r.json().catch(()=>({}));
    if(!r.ok)return {ok:false,error:d.error||"Couldn't save that — try again"};
    return {ok:true,profile:d.profile||null,stored:d.stored===true};
  }catch(e){
    console.error("[quiz] save failed",e);
    return {ok:false,error:"Couldn't save that — check your connection"};
  }
}

/** The v2 columns as /api/me hands them back, in the shape lib/traveler-profile reads. */
function v2FromUser(user){
  const p=user?.preferences||{};
  return {favorite_activities:p.favoriteActivities||[],no_way_jose:p.noWayJose||[],
    dietary_needs:p.dietary||null,drink_style:p.drinkStyle||null,dining_vibe:p.diningVibe||null,
    trip_summary:p.tripSummary||null};
}

/**
 * A Discover finding as the detail screen wants it. One mapping, used by
 * Discover and by the quiz reveal, so a card opened from either carries the
 * same facts — the url, the date and the venue each went missing once when a
 * second copy of this list forgot them.
 */
function expFromFinding(e){
  return {
    id:"local_"+e.id,
    source:e.source||null,
    // The picture and whose it is travel together, or neither does.
    image:e.image&&e.imageCredit?e.image:null,
    imageCredit:e.image&&e.imageCredit?e.imageCredit:null,
    imageLink:e.imageLink||null,
    imageOf:e.imageOf||null,
    // The finding's own id, which the week builder carries, so a weekly
    // thing on /api/nearby's week can be matched back to its card.
    findingId:e.id,
    title:e.title,
    // The map's tag respelled ("marketplace" → "Market"); everything else as the source wrote it.
    sub:withKindWord(e.meta,e.kind),
    kind:e.kind||null,
    // "19:30", when the listing gave a start time. Nothing is said without one.
    time:e.time||null,
    // The listing's own words for when ("6-9 pm", "Wednesdays, 7:30pm"),
    // from a page we read. Often the only time held: a card that drops it
    // turns a Friday-night thing into a timeless place.
    whenText:e.whenText||null,
    emoji:e.emoji,
    price:e.price||null,
    dist:e.dist,
    category:e.category||"Event",
    url:e.url||null,
    date:e.date||null,
    venue:e.venue||null,
    // The venue row the card is, when it is one: what a table watch cites.
    venueRef:e.venueRef||null,
    tags:[e.category||"Event"],
    because:e.because||null,
    // The forecast's word on it, on a spoiled evening or weekend — with its
    // source. Dropped here, it would be ranked for the weather and never say why.
    weather:e.weather||null,
    provider:e.source||null,
    bg:`linear-gradient(135deg,${C.accentDeep},${C.accent})`,
    isLocal:true,
  };
}

// What this browser remembers about drip questions, for the time before the
// migration when the server cannot keep a dismissal. Read and written in
// try/catch because a private window refuses storage outright.
const DRIP_SESSION="reach_drip_session";
const DRIP_DISMISSED="reach_drip_dismissed";
const DRIP_ANSWERED="reach_drip_answered";
const LOCAL_PROFILE="reach_traveler_profile";
const DISCOVER_VISITS="reach_discover_visits";
// Upcoming or Places, as last chosen: a convenience, so localStorage (wrapped).
const DISCOVER_SEGMENT="reach_discover_segment";
const FROM_SHARE="reach_from_quiz_share";
const readLocal=(key,fallback)=>{try{const v=JSON.parse(localStorage.getItem(key)||"null");return v??fallback;}catch(e){return fallback;}};
const writeLocal=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));}catch(e){}};
// The same, for one account. The result this browser holds before the
// migration and the drips it remembers are somebody's own: on a shared
// laptop the second person to sign in must not open on the first one's
// result, or never be asked what the first one dismissed. No id, nothing.
const readMine=(base,userId,fallback)=>{const k=localKey(base,userId);return k?readLocal(k,fallback):fallback;};
const writeMine=(base,userId,value)=>{const k=localKey(base,userId);if(k)writeLocal(k,value);};

const Q2_EMOJI=Object.fromEntries((TASTE_QUESTIONS[0]?.options||[]).map(o=>[o.l,o.e]));

// QUIZ_SCREENS, and what a tap on them does, are in lib/quiz-screens.ts.

function TravelerQuizScreen({onBack,toast,onSaved,required,user,userLocation,groups,push}){
  const quiz=quizFromMe(user);
  // Start from everything already known: a v2 account's interests and nos,
  // then anything v3 has. Nobody redoes the quiz from blank.
  const known={...answersFromV2(v2FromUser(user)),...quiz.answers};
  const localProfile=readMine(LOCAL_PROFILE,user?.id,null);
  const existing=quiz.profile||(quiz.stored?null:localProfile);
  const [phase,setPhase]=useState(existing&&!required?"reveal":"quiz");
  const [profile,setProfile]=useState(existing);
  const [stored,setStored]=useState(quiz.stored);
  const [step,setStep]=useState(0);
  const [answers,setAnswers]=useState(()=>({
    // A one-pick answer from before blending became a list of one.
    ...Object.fromEntries(["first_move","plan","restaurant","late"].map(f=>[f,
      Array.isArray(known[f])?known[f]:known[f]?[known[f]]:[]])),
    interests:(known.interests||[]).filter(i=>Q2_TILES.includes(i)),
    dietary:known.dietary||[],dislikes:known.dislikes||[],
  }));
  const [noWayText,setNoWayText]=useState("");
  const [skipped,setSkipped]=useState(()=>new Set());
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState(null);
  const started=useRef(Date.now());
  const advanceTimer=useRef(null);
  // The screen on show now, for a timer armed on an earlier one (stepAfter).
  const stepNow=useRef(step);
  stepNow.current=step;
  // A hold starts a blend; taps within the window add to it; then it goes
  // on (lib/quiz-screens.ts). A single tap is the answer and goes on.
  const holdTimer=useRef(null);
  const held=useRef(false);
  const [blending,setBlending]=useState(false);

  // A run of the quiz starts here, and again on "Change my answers": the
  // reveal and the quiz are one screen, so a retake is not a remount, and a
  // completion with no start (and a duration that counts the time spent
  // reading the reveal) is what the pilot's completion rate is built from.
  const startRun=()=>{started.current=Date.now();trackEvent("quiz_started");};
  useEffect(()=>{ if(phase==="quiz")startRun(); },[]);
  useEffect(()=>{
    if(phase==="quiz")trackEvent("quiz_screen_viewed",{screen:QUIZ_SCREENS[step].id});
  },[step,phase]);
  useEffect(()=>()=>{clearTimeout(advanceTimer.current);clearTimeout(holdTimer.current);},[]);

  const s=QUIZ_SCREENS[step];
  const total=QUIZ_SCREENS.length;

  const finish=async(final,skippedNow)=>{
    if(saving)return;
    setSaving(true);setError(null);
    const skippedIds=[...skippedNow];
    const body={};
    for(const scr of QUIZ_SCREENS){
      if(skippedNow.has(scr.id))continue;
      if(scr.id==="no_way"){
        // "I eat everything" is about food. The hard nos on the same screen
        // — heights, clubs, anything typed — are kept as they stand.
        if(final.eat_everything){
          body.eat_everything=true;body.dietary=[];body.dislikes=final.dislikes||[];
          if(noWayText.trim())body.no_way_text=noWayText.trim();
        }
        else{
          body.dietary=final.dietary||[];body.dislikes=final.dislikes||[];
          body.eat_everything=false;
          if(noWayText.trim())body.no_way_text=noWayText.trim();
        }
        continue;
      }
      const v=final[scr.field];
      if(scr.multi)body[scr.field]=v||[];
      else if(scr.blend){ if((v||[]).length)body[scr.field]=v; }
      else if(v)body[scr.field]=v;
    }
    body.skipped=skippedIds;
    const everything=skippedIds.length===total;
    const r=await postQuiz({answers:body,finish:true,skip:everything});
    setSaving(false);
    if(!r.ok){setError(r.error);return;}
    try{ localStorage.setItem(QUIZ_DONE,"1"); }catch(e){}
    // Before the migration the server cannot keep the result. It is still
    // the server's result, so this browser holds it for the reveal.
    if(!r.stored)writeMine(LOCAL_PROFILE,user?.id,r.profile);
    trackEvent("quiz_completed",{duration_ms:Date.now()-started.current,skipped:skippedIds.length});
    setProfile(r.profile);setStored(r.stored);setPhase("reveal");
    if(onSaved)onSaved();
  };

  // `from` is the screen this was armed on. A timer that fires after Skip
  // or Back has moved on goes nowhere (lib/quiz-screens.ts stepAfter).
  const next=(final=answers,skippedNow=skipped,from=step)=>{
    const to=stepAfter(from,stepNow.current,total);
    if(to===null)return;
    setBlending(false);
    if(to==="finish")finish(final,skippedNow);
    else setStep(to);
  };
  const cancelPending=()=>{clearTimeout(advanceTimer.current);clearTimeout(holdTimer.current);setBlending(false);};

  const press=(v,how)=>{
    const r=onOptionPress({picked:answers[s.field]||[],blending},v,how);
    const final={...answers,[s.field]:r.picked};
    setAnswers(final);
    const sk=new Set(skipped);sk.delete(s.id);setSkipped(sk);
    clearTimeout(advanceTimer.current);
    // Pick all that fit; Done moves on (lib/quiz-screens.ts needsDone).
  };
  const pressProps=v=>({onClick:()=>press(v,"tap")});
  const toggle=(field,v)=>setAnswers(a=>{
    const have=a[field]||[];
    return {...a,[field]:have.includes(v)?have.filter(x=>x!==v):[...have,v]};
  });
  const skip=()=>{
    // A blend still running on this screen must not fire after Skip has
    // moved on — it would add a second step (a screen jumped, or a crash).
    cancelPending();
    trackEvent("quiz_screen_skipped",{screen:s.id});
    const sk=new Set(skipped);sk.add(s.id);setSkipped(sk);
    next(answers,sk);
  };
  const eatEverything=()=>{
    const final={...answers,dietary:[],eat_everything:true};
    setAnswers(final);
    const sk=new Set(skipped);sk.delete("no_way");setSkipped(sk);
    finish(final,sk);
  };

  if(phase==="reveal"){
    return <QuizReveal profile={profile} stored={stored} user={user} userLocation={userLocation}
      groups={groups} push={push} toast={toast} required={required}
      onProfile={(p,st)=>{setProfile(p);setStored(st);if(!st)writeMine(LOCAL_PROFILE,user?.id,p);}}
      onRetake={()=>{setStep(0);setSkipped(new Set());setPhase("quiz");startRun();}}
      onDone={onBack}/>;
  }

  // Tiles fit a phone without scrolling: a single column of five short rows,
  // a 3×4 grid of twelve, or five in a row.
  const tile=(selected)=>({
    padding:"10px 10px",borderRadius:14,cursor:"pointer",textAlign:"left",
    border:"2px solid "+(selected?C.accent:C.border),background:selected?C.accentDim:C.s2,
    color:selected?C.accentText:C.t1,transition:"all .15s",fontFamily:"var(--font-body)",
  });

  return(
    <div className="sc" style={{display:"flex",flexDirection:"column",minHeight:"100%"}}>
      <div style={{padding:"12px 16px 6px"}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",fontSize:12.5}}>
          {step>0
            ?<button onClick={()=>{cancelPending();setStep(n=>Math.max(0,n-1));}} aria-label="Previous question"
                style={{background:"none",border:"none",color:C.t2,cursor:"pointer",fontSize:13,padding:"4px 0"}}>← Back</button>
            :required
              ?<span style={{color:C.t2,fontWeight:600}}>About a minute</span>
              :<button onClick={onBack} aria-label="Close the quiz"
                  style={{background:"none",border:"none",color:C.t2,cursor:"pointer",fontSize:13,padding:"4px 0"}}>✕ Close</button>}
          <span style={{color:C.t3}}>{step+1} of {total}</span>
          <button onClick={skip} disabled={saving}
            style={{background:"none",border:"none",color:C.accentText,cursor:"pointer",fontSize:13,fontWeight:600,padding:"4px 0"}}>
            Skip
          </button>
        </div>
        <div style={{display:"flex",gap:5,justifyContent:"center",margin:"10px 0 4px"}}>
          {QUIZ_SCREENS.map((_,i)=>(
            <div key={i} style={{width:i===step?18:7,height:7,borderRadius:4,
              background:i<=step?C.accent:C.s3,transition:"all .25s"}}/>
          ))}
        </div>
        {/* Always said once: in the header's left slot on a required first
            screen, here otherwise — including screen 1 opened from Home or
            Profile, where that slot is ✕ Close. */}
        {(step>0||!required)&&<div style={{textAlign:"center",fontSize:11.5,color:C.t3}}>About a minute</div>}
      </div>

      <div style={{padding:"6px 16px 10px",textAlign:"center"}}>
        <div style={{fontFamily:"var(--font-display)",fontSize:25,color:C.t1,lineHeight:1.2}}>{s.title}</div>
        {s.sub&&<div style={{fontSize:13,color:C.t2,lineHeight:1.5,marginTop:4}}>{s.sub}</div>}
      </div>

      <div style={{flex:1,padding:"0 16px 8px"}}>
        {s.options&&!s.scale&&(
          <div style={{display:"flex",flexDirection:"column",gap:8}}>
            {s.options.map(o=>{
              const selected=(answers[s.field]||[]).includes(o.v);
              return(
                <button key={o.v} {...pressProps(o.v)} disabled={saving} aria-pressed={selected}
                  style={{...tile(selected),display:"flex",alignItems:"center",gap:12,padding:"12px 14px"}}>
                  <span style={{fontSize:24}}>{o.e}</span>
                  <span style={{fontSize:14,fontWeight:600,lineHeight:1.3}}>{o.l}</span>
                </button>
              );
            })}
          </div>
        )}
        {s.scale&&(
          <div style={{display:"grid",gridTemplateColumns:"repeat(5,1fr)",gap:6}}>
            {s.options.map(o=>{
              const selected=(answers[s.field]||[]).includes(o.v);
              return(
                <button key={o.v} {...pressProps(o.v)} disabled={saving} aria-pressed={selected}
                  style={{...tile(selected),textAlign:"center",padding:"12px 4px"}}>
                  <div style={{fontSize:22,marginBottom:6}}>{o.e}</div>
                  <div style={{fontSize:11,fontWeight:600,lineHeight:1.2}}>{o.l}</div>
                </button>
              );
            })}
          </div>
        )}
        {s.id==="interests"&&(
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:7}}>
            {Q2_TILES.map(label=>{
              const selected=(answers.interests||[]).includes(label);
              return(
                <button key={label} onClick={()=>toggle("interests",label)}
                  style={{...tile(selected),textAlign:"center",padding:"7px 4px"}}>
                  {/* Fifteen tiles since nightlife joined (2026-11-08): a little
                      tighter, so Done still shows on an iPhone 14 without a scroll. */}
                  <div style={{fontSize:19,marginBottom:2}}>{Q2_EMOJI[label]||"✨"}</div>
                  <div style={{fontSize:11,fontWeight:600,lineHeight:1.2}}>{label}</div>
                </button>
              );
            })}
          </div>
        )}
        {s.id==="no_way"&&(()=>{
          // Anything they said before that is not one of these chips is still
          // shown, so it can be kept or taken off rather than silently dropped.
          const dietChips=[...DIETARY,...(answers.dietary||[]).filter(d=>!DIETARY.includes(d))];
          // Weather no-gos are hidden until something can check them; a saved
          // one is kept, just not shown (lib/weather-no-go.ts).
          const noChips=[...offeredNoGos(DISLIKES,d=>d),...(answers.dislikes||[]).filter(d=>!DISLIKES.includes(d))];
          const chip=(field,v)=>{
            const on=(answers[field]||[]).includes(v);
            return(
              <button key={field+v} onClick={()=>setAnswers(a=>{
                  const have=a[field]||[];
                  return {...a,eat_everything:false,[field]:have.includes(v)?have.filter(x=>x!==v):[...have,v]};
                })}
                style={{padding:"7px 11px",borderRadius:20,fontSize:12,fontWeight:600,cursor:"pointer",
                  border:"1.5px solid "+(on?C.red:C.border),background:on?C.redDim:C.s2,color:on?C.red:C.t1,
                  fontFamily:"var(--font-body)"}}>
                {v}
              </button>
            );
          };
          return(
            <div>
              <button onClick={eatEverything} disabled={saving} className="bp" style={{marginBottom:12}}>
                {saving?"Saving…":"Nothing — I eat everything"}
              </button>
              <div style={{fontSize:11.5,color:C.t3,margin:"2px 0 6px"}}>Can't or won't eat</div>
              <div style={{display:"flex",flexWrap:"wrap",gap:6,marginBottom:10}}>{dietChips.map(v=>chip("dietary",v))}</div>
              <div style={{fontSize:11.5,color:C.t3,margin:"2px 0 6px"}}>Hard nos</div>
              <div style={{display:"flex",flexWrap:"wrap",gap:6,marginBottom:10}}>{noChips.map(v=>chip("dislikes",v))}</div>
              <input aria-label="Anything else that's a hard no" className="inp" style={{fontSize:13}}
                value={noWayText} onChange={e=>setNoWayText(e.target.value)} maxLength={120}
                placeholder="Anything else that's a hard no?"/>
            </div>
          );
        })()}
        {error&&(
          <div style={{marginTop:12,padding:"10px 12px",background:C.redDim,border:`1px solid ${C.red}`,
            borderRadius:12,fontSize:12.5,color:C.t1}}>{error}</div>
        )}
      </div>

      {/* Every screen that takes more than one answer ends with Done
          (lib/quiz-screens.ts needsDone). A pick-all screen with nothing
          picked is answered by Skip, not by an empty Done. */}
      {needsDone(s)&&(
        <div style={{padding:"8px 16px 28px"}}>
          <button className={s.id==="no_way"?"bs":"bp"} disabled={saving||(s.blend&&!(answers[s.field]||[]).length)} onClick={()=>{
              const sk=new Set(skipped);sk.delete(s.id);setSkipped(sk);next(answers,sk);
            }}>
            {saving?"Saving…":"Done"}
          </button>
        </div>
      )}
    </div>
  );
}

// ─── The reveal ──────────────────────────────────────────────────────────
function QuizReveal({profile,stored,user,userLocation,groups,push,toast,required,onProfile,onRetake,onDone}){
  const [p,setP]=useState(profile);
  useEffect(()=>{setP(profile);},[profile]);
  const [cards,setCards]=useState(null);       // null = still looking
  const [cardsReason,setCardsReason]=useState(null);
  const [placeName,setPlaceName]=useState(null);
  const nudgeTimer=useRef(null);

  useEffect(()=>{ trackEvent("quiz_result_viewed",{primary:p?.primary||"none"}); },[]);

  // Three real places near them, from the venues we hold — the same ones
  // the itinerary generator may name. Never a listing we cannot vouch for,
  // and never an invented place when the city is empty.
  useEffect(()=>{
    let alive=true;
    (async()=>{
      const lat=userLocation?.lat,lng=userLocation?.lng;
      const city=userLocation?.city||userLocation?.formatted||"";
      if(lat==null||lng==null){ if(alive){setCards([]);setCardsReason("no_location");} return; }
      try{
        const r=await fetch(`/api/nearby?lat=${lat}&lng=${lng}&city=${encodeURIComponent(city)}`);
        if(!r.ok)throw new Error(String(r.status));
        const d=await r.json();
        if(!alive)return;
        setPlaceName(d.city||city||null);
        setCards(d.events||[]);
        setCardsReason(d.reason||null);
      }catch(e){
        console.error("[quiz] could not load places near you",e);
        if(alive){setCards([]);setCardsReason("provider_error");}
      }
    })();
    return()=>{alive=false;};
  },[userLocation?.lat,userLocation?.lng]);

  const near=cards?revealCards(cards,p,3):[];
  const copy=p?.primary?RESULT_COPY[p.primary]:null;
  const shownDials=DIALS.filter(d=>d!=="crowd"||!(p?.unanswered||[]).includes("crowd"));

  const nudge=(dial,e)=>{
    const rect=e.currentTarget.getBoundingClientRect();
    applyDial(dial,Math.round(((e.clientX-rect.left)/rect.width)*20)*5);
  };
  // The same, from a keyboard: arrows move a bar five points.
  const nudgeKey=(dial,e)=>{
    const step=e.key==="ArrowRight"||e.key==="ArrowUp"?5:e.key==="ArrowLeft"||e.key==="ArrowDown"?-5:0;
    if(!step)return;
    e.preventDefault();
    applyDial(dial,(p?.dials?.[dial]??50)+step);
  };
  const applyDial=(dial,raw)=>{
    if(!p)return;
    const v=Math.max(0,Math.min(100,raw));
    const next=applyDialOverride(p,dial,v);
    setP(next);
    trackEvent("quiz_dial_adjusted",{dial});
    clearTimeout(nudgeTimer.current);
    // Before the migration the server keeps no answers, so its rescore of a
    // nudge would be built from the v2 columns alone and throw away the
    // result on screen. The nudge is applied to that result instead — the
    // same step scoreQuiz takes — and held by this browser, like the result.
    if(!stored){ if(onProfile)onProfile(next,false); return; }
    nudgeTimer.current=setTimeout(async()=>{
      const r=await postQuiz({answers:{dial_overrides:{[dial]:v}}});
      if(!r.ok){toast(r.error);return;}
      // The server's answer replaces the preview: it is the one that counts.
      setP(r.profile);
      if(onProfile)onProfile(r.profile,r.stored);
    },600);
  };
  useEffect(()=>()=>clearTimeout(nudgeTimer.current),[]);

  const crew=(groups||[]).find(g=>!isSoloGroup(g));
  // Offered only when there is a mix to see. The card needs two members who
  // have finished, and before the migration there are no mixes at all — a
  // button to a Members tab with nothing on it points at something that is
  // not there.
  const crewMix=useGroupMix(stored?crew?.id:null);

  const share=async()=>{
    const pub=publicProfile(p);
    if(!pub)return;
    const url=`${window.location.origin}/quiz/${shareCode(pub)}`;
    const text=`${headline(p)}. What kind of traveller are you?`;
    trackEvent("quiz_shared",{primary:p?.primary||"none"});
    try{
      if(navigator.share){await navigator.share({title:"What kind of traveller are you?",text,url});return;}
      await navigator.clipboard.writeText(`${text} ${url}`);
      toast("Link copied — send it to your crew");
    }catch(e){
      // Closing the share sheet is not an error worth a toast.
      if(e?.name!=="AbortError")console.error("[quiz] share failed",e);
    }
  };

  return(
    <div className="sc" style={{padding:"18px 16px 36px"}}>
      <div style={{textAlign:"center",padding:"8px 4px 16px"}}>
        <div style={{fontSize:54,marginBottom:6}}>{copy?copy.emoji:EVERYTHING_COPY.emoji}</div>
        <div style={{fontFamily:"var(--font-display)",fontSize:28,color:C.accentText,lineHeight:1.15}}>
          {headline(p)}{p?.primary?".":""}
        </div>
        <div style={{fontSize:14,color:C.t1,marginTop:8,lineHeight:1.5}}>{copy?copy.line:EVERYTHING_COPY.line}</div>
      </div>

      <div style={{background:C.s1,border:`1px solid ${C.border}`,borderRadius:18,padding:"14px 14px 6px",marginBottom:6}}>
        {shownDials.map(d=>{
          const unanswered=(p?.unanswered||[]).includes(d);
          const v=p?.dials?.[d]??50;
          return(
            <div key={d} style={{marginBottom:12}}>
              <div style={{display:"flex",justifyContent:"space-between",fontSize:12.5,marginBottom:5}}>
                <span style={{color:C.t2}}>{DIAL_COPY[d].label}</span>
                <span style={{color:unanswered?C.t3:C.t1,fontWeight:600}}>{unanswered?"Not asked yet":dialLabel(d,v)}</span>
              </div>
              <div role="slider" aria-label={`${DIAL_COPY[d].label}: tap to adjust`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={v}
                tabIndex={0} onClick={e=>nudge(d,e)} onKeyDown={e=>nudgeKey(d,e)}
                style={{height:12,background:C.s3,borderRadius:6,overflow:"hidden",cursor:"pointer"}}>
                <div style={{width:`${v}%`,height:"100%",background:unanswered?C.border:C.accent,borderRadius:6,transition:"width .2s"}}/>
              </div>
            </div>
          );
        })}
      </div>
      <div style={{fontSize:12,color:C.t3,textAlign:"center",marginBottom:18}}>Not quite you? Tap a bar to adjust.</div>

      <div className="sl" style={{marginBottom:8}}>Here's what that means near you</div>
      {cards===null&&(
        <div style={{padding:"14px 0",fontSize:13,color:C.t3}}>Looking near you…</div>
      )}
      {cards!==null&&near.length>0&&near.map(e=>(
        <div key={e.id} {...pressable} onClick={()=>push&&push("expDetail",{exp:expFromFinding(e)})}
          style={{display:"flex",gap:12,alignItems:"center",background:C.s2,border:`1px solid ${C.border}`,
            borderRadius:14,padding:"11px 12px",marginBottom:8,cursor:"pointer"}}>
          <span style={{fontSize:24}}>{e.emoji||"📍"}</span>
          <div style={{flex:1,minWidth:0}}>
            <div style={{fontSize:14,fontWeight:600,color:C.t1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{e.title}</div>
            <div style={{fontSize:12,color:C.t2}}>{[e.category,e.dist].filter(Boolean).join(" · ")}</div>
          </div>
          <span style={{color:C.accentText}}>→</span>
        </div>
      ))}
      {cards!==null&&near.length===0&&(
        <div style={{background:C.s1,border:`1px solid ${C.border}`,borderRadius:14,padding:"12px 14px",fontSize:13,color:C.t2,lineHeight:1.55,marginBottom:8}}>
          {cardsReason==="no_location"
            ?"Tell Discover where you are and it will show places near you that fit."
            :cardsReason==="provider_error"
              ?"Couldn't look near you just now. Discover will try again."
              :`We're still mapping ${placeName||"your area"} — nothing we've checked ourselves is near you yet. Discover shows everything else that's listed.`}
        </div>
      )}

      <div style={{height:14}}/>
      <button className="bp" style={{marginBottom:10}} onClick={share}>Invite your crew to find out theirs</button>
      {crew&&crewMix&&(
        <button className="bs" style={{marginBottom:10}}
          onClick={()=>push&&push("groupDetail",{groupId:crew.id,initialTab:"members"})}>
          See {crew.name}'s mix →
        </button>
      )}
      <button className="bs" style={{marginBottom:10}} onClick={onDone}>
        {required?"Show me what's near me →":"Done"}
      </button>
      <button onClick={onRetake}
        style={{width:"100%",background:"none",border:"none",color:C.t2,fontSize:13,cursor:"pointer",padding:"8px 0"}}>
        Change my answers
      </button>
    </div>
  );
}

// ─── The group mix card ──────────────────────────────────────────────────
// Who in the group chases what, and one sentence about how they fit. The
// route returns results and dials only; restrictions, hard nos and anything
// typed never reach it (see /api/groups/[id]/mix and its fixture test).
/** A group's mix, or null while loading, when there is none yet, or with no id. */
function useGroupMix(groupId){
  const [mix,setMix]=useState(null);
  useEffect(()=>{
    setMix(null);
    if(!groupId)return;
    let alive=true;
    (async()=>{
      try{
        const r=await fetch(`/api/groups/${groupId}/mix`);
        if(!r.ok){console.error("[group mix] could not load",r.status);return;}
        const d=await r.json();
        if(alive)setMix(d.mix||null);
      }catch(e){console.error("[group mix] could not load",e);}
    })();
    return()=>{alive=false;};
  },[groupId]);
  return mix;
}

function GroupMixCard({groupId}){
  const mix=useGroupMix(groupId);
  if(!mix)return null;
  return(
    <div style={{margin:"0 20px 14px",background:C.accentDim,border:`1px solid ${C.accentBorder}`,borderRadius:18,padding:"14px 14px 12px"}}>
      <div className="sl" style={{marginBottom:10}}>Your group's mix</div>
      <div style={{display:"flex",gap:10,overflowX:"auto",scrollbarWidth:"none",paddingBottom:4}}>
        {mix.members.map(m=>{
          const c=m.profile.primary?RESULT_COPY[m.profile.primary]:null;
          return(
            <div key={m.id} style={{minWidth:64,textAlign:"center",flexShrink:0}}>
              <div style={{width:44,height:44,borderRadius:22,margin:"0 auto 4px",background:C.s2,
                border:`1px solid ${C.border}`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:22}}>
                {c?c.emoji:EVERYTHING_COPY.emoji}
              </div>
              <div style={{fontSize:11.5,color:C.t1,fontWeight:600}}>{m.name}</div>
              <div style={{fontSize:10.5,color:C.t2}}>{c?c.short:"A bit of everything"}</div>
            </div>
          );
        })}
      </div>
      {mix.sentence&&<div style={{fontSize:13,color:C.t1,lineHeight:1.5,marginTop:8}}>{mix.sentence}</div>}
    </div>
  );
}

// ─── Drip questions ──────────────────────────────────────────────────────
// One card, one tap, on the screen where it plainly matters. The rules for
// when one may appear are in lib/drip.ts. A question whose answer the
// database cannot yet keep (before the migration) is not asked at all:
// asking something we will forget is worse than not asking.
const CAMERA_ROLL=[
  {v:"taster",e:"🍝",l:"Plates of food"},
  {v:"storyteller",e:"🏛️",l:"Old buildings and art"},
  {v:"thrill",e:"🏔️",l:"Mountains and water"},
  {v:"recharger",e:"🌅",l:"Sunsets and pools"},
  {v:"spark",e:"🎉",l:"Friends, at night"},
  {v:"scout",e:"🔎",l:"Places nobody tags"},
];
const DRIP_EMOJI={"Cocktails":"🍸","Wine":"🍷","Beer":"🍺","Coffee, honestly":"☕","Not drinking":"🚫"};
const DRIPS={
  drinks:{title:"What's in your glass?",multi:true,options:DRINKS.map(l=>({v:l,e:DRIP_EMOJI[l]||"🥂",l})),
    toAnswers:v=>({drinks:v}),
    // Discover reads the drink column straight away, so the reload is the payoff.
    // "Not drinking" is kept to what /api/nearby does with it: bars, pubs,
    // breweries and clubs are left out of Discover, from every source.
    confirm:v=>v.includes(NOT_DRINKING)?"Got it — Discover leaves bars out now.":"Got it — Discover has that now."},
  seating:{title:"Where would you rather sit?",multi:true,options:SEATING.map(l=>({v:l,e:"🪑",l})),
    toAnswers:v=>({seating:v}),
    // Read by trip planning, not by this card, so it says that and no more.
    confirm:()=>"Saved — trip plans read it from here on."},
  night_out:{title:"Best night out is…",needsStore:true,options:[
      {v:"six",e:"🍽️",l:"Six friends"},{v:"buzzy",e:"🥂",l:"A buzzy room"},
      {v:"live",e:"🎸",l:"A live show"},{v:"stadium",e:"🏟️",l:"A packed stadium"}],
    toAnswers:v=>({night_out:v[0]}),confirm:()=>"Saved — Discover weighs it from here on."},
  camera_roll:{title:"Your camera roll is mostly…",needsStore:true,options:CAMERA_ROLL,
    toAnswers:v=>({camera_roll:v[0]}),confirm:()=>"Saved — it settles the close calls in your result."},
  // Q3 and Q5 on their own, for a v2 account (and anyone who has not
  // answered them). Kept only in quiz_answers, so not asked before the
  // migration. Pace is read by trip planning; late nights by Discover too.
  plan:{title:"How much plan do you like?",needsStore:true,options:QUIZ_SCREENS[2].options,
    toAnswers:v=>({plan:v[0]}),confirm:()=>"Saved — trip plans read it from here on."},
  late:{title:"It's 11pm on the trip. You're…",needsStore:true,options:QUIZ_SCREENS[4].options,
    toAnswers:v=>({late:v[0]}),confirm:()=>"Saved — Discover and trip plans weigh it from here on."},
};

/** Which drip question, if any, this screen may show. Decided once. */
function useDripChoice(candidates,screen,user,ready=true){
  const [id,setId]=useState(null);
  const key=candidates.join(",");
  const quiz=user?quizFromMe(user):null;
  const uid=user?.id||null;
  useEffect(()=>{
    if(id||!ready||!quiz||!uid||!candidates.length)return;
    const sessionKey=localKey(DRIP_SESSION,uid);
    let shown=null;
    try{shown=sessionStorage.getItem(sessionKey);}catch(e){}
    const pickable=candidates.filter(c=>c==="upgrade"||!DRIPS[c]?.needsStore||quiz.stored);
    // The v2 columns count as answers: a v2 account told us its drink and
    // where it likes to sit long before quiz_answers existed.
    const chosen=pickDrip(pickable,{answers:quiz.answers,v2:v2FromUser(user),local:readMine(DRIP_DISMISSED,uid,{}),
      answeredLocally:readMine(DRIP_ANSWERED,uid,[]),shownThisSession:shown,screen});
    if(chosen){
      setId(chosen);
      try{sessionStorage.setItem(sessionKey,chosen);}catch(e){}
      trackEvent("drip_shown",{question:chosen});
    }
  },[ready,!!quiz,uid,key]);
  return id;
}

function DripCard({id,userId,onChange,onAnswered,toast}){
  const q=DRIPS[id];
  const [sel,setSel]=useState([]);
  const [done,setDone]=useState(null);
  const [gone,setGone]=useState(false);
  const [busy,setBusy]=useState(false);
  if(!q||gone)return null;

  const answer=async(values)=>{
    if(busy||!values.length)return;
    setBusy(true);
    const r=await postQuiz({answers:q.toAnswers(values)});
    setBusy(false);
    if(!r.ok){toast(r.error);return;}
    writeMine(DRIP_ANSWERED,userId,[...new Set([...readMine(DRIP_ANSWERED,userId,[]),id])]);
    trackEvent("drip_answered",{question:id});
    setDone(q.confirm(values));
    if(onChange)onChange();
    if(onAnswered)onAnswered();
  };
  const dismiss=async()=>{
    setGone(true);
    writeMine(DRIP_DISMISSED,userId,{...readMine(DRIP_DISMISSED,userId,{}),[id]:new Date().toISOString()});
    trackEvent("drip_dismissed",{question:id});
    const r=await postQuiz({answers:{},dismiss:id});
    if(!r.ok)console.error("[drip] dismissal not kept by the server; this browser remembers it",r.error);
  };

  return(
    <div style={{margin:"0 20px 14px",background:C.s1,border:`1px solid ${C.accentBorder}`,borderRadius:16,padding:"12px 14px"}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:8}}>
        <div style={{fontSize:14,fontWeight:600,color:C.t1}}>{done||q.title}</div>
        {!done&&<button onClick={dismiss} aria-label="Not now"
          style={{background:"none",border:"none",color:C.t2,cursor:"pointer",fontSize:15,padding:0,
            width:44,height:44,margin:"-12px -12px -12px 0",flexShrink:0,display:"flex",alignItems:"center",justifyContent:"center"}}><span aria-hidden="true">✕</span></button>}
      </div>
      {!done&&(
        <>
          <div style={{display:"flex",flexWrap:"wrap",gap:6,marginTop:10}}>
            {q.options.map(o=>{
              const on=sel.includes(o.v);
              return(
                <button key={o.v} disabled={busy}
                  onClick={()=>{
                    if(!q.multi){answer([o.v]);return;}
                    // Not drinking is its own answer, never one of several.
                    setSel(cur=>o.v===NOT_DRINKING?(on?[]:[o.v])
                      :on?cur.filter(x=>x!==o.v):[...cur.filter(x=>x!==NOT_DRINKING),o.v]);
                  }}
                  style={{padding:"7px 11px",borderRadius:20,fontSize:12,fontWeight:600,cursor:"pointer",
                    border:"1.5px solid "+(on?C.accent:C.border),background:on?C.accentDim:C.s2,
                    color:on?C.accentText:C.t1,fontFamily:"var(--font-body)"}}>
                  {/* The picture is decoration: VoiceOver read "cocktail glass Cocktails". */}
                  <span aria-hidden="true">{o.e}</span> {o.l}
                </button>
              );
            })}
          </div>
          {q.multi&&sel.length>0&&(
            <button className="bsm bsm-p" style={{marginTop:10}} disabled={busy} onClick={()=>answer(sel)}>
              {busy?"Saving…":"Done"}
            </button>
          )}
        </>
      )}
    </div>
  );
}

// ─── For a v2 account: two taps, not a new quiz ──────────────────────────
// Section 7: nobody redoes the quiz. A v2 account already told us what it is
// into and what it will not do; this asks only the two things v2 never did
// that Discover ranks by — the first move and the restaurant.
function UpgradeCard({userId,onChange,onAnswered,toast}){
  const [stage,setStage]=useState(0);
  const [first,setFirst]=useState(null);
  const [gone,setGone]=useState(false);
  const [busy,setBusy]=useState(false);
  const [done,setDone]=useState(false);
  if(gone)return null;
  const screens=[QUIZ_SCREENS[0],QUIZ_SCREENS[3]];
  const s=screens[stage];
  const choose=async(v)=>{
    if(busy)return;
    if(stage===0){setFirst(v);setStage(1);return;}
    setBusy(true);
    const r=await postQuiz({answers:{first_move:first,restaurant:v},finish:true});
    setBusy(false);
    if(!r.ok){toast(r.error);return;}
    trackEvent("drip_answered",{question:"upgrade"});
    setDone(true);
    if(onChange)onChange();
    if(onAnswered)onAnswered();
  };
  const dismiss=async()=>{
    setGone(true);
    trackEvent("drip_dismissed",{question:"upgrade"});
    writeMine(DRIP_DISMISSED,userId,{...readMine(DRIP_DISMISSED,userId,{}),upgrade:new Date().toISOString()});
    const r=await postQuiz({answers:{},dismiss:"upgrade",skip:true});
    if(!r.ok)console.error("[upgrade] dismissal not kept by the server; this browser remembers it",r.error);
  };
  return(
    <div style={{margin:"0 20px 14px",background:C.accentDim,border:`1px solid ${C.accentBorder}`,borderRadius:16,padding:"12px 14px"}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:8}}>
        <div>
          <div style={{fontSize:14,fontWeight:600,color:C.t1}}>{done?"Sharper now.":"2 quick taps to sharpen your picks"}</div>
          {!done&&<div style={{fontSize:12.5,color:C.t2,marginTop:2}}>{stage+1} of 2 · {s.title}</div>}
        </div>
        {!done&&<button onClick={dismiss} aria-label="Not now"
          style={{background:"none",border:"none",color:C.t2,cursor:"pointer",fontSize:15,padding:0,
            width:44,height:44,margin:"-12px -12px -12px 0",flexShrink:0,display:"flex",alignItems:"center",justifyContent:"center"}}><span aria-hidden="true">✕</span></button>}
      </div>
      {!done&&(
        <div style={{display:"flex",flexDirection:"column",gap:6,marginTop:10}}>
          {s.options.map(o=>(
            <button key={o.v} disabled={busy} onClick={()=>choose(o.v)}
              style={{display:"flex",gap:10,alignItems:"center",padding:"9px 11px",borderRadius:12,cursor:"pointer",
                border:`1px solid ${C.border}`,background:C.s2,color:C.t1,fontSize:13,fontWeight:600,
                textAlign:"left",fontFamily:"var(--font-body)"}}>
              <span aria-hidden="true" style={{fontSize:18}}>{o.e}</span>{o.l}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Everything else you've told us ──────────────────────────────────────
// The v2 quiz, kept whole as Profile's full list: cuisines, music, budget,
// how a night ends, and the interests that do not fit on the v3 screen. The
// onboarding quiz is TravelerQuizScreen above; this is where the rest lives.
function TasteQuizScreen({onBack,toast,onSaved,required}){
  const [step,setStep]=useState(0);
  const [answers,setAnswers]=useState({
    favoriteActivities:[],cuisines:[],musicGenres:[],noWayJose:[],
    nightlifeStyle:null,diningVibe:null,drinkStyle:null,budgetRange:null,dietary:"",
    tripSummary:"",
  });
  const [custom,setCustom]=useState({});
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [done,setDone]=useState(false);

  // Editing your answers has to start from your answers. Anything already
  // stored is loaded, so this is a thing you revise rather than redo.
  useEffect(()=>{
    let alive=true;
    (async()=>{
      try{
        const r=await fetch("/api/me");
        if(r.ok){
          const me=await r.json();
          const p=me.preferences||{};
          if(alive)setAnswers(a=>({
            ...a,
            favoriteActivities:p.favoriteActivities||[],
            cuisines:p.cuisines||[],
            musicGenres:p.musicGenres||[],
            noWayJose:p.noWayJose||[],
            nightlifeStyle:p.nightlifeStyle||null,
            diningVibe:p.diningVibe||null,
            drinkStyle:p.drinkStyle||null,
            budgetRange:p.budgetRange||null,
            dietary:p.dietary||"",
            tripSummary:p.tripSummary||"",
          }));
        }else console.error("[taste] could not load your answers",r.status);
      }catch(e){console.error("[taste] could not load your answers",e);}
      if(alive)setLoading(false);
    })();
    return()=>{alive=false;};
  },[]);

  const q=TASTE_QUESTIONS[step];
  const total=TASTE_QUESTIONS.length;
  const isLast=step===total-1;
  // Answers are stored as the words on the chip, not its id. "earlyMornings"
  // and "livemusic" are matched against listing text and read by a model,
  // and neither understands them; "Early mornings" and "Live music" are what
  // a person would write and what everything downstream can actually use.
  const tog=(k,v)=>setAnswers(a=>({...a,[k]:(a[k]||[]).includes(v)?a[k].filter(x=>x!==v):[...(a[k]||[]),v]}));
  const sel=(k,v)=>setAnswers(a=>({...a,[k]:a[k]===v?null:v}));
  const canNext=q.optional||q.free
    ?true
    :(q.multi?(answers[q.id]||[]).length>0:!!answers[q.id]);

  const save=async()=>{
    if(saving)return;
    setSaving(true);
    // Typed answers are real answers. A list of six chips cannot hold
    // "sourdough" or "sea swimming", and dropping what somebody typed is
    // dropping the part that makes a recommendation feel like theirs.
    const merged={...answers};
    for(const [k,v] of Object.entries(custom)){
      const t=(v||"").trim();
      if(t&&Array.isArray(merged[k]))merged[k]=[...merged[k],t];
    }
    const payload={};
    for(const [k,column] of Object.entries(TASTE_COLUMN)){
      const value=merged[k];
      if(Array.isArray(value))payload[column]=value;
      else if(value)payload[column]=value;
    }
    // Everything we just learned about what somebody wants to do also
    // describes the kind of activity they want on a trip, and trip
    // generation reads that column rather than this one.
    payload.activity_vibe=merged.favoriteActivities||[];
    try{
      const r=await fetch("/api/user/data",{
        method:"PATCH",headers:{"Content-Type":"application/json"},
        body:JSON.stringify(payload),
      });
      if(!r.ok){
        const err=await r.json().catch(()=>({}));
        console.error("[taste] save rejected",r.status,err);
        toast(err.error||"Couldn't save that — try again");
        setSaving(false);
        return;
      }
      setSaving(false);
      setDone(true);
      // quizComplete on the server is derived from budget or cuisines, and
      // most of these questions can be skipped — so somebody who answered
      // only the optional ones would be sent back here for ever. Having been
      // through it counts, whatever they chose to say.
      try{ localStorage.setItem(QUIZ_DONE,"1"); }catch(e){}
      // No quiz_completed here. This is Profile's full list now, and the
      // event means the six-tap onboarding quiz was finished (with its
      // duration) — counting edits here too would put every revisit in the
      // completion rate the pilot target is measured against.
      if(onSaved)onSaved();
    }catch(e){
      console.error("[taste] save failed",e);
      toast("Couldn't save that — check your connection");
      setSaving(false);
    }
  };

  if(loading)return(
    <div className="sc"><div style={{padding:"60px 20px",textAlign:"center",color:C.t2,fontSize:14}}>
      Getting your answers…
    </div></div>
  );

  if(done){
    const picked=(answers.favoriteActivities||[]).length+((custom.favoriteActivities||"").trim()?1:0);
    return(
      <div className="sc"><div style={{padding:"60px 24px",textAlign:"center"}}>
        <div style={{fontSize:48,marginBottom:14}}>🎉</div>
        <div style={{fontFamily:"var(--font-display)",fontSize:28,color:C.t1,marginBottom:10}}>
          Now we know you
        </div>
        <div style={{fontSize:14,color:C.t2,lineHeight:1.7,marginBottom:26}}>
          {picked>0
            ?`${plural(picked,"thing")} you're into, plus how you eat, drink and spend an evening. Every suggestion from here reads all of it.`
            :"Every suggestion from here reads your answers — yours and everyone you're planning with."}
        </div>
        <button className="bp" style={{width:"100%",marginBottom:10}} onClick={onBack}>
          Show me something to do →
        </button>
        <button className="bs" style={{width:"100%"}} onClick={()=>{setDone(false);setStep(0);}}>
          Change an answer
        </button>
      </div></div>
    );
  }

  return(
    <div className="sc" style={{display:"flex",flexDirection:"column",height:"100%"}}>
      <div style={{padding:"12px 20px 10px"}}>
        {required
          ?(<div style={{fontSize:12.5,color:C.t2,fontWeight:600,letterSpacing:".02em"}}>
              Setting up your account
            </div>)
          :<ScreenHeader onBack={onBack} label="Back"/>}
        <div style={{display:"flex",gap:3,margin:"12px 0 8px"}}>
          {TASTE_QUESTIONS.map((_,i)=>(
            <div key={i} style={{flex:1,height:3,borderRadius:2,
              background:i<=step?C.accent:C.s3,transition:"background .3s"}}/>
          ))}
        </div>
        <div style={{fontSize:11,color:C.t3}}>
          {step+1} of {total}{q.optional?" · skip if you like":""}
        </div>
      </div>

      <div style={{padding:"8px 20px 14px",textAlign:"center"}}>
        <div style={{fontSize:40,marginBottom:8}}>{q.icon}</div>
        <div style={{fontFamily:"var(--font-display)",fontSize:26,
          color:q.noWay?C.red:C.t1,lineHeight:1.2,marginBottom:4}}>{q.title}</div>
        {q.sub&&<div style={{fontSize:13,color:C.t2,lineHeight:1.5}}>{q.sub}</div>}
      </div>

      <div style={{flex:1,overflowY:"auto",scrollbarWidth:"none",padding:"0 20px 8px"}}>
        {q.free?(
          <input aria-label="Your answer" className="inp" value={answers[q.id]||""}
            onChange={e=>setAnswers(a=>({...a,[q.id]:e.target.value}))}
            placeholder={q.placeholder}/>
        ):(
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8,marginBottom:12}}>
            {q.options.map(opt=>{
              const value=opt.l;
              const selected=q.multi?(answers[q.id]||[]).includes(value):answers[q.id]===value;
              const isVeto=q.noWay&&selected;
              return(
                <button key={opt.id}
                  onClick={()=>q.multi?tog(q.id,value):sel(q.id,value)}
                  style={{padding:"14px 8px",borderRadius:14,
                    border:"2px solid "+(isVeto?"rgba(239,68,68,.6)":selected?C.accent:C.border),
                    background:isVeto?"rgba(239,68,68,.1)":selected?C.accentDim:C.s2,
                    cursor:"pointer",textAlign:"center",transition:"all .15s"}}>
                  <div style={{fontSize:24,marginBottom:4}}>{opt.e}</div>
                  <div style={{fontSize:11,fontWeight:600,lineHeight:1.2,
                    color:isVeto?C.red:selected?C.accentText:C.t1}}>{opt.l}</div>
                </button>
              );
            })}
          </div>
        )}

        {q.customPlaceholder&&(
          <div style={{marginBottom:8}}>
            <div style={{position:"relative"}}>
              <span style={{position:"absolute",left:14,top:"50%",transform:"translateY(-50%)",fontSize:18}}>✏️</span>
              <input className="inp" style={{paddingLeft:44,fontSize:13}}
                value={custom[q.id]||""}
                onChange={e=>setCustom(c=>({...c,[q.id]:e.target.value}))}
                placeholder={q.customPlaceholder}/>
            </div>
            {custom[q.id]&&(
              <div style={{fontSize:12,color:C.accentText,marginTop:4,paddingLeft:4}}>
                ✓ Added: {custom[q.id]}
              </div>
            )}
          </div>
        )}

        {q.multi&&(answers[q.id]||[]).length>0&&(
          <div style={{textAlign:"center",fontSize:12,color:C.accentText,fontWeight:500,padding:"4px 0"}}>
            {(answers[q.id]||[]).length} selected
          </div>
        )}
      </div>

      <div style={{padding:"12px 20px 44px",display:"flex",gap:10}}>
        {step>0&&<button className="bs" style={{flex:1}} onClick={()=>setStep(s=>s-1)}>← Back</button>}
        {isLast?(
          <button className="bp" style={{flex:2}} disabled={saving} onClick={save}>
            {saving?"Saving…":"Save my answers"}
          </button>
        ):(
          <button className="bp" style={{flex:2}} disabled={!canNext} onClick={()=>setStep(s=>s+1)}>
            {canNext?"Continue →":"Pick at least one"}
          </button>
        )}
      </div>
    </div>
  );
}

// ─── What the plan already told us ────────────────────────────────────────
// Creating a plan asks for dates, a vibe, a destination style, where you are
// sleeping, your hard nos and a budget. The quiz then asked for the same six
// things in different words. Being asked to repeat yourself reads as the app
// not listening, and it is the longest stretch of the flow with nothing to
// show for it — so the quiz now starts from these and only asks what is left.
//
// The two screens use different vocabularies for the same answers, so the
// translation lives here rather than in either of them.
const DEST_TO_TRIP_TYPE={city:"city",beach:"beach",mountains:"nature",nature:"nature"};
const VIBE_TO_PACE={chill:"relaxed",active:"packed",culture:"balanced",mix:"balanced"};
const STAY_TO_STAY={hotel:"hotel",rental:"airbnb",luxury:"resort",boutique:"boutique",hostel:"hostel"};
const DEALBREAKER_TO_NOWAY={
  // "extreme heat" was mapped to coldWeather, which planned somebody avoiding
  // heat away from the cold. It is its own typed answer now.
  "cold weather":"coldWeather","crowds":"crowded",
  "long flights":"longFlights","hiking":"hiking","early starts":"earlyMornings",
  "camping":"camping",
};

function knownFromPlan(plan){
  // Only a trip's own answers carry into a trip quiz. A dinner booked last
  // week has a budget and a date too, and seeding those here would quietly
  // plan a fortnight in Lisbon against a $150 restaurant budget.
  if(!plan||(plan.type&&plan.type!=="trip"&&plan.type!=="weekend"))return null;
  const known={};
  const type=DEST_TO_TRIP_TYPE[plan.destStyle];
  if(type)known.tripType=[type];
  const stay=STAY_TO_STAY[plan.accommodation];
  if(stay)known.accommodation=[stay];
  const pace=VIBE_TO_PACE[plan.vibe];
  if(pace)known.pace=pace;
  // Anything we cannot map is still a real answer — it goes through as free
  // text rather than being quietly dropped, because "no camping" matters
  // whether or not it happens to be one of our six chips.
  const nos=(plan.dealbreakers||[]).map(d=>
    DEALBREAKER_TO_NOWAY[String(d).toLowerCase().trim()]||("custom:"+d))
    // Not carried while the option is hidden: a tick nobody can see is a
    // tick nobody can take off.
    .filter(n=>CLIMATE_CHECKS_ENABLED||!isWeatherNoGo(n));
  if(nos.length)known.noWayJose=nos;
  // Never its dates or its budget. The quiz is for a NEW trip: a group's
  // Puerto Vallarta dates (Nov 2-9) and its $2,268 — which was our estimate
  // for the option they picked, not an answer anybody gave — were pre-filled
  // into the next trip and the budget question skipped. What somebody likes
  // carries; when and how much is asked again.
  return Object.keys(known).length?known:null;
}

// Plain-English recap of what carried over, for the card that shows it.
const KNOWN_LABELS={
  tripType:"the kind of trip",accommodation:"where you're sleeping",
  pace:"the pace",noWayJose:"your hard nos",budget:"your budget",
};

// ─── TRIP PLANNING QUIZ ───────────────────────────────────────────────────────
// Completely separate from the onboarding quiz.
// This fuels the AI trip generator with trip-specific preferences.
// ─── Where you are flying from, changed where you noticed it was wrong ──
// The departure city and airport lived only in Profile, and the trip quiz is
// exactly where somebody sees that it is wrong: they are reading "Departing
// from Pittsburgh (RDU)" while planning a trip. Sending them to Profile to
// fix it threw away every answer they had given, so in practice it stayed
// wrong — this one had said Pittsburgh with a Raleigh airport for months.
//
// The airport follows the city when it is left empty, and overrides it when
// it is not, because living in one place and flying from another is ordinary.
function DepartureLine({departure,saveDeparture}){
  const [editing,setEditing]=useState(false);
  const [city,setCity]=useState("");
  const [air,setAir]=useState("");
  const [busy,setBusy]=useState(false);

  const open=()=>{
    setCity(departure?.city||"");
    setAir(departure?.derived?"":(departure?.airport||""));
    setEditing(true);
  };

  const airValid=!air.trim()||/^[A-Za-z]{3}$/.test(air.trim());
  const willUse=air.trim()?air.trim().toUpperCase():airportForCity(city);

  return editing?(
    <div style={{marginTop:10,padding:"12px 14px",background:C.s2,
      border:`1px solid ${C.border}`,borderRadius:14,textAlign:"left"}}>
      <div style={{fontSize:12.5,color:C.t2,marginBottom:8,lineHeight:1.5}}>
        Where do you fly from? Every flight price on this trip starts here.
      </div>
      <input className="inp" autoFocus value={city} placeholder="Raleigh, North Carolina"
        onChange={e=>setCity(e.target.value)}/>
      <div style={{display:"flex",gap:8,marginTop:8,alignItems:"center"}}>
        <input aria-label="Departure airport" className="inp" value={air} placeholder={airportForCity(city)||"RDU"}
          maxLength={3} style={{width:96,textTransform:"uppercase",fontWeight:600,letterSpacing:".08em"}}
          onChange={e=>setAir(e.target.value)}/>
        <div style={{fontSize:11.5,color:C.t3,lineHeight:1.4,flex:1}}>
          {air.trim()
            ?"Using the airport you typed."
            :airportForCity(city)
              ?`Leave empty and we'll use ${airportForCity(city)}.`
              :"We don't know an airport for that city — type one."}
        </div>
      </div>
      {!airValid&&(
        <div style={{fontSize:12,color:C.red,marginTop:8}}>
          An airport code is three letters, like SFO or JFK.
        </div>
      )}
      <div style={{display:"flex",gap:8,marginTop:10}}>
        <button className="bp" style={{flex:1}} disabled={busy||!airValid||!willUse}
          onClick={async()=>{
            setBusy(true);
            const ok=await saveDeparture?.({city,airport:air});
            setBusy(false);
            if(ok)setEditing(false);
          }}>
          {busy?"Saving…":"Save"}
        </button>
        <button className="bs" style={{flex:1}} onClick={()=>setEditing(false)}>Cancel</button>
      </div>
    </div>
  ):(
    <div {...pressable} onClick={saveDeparture?open:undefined}
      style={{fontSize:14,color:C.t2,cursor:saveDeparture?"pointer":"default"}}>
      {`Departing from ${departure?.city||"your location"}${departure?.airport?" ("+departure.airport+")":""}`}
      {saveDeparture?<span style={{color:C.accentText,marginLeft:6,fontWeight:600,whiteSpace:"nowrap"}}>{" · change ▾"}</span>:null}
    </div>
  );
}

// `fixed` is a group trip somebody else has already set up: the kind of plan
// and the dates are decided, so the date step is not asked, and this person
// answers exactly the questions the organiser answered — the same list, in
// the same order — so everybody's answers are about the same thing.
// `initial` is what this person already said for this trip, to edit rather
// than redo. `finishLabel` replaces the generate button's words.
function TripQuiz({group,userLocation,departure,setPlaceOverride,saveDeparture,toast,error,onGenerate,allComplete,completedCount,totalCount,isSolo,known:knownNow,fixed,initial,finishLabel,finishNote,busy,goalNote,taken=null,onOpenTaken,takenNote}){
  // Fixed on mount, with the answers it fills in: a profile that loads late
  // must not hide a question whose answer was never put in.
  const [known]=useState(knownNow);
  const [qStep,setQStep]=useState(0);
  const [startDate,setStartDate]=useState(fixed?.startDate||known?.startDate||"");
  const [endDate,setEndDate]=useState(fixed?.endDate||known?.endDate||"");
  // Reach plans experiences, not only travel. A night out is its own thing:
  // one date, one evening, and almost nothing to answer — food, music and
  // drinks are already in the taste quiz.
  const [mode,setMode]=useState(fixed?.mode||(known?.startDate&&known?.endDate?"trip":null));
  const [nightTime,setNightTime]=useState(initial?.nightTime||"");
  const isNight=mode==="night";
  const [answers,setAnswers]=useState({
    goalBlurb:initial?.goalBlurb||known?.goalBlurb||"",
    tripType:initial?.tripType||known?.tripType||[],accommodation:initial?.accommodation||known?.accommodation||[],
    budget:initial?.budget||null,pace:initial?.pace||known?.pace||null,noWayJose:initial?.noWayJose||known?.noWayJose||[],
    // A night has its own mood. What you fancy this Friday is not your
    // standing taste profile, so these are asked fresh every time and never
    // carried over from a previous plan.
    nightKind:initial?.nightKind||[],nightFood:initial?.nightFood||[],
    nightEnergy:initial?.nightEnergy||null,nightWhere:initial?.nightWhere||null,
  });
  // Default to trusting what was already said. Anyone who wants the full set
  // of questions back gets one tap to have them — the recap card offers it.
  const [reask,setReask]=useState(false);
  const [customInputs,setCustomInputs]=useState({
    tripType:"",accommodation:"",noWayJose:initial?.noWayText||"",
  });
  // An exact figure beats a bucket: it is the number the model plans against,
  // and the tiers are computed from it.
  const [budgetCustom,setBudgetCustom]=useState(initial?.budgetPerPerson?String(initial.budgetPerPerson):(known?.budget||""));
  const tog=(k,v)=>setAnswers(a=>({...a,[k]:a[k].includes(v)?a[k].filter(x=>x!==v):[...a[k],v]}));
  const sel=(k,v)=>setAnswers(a=>({...a,[k]:v}));
  const setCustom=(k,v)=>setCustomInputs(c=>({...c,[k]:v}));

  const nights=startDate&&endDate
    ?Math.round((new Date(endDate)-new Date(startDate))/86400000):0;
  const datesWrong=mode==="night"?nightProblem(startDate):dateRangeProblem(startDate,endDate,{today:today()});

  const questions=[
    {
      // First, and open. Every question after it is a list to pick from, and
      // a list cannot say "my sister is turning forty and has never seen
      // snow". Asked before the lists so it can answer some of them: a goal
      // that plainly names the kind of trip means we stop asking what kind.
      id:"goalBlurb",icon:"💭",free:true,optional:true,
      title:"What's this trip about?",
      sub:"The most useful thing you can tell us. Say who it's for, what you want to do and where, if you know — \"ski trip with the boys in Aspen to celebrate Kyle's promotion\". Everything after this is a list; this is the bit that isn't.",
      placeholder:"Ski trip with the boys in Aspen to celebrate Kyle…",
    },
    {
      id:"tripType",icon:"🌍",
      title:"What sort of trip are we doing?",
      sub:"Pick as many as you like — nobody has to choose just one.",
      multi:true,
      customPlaceholder:"Something else? Describe it…",
      options:[
        {id:"beach",e:"🏖️",l:"Beach & sun"},
        {id:"city",e:"🏙️",l:"City break"},
        {id:"nature",e:"🌿",l:"Nature & outdoors"},
        {id:"party",e:"🎉",l:"Party & nightlife"},
        {id:"wellness",e:"🧘",l:"Wellness & spa"},
        {id:"adventure",e:"🧗",l:"Adventure"},
      ]
    },
    {
      id:"accommodation",icon:"🏨",
      title:"Where are you sleeping?",
      sub:"Anything that works. We will not book you into a hostel if you say no.",
      multi:true,
      customPlaceholder:"Something specific in mind?",
      options:[
        {id:"hotel",e:"🏨",l:"Hotel"},
        {id:"resort",e:"🌴",l:"All-inclusive"},
        {id:"airbnb",e:"🏡",l:"Vacation rental"},
        {id:"villa",e:"🏰",l:"Private villa"},
        {id:"boutique",e:"✨",l:"Boutique hotel"},
        {id:"hostel",e:"🛏️",l:"Social hostel"},
      ]
    },
    {
      id:"budget",icon:"💰",
      title:isNight?"What's the night costing each of you?":"What is this costing each of you?",
      sub:isNight
        ?"Dinner, drinks, tickets — what one person spends on the night."
        :"Everything in — flights, beds, dinners, the lot. One honest number.",
      isbudget:true,
      // Exact amounts, not ranges: the label now says what actually gets sent.
      // "No limit" is gone — it was not a number, so it parsed to nothing.
      // A night out is not a fortnight. Asking somebody whether their Tuesday
      // dinner costs $8,000 is how the whole evening comes back absurd.
      options:isNight?[
        {id:"50",e:"🍺",l:"$50"},
        {id:"80",e:"🍝",l:"$80"},
        {id:"120",e:"🍷",l:"$120"},
        {id:"180",e:"✨",l:"$180"},
        {id:"250",e:"🎟️",l:"$250"},
        {id:"400",e:"👑",l:"$400"},
      ]:[
        {id:"1000",e:"💵",l:"$1,000"},
        {id:"2000",e:"💳",l:"$2,000"},
        {id:"3500",e:"✨",l:"$3,500"},
        {id:"5000",e:"💎",l:"$5,000"},
        {id:"8000",e:"🚀",l:"$8,000"},
        {id:"15000",e:"👑",l:"$15,000"},
      ]
    },
    {
      id:"pace",icon:"⏱️",
      title:"What kind of days are these?",
      options:[
        {id:"relaxed",e:"😌",l:"Relaxed"},
        {id:"balanced",e:"⚖️",l:"Balanced"},
        {id:"packed",e:"🔥",l:"See everything"},
        {id:"spontaneous",e:"🎲",l:"Spontaneous"},
        {id:"romantic",e:"💕",l:"Romantic"},
        {id:"wild",e:"🤪",l:"Go wild"},
      ]
    },
    {
      id:"noWayJose",icon:"🚫",
      title:"No Way José",
      sub:"Absolute nos. We will never suggest these, however good they look.",
      noWay:true,
      multi:true,
      optional:true,
      customPlaceholder:"Anything else that's a hard no?",
      // Weather no-gos are hidden until something can check them (lib/weather-no-go.ts).
      options:offeredNoGos([
        {id:"camping",e:"⛺",l:"Camping"},
        {id:"longFlights",e:"✈️",l:"10+ hr flights"},
        {id:"coldWeather",e:"🥶",l:"Cold weather"},
        {id:"crowded",e:"👥",l:"Touristy traps"},
        {id:"earlyMornings",e:"⏰",l:"Early mornings"},
        {id:"hiking",e:"🥾",l:"Hiking"},
      ],o=>o.id)
    },
  ];

  // A question you have already answered is not asked again. The answer is
  // still in `answers`, so the model receives exactly what it would have.
  const isCarried=(q)=>{
    if(reask)return false;
    // Worked through in the profile quiz with nothing picked: that is an answer.
    if(q.id==="noWayJose"&&known?.noWayAnswered)return true;
    const v=known?known[q.id]:null;
    return Array.isArray(v)?v.length>0:!!v;
  };
  // A night out needs different answers from a fortnight away, and it needs
  // them every time: who is coming and what everyone fancies changes from one
  // Friday to the next. Nothing here is carried over from a previous plan.
  const nightQuestions=[
    {
      // The same open question the trip flow opens with, and for the same
      // reason: everything after it is a list, and a list cannot say "Tim's
      // fortieth, he hates clubs, somewhere we can actually talk".
      //
      // It is here as much for the step arithmetic as for the answer. The
      // date step sits straight after the blurb, so a question set without
      // one puts the dates at index 0 instead of index 1 — and choosing "A
      // night out" while standing on the date step then moved that step out
      // from under the person and dropped them on the next question, past
      // the date fields they had not filled in yet. Both sets open the same
      // way, so switching between them changes nothing underfoot.
      id:"goalBlurb",icon:"💭",free:true,optional:true,
      title:"What's this night about?",
      sub:"The most useful thing you can tell us. Who it's for and what you're after — \"Tim's 40th, he hates clubs, somewhere we can actually talk\". Everything after this is a list; this is the bit that isn't.",
      placeholder:"Tim's 40th, somewhere we can actually hear each other…",
    },
    // "Where should it be?" used to sit here — by the water, in the city,
    // local and low-key. It is gone, because it was asking somebody to
    // describe a place we already know: they are standing in it, or they
    // named it in the first sentence, and what sort of room they want is
    // what the energy and kind questions are for. Four options that mostly
    // meant "you pick" is a tap that buys nothing.
    //
    // Still read from the blurb when somebody volunteers it — "drinks by the
    // water" is a real preference — just never asked for.
    {
      id:"nightKind",icon:"🌃",
      title:"What kind of night?",
      sub:"Pick as many as you like — we'll build the evening around them.",
      multi:true,
      customPlaceholder:"Something else? Type it",
      options:[
        {id:"dinner",e:"🍽️",l:"Dinner"},
        {id:"drinks",e:"🍸",l:"Drinks"},
        {id:"livemusic",e:"🎸",l:"Live music"},
        {id:"game",e:"🏟️",l:"A game"},
        {id:"show",e:"🎭",l:"A show"},
        {id:"new",e:"✨",l:"Something new"},
      ],
    },
    {
      id:"nightFood",icon:"🍜",
      title:"Hungry for anything in particular?",
      sub:"Tonight's craving, not your usual. Skip it and we'll use your taste answers.",
      multi:true,optional:true,
      customPlaceholder:"Something else you fancy?",
      options:[
        {id:"italian",e:"🍝",l:"Italian"},
        {id:"japanese",e:"🍣",l:"Japanese"},
        {id:"mexican",e:"🌮",l:"Mexican"},
        {id:"steak",e:"🥩",l:"Steak"},
        {id:"seafood",e:"🦞",l:"Seafood"},
        {id:"smallplates",e:"🫒",l:"Small plates"},
      ],
    },
    {
      id:"nightEnergy",icon:"🔋",
      title:"How big is this night?",
      sub:"There is no wrong answer and home by ten is a real one.",
      options:[
        {id:"chilled",e:"🛋️",l:"Chilled"},
        {id:"lively",e:"🥂",l:"Lively"},
        {id:"big",e:"🔥",l:"A big one"},
        {id:"seewhere",e:"🎲",l:"See where it goes"},
      ],
    },
    questions.find(q=>q.id==="budget"),
    {
      // The trip version of this asks about ten-hour flights, cold weather and
      // early mornings, none of which decide where anybody eats on a Friday.
      // The ids are the words themselves, because they are read by a model
      // rather than looked up in a table.
      id:"noWayJose",icon:"🚫",
      title:"No Way José",
      sub:"Absolute nos for tonight. We will never suggest these.",
      noWay:true,multi:true,optional:true,
      customPlaceholder:"Anything else that's a hard no tonight?",
      options:[
        {id:"big crowds",e:"👥",l:"Big crowds"},
        {id:"loud rooms",e:"🔊",l:"Loud rooms"},
        {id:"clubs",e:"🪩",l:"Clubs"},
        {id:"long queues",e:"🚶",l:"Long queues"},
        {id:"standing all night",e:"🧍",l:"Standing all night"},
        {id:"dressing up",e:"👔",l:"Dressing up"},
      ],
    },
  ].filter(Boolean);

  const carried=isNight?[]:questions.filter(isCarried);
  // Somebody who has just written "a week skiing in Aspen" should not be
  // asked next what sort of trip they want. They said. Only an unmistakable
  // word counts — a question skipped wrongly is an answer nobody gave, which
  // is worse than one extra tap.
  // Everything the opening answer already settles. Somebody who wrote "no
  // clubs, dinner and live music downtown" has answered three of the lists
  // that follow, and being asked them again reads as not having listened.
  //
  // Questions that take one answer are named so only the first clear match
  // is taken for those: offering somebody two paces would be answering a
  // question nobody asked.
  const fromGoal=answersFromGoal(answers.goalBlurb,["pace","nightWhere","nightEnergy"]);
  const settledByGoal=new Set(Object.keys(fromGoal.answers));

  // Which quiz this is, when they have already said. "night out with my
  // buddy who loves thai food" is somebody telling us it is one evening, and
  // they were still asked to choose between a night out and a trip on the
  // very next screen.
  //
  // Set once, and only while nothing has been picked — tapping the other one
  // afterwards must win, because a person correcting us is right.
  const goalMode=modeFromGoal(answers.goalBlurb);
  useEffect(()=>{
    if(goalMode&&mode===null)setMode(goalMode);
  },[goalMode,mode]);
  // Both sets are filtered the same way, so the two have the same shape and
  // the date step lands at the same index in either. Filtering one and not
  // the other is how choosing "A night out" moved the date step out from
  // under somebody mid-flow.
  // Both sets are filtered the same way, so the two have the same shape and
  // the date step lands at the same index in either. Filtering one and not
  // the other is how choosing "A night out" moved the date step out from
  // under somebody mid-flow.
  //
  // The absolute nos are never skipped, only pre-filled. "No clubs" is one
  // hard no and somebody usually has others, so that list is still offered
  // with what they already said ticked.
  const skip=(q)=>isCarried(q)||(settledByGoal.has(q.id)&&q.id!=="noWayJose");

  /** What an option is called, for saying back what we read. */
  const labelOf=(qid,oid)=>{
    // `custom:thai` is how the quiz stores something somebody typed rather
    // than ticked. It is a storage shape, not a word, and it appeared on
    // screen as "custom:thai" the first time a cuisine outside the six was
    // recognised. Only the part after the colon is the answer.
    const id=String(oid).startsWith("custom:")?String(oid).slice(7):String(oid);
    for(const q of [...questions,...nightQuestions]){
      const o=q.options?.find(x=>x.id===id);
      if(o)return (o.l||id).toLowerCase();
    }
    return id;
  };
  // Said out loud rather than assumed. Skipping a question quietly is how
  // somebody ends up with a plan built on something they never said, and the
  // answer to that is not to skip less but to show what was read.
  const readBack=summarise(fromGoal,labelOf);
  // The mode is named too. It is the one thing we act on before they reach a
  // screen that shows it, so saying it is the difference between the quiz
  // having listened and the quiz having guessed.
  // Not when the kind is fixed: a member answering for somebody else's trip
  // did not decide what it is, and "From what you said: a night out" on a
  // plan that is a trip reads their own sentence back wrong.
  const goalLine=[!fixed&&goalMode?(goalMode==="night"?"a night out":"a trip"):null,readBack]
    .filter(Boolean).join(" · ")||null;

  // A hard no they wrote is ticked on the list rather than only applied
  // behind the scenes, so the screen and the plan agree about what was heard.
  useEffect(()=>{
    if(!fromGoal.noWay.length)return;
    setAnswers(a=>{
      const have=Array.isArray(a.noWayJose)?a.noWayJose:[];
      const add=fromGoal.noWay.filter(n=>!have.includes(n));
      return add.length?{...a,noWayJose:[...have,...add]}:a;
    });
  },[fromGoal.noWay.join("|")]);
  const asked=(isNight?nightQuestions:questions).filter(q=>!skip(q));

  // Where the date step sits: straight after "What's this trip about?".
  //
  // It used to be first, so the first thing anybody was asked for was a
  // fortnight of calendar before they had said a word about what the trip
  // was — and the one open question, the only part that is not a list, came
  // after it. Somebody who knows they want a ski week for Kyle's fortieth
  // should be able to say so before being asked to pin down which Tuesday.
  //
  // Placed relative to the blurb rather than hardcoded to 1, because the
  // blurb is carried over when it is already known, and then it is not
  // asked at all and the dates lead. The arithmetic lives in lib/quiz-steps
  // and is tested there: its failure is showing a question twice or losing
  // one, and nothing throws when it does.
  // A trip somebody else set up has its dates already, so that step goes.
  const steps=stepsFor(asked).filter(s=>!(fixed&&s.kind==="dates"));
  const isDateStep=steps[qStep]?.kind==="dates";
  const quizQ=steps[qStep]?.question;
  const totalSteps=steps.length;
  const isLast=qStep===totalSteps-1;
  // What the counter says: one total for this flow, counted before the
  // opening answer settled anything, so it never drops between screens.
  const fullSteps=stepsFor((isNight?nightQuestions:questions).filter(q=>!isCarried(q)))
    .filter(s=>!(fixed&&s.kind==="dates"));
  const counter=stepCounter(fullSteps,steps[qStep],qStep);
  // A group plans one of each kind at a time. The kind already being
  // decided is said here, where the kind is chosen, with the way to it —
  // not after every question has been answered for a plan that cannot start.
  const takenNow=mode?taken?.[isNight?"night":"trip"]||null:null;
  const canNext=isDateStep
    ?(takenNow?false:isNight?!!startDate&&!datesWrong:(startDate&&endDate&&nights>0&&!datesWrong))
    // `free` as well as `optional`, matching the taste quiz: a question with
    // nothing to pick from cannot be answered by picking, and a free one
    // that was ever made required would otherwise trap somebody on it.
    :(quizQ?.optional||quizQ?.free||(quizQ?.multi?(answers[quizQ?.id]||[]).length>0:!!answers[quizQ?.id]));

  const handleGenerate=()=>{
    // Merge custom inputs into answers
    const merged={...answers};
    Object.entries(customInputs).forEach(([k,v])=>{
      if(v&&v.trim()){
        if(Array.isArray(merged[k]))merged[k]=[...merged[k],"custom:"+v.trim()];
      }
    });
    // This used to send null for both "No limit" AND "$5k–$10k", so the two
    // highest choices reached the server as no budget at all and it fell back
    // to the cheapest bucket among the group's stored ranges. Picking a bigger
    // budget made the trips cheaper.
    // A question skipped because the opening answer settled it still has to
    // arrive answered. Only where nothing was picked, so a question that was
    // asked and answered always wins over what was read from the sentence.
    const read=answersFromGoal(merged.goalBlurb,["pace","nightWhere","nightEnergy"]);
    Object.entries(read.answers).forEach(([id,picked])=>{
      const have=merged[id];
      const empty=Array.isArray(have)?!have.length:!have;
      if(!empty)return;
      // Single-answer questions hold a string; the rest hold a list.
      merged[id]=["pace","nightWhere","nightEnergy"].includes(id)?picked[0]:picked;
    });
    if(read.noWay.length){
      const have=Array.isArray(merged.noWayJose)?merged.noWayJose:[];
      merged.noWayJose=[...new Set([...have,...read.noWay])];
    }
    const typed=parseInt(String(budgetCustom).replace(/[^0-9]/g,""));
    const budgetNum=Number.isFinite(typed)&&typed>0
      ? typed
      : (parseInt(merged.budget)||null);
    // Everything they told us about this trip is in. The properties carry
    // shape only — how long, how many, what kind — never a word of what
    // they wrote. Never awaited: this must not delay generating a trip.
    // Not for somebody answering a trip another person started: that is not
    // a trip being set up, and counting it as one would double the funnel.
    if(!fixed)void fetch("/api/track",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({name:"trip_input_submitted",groupId:group?.id||null,
        props:{nights:isNight?1:nights,kind:isNight?"night":"trip",solo:!!isSolo}})}).catch(()=>{});
    onGenerate(
      {start:startDate,end:isNight?startDate:endDate},
      budgetNum,
      // The goal travels with the answers. It is the one thing here written
      // rather than picked, and the server leads on it.
      {...merged,nights:isNight?1:nights,goalBlurb:(merged.goalBlurb||"").trim()},
      isNight?{mode:"night",nightPrefs:{
        // "What time" here is when the evening starts — unless it is the
        // time they already gave for the dinner or the show, left as it was.
        time:nightTime,timeOf:nightTime&&nightTime===initial?.nightTime&&initial?.nightTimeOf?initial.nightTimeOf:"start",
        where:merged.nightWhere||"",
        kind:merged.nightKind||[],food:merged.nightFood||[],energy:merged.nightEnergy||null,
      }}:{mode:"trip"},
    );
  };

  return(
    <div style={{display:"flex",flexDirection:"column",height:"100%",background:C.bg}}>
      {/* Progress */}
      <div style={{padding:"16px 20px 12px"}}>
        <div style={{display:"flex",gap:3,marginBottom:8}}>
          {Array.from({length:counter.total}).map((_,i)=>(
            <div key={i} style={{flex:1,height:3,borderRadius:2,
              background:i<counter.at?C.accent:C.s3,transition:"background .3s"}}/>
          ))}
        </div>
        <div style={{fontSize:11,color:C.t3}}>Step {counter.at} of {counter.total}</div>
      </div>

      {/* Date step */}
      {isDateStep&&(
        <div style={{flex:1,overflowY:"auto",padding:"8px 20px 20px"}}>
          <div style={{textAlign:"center",marginBottom:24}}>
            <div style={{fontSize:44,marginBottom:10}}>📅</div>
            <div style={{fontFamily:"var(--font-display)",fontSize:28,color:C.t1,marginBottom:6}}>
              {isNight?"When's the night out?":mode==="trip"?"When are you going?":"What are we planning?"}
            </div>
            {/* A night out is where you are standing tonight, so it reads the
                live location and can be corrected exactly as Discover can —
                the two screens whose whole answer is "near here".
                A trip is not that: it departs from where you live, which is
                a profile setting rather than a GPS reading, and somebody
                planning from a hotel room is still flying home from home. */}
            {isNight?(
              <PlaceLine userLocation={userLocation} setPlaceOverride={setPlaceOverride}
                toast={toast} prefix="Out around" fallback="Out near you"
                hint="Where's the night out? This sticks until you clear it."/>
            ):mode==="trip"?(
              <DepartureLine departure={departure} saveDeparture={saveDeparture}/>
            ):(
              <div style={{fontSize:14,color:C.t2}}>
                A night out is one evening. A trip is days away.
              </div>
            )}
            {/* What the opening answer already settled, named rather than
                taken quietly. The questions it covers are not asked again,
                and somebody should be able to see why one they expected did
                not appear — and that we did not invent it. */}
            {goalLine&&(
              <div style={{marginTop:10,padding:"8px 12px",background:C.s2,
                border:`1px solid ${C.border}`,borderRadius:12,fontSize:12,
                color:C.t2,lineHeight:1.5,textAlign:"left"}}>
                From what you said: {goalLine}. We won't ask again.
              </div>
            )}
          </div>
          {/* Shown on whichever step you land back on, not only the date step,
              and carrying the server's own words. It used to append "check
              your Anthropic API key in Vercel" to every failure regardless of
              cause — which was never the cause, and is not something the
              person reading it can act on. */}
          {error&&(
            <div style={{background:C.redDim,border:`1px solid ${C.red}`,borderRadius:12,padding:12,marginBottom:16,fontSize:13,color:C.t1,display:"flex",alignItems:"flex-start",gap:8}}>
              <span>⚠️</span>
              <div>
                <div style={{fontWeight:600,marginBottom:2,color:C.red}}>Couldn't build your trips</div>
                <div style={{fontSize:12.5,color:C.t2,lineHeight:1.5}}>{error}</div>
              </div>
            </div>
          )}
          {/* One choice before anything else, because a night out and a
              fortnight need completely different answers. */}
          <div style={{display:"flex",gap:10,marginBottom:16}}>
            {[{k:"night",e:"🌃",t:"A night out",s:"Dinner, a game, a gig"},
              {k:"trip",e:"✈️",t:"A trip",s:"Away for a few days"}].map(o=>(
              <button key={o.k} onClick={()=>setMode(o.k)}
                style={{flex:1,textAlign:"left",padding:"14px 14px",borderRadius:16,cursor:"pointer",
                  border:`2px solid ${mode===o.k?C.accentText:C.border}`,
                  background:mode===o.k?C.accentDim:C.s2}}>
                <div style={{fontSize:22,marginBottom:6}}>{o.e}</div>
                <div style={{fontSize:14,fontWeight:600,color:C.t1}}>{o.t}</div>
                <div style={{fontSize:11.5,color:C.t2,marginTop:2}}>{o.s}</div>
              </button>
            ))}
          </div>

          {takenNow&&(
            <div style={{background:C.amberDim,border:`1px solid ${C.amber}`,borderRadius:14,
              padding:"12px 14px",marginBottom:16}}>
              <div style={{fontSize:13,color:C.t1,lineHeight:1.6,marginBottom:10}}>
                {takenNote?takenNote(takenNow):`${group.name} already has ${isNight?"a night out":"a trip"} being decided.`}
              </div>
              <div style={{display:"flex",gap:8}}>
                <button className="bs" style={{flex:1}} onClick={()=>onOpenTaken?.(takenNow)}>Open it</button>
                {!taken?.[isNight?"trip":"night"]&&(
                  <button className="bs" style={{flex:1}} onClick={()=>setMode(isNight?"trip":"night")}>
                    {isNight?"Plan a trip instead":"Plan a night out instead"}
                  </button>
                )}
              </div>
            </div>
          )}

          {isNight&&!takenNow&&(
            <>
              <div style={{display:"flex",gap:10,marginBottom:12}}>
                <div style={{flex:1}}>
                  <div style={{fontSize:12,color:C.t3,marginBottom:6}}>Which night</div>
                  <input aria-label="Which night" type="date" className="inp" value={startDate}
                    min={today()} {...fieldProps("bad-tripdates",datesWrong?.field==="start")}
                    onChange={e=>setStartDate(e.target.value)} style={{color:C.t1}}/>
                </div>
                <div style={{flex:1}}>
                  <div style={{fontSize:12,color:C.t3,marginBottom:6}}>What time</div>
                  <input aria-label="What time" type="time" className="inp" value={nightTime}
                    onChange={e=>setNightTime(e.target.value)} style={{color:C.t1}}/>
                </div>
              </div>
              {/* Food, music and drinks are already answered. Saying so beats
                  asking again, and the way to change them is one tap. */}
              <div style={{background:C.s2,border:`1px solid ${C.border}`,borderRadius:14,
                padding:"12px 14px",marginBottom:16,fontSize:12.5,color:C.t2,lineHeight:1.6}}>
                We'll use what {isSolo?"you":"everyone"} said about food, music and drinks in the taste quiz.
              </div>
            </>
          )}

          {mode==="trip"&&!takenNow&&(
          <div style={{display:"flex",gap:10,marginBottom:16}}>
            <div style={{flex:1}}>
              <div style={{fontSize:12,color:C.t3,marginBottom:6}}>Departure</div>
              <input aria-label="First day" type="date" className="inp" value={startDate}
                min={today()} {...fieldProps("bad-tripdates",datesWrong?.field==="start")}
                onChange={e=>setStartDate(e.target.value)} style={{color:C.t1}}/>
            </div>
            <div style={{flex:1}}>
              <div style={{fontSize:12,color:C.t3,marginBottom:6}}>Return</div>
              <input aria-label="Last day" type="date" className="inp" value={endDate}
                min={startDate||today()} onChange={e=>setEndDate(e.target.value)} style={{color:C.t1}} {...fieldProps("bad-tripdates",datesWrong?.field==="end")}/>
            </div>
          </div>
          )}
          {!takenNow&&(isNight||mode==="trip")&&<FieldNote id="bad-tripdates" text={datesWrong?.text}/>}
          {!isNight&&!takenNow&&nights>0&&(
            <div style={{textAlign:"center",padding:"14px",background:C.accentDim,
              border:"1px solid "+C.accentBorder,borderRadius:14,marginBottom:16}}>
              <div style={{fontFamily:"var(--font-display)",fontSize:28,color:C.accentText}}>
                {nights} night{nights!==1?"s":""}
              </div>
              <div style={{fontSize:13,color:C.t2,marginTop:2}}>
                {nights<=2?"Quick getaway":nights<=4?"Weekend trip":nights<=7?"Week adventure":"Extended trip"}
                {" · "}{plural(group.memberIds?.length||2,"person","people")}
              </div>
            </div>
          )}
          {carried.length>0&&(
            <div style={{background:C.accentDim,border:"1px solid "+C.accentBorder,
              borderRadius:14,padding:14,marginBottom:12}}>
              <div style={{fontSize:12,fontWeight:600,color:C.t1,marginBottom:4}}>
                👌 Already got {carried.map(q=>KNOWN_LABELS[q.id]||q.id).join(", ")}
              </div>
              <div style={{fontSize:12,color:C.t2,lineHeight:1.6,marginBottom:8}}>
                From what you've told us before. {asked.length===1?"One more question":asked.length+" quick questions"} and we're off.
              </div>
              <button onClick={()=>setReask(true)}
                style={{background:"none",border:"none",padding:0,cursor:"pointer",
                  fontSize:12,fontWeight:600,color:C.accentText,textDecoration:"underline"}}>
                Changed your mind? Ask me everything
              </button>
            </div>
          )}
          {/* One line, and it knows who it is talking to. This was a box
              headed "AI reads everyone's preferences" that read "all 1
              members'" on a solo trip — and on a night out it sat under the
              sentence above saying the same thing. */}
          {!isNight&&(
            <div style={{background:C.s2,border:"1px solid "+C.border,borderRadius:14,padding:"12px 14px",fontSize:12.5,color:C.t2,lineHeight:1.6}}>
              We'll use what {isSolo?"you":"everyone"} said about food, music and activities in the taste quiz.
            </div>
          )}
        </div>
      )}

      {/* Quiz questions */}
      {!isDateStep&&quizQ&&(
        <div style={{flex:1,display:"flex",flexDirection:"column"}}>
          {/* With no date step, this is the only place to say what the first
              answer settled — otherwise a question they expected just does
              not appear, and nothing says why. */}
          {/* And with no date step, the way back to the full list is here. */}
          {fixed&&qStep===0&&carried.length>0&&(
            <div style={{margin:"0 20px 10px",padding:"8px 12px",background:C.accentDim,
              border:`1px solid ${C.accentBorder}`,borderRadius:12,fontSize:12,color:C.t1,lineHeight:1.5}}>
              👌 Already got {carried.map(q=>KNOWN_LABELS[q.id]||q.id).join(" and ")} from your profile.{" "}
              <button onClick={()=>setReask(true)}
                style={{background:"none",border:"none",padding:0,minHeight:44,cursor:"pointer",
                  fontSize:12,fontWeight:600,color:C.accentText,textDecoration:"underline"}}>
                Ask me everything
              </button>
            </div>
          )}
          {fixed&&goalLine&&quizQ.id!=="goalBlurb"&&(
            <div style={{margin:"0 20px 10px",padding:"8px 12px",background:C.s2,
              border:`1px solid ${C.border}`,borderRadius:12,fontSize:12,
              color:C.t2,lineHeight:1.5}}>
              From what you said: {goalLine}. We won't ask again.
            </div>
          )}
          <div style={{padding:"8px 20px 14px",textAlign:"center"}}>
            <div style={{fontSize:40,marginBottom:8}}>{quizQ.icon}</div>
            <div style={{fontFamily:"var(--font-display)",fontSize:26,
              color:quizQ.noWay?C.red:C.t1,lineHeight:1.2,marginBottom:4}}>
              {quizQ.title}
            </div>
            {quizQ.sub&&<div style={{fontSize:13,color:C.t2}}>{quizQ.sub}</div>}
            {/* Said where they are writing it, not after: for a group trip
                this sentence is the one answer everybody sees. */}
            {goalNote&&quizQ.id==="goalBlurb"&&(
              <div style={{marginTop:10,padding:"8px 12px",background:C.amberDim,
                border:`1px solid ${C.amber}`,borderRadius:12,fontSize:12.5,
                color:C.t1,lineHeight:1.5,textAlign:"left"}}>
                {goalNote}
              </div>
            )}
            {quizQ.noWay&&(
              <div style={{marginTop:8,padding:"6px 14px",
                background:"rgba(239,68,68,.08)",border:"1px solid rgba(239,68,68,.2)",
                borderRadius:10,display:"inline-block"}}>
                <div style={{fontSize:12,color:C.red}}>
                  🚫 These will <strong>never</strong> appear in your options
                </div>
              </div>
            )}
          </div>

          <div style={{flex:1,overflowY:"auto",scrollbarWidth:"none",padding:"0 20px 8px"}}>
            {/* A question with nothing to pick from. This grid assumed every
                question had options, so a free-text one would have thrown on
                `.map` of undefined and taken the whole quiz down with it. */}
            {quizQ.free&&(
              <textarea
                aria-label={quizQ.title}
                value={answers[quizQ.id]||""}
                onChange={e=>setAnswers(a=>({...a,[quizQ.id]:e.target.value}))}
                placeholder={quizQ.placeholder||""}
                rows={4}
                style={{width:"100%",padding:"14px",borderRadius:14,border:`1px solid ${C.border}`,
                  background:C.s2,color:C.t1,fontSize:15,lineHeight:1.5,fontFamily:"inherit",
                  resize:"none",outline:"none",marginBottom:12}}/>
            )}
            {/* 6 option grid */}
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8,marginBottom:12}}>
              {(quizQ.options||[]).map(opt=>{
                const isMulti=quizQ.multi;
                const selected=isMulti
                  ?(answers[quizQ.id]||[]).includes(opt.id)
                  :answers[quizQ.id]===opt.id;
                const isVeto=quizQ.noWay&&selected;
                return(
                  <button key={opt.id}
                    onClick={()=>isMulti?tog(quizQ.id,opt.id):sel(quizQ.id,opt.id)}
                    style={{
                      padding:"14px 8px",borderRadius:14,
                      border:"2px solid "+(isVeto?"rgba(239,68,68,.6)":selected?C.accent:C.border),
                      background:isVeto?"rgba(239,68,68,.1)":selected?C.accentDim:C.s2,
                      cursor:"pointer",textAlign:"center",
                      transition:"all .15s",
                    }}>
                    <div style={{fontSize:24,marginBottom:4}}>{opt.e}</div>
                    <div style={{fontSize:11,fontWeight:600,lineHeight:1.2,
                      color:isVeto?C.red:selected?C.accentText:C.t1}}>{opt.l}</div>
                  </button>
                );
              })}
            </div>

            {quizQ.isbudget&&(
              <div style={{background:C.s2,border:`1px solid ${C.border}`,borderRadius:14,padding:14,marginBottom:12}}>
                <div style={{fontSize:12.5,color:C.t2,marginBottom:8}}>Or enter an exact amount per person</div>
                <div style={{display:"flex",alignItems:"center",gap:8}}>
                  <span style={{fontFamily:"var(--font-display)",fontSize:30,color:C.t2}}>$</span>
                  <input
                    inputMode="numeric"
                    value={budgetCustom}
                    onChange={e=>{
                      const digits=e.target.value.replace(/[^0-9]/g,"");
                      setBudgetCustom(digits);
                      // Typing an amount replaces whichever chip was picked.
                      if(digits)sel(quizQ.id,digits);
                    }}
                    placeholder={isNight?"120":"3500"}
                    style={{flex:1,background:"none",border:"none",
                      fontFamily:"var(--font-display)",fontSize:30,color:C.t1,width:"100%"}}/>
                </div>
                <div style={{fontSize:11.5,color:C.t3,marginTop:6,lineHeight:1.5}}>
                  {isNight?"Dinner, drinks and tickets. We plan three nights around it — ":"Everything in: flights, stay, food, activities. We plan three options around it —"}
                  one below, one at it, one a stretch.
                </div>
              </div>
            )}

            {/* 7th option: custom text input */}
            {quizQ.customPlaceholder&&(
              <div style={{marginBottom:8}}>
                <div style={{position:"relative"}}>
                  <span style={{position:"absolute",left:14,top:"50%",transform:"translateY(-50%)",fontSize:18}}>✏️</span>
                  <input
                    className="inp"
                    style={{paddingLeft:44,fontSize:13}}
                    value={customInputs[quizQ.id]||""}
                    onChange={e=>setCustom(quizQ.id,e.target.value)}
                    placeholder={quizQ.customPlaceholder}
                  />
                </div>
                {customInputs[quizQ.id]&&(
                  <div style={{fontSize:12,color:C.accentText,marginTop:4,paddingLeft:4}}>
                    ✓ Added: {customInputs[quizQ.id]}
                  </div>
                )}
              </div>
            )}

            {quizQ.multi&&(answers[quizQ.id]||[]).length>0&&(
              <div style={{textAlign:"center",fontSize:12,color:C.accentText,fontWeight:500,padding:"4px 0"}}>
                {(answers[quizQ.id]||[]).length} selected
              </div>
            )}
          </div>
        </div>
      )}

      {/* Where a flow that does not build trips says what went wrong: on
          the step the button is on, in its own words, not under "Couldn't
          build your trips" on a date step this person never saw. */}
      {isLast&&finishLabel&&error&&(
        <div style={{margin:"0 20px",padding:"10px 12px",background:C.redDim,border:`1px solid ${C.red}`,
          borderRadius:12,fontSize:12.5,color:C.t1,lineHeight:1.5}}>
          ⚠️ {error}
        </div>
      )}
      {/* Navigation */}
      <div style={{padding:"12px 20px 44px",display:"flex",gap:10}}>
        {qStep>0&&(
          <button className="bs" style={{flex:1}} onClick={()=>setQStep(s=>s-1)}>← Back</button>
        )}
        {isLast&&finishLabel?(
          <button className="bp" style={{flex:2}} disabled={!!busy||!canNext} onClick={handleGenerate}>
            {finishLabel}
          </button>
        ):isLast?(
          <button className="bp" style={{flex:2,
            background:!allComplete?`linear-gradient(135deg,${C.amber},${C.red})`:undefined}}
            onClick={handleGenerate}>
            {isNight
              ?(isSolo?"✨ Plan my night out":allComplete?"✨ Plan a night out for "+group.name:"⚠️ Plan anyway ("+completedCount+"/"+totalCount+" ready)")
              :(isSolo?"✨ Build my solo trip":allComplete?"✨ Generate trips for "+group.name:"⚠️ Generate anyway ("+completedCount+"/"+totalCount+" ready)")}
          </button>
        ):(
          <button className="bp" style={{flex:2}} disabled={!canNext}
            onClick={()=>setQStep(s=>s+1)}>
            Continue →
          </button>
        )}
      </div>
      {isLast&&finishNote&&(
        <div style={{padding:"0 20px 30px",marginTop:-30,fontSize:11.5,color:C.t3,lineHeight:1.5,textAlign:"center"}}>
          {finishNote}
        </div>
      )}
    </div>
  );
}


// ─── What the weather is usually like ─────────────────────────────────────
// NASA POWER's forty-year averages (lib/climate.ts), never a forecast, and
// always with the source under them. °F first for somebody whose locale is
// American, °C for everybody else — the reader's own order, not ours.
function readerFahrenheit(){
  return fahrenheitFirst(null,typeof navigator!=="undefined"?navigator.language:null);
}
const climateSmall={fontSize:10.5,color:C.t3,marginTop:2,lineHeight:1.4};

/**
 * The citation POWER asks for, with a link to the project. Once on a screen
 * that shows its averages — under the list of ideas, not on every card — and
 * worded so it credits NASA without suggesting NASA endorses Reach.
 */
function ClimateCitation({style}){
  return(
    <div style={{fontSize:10.5,color:C.t3,lineHeight:1.4,...style}}>
      Weather averages: {CLIMATE_CREDIT.replace(/\.$/,"")} (<a href={CLIMATE_SOURCE_URL} target="_blank" rel="noopener noreferrer"
        style={{color:C.t3,textDecoration:"underline"}}>NASA POWER</a>).
    </div>
  );
}
/** Whether any of these ideas shows averages we hold, so the citation belongs under them. */
function ideasShowClimate(list){
  return (list||[]).some(t=>ideaClimateFrom(t?.climate)?.held);
}

/**
 * The weather line on a trip idea, from the climate the route attached —
 * only when it was worked out for the dates the card is showing. A group's
 * ideas are saved and the plan's dates can move under them; the vote route
 * works each one out again (lib/climate-store.ts ideaClimateNow), and a
 * climate for other dates is never shown as this trip's weather.
 */
function IdeaClimateNote({raw,startDate,endDate}){
  const c=ideaClimateFrom(raw);
  if(!c)return null;
  if(!climateIsFor(c,{start:startDate||null,end:endDate||null}))return null;
  const f=readerFahrenheit();
  const line=c.trip?climateLine(c.trip,{fahrenheitFirst:f}):c.best;
  // The dates moved after this idea was made and now break a weather no-go.
  // It stays up — votes may be on it — and says so plainly.
  const breach=c.breach==="coldWeather"
    ?`On these dates it's usually too cold for a weather no-go on this trip (daytime highs under 10°C / 50°F).`
    :c.breach==="extremeHeat"
      ?`On these dates it's usually too hot for a weather no-go on this trip (daytime highs of 35°C / 95°F or more).`
      :null;
  // A weather no-go that could not be checked is said, so the silence is
  // never read as a pass.
  const unchecked=!breach&&c.asked&&!c.checked
    ?(!c.held?`We don't hold weather averages for ${c.place} yet, so this idea wasn't checked against the weather no-go.`
      :!c.trip?"No dates yet, so this idea wasn't checked against the weather no-go."
      :"These averages are for the high ground around it, so this idea couldn't be checked against the weather no-go.")
    :null;
  if(!line&&!unchecked&&!breach)return null;
  return(
    <div style={{marginTop:10,fontSize:12,color:C.t2,lineHeight:1.5}}>
      {line&&<div>🌤️ {line}</div>}
      {line&&c.credit&&<div style={climateSmall}>{c.credit}</div>}
      {breach&&<div style={{marginTop:4,fontSize:12,color:C.t1,fontWeight:600}}>⚠️ {breach}</div>}
      {unchecked&&<div style={{...climateSmall,color:C.t2}}>{unchecked}</div>}
    </div>
  );
}

/**
 * The weather held for a place, read from /api/climate. With dates, what it
 * is usually like then; as a hint (the When step), the best-weather months
 * too. Nothing held and it says nothing — a hint, never a block.
 */
function PlaceClimate({city,country,lat=null,lng=null,startDate,endDate,hint=false}){
  const [normals,setNormals]=useState(null);
  useEffect(()=>{
    let gone=false;
    setNormals(null);
    if(!city)return;
    const q=new URLSearchParams({city});
    if(country)q.set("country",country);
    if(lat!=null&&lng!=null){q.set("lat",String(lat));q.set("lng",String(lng));}
    fetch("/api/climate?"+q.toString())
      .then(r=>r.ok?r.json():null)
      .then(d=>{if(!gone&&d?.climate)setNormals(d.climate);})
      .catch(e=>console.error("[climate] could not read the climate",e));
    return()=>{gone=true;};
  },[city,country,lat,lng]);
  if(!normals)return null;
  const town=String(city).split(",")[0].trim();
  const best=hint?bestMonthsLine(normals,town):null;
  const then=startDate?howIsIt(normals,startDate,endDate||startDate):null;
  const line=then?climateLine(then,{fahrenheitFirst:readerFahrenheit()}):null;
  if(!best&&!line)return null;
  return(
    <div style={{margin:"0 0 14px",padding:"10px 12px",borderRadius:12,background:C.s2,border:`1px solid ${C.border}`,fontSize:12.5,color:C.t2,lineHeight:1.5}}>
      {best&&<div>🗓️ {best}</div>}
      {line&&<div style={best?{marginTop:4}:undefined}>🌤️ {line}</div>}
      <div style={climateSmall}>{climateCredit(normals.period)}{hint?" — a hint, not a rule.":""}</div>
      <ClimateCitation style={{marginTop:2}}/>
    </div>
  );
}

// ─── Getting there and somewhere to sleep, on an option card ─────────────
// The server's estimate for an away option (lib/away-lines.ts awayEstimate):
// the flight — or the flight to the nearest airport and a car from it, or
// the road when it is a drive — and the stay with its nights and the area
// to stay in. Every figure is an estimate and says so; a part nobody priced
// is named as unpriced rather than left out of a total that then reads as
// everything.
const AWAY_UNPRICED={transport:"getting there",lodging:"the stay",car:"the rental car"};
function livePriced(away){
  const u=away?.unpriced||[];
  const flight=u.includes("transport")&&away?.transport?.kind!=="ground";
  const stay=u.includes("lodging");
  return flight&&stay?"The flights and the stay are":flight?"The flights are":stay?"The stay is":null;
}
function AwayLinesCard({away,solo=false}){
  // Every part of the total has a row, the airport transfers included
  // (lib/away-lines.ts awayCardRows); and one person is not "each".
  const usd=n=>typeof n==="number"&&n>0?`$${Math.round(n).toLocaleString()}`:null;
  const rows=awayCardRows(away,{solo}).map(r=>({...r,cost:usd(r.cost)}));
  const unpriced=(away.unpriced||[]).map(k=>AWAY_UNPRICED[k]).filter(Boolean);
  return(
    <>
      {rows.map((c,j)=>(
        <div key={j} style={{display:"flex",alignItems:"flex-start",gap:10,marginBottom:8}}>
          <span style={{fontSize:16,width:22,flexShrink:0,marginTop:1}}>{c.icon}</span>
          <div style={{flex:1}}>
            <div style={{fontSize:13,color:C.t1,fontWeight:500}}>{c.label}</div>
            {c.detail&&<div style={{fontSize:11,color:C.t3,lineHeight:1.4}}>{c.detail}</div>}
          </div>
          <div style={{fontSize:c.cost?14:11.5,fontWeight:c.cost?600:400,color:c.cost?C.t1:C.t3,flexShrink:0}}>{c.cost||"Not estimated"}</div>
        </div>
      ))}
      {unpriced.length>0&&(
        <div style={{fontSize:11.5,color:C.amber,lineHeight:1.45,margin:"0 0 8px 32px"}}>
          No estimate yet for {namesList(unpriced)}, so the total below leaves {unpriced.length===1?"it":"them"} out.
          {/* Reach quotes only the flight and the stay; the road, the
              car and transfers are the traveller's and never priced live. */}
          {livePriced(away)?` ${livePriced(away)} priced live at Lock it in.`:""}
        </div>
      )}
    </>
  );
}

// ─── One trip idea, as a card ─────────────────────────────────────────────
// The same card everywhere an idea is chosen from: a solo trip's options, a
// group's saved ideas on the trip screen, and the plan's Vote tab. What can
// be done with it — pick it, vote for it, veto it — is passed in, because
// that differs by who is looking and is decided on the server.
function TripIdeaCard({trip,highlight=false,nightOut=false,startDate,endDate,groupSize=1,enriching=0,noDaysNote,children}){
  const [allDays,setAllDays]=useState(false);
  // Getting there and somewhere to sleep, from the server's estimate
  // (lib/away-lines.ts awayEstimate). Never on a night out.
  const away=!nightOut&&trip.away&&typeof trip.away==="object"?trip.away:null;
  const voted=highlight;
  const nights=startDate&&endDate?Math.round((new Date(endDate)-new Date(startDate))/86400000):0;
  return(
    <div style={{margin:"0 20px 20px"}}>
      <div style={{background:C.s1,border:"2px solid "+(voted?C.accentText:C.border),borderRadius:20,overflow:"hidden",transition:"border-color .2s"}}>
        {/* The place the idea goes to, from its encyclopaedia page, with
            whose photograph it is. Fixed height, so the card does not jump
            when it arrives; nothing at all when there is none. */}
        <PhotoFrame src={trip.photo?.url&&trip.photo?.credit?trip.photo.url:null}
          alt={photoAlt(trip.city||trip.destination,trip.destination)}>{({ok,img})=>ok?(
          <div>
            <div style={{height:150,position:"relative",overflow:"hidden",background:C.s2}}>{img}</div>
            <PhotoCredit credit={trip.photo.credit} link={trip.photo.source} style={{padding:"5px 18px 0"}}/>
          </div>
        ):null}</PhotoFrame>
        {/* Trip header */}
        <div style={{padding:"18px 18px 14px",background:voted?C.accentDim:C.s2}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
            <div style={{flex:1}}>
              <div style={{fontSize:32,marginBottom:6}}>{trip.emoji}</div>
              <div style={{fontFamily:"var(--font-display)",fontSize:24,color:C.t1,marginBottom:4}}>
                {/* The name a vote goes by, which tells two ideas at one place apart —
                    or, for an evening whose days are written, the name its own
                    venues give it (never a title naming places it doesn't go). */}
                {trip.displayTitle||trip.venueTitle||trip.title||trip.destination}
              </div>
              <div style={{fontSize:13,color:C.t2,lineHeight:1.5,marginBottom:8}}>
                {trip.tagline}
              </div>
              {trip.why_this_group&&(
                <div style={{fontSize:12,color:C.accentText,fontWeight:500}}>
                  ✨ {trip.why_this_group}
                </div>
              )}
            </div>
            <div style={{textAlign:"right",marginLeft:12}}>
              <div style={{fontFamily:"var(--font-display)",fontSize:28,color:voted?C.accentText:C.t1}}>
                ${ideaPerPerson(trip).toLocaleString()}
              </div>
              <div style={{fontSize:11,color:C.t3}}>per person, est.</div>
              <div style={{fontSize:11,color:C.t3}}>{nightOut?"one evening":plural(nights,"night")}</div>
            </div>
          </div>
          <div style={{display:"inline-block",background:C.s3,borderRadius:20,padding:"4px 12px",fontSize:12,color:C.t2,marginTop:8}}>
            {trip.vibe}
          </div>
          <IdeaClimateNote raw={trip.climate} startDate={startDate} endDate={endDate}/>
          {/* The forecast for this option's own dates, when they are close
              enough to have one and the plan is out of doors on a spoiled
              day. Past the forecast's range the line above says what is
              usual, and nothing here pretends to know more. */}
          <ForecastNote f={trip.forecast} style={{marginTop:8}}/>
          {/* What this option does about what somebody actually
              asked for, by name. The model has been writing these
              all along and no screen showed them, so the answer to
              "why is this here" stayed in the database. A person
              who reads their own words back knows they were
              listened to; a generic "great for your group" is what
              every other travel site says. */}
          {(trip.used_suggestions||[]).length>0&&(
            <div style={{marginTop:12,paddingTop:12,borderTop:`1px solid ${C.border}`}}>
              <div style={{fontSize:10.5,color:C.t3,textTransform:"uppercase",
                letterSpacing:".06em",marginBottom:6}}>Because you said</div>
              {trip.used_suggestions.slice(0,3).map((line,i)=>(
                <div key={i} style={{display:"flex",gap:7,marginBottom:4}}>
                  <span style={{color:C.accentText,flexShrink:0,fontSize:12}}>›</span>
                  <span style={{fontSize:12,color:C.t2,lineHeight:1.5}}>{line}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Cost breakdown */}
        <div style={{padding:"14px 18px",borderBottom:"1px solid "+C.border}}>
          <div style={{fontSize:11,color:C.t3,textTransform:"uppercase",letterSpacing:".08em",marginBottom:10}}>
            Full cost breakdown per person
          </div>
          {away&&<AwayLinesCard away={away} solo={groupSize<=1}/>}
          {[
            ...(away?[]:[
              {icon:"✈️",label:"Flights",cost:trip.costs?.flights?.per_person,detail:trip.costs?.flights?.details},
              {icon:"🏨",label:"Hotel",cost:trip.costs?.accommodation?.per_person,detail:trip.costs?.accommodation?.example},
              {icon:"🚗",label:"Transport",cost:trip.costs?.ground_transport?.per_person,detail:trip.costs?.ground_transport?.details},
            ]),
            {icon:"🍽️",label:"Food & drinks",cost:trip.costs?.food_drink?.per_person,detail:trip.costs?.food_drink?.details},
            {icon:"🎯",label:"Activities & events",cost:trip.costs?.activities?.per_person,detail:trip.costs?.activities?.details},
            {icon:"🛡️",label:"Insurance & misc",cost:trip.costs?.misc?.per_person,detail:trip.costs?.misc?.details},
          ].filter(c=>c.cost).map((c,j)=>(
            <div key={j} style={{display:"flex",alignItems:"flex-start",gap:10,marginBottom:8}}>
              <span style={{fontSize:16,width:22,flexShrink:0,marginTop:1}}>{c.icon}</span>
              <div style={{flex:1}}>
                <div style={{fontSize:13,color:C.t1,fontWeight:500}}>{c.label}</div>
                <div style={{fontSize:11,color:C.t3,lineHeight:1.4}}>{c.detail}</div>
              </div>
              <div style={{fontSize:14,fontWeight:600,color:C.t1,flexShrink:0}}>${c.cost}</div>
            </div>
          ))}
          <div style={{marginTop:8,paddingTop:8,borderTop:"1px solid "+C.border,display:"flex",justifyContent:"space-between"}}>
            <div style={{fontSize:13,fontWeight:600,color:C.t1}}>Total per person, est.</div>
            <div style={{fontSize:16,fontWeight:700,color:voted?C.accentText:C.t1}}>${ideaPerPerson(trip).toLocaleString()}</div>
          </div>
          {/* Somebody driving, or already holding a seat, comes off the
              flight — the figure for them, said once, beside the total it
              is less than. Only when there is a flight to come off. */}
          {away&&away.transport?.kind!=="ground"&&away.per_person_if_driving>0&&away.per_person_if_driving<ideaPerPerson(trip)&&(
            <div style={{display:"flex",justifyContent:"space-between",marginTop:4}}>
              <div style={{fontSize:12,color:C.t2}}>{groupSize>1?"Per person for anyone driving or with a flight already":"If you drive or already have a flight"}</div>
              <div style={{fontSize:12.5,fontWeight:600,color:C.t2}}>${away.per_person_if_driving.toLocaleString()}</div>
            </div>
          )}
          {groupSize>1&&(
            <div style={{fontSize:12,color:C.t3,textAlign:"right",marginTop:2}}>
              ${(ideaPerPerson(trip)*(groupSize||2)).toLocaleString()} total for the group
            </div>
          )}
          {/* Said once, plainly. These are estimates: nobody has
              priced a room or a seat for this trip, and a number
              shown without that word reads as one somebody quoted. */}
          <div style={{fontSize:11,color:C.t3,marginTop:8,lineHeight:1.4}}>
            Estimates, to plan against — not quotes. Real prices come from
            the airline and the hotel when you book.
          </div>
        </div>

        {!nightOut&&<RealTrip trip={trip} startDate={startDate} endDate={endDate} seats={Math.max(1,groupSize||1)}/>}

        {/* Itinerary preview */}
        <div style={{padding:"14px 18px",borderBottom:"1px solid "+C.border}}>
          <div style={{fontSize:11,color:C.t3,textTransform:"uppercase",letterSpacing:".08em",marginBottom:10}}>
            Day-by-day
          </div>
          {/* A slot is {plan, booking, payment} now. Rendering it
              straight would print [object Object]. */}
          {(trip.itinerary||[]).length===0&&(
            <div style={{fontSize:12,color:C.t3,lineHeight:1.6}}>
              {noDaysNote||(enriching>0?"Writing these days now…":"No day plan for this one — you can build it after you pick it.")}
            </div>
          )}
          {(trip.itinerary||[]).slice(0,allDays?undefined:2).map((day,j)=>{
            const txt=v=>typeof v==="string"?v:(v?.plan||"");
            const pay=v=>typeof v==="string"?null:(v?.payment||null);
            const cashOnly=[day.morning,day.afternoon,day.evening]
              .map(pay).filter(Boolean).find(x=>/cash only/i.test(x));
            return(
            <div key={j} style={{marginBottom:12,paddingBottom:12,borderBottom:j<1?"1px solid "+C.border:"none"}}>
              <div style={{fontSize:12,fontWeight:700,color:C.accentText,marginBottom:6}}>
                Day {day.day} · {day.title}
              </div>
              {/* Each slot's tip under the slot it is about. It used to
                  be one tip for the whole day, and on the saved plan it
                  landed under dinner as if it described dinner. */}
              <div style={{fontSize:12,color:C.t2,lineHeight:1.7}}>
                {[["☀️",day.morning],["🌤️",day.afternoon],["🌙",day.evening]].filter(([,v])=>txt(v)).map(([ic,v],k)=>{
                  const tip=typeof v?.tip==="string"?v.tip.replace(/^\s*💡\s*/u,"").trim():"";
                  return(
                    <div key={k}>
                      {ic} {txt(v)}
                      {tip&&<div style={{fontSize:11,color:C.t3,fontStyle:"italic",lineHeight:1.45,margin:"1px 0 3px 20px"}}>{tip}</div>}
                    </div>
                  );
                })}
              </div>
              {cashOnly&&(
                <div style={{fontSize:11,color:C.amber,marginTop:5}}>💵 {cashOnly}</div>
              )}
              {day.insider_tip&&(
                <div style={{fontSize:11,color:C.t3,marginTop:4,fontStyle:"italic",background:C.s2,padding:"6px 10px",borderRadius:8}}>
                  💡 {day.insider_tip}
                </div>
              )}
            </div>
            );
          })}
          {/* The whole trip, not a teaser of it. Choosing between three
              trips on two days of each was choosing on a third of it. */}
          {(trip.itinerary||[]).length>2&&(
            <button onClick={()=>setAllDays(a=>!a)}
              style={{background:"none",border:"none",padding:0,fontSize:12,color:C.accentText,fontWeight:600,cursor:"pointer"}}>
              {allDays?"Show fewer days":`Show all ${trip.itinerary.length} days`}
            </button>
          )}
        </div>

        {/* Scene info */}
        {(trip.food_scene||trip.music_scene)&&(
          <div style={{padding:"12px 18px",borderBottom:"1px solid "+C.border,display:"flex",gap:12}}>
            {trip.food_scene&&(
              <div style={{flex:1}}>
                <div style={{fontSize:11,color:C.t3,marginBottom:3}}>🍽️ Food scene</div>
                <div style={{fontSize:12,color:C.t2,lineHeight:1.4}}>{trip.food_scene}</div>
              </div>
            )}
            {trip.music_scene&&(
              <div style={{flex:1}}>
                <div style={{fontSize:11,color:C.t3,marginBottom:3}}>🎵 Music scene</div>
                <div style={{fontSize:12,color:C.t2,lineHeight:1.4}}>{trip.music_scene}</div>
              </div>
            )}
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

// ─── Picking one of a group trip's ideas ──────────────────────────────────
// The trip row is updated in place, and only while it is still undecided —
// checked in the same write, so two picks at once cannot both land. The
// server takes the place and the budget from the idea as it was saved and
// refuses it in a group, where the vote decides (lib/vote-settle.ts); this sends its own copy only for a
// database that has not had sql/trip-options-2026-09-23.sql yet.
//
// Returns true when the pick landed.
async function pickTripIdea(trip,{planId,groupId,plan,departure,updateGroup,refreshGroup,saveItineraryToServer,toast}){
  // Only ever set from an id the server gave back, but a pick against a
  // local one would be a 404 somebody reads as "picked".
  if(!planId||isTempId(planId)){toast("This trip is still saving — try again in a moment");return false;}
  let res,body;
  try{
    res=await fetch(`/api/plans/${planId}`,{
      method:"PATCH",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({
        pick_option:trip.id,
        // Only used before sql/trip-options-2026-09-23.sql; after it the
        // server names the trip from the saved idea.
        title:trip.venueTitle||trip.destination,
        destination_city:trip.city||null,
        destination_country:trip.country_code||null,
        budget_cents:Math.round(ideaPerPerson(trip)*100),
        why_chosen:(trip.used_suggestions||[]).length?trip.used_suggestions:null,
        // Clears "undecided" and closes the vote: back to planning, where the
        // three checks — overview, budget, book — say when it is ready.
        only_if_undecided:true,
      }),
    });
    body=await res.json().catch(()=>({}));
  }catch(e){
    console.error("[pick] could not pick",e);
    toast("Couldn't save that pick — check your connection and try again");
    return false;
  }
  if(!res.ok){
    console.error("[pick] refused",res.status,body);
    toast(body.error||"Couldn't save that pick — try again");
    // Somebody else picked first, or the ideas moved on. Show what stands.
    if(body.alreadyDecided||res.status===409){if(refreshGroup)await refreshGroup(groupId);}
    return body.alreadyDecided?"decided":false;
  }
  const saved=body.plan||{};
  updateGroup(groupId,g=>({...g,plans:g.plans.map(p=>p.id!==planId?p:{...p,
    title:saved.title||trip.destination,
    status:saved.status||"planning",
    destinationCity:saved.destination_city??trip.city??null,
    destinationCountry:saved.destination_country??trip.country_code??null,
    budget:Math.round((saved.budget_cents??0)/100)||ideaPerPerson(trip)||p.budget,
    destStyle:saved.destination_style??null,
    imageUrl:saved.image_url||p.imageUrl||null,
    imageCredit:saved.image_credit||p.imageCredit||null,
    aiData:trip,
  })}));
  toast((trip.itinerary||[]).length?`${saved.title||trip.destination} it is!`:`${saved.title||trip.destination} it is! Writing the days… ✨`);
  await writePickedDays(trip,{planId,groupId,plan,departure,updateGroup,saveItineraryToServer,toast});
  return true;
}

// The days of the idea a trip went with: the idea's own, or built now if it
// has none, and saved onto the trip.
async function writePickedDays(trip,{planId,groupId,plan,departure,updateGroup,saveItineraryToServer,toast}){
  const nightOut=plan?.type==="restaurant";
  const startDate=plan?.startDate||null;
  const endDate=nightOut?startDate:(plan?.endDate||null);
  const hasDays=(trip.itinerary||[]).length>0;
  try{
    let rows=[];
    if(hasDays){
      rows=nightOut
        ?itineraryRows(trip.itinerary,true,{startDate,endDate})
        :[...await awayRows(trip,{startDate,endDate,party:groupSizeOf(plan),solo:groupSizeOf(plan)<=1,from:departure?.city}),...itineraryRows(trip.itinerary,false,{startDate,endDate})];
      const offeredDay=nightOut?daytimeRows(trip.itinerary,{startDate,endDate}):[];
      updateGroup(groupId,g=>({...g,plans:g.plans.map(p=>p.id===planId?{...p,itinerary:rows,dayOffer:offeredDay}:p)}));
    }else{
      const r=await fetch("/api/trips/generate",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({
          groupId,startDate,endDate,
          detailTripId:trip.id,planId,
          tripData:tripDataFor(trip),
          mode:nightOut?"night":"trip",
          // Empty: the server reads the evening's answers off the trip.
          nightPrefs:{},
          departureCity:departure?.city||null,
          departureAirport:departure?.airport||null,
        }),
      });
      const d=await r.json().catch(()=>({}));
      if(r.ok&&(d.itinerary||[]).length){
        rows=nightOut
          ?itineraryRows(d.itinerary,true,{startDate,endDate})
          :[...await awayRows(trip,{fixed:d.fixed,startDate,endDate,party:groupSizeOf(plan),solo:groupSizeOf(plan)<=1,from:departure?.city}),...itineraryRows(d.itinerary,false,{startDate,endDate})];
        updateGroup(groupId,g=>({...g,plans:g.plans.map(p=>p.id===planId?{...p,itinerary:rows}:p)}));
      }else{
        console.error("[pick] itinerary for the pick failed",r.status,d);
        toast(d.error||"Couldn't build the day-by-day plan — you can add days yourself");
      }
    }
    if(rows.length&&saveItineraryToServer)await saveItineraryToServer(planId,rows);
  }catch(e){
    console.error("[pick] itinerary for the pick failed",e);
    toast("Couldn't build the day-by-day plan — try again, or add days yourself");
  }
}

// How long after the ideas are found their days count as still being written.
// Three written in parallel take about a minute; ten is room for a slow one.
const DAYS_UNDER_WAY_MS=10*60*1000;

// ─── A group trip's ideas, voted on together ─────────────────────────────
// Every member sees the same saved ideas (plans.trip_options), votes on their
// own phone, and can change the vote until it closes. Vetoes are counted, and
// nobody is told whose. Most votes wins, and the server closes it
// (lib/vote-settle.ts). `mayPick` is only for somebody left on their own.
//
// Group trips only: somebody on their own picks straight from the cards.
function TripIdeas({planId,groupId,group,plan,toast,um,updateGroup,refreshGroup,saveItineraryToServer,departure,rev=0,enriching=0,enrichFailed=false,onRegenerate,onPicked}){
  const [v,setV]=useState(null);
  const [loadErr,setLoadErr]=useState(false);
  const [busy,setBusy]=useState(null);
  const [picking,setPicking]=useState(null);
  const [confirmNew,setConfirmNew]=useState(false);
  const load=async()=>{
    if(!planId||isTempId(planId))return;
    try{
      const r=await fetch(`/api/plans/${planId}/vote`);
      const d=await r.json().catch(()=>null);
      if(!r.ok||!d)throw new Error(d?.error||String(r.status));
      setV(d);setLoadErr(false);
    }catch(e){
      console.error("[tripIdeas] could not load the vote",e);
      setLoadErr(true);
    }
  };
  // Live while it is open: somebody else's vote, and the days of each idea
  // as they are written, arrive without anybody having to come back.
  useEffect(()=>pollWhileVisible(load,15000),[planId,rev]);
  // Picked while this was open — by the poll, or by a bell tapped on a phone
  // that loaded before the pick. The rest of the app still has the trip as
  // undecided, so it is brought up to date once, here.
  const refreshedOnPick=useRef(false);
  useEffect(()=>{
    if(!v?.decided||refreshedOnPick.current||!refreshGroup||!groupId)return;
    refreshedOnPick.current=true;
    refreshGroup(groupId);
  },[v?.decided,groupId]);

  if(!v){
    return(
      <div style={{padding:"16px 20px",fontSize:13,color:C.t2}}>
        {loadErr
          ?<>Couldn't load the ideas just now.{" "}
            <button onClick={load} style={{background:"none",border:"none",padding:0,color:C.accentText,fontWeight:600,cursor:"pointer",fontSize:13}}>Try again</button></>
          :"Loading the ideas…"}
      </div>
    );
  }
  const night=v.ideas?.mode==="night"||plan?.type==="restaurant";
  const kind=night?"ideas for the night":"trip ideas";
  if(!v.ideas){
    return(
      <div style={{padding:"16px 20px",fontSize:13,color:C.t2,lineHeight:1.6}}>
        {v.decided?"This one's decided — where it's going is at the top of the trip.":`No ${kind} have been found for this yet.`}
      </div>
    );
  }
  // The pick is made: no vote copy and no "you can change your vote" — where
  // it is going, and the way into the trip.
  if(v.decided){
    return(
      <div style={{padding:"8px 20px 30px"}}>
        <div style={{fontFamily:"var(--font-display)",fontSize:22,color:C.t1,marginBottom:6}}>
          {v.picked?`${v.picked} it is`:"The pick is made"}
        </div>
        <div style={{fontSize:13.5,color:C.t2,lineHeight:1.6,marginBottom:14}}>
          {v.result?.how==="price"?"The vote was a tie, so the cheaper one wins.":v.result?"It won the vote.":"The vote is closed."}
        </div>
        {onPicked&&<button className="bp" onClick={onPicked}>Open the trip</button>}
      </div>
    );
  }
  // In a runoff, only the tied ones are still in it.
  const options=(v.ideas.options||[]).filter(o=>!v.runoff||v.runoff.includes(o.title));
  const organiser=v.organiser;
  const counts=v.counts||{};
  // A vote is keyed by an idea's title; an evening is shown by its venues'
  // name once its days are written. One name per idea, everywhere here.
  const show=t=>shownTitle(options,t);
  const standings=options.map(o=>`${show(o.title)} ${counts[o.title]||0}`).join(" · ");
  const closed=v.status!=="voting"||v.decided;
  // Everybody else hears "your ideas are ready" the moment they are saved,
  // while the finder's phone is still writing each one's days. For the first
  // few minutes a missing day is one on its way, not one that never comes —
  // unless this is the finder's phone and it has already said it failed.
  const foundAt=Date.parse(v.ideas.foundAt||"");
  const daysUnderWay=Number.isFinite(foundAt)&&Date.now()-foundAt<DAYS_UNDER_WAY_MS;

  // The vote shows at once — the tick and the count move under the thumb —
  // and goes back, with a sentence saying so, if the server refuses it.
  const cast=async(o)=>{
    if(busy||closed||isTempId(planId))return;
    setBusy(o.title);
    haptic();
    const was=v;
    const before=v.myVote;
    setV(x=>{
      if(!x)return x;
      const c={...(x.counts||{})};
      if(before&&c[before]>0)c[before]-=1;
      c[o.title]=(c[o.title]||0)+1;
      return {...x,myVote:o.title,counts:c};
    });
    try{
      const r=await fetch(`/api/plans/${planId}/vote`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({option:o.title})});
      const d=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error(d.error||"");
      forgetNext(planId);
      toast(before?`Changed your vote to ${show(o.title)}`:`Voted for ${show(o.title)}`);
    }catch(e){
      console.error("[tripIdeas] vote failed",e);
      setV(was);
      toast({msg:revertWords(e.message,"your vote"),warn:true});
    }
    await load();
    setBusy(null);
  };
  const veto=async(o,on)=>{
    if(busy||closed||isTempId(planId))return;
    setBusy(o.title);
    try{
      const r=await fetch(`/api/plans/${planId}/vote`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({veto:o.title,on})});
      const d=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error(d.error||"That veto didn't save — try again");
      forgetNext(planId);
    }catch(e){console.error("[tripIdeas] veto failed",e);toast(e.message);}
    await load();
    setBusy(null);
  };
  const pick=async(o)=>{
    if(picking)return;
    setPicking(o.id);
    const ok=await pickTripIdea(o,{planId,groupId,plan,departure,updateGroup,refreshGroup,saveItineraryToServer,toast});
    if(ok)forgetNext(planId);
    setPicking(null);
    if(ok&&onPicked)onPicked();
    else if(!ok)load();
  };
  // Where it stands, said once, for who is reading it.
  const standing=v.everyoneVoted
    ?(v.leader
      ?`Everyone has voted — most votes: ${show(v.leader)}.`
      :v.tied.length?`Everyone has voted, and it's a tie between ${namesList(v.tied.map(show))}.`:"Everyone has voted.")
    // Who is still to vote is the faces below, not a second list of names.
    :`${v.voted} of ${v.members} have voted.`;
  // When it closes, on the reader's own clock.
  const closes=v.closesAt?new Date(v.closesAt).toLocaleString(undefined,{weekday:"short",hour:"numeric",minute:"2-digit"}):null;
  const when=closes?`It closes once the last vote is in, or ${closes}.`:"It closes once the last vote is in.";
  const next=v.mayPick
    ?(v.tied.length?"It's your call — pick the one the group goes with.":v.leader?`Pick ${show(v.leader)} to go with the vote, or any of them — it's your call.`:"Pick one when you're ready — the votes are here to help.")
    :v.runoff
      ?`It was a tie, so there's one more vote. ${when} If it's still a tie, the cheaper one wins.`
    :v.myVote
      ?`The votes so far: ${standings}. ${when} You can change your vote until then.`
      :`Vote for the one you want. Most votes wins. ${when}`;

  return(
    <div>
      <div style={{padding:"0 20px 14px"}}>
        <div style={{fontFamily:"var(--font-display)",fontSize:22,color:C.t1,marginBottom:6}}>
          {voteHeading({night,undecided:plan?.destStyle==="undecided",city:plan?.destinationCity})}
        </div>
        <div style={{fontSize:13.5,color:C.t1,lineHeight:1.6,marginBottom:4}}>{standing}</div>
        <div style={{fontSize:13,color:C.t2,lineHeight:1.6}}>{next}</div>
        {/* One face each, ✓ voted or grey — never for which. A grey face
            nudges that one person; the organiser can remind everyone. */}
        {!closed&&!v.everyoneVoted&&(
          <div style={{marginTop:10}}>
            <WaitFaces planId={planId} kind="vote" um={um} toast={toast} organiser={!!organiser?.isYou} rev={v.voted}/>
          </div>
        )}
        <div style={{fontSize:12,color:C.t3,marginTop:10,lineHeight:1.5}}>
          Shown as counts — Reach never lists who voted for or vetoed which.
        </div>
        {enriching>0&&(
          <div style={{display:"flex",alignItems:"center",gap:9,marginTop:10,fontSize:12.5,color:C.t2}}>
            <div style={{width:14,height:14,border:`2px solid ${C.accentText}`,borderTopColor:"transparent",borderRadius:"50%",animation:"spin .8s linear infinite"}}/>
            Writing the days for each, so everyone can see what they're voting on…
          </div>
        )}
        {enrichFailed&&enriching===0&&(
          <div style={{fontSize:12.5,color:C.t2,marginTop:10}}>
            ⚠️ Couldn't write the days for some of these. They're written for whichever one is picked.
          </div>
        )}
      </div>

      {options.map(o=>{
        const mine=v.myVote===o.title;
        const vetoed=(v.myVetoes||[]).includes(o.title);
        const n=counts[o.title]||0;
        const x=(v.vetoes||{})[o.title]||0;
        return(
          <TripIdeaCard key={o.id} trip={{...o,displayTitle:show(o.title)}} highlight={mine} nightOut={night}
            startDate={plan?.startDate} endDate={night?plan?.startDate:plan?.endDate}
            groupSize={(group?.memberIds||[]).length} enriching={enriching}
            noDaysNote={enriching>0||(daysUnderWay&&!enrichFailed)?"Days are being written — check back shortly.":"The days get written for whichever one is picked."}>
            <div style={{padding:"14px 18px"}}>
              <div style={{fontSize:12.5,color:C.t2,marginBottom:10}}>
                {plural(n,"vote")}{x>0?` · ${plural(x,"veto","vetoes")}`:""}{v.leader===o.title?" · most votes":""}
              </div>
              {!closed&&(
                <div style={{display:"flex",gap:8,marginBottom:v.mayPick?8:0}}>
                  {v.vetoesAvailable&&(
                    <button disabled={!!busy||mine} onClick={()=>veto(o,!vetoed)}
                      style={{flex:1,padding:"12px 8px",borderRadius:12,border:"1px solid rgba(239,68,68,.4)",
                        background:vetoed?"rgba(239,68,68,.18)":"rgba(239,68,68,.08)",color:C.red,fontSize:13,fontWeight:600,
                        cursor:busy||mine?"default":"pointer",opacity:mine?.5:1}}>
                      {busy===o.title?"…":vetoed?"Vetoed · undo":"Veto"}
                    </button>
                  )}
                  {/* Not beside your own veto: voting for what you just ruled
                      out is a contradiction to offer. "Vetoed · undo" is the
                      way back. */}
                  {!vetoed&&<button disabled={!!busy||mine} onClick={()=>cast(o)}
                    style={{flex:1,padding:"12px 8px",borderRadius:12,border:"1px solid "+(mine?C.accentText:C.border),
                      background:mine?C.accentDim:"none",color:mine?C.accentText:C.t2,fontSize:13,fontWeight:600,
                      cursor:busy||mine?"default":"pointer"}}>
                    {mine?"✓ Your vote":v.myVote?"Change vote to this":"Vote for this"}
                  </button>}
                </div>
              )}
              {v.mayPick&&!closed&&(
                <button className="bp" disabled={!!picking} onClick={()=>pick(o)}>
                  {picking===o.id?"Picking…":`Pick ${show(o.title)}`}
                </button>
              )}
            </div>
          </TripIdeaCard>
        );
      })}
      {ideasShowClimate(options)&&<ClimateCitation style={{padding:"0 20px 14px"}}/>}

      {v.mayRegenerate&&!closed&&onRegenerate&&(
        <div style={{padding:"0 20px 40px"}}>
          {confirmNew?(
            <div style={{padding:14,background:C.amberDim,border:`1px solid ${C.amber}`,borderRadius:14}}>
              <div style={{fontSize:13,color:C.t1,lineHeight:1.5,marginBottom:10}}>
                Three different ideas replace these for everyone, and everybody's votes and vetoes are cleared.
              </div>
              <div style={{display:"flex",gap:8}}>
                <button className="bp" style={{flex:1}} onClick={()=>{setConfirmNew(false);onRegenerate();}}>Get three different ideas</button>
                <button className="bs" style={{flex:1}} onClick={()=>setConfirmNew(false)}>Keep these</button>
              </div>
            </div>
          ):(
            <button className="bs" style={{width:"100%"}} onClick={()=>setConfirmNew(true)}>↺ Get three different ideas</button>
          )}
        </div>
      )}
    </div>
  );
}

// Calling a plan off: the way out of a plan that is not going to happen.
//
// A group plans one trip and one night out at a time, so a plan stuck
// waiting — one member who never answers, a vote nobody closes — used to
// hold the whole group, with nothing anybody could press. It is done for
// everybody, so it is the organiser's (lib/trip-vote.ts, isOrganiser — the
// server holds the same line). Everyone else is told who can, rather than
// shown a button that would be refused.
function CallOffPlan({plan,group,me,um,updatePlanOnServer,updateGroup,toast,onDone,label="Call this one off",explain=false}){
  const [confirming,setConfirming]=useState(false);
  const [busy,setBusy]=useState(false);
  if(!plan||!group||isTempId(plan.id))return null;
  if(plan.status!=="planning"&&plan.status!=="voting")return null;
  const solo=(group.memberIds||[]).length<=1;
  const kind=planKind(plan.type)==="night"?"night out":"trip";
  const named=plan.title&&plan.title!=="Where next?"?plan.title:`this ${kind}`;
  if(!solo&&!isOrganiser({role:group.role,createdBy:plan.createdBy,userId:me})){
    // Said only where a plan can be stuck: still deciding where it goes —
    // or where somebody is being asked to call it off to start another.
    if(plan.destStyle!=="undecided"&&!explain)return null;
    const who=String(um?.[plan.createdBy]?.name||"").trim().split(/\s+/)[0]||"whoever set it up";
    return(
      <div style={{fontSize:12,color:C.t3,lineHeight:1.5,marginTop:14,textAlign:"center"}}>
        If this {kind} isn't going to happen, {who} or a group admin can call it off.
      </div>
    );
  }
  const callOff=async()=>{
    if(busy)return;
    haptic();
    setBusy(true);
    try{
      const ok=await updatePlanOnServer(plan.id,{status:"cancelled"});
      if(ok!==true)return;
      updateGroup(group.id,g=>({...g,plans:g.plans.map(p=>p.id===plan.id?{...p,status:"cancelled"}:p)}));
      toast(`Called off ${named}`);
      onDone?.();
    }finally{setBusy(false);setConfirming(false);}
  };
  if(!confirming)return(
    <button className="bs" style={{marginTop:14,color:C.red,borderColor:C.redDim}} onClick={()=>setConfirming(true)}>
      {label}
    </button>
  );
  return(
    <div style={{marginTop:14,padding:"12px 14px",background:C.s2,border:`1px solid ${C.border}`,borderRadius:14}}>
      <div style={{fontSize:13,color:C.t1,lineHeight:1.55,marginBottom:10}}>
        {solo
          ?`Call off ${named}? It won't go ahead, and you can start another.`
          :`Call off ${named} for everyone in ${group.name}? We'll tell the others it's off, nobody will need to answer or vote on it, and the group can start another.`}
      </div>
      <div style={{display:"flex",gap:8}}>
        <button className="bs" style={{flex:1}} disabled={busy} onClick={()=>setConfirming(false)}>Keep it</button>
        <button className="bs" style={{flex:1,color:C.red,borderColor:C.redDim}} disabled={busy} onClick={callOff}>
          {busy?"Calling it off…":"Call it off"}
        </button>
      </div>
    </div>
  );
}

// A group trip waits on everybody. The owner's rule: group trip quizzes
// wait on each other, so that every option is built from everybody's input.
// So for a group, the organiser's answers do not go straight to the model —
// they create the trip (no destination yet), everybody else is asked the
// same questions, and "Find our trips" opens once they all have. `planId`
// is that trip, when this screen is opened to wait on it or to find its
// options. A solo trip has nobody to wait for and works as it always has.
function GroupTripScreen({onBack,groupId,groups,updateGroup,toast,push,userLocation,departure,setPlaceOverride,saveDeparture,savePlanToServer,saveItineraryToServer,planId=null,me,um,updatePlanOnServer,refreshGroup,regenerate=false,find=false,askReconnection=false,user=null}){
  const group=groups.find(g=>g.id===groupId);
  // The newest plan on this group is the one whose answers are still live —
  // it is what the person filled in a moment ago on the way here.
  // The newest trip, by when it was made. The last item in the list was
  // taken as the latest, and the list comes back newest-first — so it was
  // the OLDEST, and its answers were offered as this group's latest.
  const latestPlan=[...(group?.plans||[])]
    .filter(p=>p.status!=="cancelled"&&p.destStyle!=="undecided")
    .sort((a,b)=>String(b.createdAt||"").localeCompare(String(a.createdAt||"")))[0]||null;
  // 0 the quiz · "wait" everybody's answers · 1 finding · 2 the options
  const [step,setStep]=useState(planId?"wait":0);
  // The group trip these options are for, once it exists.
  const [waitPlanId,setWaitPlanId]=useState(planId||null);
  // Who has answered for it — names and a yes or no, never what they said.
  const [answered,setAnswered]=useState(null);
  const [answeredErr,setAnsweredErr]=useState(false);
  const [starting,setStarting]=useState(false);
  // State alone does not stop a double-tap: both taps run before the
  // re-render that would disable the button, and each would make a trip and
  // email the whole group. A ref is set synchronously, on the first tap.
  const startingRef=useRef(false);
  const [asking,setAsking]=useState(false);
  const [askNote,setAskNote]=useState(null);
  // Seconds until "Nudge them by email" can go again. The server holds the
  // same minute (lib/nudge); this is so the button says so rather than being
  // pressed into a refusal.
  const [nudgeWait,setNudgeWait]=useState(0);
  useEffect(()=>{
    if(nudgeWait<=0)return;
    const t=setTimeout(()=>setNudgeWait(w=>Math.max(0,w-1)),1000);
    return()=>clearTimeout(t);
  },[nudgeWait]);
  // Whether the last refusal was the trip waiting on somebody — a 409 whose
  // body says who (`waitingOn`). Only that one is re-said in the reader's
  // own words; every other refusal, 409s included ("This trip was called
  // off.", "Somebody has already picked where this trip goes."), is shown as
  // the server sent it, whatever the client's own read of who has answered.
  const [errorWaits,setErrorWaits]=useState(false);
  const [startDate,setStartDate]=useState("");
  const [endDate,setEndDate]=useState("");
  const [budget,setBudget]=useState("");
  const [trips,setTrips]=useState(null);
  // Bumped when the saved ideas have changed under the vote — new ones
  // found, or their days written — so the vote reloads now, not on its poll.
  const [ideasRev,setIdeasRev]=useState(0);
  const [generating,setGenerating]=useState(false);
  const [error,setError]=useState(null);
  const [tripPrefs,setTripPrefs]=useState({});
  const [memberStatus,setMemberStatus]=useState({}); // {userId: {name,quizDone,avatar}}
  const [loadingStatus,setLoadingStatus]=useState(false);

  useEffect(()=>{if(step===0)setError(null);},[step]);

  // Load quiz completion status for all members
  useEffect(()=>{
    if(!group)return;
    // Live while it is on screen: every 15 seconds, paused in a hidden tab.
    return pollWhileVisible(loadMemberStatus,15000);
  },[groupId]);

  const loadMemberStatus=async()=>{
    setLoadingStatus(true);
    try{
      const res=await fetch("/api/groups/"+groupId+"/quiz-status");
      if(res.ok){
        const data=await res.json();
        setMemberStatus(data.members||{});
      }else console.error("[groupTrip] quiz-status returned",res.status);
    }catch(e){console.error("[groupTrip] quiz-status failed",e);}
    setLoadingStatus(false);
  };

  const loadAnswered=async(id)=>{
    if(!id||isTempId(id))return;
    try{
      const r=await fetch(`/api/plans/${id}/readiness`);
      if(!r.ok)throw new Error(String(r.status));
      const d=await r.json();
      // No report is not "everyone has answered": the button stays shut.
      setAnswered(d.preferences||null);
      setAnsweredErr(!d.preferences);
    }catch(e){
      console.error("[groupTrip] could not check who has answered",e);
      setAnsweredErr(true);
    }
  };
  // Live while somebody is looking at the wait, so the last person answering
  // opens the button without anybody having to come back.
  useEffect(()=>{
    if(step!=="wait"||!waitPlanId)return;
    return pollWhileVisible(()=>loadAnswered(waitPlanId),15000);
  },[step,waitPlanId]);

  const membersList=Object.values(memberStatus);
  const completedCount=membersList.filter(m=>m.quizDone).length;
  const rawTotal=membersList.length||group?.memberIds?.length||1;
  const isSolo=rawTotal<=1;
  const totalCount=isSolo?1:rawTotal;
  const allComplete=isSolo||(completedCount>=totalCount&&totalCount>0);
  const readyPercent=isSolo?100:totalCount>0?Math.round((completedCount/totalCount)*100):0;

  // Every hook in a component has to run on every render, so these live above
  // the guard below rather than beside the code that uses them.
  const [buildingItinerary,setBuildingItinerary]=useState(null);
  const [enriching,setEnriching]=useState(0);
  // Which shape the group chose on the date page. A night out is saved as one
  // evening, with no flights and no hotel to pay for.
  const [nightOut,setNightOut]=useState(false);
  // The itinerary is a second request. Without the night's own answers it
  // would plan the evening blind — and without the mode it recomputed nights
  // from two identical dates, got zero, and asked for a zero-day itinerary.
  const [nightAnswers,setNightAnswers]=useState({});
  const [enrichFailed,setEnrichFailed]=useState(false);
  // Opened from the Vote tab's "Get three different ideas": ask once, as
  // soon as the trip is here. Above the guard, because it is a hook.
  const regenAsked=useRef(false);
  useEffect(()=>{
    if(!regenerate||regenAsked.current)return;
    const wp=(group?.plans||[]).find(p=>p.id===waitPlanId);
    if(!wp||wp.status!=="voting")return;
    regenAsked.current=true;
    findOurTrips(wp,{regenerate:true});
  },[regenerate,group,waitPlanId]);
  // Opened from "Find them →": that tap was the ask, so finding starts here
  // rather than behind a second "Find our trips" on the wait. Only once
  // everybody's answers are read in and all there — the same gate as the
  // button, so it never starts what the button would refuse.
  const findAsked=useRef(false);
  useEffect(()=>{
    if(!find||findAsked.current||step!=="wait"||generating)return;
    const wp=(group?.plans||[]).find(p=>p.id===waitPlanId);
    if(!wp||wp.destStyle!=="undecided"||wp.status==="voting")return;
    const ms=answered?.members||[];
    // A plan for one waits on nobody: readiness says so (solo, allReady).
    // It was skipped here, and "Find them →" on a solo plan opened a locked
    // "Find our trips" under "Everyone answers first" — a wall with nothing
    // behind it (QA walk, 2026-11-05).
    const ready=isSolo?(!!answered&&answered.allReady!==false):(ms.length>0&&ms.every(m=>m.answered));
    if(!ready)return;
    findAsked.current=true;
    findOurTrips(wp);
  },[find,step,answered,group,waitPlanId,generating,isSolo]);

  // One trip and one night out wait on everyone at a time, and the server
  // refuses a second of either — while the one waiting is still on by its
  // dates (lib/trip-vote.ts, waitingTripIn: the same rule the server reads).
  // A night out left in "voting" past its date blocks nothing.
  const waitingOf=kind=>{
    if(!group)return null;
    const id=waitingTripIn((group.plans||[]).filter(p=>!isTempId(p.id)).map(p=>({
      id:p.id,type:p.type||"trip",destination_style:p.destStyle,status:p.status,
      start_date:p.startDate||null,end_date:p.endDate||null,created_at:p.createdAt||null,
    // The server's "today" — the earliest calendar day anywhere — so the two
    // agree: local today called yesterday's plan over at midnight while the
    // server still treated it as waiting.
    })),{type:kind,today:dayWhere(-180)});
    return id?(group.plans||[]).find(p=>p.id===id)||null:null;
  };
  // What somebody is told about a plan already being decided: that it is,
  // and the way out of it — never only "wait", when the wait may be one
  // member who is never going to answer.
  // `here`: said on the plan itself, where "call it off" is a button below.
  const wayOut=(w,here=false)=>{
    if(isOrganiser({role:group?.role,createdBy:w?.createdBy,userId:me}))
      return here
        ?"The group votes once the ideas are in — or call it off below and start another."
        :"The group votes on it once the ideas are in — or open it to call it off and start another.";
    const who=String(um?.[w?.createdBy]?.name||"").trim().split(/\s+/)[0]||"whoever set it up";
    return `Once it's decided, or ${who} calls it off, you can start another.`;
  };
  const waitingNote=w=>`${group.name} already has a ${w?.type==="restaurant"?"night out":"trip"} being decided. ${wayOut(w)}`;
  const openWaiting=w=>{
    setNightOut(w.type==="restaurant");
    setWaitPlanId(w.id);
    setStep("wait");
  };

  // Found before the quiz when nothing can be started: a trip and a night
  // out both being decided. With only one, the other kind is still open —
  // the quiz says which is taken where the kind is chosen.
  const checkedWaiting=useRef(false);
  useEffect(()=>{
    if(checkedWaiting.current||planId||step!==0||!group)return;
    if((group.memberIds||[]).length<=1)return;
    checkedWaiting.current=true;
    const wTrip=waitingOf("trip"), wNight=waitingOf("restaurant");
    if(!wTrip||!wNight)return;
    openWaiting(wTrip);
    toast(`${group.name} already has a trip and a night out being decided — here's the trip. ${wayOut(wTrip,true)}`);
  },[group,planId,step]);

  if(!group)return <NotLoaded what="This group" onBack={onBack}/>;

  // `extra` carries what a night out needs and a trip does not: which shape of
  // plan this is, and the two answers the taste quiz cannot already supply.
  const generate=async(sd,ed,bud,prefs={},extra={},retrying=false)=>{
    setNightOut(extra.mode==="night");
    setNightAnswers(extra.nightPrefs||{});
    setEnrichFailed(false);
    setStep(1);setGenerating(true);setError(null);setErrorWaits(false);
    // Where a failure lands: back on the wait for a group trip, back on the
    // quiz otherwise. Either way with the reason on the screen.
    const back=extra.planId?"wait":0;
    let answered=false; // as in TripPicks: after an answer, a throw is ours
    try{
      const res=await fetch("/api/trips/generate",{
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({
          groupId,
          startDate:sd||startDate,
          endDate:ed||endDate,
          budgetPerPerson:parseInt(bud||budget)||null,
          departureCity:departure?.city||null,
          departureAirport:departure?.airport||null,
          // What they wrote about the trip; the server leads on it, and reads a place out of it.
          goalBlurb:prefs?.goalBlurb||null,
          userLat:userLocation?.lat||null,
          userLng:userLocation?.lng||null,
          nightPlace:userLocation?.city||userLocation?.formatted||null, // "Out around …", for an evening
          tripPrefs:prefs,
          mode:extra.mode||"trip",
          nightPrefs:extra.nightPrefs||{},
          planId:extra.planId||null, // a group trip: waits for, and is built from, everybody's answers
          regenerate:extra.regenerate===true, // the organiser swapping the saved ideas for three new ones
          withAnswered:extra.withAnswered===true, // organiser going ahead with who has answered; the server checks
        }),
      });
      answered=true;
      if(res.ok){
        const data=await res.json();
        if(extra.planId&&data.shared&&data.trips?.length){
          // Saved on the trip, and the vote is open: everybody sees these
          // same ideas on their own phone. `saved` means they were already
          // there (somebody else found them, or found them first), so
          // nothing more is built.
          updateGroup(groupId,g=>({...g,plans:g.plans.map(p=>p.id===extra.planId
            ?{...p,status:"voting",hasIdeas:true,options:data.trips.map(t=>t.title)}:p)}));
          setTrips(null);
          setStep("wait");
          setIdeasRev(r=>r+1);
          if(data.saved)toast(`These are the ${extra.mode==="night"?"ideas for the night":"trip ideas"} the group is voting on`);
          else enrichWithItineraries(data.trips,sd||startDate,ed||endDate,extra);
          return;
        }
        if(data.trips&&data.trips.length>0){
          setTrips(data.trips);
          setStep(2);
          // People are voting on where to spend a week and a lot of money.
          // Showing three destination names and asking them to choose is not
          // enough information to choose with, so every option arrives with
          // its days already written. Three calls in parallel cost the same
          // wall-clock as one, and picking a winner is then instant rather
          // than another half-minute of waiting.
          enrichWithItineraries(data.trips,sd||startDate,ed||endDate,extra);
        }else{
          setError("No trips returned — try different dates or budget");
          setStep(back);
        }
      }else{
        const err=await res.json().catch(()=>({}));
        const msg=err.error||"Generation failed";
        // Auto-retry once on parse failures. This passed `true` where the
        // extras go, so a retried night out came back as a trip.
        if(!retrying&&(msg.includes("parsing")||msg.includes("parse"))){
          setGenerating(false);
          setTimeout(()=>generate(sd,ed,bud,prefs,extra,true),1000);
          return;
        }
        // The server's words as they are: it already says when the problem
        // is on our side, and "try again" on top of a 503 that said so is
        // two answers. "Find our trips" under it is the way to try again.
        setError(msg);setErrorWaits(waitRefusal(res.status,err));
        setStep(back);
        // Somebody's answers were taken back, or the list moved: show the
        // server's own view of who it is waiting on.
        if(extra.planId)loadAnswered(extra.planId);
        // Somebody picked while this was being asked: show what stands.
        if(extra.planId&&err.alreadyDecided&&refreshGroup)refreshGroup(groupId);
      }
    }catch(e){
      console.error("[trip] finding trips failed",e);
      setError(answered?OUR_SIDE:"Couldn't reach Reach — check your connection.");setErrorWaits(false);
      setStep(extra.planId?"wait":0);
    }finally{setGenerating(false);}
  };

  // Vote and Veto used to live here, on this phone only: they counted on the
  // screen of whoever found the trips and nowhere else, and whoever tapped
  // "Pick this" first decided for the group. A group's ideas are now saved
  // on the trip and voted on by everyone (TripIdeas); somebody on their own
  // just picks.


  // Writes the day-by-day plan for every option, in parallel, and attaches it
  // to the trip it belongs to.
  // `extra` is what generate was called with. Read from there rather than
  // from state, which has not re-rendered yet when this runs.
  const enrichWithItineraries=async(list,sd,ed,extra={})=>{
    const night=extra.mode?extra.mode==="night":nightOut;
    setEnriching(list.length);
    const results=await Promise.all(list.map(async trip=>{
      try{
        const r=await fetch("/api/trips/generate",{
          method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({
            groupId,startDate:sd||null,endDate:ed||null,
            detailTripId:trip.id,
            // The city and country too, as pickTripIdea sends them: the days
            // are written from the place's verified venues and its weather,
            // and both are looked up by the place, not the display name.
            tripData:{destination:trip.destination,vibe:trip.vibe,costs:trip.costs,city:trip.city,country_code:trip.country_code},
            mode:night?"night":"trip",
            nightPrefs:night?(extra.nightPrefs||nightAnswers):{},
            departureCity:departure?.city||null,
            departureAirport:departure?.airport||null,
            // The days of each option are written from everybody's answers
            // too, not only the options themselves.
            planId:extra.planId||null,
          }),
        });
        if(!r.ok){
          const err=await r.json().catch(()=>({}));
          console.error("[groupTrip] itinerary failed for",trip.destination,err);
          // Three options with nothing behind them is not something to leave
          // somebody to discover by tapping each one.
          setEnrichFailed(true);
          return null;
        }
        const d=await r.json();
        // For an evening, the server names it from the venues it holds.
        return d.itinerary?{itinerary:d.itinerary,title:d.title||null}:null;
      }catch(e){
        console.error("[groupTrip] itinerary failed for",trip.destination,e);
        return null;
      }
    }));
    setTrips(prev=>(prev||[]).map((t,i)=>results[i]?{...t,itinerary:results[i].itinerary,venueTitle:results[i].title||null}:t));
    setEnriching(0);
    // A group's days were saved onto its ideas by the server; show them.
    if(extra.planId)setIdeasRev(r=>r+1);
  };

  const selectTrip=async(trip)=>{
    // Re-entry here cost twice: a duplicate plan and a second itinerary
    // generation, which is a paid model call.
    if(buildingItinerary)return;
    // A group trip already exists — everybody answered against it. Picking
    // gives it a destination rather than making a second plan beside it.
    if(waitPlanId)return pickForGroupTrip(trip);
    // Save plan immediately with placeholder itinerary
    const np={
      id:"p"+Date.now(),
      // The name the evening's own venues give it, when there is one — never
      // a title that names places the plan does not go to.
      title:trip.venueTitle||trip.destination,
      status:"approved",
      dates:nightOut?formatDates(startDate):formatDates(startDate,endDate),
      startDate:startDate||null,
      // One evening starts and ends on the same day. Leaving a return date on
      // it would put "5 nights" on a dinner.
      endDate:nightOut?(startDate||null):(endDate||null),
      budget:ideaPerPerson(trip),
      // The place in the two parts a provider can search on. "Moab, Utah,
      // USA" is for reading; a hotel API wants the city and the country.
      destinationCity:trip.city||null,
      destinationCountry:trip.country_code||null,
      // The database allows trip, restaurant, concert and weekend. A night out
      // is closest to restaurant until a migration adds one of its own.
      type:nightOut?"restaurant":"trip",
      participants:group.memberIds||[],
      itinerary:[],
      votes:{},options:[],
      // Carried onto the plan so it survives the choosing. This is what the
      // readiness gate counts and what a later regeneration should start
      // from — the sentence that explains why this trip exists.
      goalBlurb:tripPrefs?.goalBlurb||null,
      // The organiser's own answers for this trip. They answered the quiz to
      // get here, so they have had their say and should not be asked again.
      tripAnswers:tripPrefs||null,
      soloMode:(group.memberIds||[]).length<=1,
      aiGenerated:true,aiData:trip,
    };
    const live=activePlanIn(group,np.type);
    if(live){
      toast(alreadyPlanningLine(live,group));
      push("planDetail",{planId:live.id,groupId});
      return;
    }
    updateGroup(groupId,g=>({...g,plans:[...g.plans,np]}));
    toast(trip.destination+" saved! Building itinerary… ✨");
    // Refused by the server (the group read here was stale): open theirs and
    // stop, rather than building days onto a copy that was taken off.
    let other=null;
    const _sp2=savePlanToServer?savePlanToServer(groupId,np,{onOneActive:id=>{other=id;}}):Promise.resolve(null);
    const refused=()=>{
      if(!other)return false;
      setBuildingItinerary(null);
      push("planDetail",{planId:other,groupId});
      return true;
    };

    // Fetch full itinerary in background
    setBuildingItinerary(trip.id);
    // Declared out here because the navigation after the catch needs it.
    let realId=np.id;
    try{
      // Already written while they were deciding, so picking a winner is
      // instant rather than another half-minute of waiting.
      if(trip.itinerary?.length){
        realId=await _sp2.catch(()=>null)||np.id;
        if(refused())return;
        // No airfare and no hotel on an evening out.
        // The evening is the plan. The day around it is an offer, kept off
        // the itinerary until somebody asks for it — "let's make a day of
        // it" — because a night out answered with a whole day is the app
        // deciding how long somebody's evening is.
        const rows=nightOut
          ?itineraryRows(trip.itinerary,true,{startDate,endDate})
          :[...await awayRows(trip,{startDate,endDate,party:(group.memberIds||[]).length,solo:(group.memberIds||[]).length<=1,from:departure?.city}),...itineraryRows(trip.itinerary,false,{startDate,endDate})];
        const offeredDay=nightOut?daytimeRows(trip.itinerary,{startDate,endDate}):[];
        updateGroup(groupId,g=>({...g,plans:g.plans.map(p=>(p.id===realId||p.id===np.id)?{...p,itinerary:rows,dayOffer:offeredDay}:p)}));
        if(saveItineraryToServer)await saveItineraryToServer(realId,rows);
        setBuildingItinerary(null);
        push("planDetail",{planId:realId,groupId});
        return;
      }
      const res=await fetch("/api/trips/generate",{
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({
          groupId,
          startDate,endDate,
          detailTripId:trip.id,
          tripData:tripDataFor(trip),
          mode:nightOut?"night":"trip",
          nightPrefs:nightOut?nightAnswers:{},
          departureCity:departure?.city||null,
          departureAirport:departure?.airport||null,
        }),
      });
      // The plan's real id has to be in hand before the itinerary can be
      // attached to it. This used to fire and forget, then write the days into
      // local state against the temporary "p1234" id the server had already
      // replaced — so the itinerary belonged to a plan that no longer existed
      // and was never saved anywhere.
      realId=await _sp2.catch(()=>null)||np.id;
      if(refused())return;
      if(res.ok){
        const data=await res.json();
        const itinerary=nightOut
          ?itineraryRows(data.itinerary,true,{startDate,endDate})
          :[...await awayRows(trip,{fixed:data.fixed,startDate,endDate,party:(group.memberIds||[]).length,solo:(group.memberIds||[]).length<=1,from:departure?.city}),...itineraryRows(data.itinerary,false,{startDate,endDate})];
        if(itinerary.length){
          updateGroup(groupId,g=>({...g,plans:g.plans.map(p=>(p.id===realId||p.id===np.id)?{...p,itinerary}:p)}));
          if(saveItineraryToServer)await saveItineraryToServer(realId,itinerary);
          toast(`${plural(data.itinerary.length,"day","days")} planned for ${trip.destination} 🗺️`);
        }else{
          console.error("[groupTrip] itinerary came back empty",{planId:realId});
          toast("Couldn't build the day-by-day plan — you can add days yourself");
        }
      }else{
        const err=await res.json().catch(()=>({}));
        console.error("[groupTrip] itinerary request failed",err);
        toast(err.error||"Couldn't build the day-by-day plan");
      }
    }catch(e){console.error("Itinerary generation failed",e);toast("Couldn't build the day-by-day plan — try again, or add days yourself");}
    setBuildingItinerary(null);
    push("planDetail",{planId:realId,groupId});
  };

  // Picking one of a group trip's ideas — only reached here when the ideas
  // could not be saved for the group (before sql/trip-options-2026-09-23.sql)
  // and only offered to somebody on their own: in a group the vote decides.
  const pickForGroupTrip=async(trip)=>{
    const id=waitPlanId;
    setBuildingItinerary(trip.id);
    const wp=(group.plans||[]).find(p=>p.id===id)||{type:nightOut?"restaurant":"trip",startDate,endDate};
    const ok=await pickTripIdea(trip,{planId:id,groupId,plan:wp,departure,updateGroup,refreshGroup,saveItineraryToServer,toast});
    setBuildingItinerary(null);
    if(ok)push("planDetail",{planId:id,groupId});
  };

  // What the trip is called in a sentence. "Where next?" is a fine title on
  // a card and a strange one after "Say what you want from".
  const tripName=p=>!p||!p.title||p.title==="Where next?"
    ?(p?.type==="restaurant"?`${group.name}'s next night out`:`${group.name}'s next trip`)
    :p.title;

  // The organiser has answered. For a group, that makes the trip — with no
  // destination yet — and asks everybody else the same questions. Nothing is
  // sent to the model until all of them have answered.
  const startGroupTrip=async(dates,tripBudget,prefs,extra={})=>{
    if(startingRef.current)return;
    startingRef.current=true;
    setStarting(true);setError(null);
    try{await startingGroupTrip(dates,tripBudget,prefs,extra);}
    finally{startingRef.current=false;setStarting(false);}
  };
  const startingGroupTrip=async(dates,tripBudget,prefs,extra={})=>{
    const night=extra.mode==="night";
    const goal=(prefs?.goalBlurb||"").trim();
    // Their own words, cut at a word, or nothing pretending to be a place.
    const title=goal
      ?(goal.length>60?goal.slice(0,60).replace(/\s+\S*$/,"")+"…":goal)
      :"Where next?";
    const budgetNum=parseInt(tripBudget)||null;
    // Exactly what every other member's answers look like, so the reader
    // on the server treats the organiser's the same as theirs.
    const stored={...prefs,budgetPerPerson:budgetNum,
      ...(night?{nightTime:extra.nightPrefs?.time||null,nightTimeOf:extra.nightPrefs?.time?(extra.nightPrefs.timeOf||"start"):null}:{})};
    const np={
      id:"p"+Date.now(),title,status:"planning",
      dates:night?formatDates(dates.start):formatDates(dates.start,dates.end),
      startDate:dates.start||null,
      endDate:night?(dates.start||null):(dates.end||null),
      budget:budgetNum||0,
      type:night?"restaurant":"trip",
      participants:group.memberIds||[],
      itinerary:[],votes:{},options:[],
      destStyle:"undecided",
      goalBlurb:goal||null,tripAnswers:stored,
      soloMode:false,
    };
    updateGroup(groupId,g=>({...g,plans:[...g.plans,np]}));
    // One group trip waits on everyone at a time. If this group already has
    // one, the server says which, and that is the trip to open — its wait,
    // or its vote if the ideas are in — rather than a second set of the
    // same questions.
    let alreadyWaiting=null;
    // A plan of this kind already being planned, decided or not: that one
    // opens, as a plan (the server's one-active rule).
    let oneActive=null;
    const realId=savePlanToServer?await savePlanToServer(groupId,np,{quiet:true,onAlreadyWaiting:id=>{alreadyWaiting=id;},onOneActive:id=>{oneActive=id;}}):null;
    if(oneActive){
      updateGroup(groupId,g=>({...g,plans:g.plans.filter(p=>p.id!==np.id)}));
      setGenerating(false);setStep(0);
      push("planDetail",{planId:oneActive,groupId});
      return;
    }
    if(alreadyWaiting){
      // This one was never made: it goes from the screen whatever the
      // refresh below manages.
      updateGroup(groupId,g=>({...g,plans:g.plans.filter(p=>p.id!==np.id)}));
      const plans=refreshGroup?await refreshGroup(groupId):null;
      // The trip that is waiting says what it is, not this request: a night
      // out started while a trip is being decided opens the trip, as a trip.
      const w=(plans||[]).find(p=>p.id===alreadyWaiting)||(group.plans||[]).find(p=>p.id===alreadyWaiting);
      const wNight=w?w.type==="restaurant":night;
      setNightOut(wNight);
      setWaitPlanId(alreadyWaiting);
      setStep("wait");
      toast(w
        ?`${group.name} already has a ${wNight?"night out":"trip"} being decided, so what you just filled in wasn't used — here it is. ${wayOut(w,true)}`
        :`${group.name} already has a ${wNight?"night out":"trip"} being decided, so what you just filled in wasn't used — here's that one.`);
      return;
    }
    if(!realId||isTempId(realId)){
      // A group trip that only exists on this phone cannot be answered by
      // anybody else, so it is not left on the screen looking as if it can.
      updateGroup(groupId,g=>({...g,plans:g.plans.filter(p=>p.id!==np.id)}));
      setError(`Couldn't start this ${night?"night out":"trip"} for the group — nothing was saved or sent. Try again.`);
      return;
    }
    // Their own answers, recorded against the trip the same way everybody
    // else's are. Creating the plan tries this too and never fails over it;
    // this is the one that says so when it does not land.
    try{
      const r=await fetch(`/api/plans/${realId}/preferences`,{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({summary:goal||null,answers:stored}),
      });
      if(r.ok)forgetNext(realId);
      if(!r.ok){
        console.error("[groupTrip] organiser answers not saved",r.status);
        toast("Your answers didn't save — answer again from the next screen");
      }
    }catch(e){
      console.error("[groupTrip] organiser answers not saved",e);
      toast("Your answers didn't save — answer again from the next screen");
    }
    setStartDate(dates.start||"");
    setEndDate(night?(dates.start||""):(dates.end||""));
    setBudget(tripBudget||"");
    setTripPrefs(prefs);
    setNightOut(night);
    setNightAnswers(extra.nightPrefs||{});
    setWaitPlanId(realId);
    setStep("wait");
    // Ask the others, once, now.
    askTheOthers(realId);
  };

  // Emails whoever has not answered. Said exactly as it went: how many were
  // emailed, or that email is not on, with the link to share by hand beside
  // it either way.
  const askTheOthers=async(id)=>{
    if(asking||nudgeWait>0||!id||isTempId(id))return;
    setAsking(true);
    try{
      const r=await fetch(`/api/plans/${id}/notify`,{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({kind:"prefs"}),
      });
      const d=await r.json().catch(()=>({}));
      if(r.status===429){
        // Somebody (maybe this person, a moment ago) already nudged them.
        // The server's own wait, whole: one person's twelve hours (lib/
        // nudge.ts) is hours, and this once said "a minute" at most.
        setNudgeWait(retryAfter(d));
        setAskNote(d.error||"They were nudged lately — try again later.");
        setAsking(false);
        return;
      }
      if(!r.ok)throw new Error(d.error||"Couldn't nudge them just now.");
      if(d.notified)setNudgeWait(60);
      // Said only the ways it went: "in their Reach notifications" when the
      // bell was written (inApp), never because a phone push got through.
      setAskNote(askNoteFor(d));
    }catch(e){
      console.error("[groupTrip] could not ask the others",e);
      setAskNote(`${e.message} Pass the link on to them instead.`);
    }
    setAsking(false);
  };
  const shareAnswerLink=(id,night)=>{
    const where=typeof window!=="undefined"?window.location.origin:"";
    const link=`${where}/home?answer=${encodeURIComponent(id)}`;
    const kind=night?"night out":"trip";
    const msg=`We're planning a ${kind} on Reach, and it waits for everyone's answers before it finds anywhere. Say what you want from it: ${link}`;
    if(navigator.share){navigator.share({title:`Say what you want from this ${kind}`,text:msg}).catch(()=>{});}
    else{navigator.clipboard?.writeText(msg);toast("Copied — paste away");}
  };

  // Everybody has answered: the options, from all of them. Dates, budget and
  // kind come from the trip itself, so any member can press this.
  // With `regenerate`, the organiser asking for three different ideas in
  // place of the saved ones, which clears everybody's votes. Without it, a
  // trip that already has ideas shows those — the server builds nothing.
  const findOurTrips=(p,opts={})=>{
    if(!p||generating)return;
    const night=p.type==="restaurant";
    const sd=p.startDate||"";
    const ed=night?sd:(p.endDate||"");
    setStartDate(sd);setEndDate(ed);setBudget(p.budget?String(p.budget):"");setNightOut(night);
    generate(sd,ed,p.budget||null,{},{mode:night?"night":"trip",planId:waitPlanId,regenerate:opts.regenerate===true,withAnswered:opts.withAnswered===true});
  };

  // The trip this screen is about, and whether this person organises it —
  // only to decide what to offer. The server decides who may pick.
  const waitPlan=(group.plans||[]).find(p=>p.id===waitPlanId)||null;
  const iOrganise=group.role==="admin"||(!!waitPlan?.createdBy&&waitPlan.createdBy===me);

  return(
    <div className="sc">
      {/* The organiser, once, as the group is made (pilot gate A7 M3). */}
      {askReconnection&&<ReconnectionQuestion groupId={groupId} groupName={group?.name} solo={isSoloGroup(group)}/>}
      {/* Header */}
      <div style={{padding:"12px 20px 16px",display:"flex",alignItems:"center",gap:12}}>
        <ScreenHeader onBack={onBack}/>
        <div style={{flex:1}}>
          <div style={{fontFamily:"var(--font-display)",fontSize:20,color:C.t1}}>
            {group.emoji} {group.name}
          </div>
          <div style={{fontSize:12,color:C.t2}}>
            {step===0
              ?"Tell us about it"
              :step==="wait"
              ?(waitPlan?.status==="voting"?(isSolo?"Pick your trip":"Vote on the ideas"):(isSolo?"Your trip ideas":"Everyone answers first"))
              :step===1
                ?(nightOut?"Finding you a night out…":"Finding your perfect trips…")
                :(nightOut?"Pick your night":"Pick your trip")}
          </div>
        </div>
      </div>

      {/* ── STEP 0: Member readiness + Trip Planning Quiz ── */}
      {step===0&&(
        <>
          {/* How a group trip works now, said before anybody answers. This
              was a panel about the standing taste quiz — who had filled in
              what they like in general — which is not what a group trip
              waits for any more: it waits for everybody's answers to these
              same questions, about this trip. */}
          {!isSolo&&(
            <div style={{padding:"0 20px 16px"}}>
              <div style={{background:C.s2,border:`1px solid ${C.border}`,borderRadius:18,padding:"14px 16px"}}>
                <div style={{fontSize:14,fontWeight:600,color:C.t1,marginBottom:4}}>
                  You answer first
                </div>
                <div style={{fontSize:13,color:C.t2,lineHeight:1.6}}>
                  Then everyone in {group.name} answers these same questions, and
                  Reach only looks for trips once all of you have — so every
                  option is built from what each of you said. The group sees
                  who has answered, never what anybody said — except one thing:
                  what you write first becomes the trip's name, and everyone sees that.
                </div>
              </div>
            </div>
          )}

          {/* Solo banner - only show for solo */}
          {isSolo&&(
            <div style={{padding:"0 20px 16px"}}>
              <div style={{background:"linear-gradient(135deg,rgba(212,168,67,0.1),rgba(196,154,56,0.05))",
                border:"1px solid rgba(212,168,67,0.25)",borderRadius:20,padding:"16px",
                display:"flex",alignItems:"center",gap:14}}>
                <div style={{width:48,height:48,borderRadius:16,
                  background:"linear-gradient(135deg,rgba(212,168,67,0.2),rgba(196,154,56,0.1))",
                  display:"flex",alignItems:"center",justifyContent:"center",fontSize:24,flexShrink:0}}>
                  🧳
                </div>
                <div style={{flex:1}}>
                  <div style={{fontSize:15,fontWeight:600,color:C.t1,marginBottom:3}}>Solo trip</div>
                  <div style={{fontSize:13,color:C.t2,lineHeight:1.5}}>
                    Just for you. Add friends from group settings anytime.
                  </div>
                </div>
              </div>
            </div>
          )}

          <div style={{height:1,background:C.border,margin:"0 20px 16px"}}/>

          <TripQuiz
            departure={departure}
            group={group}
            userLocation={userLocation}
            setPlaceOverride={setPlaceOverride}
            saveDeparture={saveDeparture}
            toast={toast}
            error={error}
            allComplete={allComplete}
            completedCount={completedCount}
            totalCount={totalCount}
            isSolo={isSolo}
            known={carry(knownFromPlan(latestPlan),knownFromProfile(user?quizFromMe(user):null))}
            // A group's last button does not find trips: it starts the trip
            // and asks everybody else. Saying "Generate" there would promise
            // what the next screen then refuses.
            finishLabel={isSolo?undefined:(starting?"Starting…":"Save and ask the others")}
            finishNote={isSolo?undefined:`No trips are found until everyone in ${group.name} has answered these same questions.`}
            goalNote={isSolo?undefined:`What you write here becomes the trip's name, which everyone in ${group.name} sees — and it's in the email asking them to answer. Everything else you answer stays private.`}
            busy={starting}
            taken={isSolo?null:{trip:waitingOf("trip"),night:waitingOf("restaurant")}}
            takenNote={waitingNote}
            onOpenTaken={openWaiting}
            onGenerate={(dates,tripBudget,prefs,extra)=>{
              if(!isSolo){startGroupTrip(dates,tripBudget,prefs,extra);return;}
              setStartDate(dates.start);
              setEndDate(dates.end);
              setBudget(tripBudget);
              setTripPrefs(prefs);
              generate(dates.start,dates.end,tripBudget,prefs,extra);
            }}
          />
        </>
      )}

      {/* ── Waiting on everybody's answers ── */}
      {step==="wait"&&(()=>{
        const wp=(group.plans||[]).find(p=>p.id===waitPlanId)||null;
        if(!wp)return <NotLoaded what="This trip" onBack={onBack}/>;
        // Somebody has already picked. There is nothing left to wait for.
        if(wp.destStyle!=="undecided"){
          return(
            <div style={{padding:"8px 20px 30px"}}>
              <div style={{fontFamily:"var(--font-display)",fontSize:24,color:C.t1,marginBottom:8}}>{wp.title}</div>
              <div style={{fontSize:13.5,color:C.t2,lineHeight:1.6,marginBottom:16}}>
                This trip already has its destination.
              </div>
              <button className="bp" onClick={()=>push("planDetail",{planId:wp.id,groupId})}>Open the trip</button>
            </div>
          );
        }
        // The ideas are found and saved on the trip: everybody votes on the
        // same ones, here or on the trip's Vote tab, and most votes wins.
        if(wp.status==="voting"){
          return(
            <div style={{flex:1,overflowY:"auto",paddingBottom:30}}>
              <div style={{fontSize:12.5,color:C.t3,margin:"0 20px 8px"}}>
                {tripName(wp)}{wp.dates?` · ${wp.dates}`:""}
              </div>
              {error&&(
                <div style={{margin:"0 20px 12px",padding:"11px 13px",background:C.amberDim,border:`1px solid ${C.amber}`,
                  borderRadius:14,fontSize:12.5,color:C.t1,lineHeight:1.5}}>
                  {error}
                </div>
              )}
              <TripIdeas planId={wp.id} groupId={groupId} group={group} plan={wp} toast={toast} um={um}
                updateGroup={updateGroup} refreshGroup={refreshGroup} saveItineraryToServer={saveItineraryToServer}
                departure={departure} rev={ideasRev} enriching={enriching} enrichFailed={enrichFailed}
                onRegenerate={()=>findOurTrips(wp,{regenerate:true})}
                onPicked={()=>push("planDetail",{planId:wp.id,groupId})}/>
              <div style={{padding:"0 20px"}}>
                <CallOffPlan plan={wp} group={group} me={me} um={um} updatePlanOnServer={updatePlanOnServer}
                  updateGroup={updateGroup} toast={toast} onDone={onBack}/>
              </div>
            </div>
          );
        }
        const members=answered?.members||[];
        const mine=members.find(m=>m.userId===me);
        // Strict: answered for this trip. The lenient `ready` would let a
        // trip nobody has answered for through, which is the thing this
        // screen exists to stop.
        const allAnswered=isSolo
          ?(!!answered&&answered.allReady!==false)
          :members.length>0&&members.every(m=>m.answered);
        const othersOut=members.some(m=>!m.answered&&m.userId!==me);
        const first=n=>String(n||"").trim().split(/\s+/)[0]||"Someone";
        const nightWait=wp.type==="restaurant";
        const haveAnswered=members.filter(m=>m.answered);
        // The organiser can go ahead with who has answered once somebody
        // besides whoever made the trip has, or it is 48 hours old — the
        // server's own rule, imported (lib/group-answers.ts mayGoAhead).
        // Somebody must have answered: nobody's answers are nothing to plan from.
        const mayGoAhead=iOrganise&&!allAnswered&&members.length>0
          &&mayGoAheadRule({members,createdBy:wp.createdBy||null,createdAt:wp.createdAt||null});
        // The organiser's own wait says what going ahead does, never "we
        // wait until everyone has answered" above the button that doesn't.
        const orgWait=iOrganise&&!allAnswered&&members.length>0
          ?organiserWaitCopy({members,mayGoAhead,createdBy:wp.createdBy||null,createdAt:wp.createdAt||null,me,night:nightWait})
          :null;
        // Who it is waiting on, said to whoever is reading: "you" when it is
        // them, and only the others by name. The server's sentence names
        // everybody, so the member being waited on was told "NEW hasn't said
        // what they want from this trip yet" about herself.
        const wait=waitingFor(answered,me,{strict:true,night:nightWait});
        // A refusal that says who it waits on (409 with `waitingOn`), when
        // the reader is one of them, is said in the second person from the
        // same read. Any other refusal keeps the server's words.
        // Nothing to try again with here beyond the button under it: "Find
        // our trips" is the retry, and a second one beside it is the same
        // action twice.
        const shownError=errorWaits&&wait.mine?wait.sentence:error;
        return(
          <div style={{flex:1,overflowY:"auto",padding:"0 20px 30px"}}>
            <div style={{fontSize:12.5,color:C.t3,marginBottom:4}}>
              {tripName(wp)}{wp.dates?` · ${wp.dates}`:""}
            </div>
            {/* The owner's words: why nothing has been found yet, said first
                and said plainly. A group trip only — the wait never shows for
                somebody on their own. */}
            {!isSolo&&(
              <>
                <div style={{fontFamily:"var(--font-display)",fontSize:26,color:C.t1,lineHeight:1.2,marginBottom:8}}>
                  {allAnswered?"Everyone has answered":orgWait?orgWait.title:wait.mine?"Waiting on your answers":"Waiting on everyone's answers"}
                </div>
                <div style={{fontSize:14,color:C.t2,lineHeight:1.6,marginBottom:14}}>
                  {allAnswered
                    ?`Everyone's in — your ${nightWait?"nights out":"trips"} will be built from all of your answers.`
                    :orgWait?orgWait.body
                    :`${wait.sentence?wait.sentence+" ":""}Your three ${nightWait?"ideas for the night":"trip ideas"} are built from what every one of you wants, so we wait until everyone has answered. Nothing gets picked on one person's say-so.`}
                </div>
                {/* One face each: ✓ answered, grey still to. A grey face is
                    the nudge for that one person, and the organiser has
                    "Remind everyone" under them — the one way to ask. */}
                {members.length>0&&!allAnswered&&(
                  <div style={{marginBottom:12}}>
                    <WaitFaces planId={waitPlanId} kind="prefs" um={um} toast={toast} organiser={iOrganise}
                      solo={isSolo} rev={haveAnswered.length} onNudged={()=>setAskNote(null)}/>
                  </div>
                )}
                <div style={{fontSize:12,color:C.t3,lineHeight:1.5,marginBottom:14}}>
                  The group sees who has answered, never what anybody said.
                </div>
              </>
            )}

            {answeredErr&&!answered&&(
              <div style={{padding:"11px 13px",background:C.amberDim,border:`1px solid ${C.amber}`,
                borderRadius:14,fontSize:12.5,color:C.t1,lineHeight:1.5,marginBottom:12}}>
                Couldn't check who has answered just now.{" "}
                <button onClick={()=>loadAnswered(waitPlanId)} style={{background:"none",border:"none",padding:0,
                  color:C.accentText,fontWeight:600,cursor:"pointer",fontSize:12.5}}>Try again</button>
              </div>
            )}
            {!answered&&!answeredErr&&(
              <div style={{fontSize:12.5,color:C.t3,marginBottom:12}}>Checking who has answered…</div>
            )}


            {/* The person being waited on sees the way to stop being
                waited on, first. */}
            {mine&&!mine.answered&&(
              <button className="bp" style={{marginBottom:10}}
                onClick={()=>push("planPrefs",{planId:waitPlanId,groupId})}>
                Say what you want from this trip
              </button>
            )}

            {othersOut&&(
              <div style={{marginBottom:14}}>
                <div style={{display:"flex",gap:8}}>
                  {/* Opens the phone's share sheet, or copies — it hands the
                      link over rather than sending anything itself. The
                      nudges are the faces above. */}
                  <button className="bs" style={{flex:1}} onClick={()=>shareAnswerLink(waitPlanId,nightWait)}>
                    Pass on the link
                  </button>
                </div>
                {askNote&&(
                  <div style={{fontSize:12,color:C.t2,marginTop:8,lineHeight:1.5}}>{askNote}</div>
                )}
              </div>
            )}

            {shownError&&(
              <div style={{padding:"11px 13px",background:C.amberDim,border:`1px solid ${C.amber}`,
                borderRadius:14,fontSize:12.5,color:C.t1,lineHeight:1.5,marginBottom:12}}>
                {shownError}
              </div>
            )}

            {/* It waits for everyone — except that one slow friend must not
                stall the trip for ever, so the organiser may go ahead with
                who has answered. Nobody else is offered it; the server
                refuses anybody else (403). */}
            {mayGoAhead?(
              <>
                <button className="bp" disabled={generating} onClick={()=>findOurTrips(wp,{withAnswered:true})}>
                  Plan with who's answered
                </button>
                <div style={{fontSize:12,color:C.t3,marginTop:8,lineHeight:1.5,textAlign:"center"}}>
                  Everyone in the group is still going. Reach just won't know what the others want from this {nightWait?"night":"trip"}.
                </div>
              </>
            ):(
              <>
                <button className="bp" disabled={!allAnswered||generating} onClick={()=>findOurTrips(wp)}>
                  {allAnswered?"":"🔒 "}{isSolo?(nightWait?"Find my nights out":"Find my trips"):(nightWait?"Find our nights out":"Find our trips")}
                </button>
                <div style={{fontSize:12,color:C.t3,marginTop:8,lineHeight:1.5,textAlign:"center"}}>
                  {isSolo
                    ?(allAnswered?null:"Say what you want from this trip first, and this opens.")
                    :allAnswered
                    ?"Anyone in the group can press this."
                    :"Unlocks when everyone's in"}
                </div>
              </>
            )}
            <CallOffPlan plan={wp} group={group} me={me} um={um} updatePlanOnServer={updatePlanOnServer}
              updateGroup={updateGroup} toast={toast} onDone={onBack}/>
          </div>
        );
      })()}

      {/* ── STEP 1: Generating ── */}
      {step===1&&(
        // Three cards drawn where the three options will land, so the
        // screen already has the shape of the answer while it is worked out.
        <div style={{flex:1,overflowY:"auto",scrollbarWidth:"none",padding:"4px 20px 30px"}}>
          <div style={{fontFamily:"var(--font-display)",fontSize:24,color:C.t1,marginBottom:6}}>
            {/* A solo group is named "Just me"; a night out has no flights. */}
            {isSolo?(nightOut?"Planning your night":"Planning your trip"):`Planning for ${group.name}`}
          </div>
          <div style={{fontSize:13.5,color:C.t2,lineHeight:1.6,marginBottom:16}}>
            {/* Not "finding flights": somewhere within driving distance gets
                the road, and nothing is searched for a flight there. */}
            {nightOut
              ?`Reading what ${isSolo?"you":"everyone"} said and finding places for the night.`
              :`Reading what ${isSolo?"you":"everyone"} said, working out getting there from ${departure?.airport||departure?.city||"home"}, somewhere to stay and things to do.`}
            {/* "Usually takes 5-8 seconds" was never measured; a real run is
                closer to half a minute. Nothing is promised. */}
            {" "}This can take a little while.
          </div>
          <OptionSkeletons count={3}/>
        </div>
      )}

      {/* ── STEP 2: Results ── */}
      {/* Somebody on their own picks straight from these — no voting, since
          there is nobody to vote with. A group's ideas are saved on the trip
          and voted on by everyone (TripIdeas, on the wait step); they only
          land here when the database could not keep them yet, and then this
          says so rather than implying the group can see them. */}
      {step===2&&trips&&(
        <div style={{flex:1,overflowY:"auto",scrollbarWidth:"none"}}>
          <div style={{padding:"0 20px 12px"}}>
            <div style={{fontSize:14,color:C.t2,lineHeight:1.6}}>
              {waitPlanId
                ?(isSolo?"Pick the one you want."
                  :"These ideas didn't save for the group, so only you can see them. Go back and press Find again, so everyone can vote.")
                :`${trips.length===3?"Three":trips.length} ${nightOut?"nights out":"trips"} built around what you said. Pick the one you want.`}
            </div>
            {/* The days are being written while people read. Say so, rather
                than letting the cards quietly grow a section. */}
            {enrichFailed&&enriching===0&&(
              <div style={{display:"flex",alignItems:"center",gap:9,marginTop:10,fontSize:12.5,color:C.t2}}>
                <span>⚠️</span>
                Couldn't write the details for some of these. Pick one anyway and we'll try again.
              </div>
            )}
            {enriching>0&&(
              <div style={{display:"flex",alignItems:"center",gap:9,marginTop:10,fontSize:12.5,color:C.t2}}>
                <div style={{width:14,height:14,border:`2px solid ${C.accentText}`,borderTopColor:"transparent",borderRadius:"50%",animation:"spin .8s linear infinite"}}/>
                Writing the days for each, so you can see what you're choosing between…
              </div>
            )}
          </div>

          {trips.map(trip=>(
            <TripIdeaCard key={trip.id} trip={trip} nightOut={nightOut} startDate={startDate} endDate={endDate}
              groupSize={(group.memberIds||[]).length} enriching={enriching}>
              {(!waitPlanId||isSolo)&&(
                <div style={{padding:"14px 18px"}}>
                  <button className="bp" onClick={()=>selectTrip(trip)} disabled={!!buildingItinerary}>
                    {buildingItinerary===trip.id?"Building… ✨":"✓ Pick this"}
                  </button>
                </div>
              )}
            </TripIdeaCard>
          ))}
          {ideasShowClimate(trips)&&<ClimateCitation style={{padding:"0 20px 14px"}}/>}

          {/* Regenerate */}
          <div style={{padding:"0 20px 40px"}}>
            <button className="bs" style={{width:"100%"}} onClick={()=>{
              // A group trip goes back to its wait, where "Find our trips"
              // builds three more from the same answers. Back to the quiz
              // would make a second trip.
              setStep(waitPlanId?"wait":0);setTrips(null);}}>
              ↺ Generate different options
            </button>
          </div>
        </div>
      )}
    </div>
  );
}


function CreatePlanFlow({onBack,replace,groups,updateGroup,um,toast,defaultGroupId,push,savePlanToServer,saveGroupToServer,setGroups,me,user,departure,fresh,seed,updatePlanOnServer,evening=false}){
  // ── Draft persistence: load saved progress on mount ──────
  const DRAFT_KEY="reach_plan_draft";
  // SSR-safe localStorage helpers — only run in browser
  const isBrowser=typeof window!=="undefined";
  const loadDraft=()=>{if(!isBrowser)return null;try{const d=window.localStorage.getItem(DRAFT_KEY);return d?JSON.parse(d):null;}catch{return null;}};
  const saveDraft=(state)=>{if(!isBrowser)return;try{window.localStorage.setItem(DRAFT_KEY,JSON.stringify(state));}catch{}};
  const clearDraft=()=>{if(!isBrowser)return;try{window.localStorage.removeItem(DRAFT_KEY);}catch{}};

  // Initialize state without calling localStorage at module level
  const [step,setStep]=useState(0);
  const [gid,setGid]=useState(defaultGroupId||null);
  // `seed` is a Home trip idea (lib/contracts/trip-pick.ts seedFromPick):
  // the kind of plan, the town, a name and a suggested length. It always
  // arrives with `fresh`, so it starts a new plan and never an old draft.
  // Every field stays theirs to change.
  const [planName,setPlanName]=useState(seed?.planName||"");
  const [planType,setPlanType]=useState(seed?.planType||null);
  // "Sort one evening" said what this is: a dinner or a gig. The kinds offer
  // those two first and the rest behind one tap, rather than asking again
  // from four (new-user walk, 2026-11-06).
  const [allKinds,setAllKinds]=useState(!evening);
  const [eventDate,setEventDate]=useState("");
  const [eventTime,setEventTime]=useState("");
  const [startDate,setStartDate]=useState("");
  const [endDate,setEndDate]=useState("");
  const [vibe,setVibe]=useState(null);
  const [dest,setDest]=useState(null);
  const [cuisine,setCuisine]=useState(null);
  const [concertGenre,setConcertGenre]=useState(null);
  const [accom,setAccom]=useState(null);
  // Where the plan happens: a place the map confirmed, with its country.
  const [where,setWhere]=useState(seed?.where?.city?seed.where:null);           // {city,country,label}
  // How long the idea was for, in nights. It sets the return date from the
  // first day picked, until they pick a return date of their own.
  const [suggestedNights,setSuggestedNights]=useState(seed?.nights>0?seed.nights:0);
  const [whereQuery,setWhereQuery]=useState("");
  const [whereHits,setWhereHits]=useState([]);
  const [whereLooking,setWhereLooking]=useState(false);
  const findWhere=async(q)=>{
    const term=(q||"").trim();
    if(term.length<3){setWhereHits([]);return;}
    setWhereLooking(true);
    try{
      const r=await fetch("/api/geo?limit=6&q="+encodeURIComponent(term));
      if(!r.ok)throw new Error(String(r.status));
      const d=await r.json();
      setWhereHits((d.hits||[]).filter(h=>h.city||h.label));
    }catch(e){console.error("[createPlan] place search failed",e);toast("Couldn't search for that just now — try again in a moment");}
    setWhereLooking(false);
  };
  const [bks,setBks]=useState([]);
  const [budget,setBudget]=useState("");
  const [voting,setVoting]=useState(false);
  const [vopts,setVopts]=useState(["",""]);
  const [draftLoaded,setDraftLoaded]=useState(false);

  // Load draft after mount (browser only)
  //
  // Unless the person asked for a new plan. This restored unconditionally, so
  // the "＋ New plan" tile on the home carousel — which sits a few inches from
  // a separate "Resume your draft" card — handed back the half-finished plan
  // at its saved step, with its saved name, type and dates. Two affordances
  // that read as different things did the same thing, and the one labelled
  // "New" was the one telling the lie.
  //
  // The draft itself is left where it is. Starting a new plan overwrites it at
  // the first step either way, but nothing is thrown away on the strength of a
  // tap that might have been a mistake.
  useEffect(()=>{
    if(draftLoaded)return;
    if(fresh){setDraftLoaded(true);return;}
    const draft=loadDraft();
    if(draft&&(draft.planType||draft.gid)){
      if(draft.step)setStep(draft.step);
      if(draft.gid&&!defaultGroupId)setGid(draft.gid);
      if(draft.planName)setPlanName(draft.planName);
      if(draft.planType)setPlanType(draft.planType);
      if(draft.eventDate)setEventDate(draft.eventDate);
      if(draft.eventTime)setEventTime(draft.eventTime);
      if(draft.startDate)setStartDate(draft.startDate);
      if(draft.endDate)setEndDate(draft.endDate);
      if(draft.vibe)setVibe(draft.vibe);
      if(draft.dest)setDest(draft.dest);
      if(draft.cuisine)setCuisine(draft.cuisine);
      if(draft.concertGenre)setConcertGenre(draft.concertGenre);
      if(draft.accom)setAccom(draft.accom);
      // A no-go this screen no longer offers (a weather one, while nothing
      // can check it) cannot be seen or taken off, so it is not restored.
      if(draft.bks)setBks(offeredNoGos(draft.bks,d=>d));
      if(draft.budget)setBudget(draft.budget);
      if(draft.voting!==undefined)setVoting(draft.voting);
      if(draft.vopts)setVopts(draft.vopts);
      // Both were missing from this list, so a draft came back with Where
      // empty and the suggested length gone.
      if(draft.where?.city)setWhere(draft.where);
      if(draft.suggestedNights>0)setSuggestedNights(draft.suggestedNights);
    }
    setDraftLoaded(true);
  },[]);
  const [aiRecs,setAiRecs]=useState([]);
  const [loadingRecs,setLoadingRecs]=useState(false);
  const [showExitConfirm,setShowExitConfirm]=useState(false);
  useEscape(showExitConfirm,()=>setShowExitConfirm(false));
  const selGroup=groups.find(g=>g.id===gid);
  // Solo mode is first-class: a group of one gets the same flow with the
  // voting UI absent and enable_voting false.
  const isSoloGroup=(selGroup?.memberIds?.length??1)<=1;
  // The groups with somebody else in them: the ones a plan can be shared with.
  const withOthers=groups.filter(g=>(g.memberIds||[]).length>1);

  // "Just me" needs somewhere for the plan to live, because a plan belongs to
  // a group. Reuse the personal group if there is one, otherwise make it once
  // and quietly. Solo was previously only inferrable from a group that
  // happened to have one member — there was no way to ask for it.
  const personalGroup=groups.find(g=>(g.memberIds||[]).length===1&&(g.memberIds||[])[0]===me);
  const [makingSolo,setMakingSolo]=useState(false);
  const chooseSolo=async()=>{
    if(makingSolo)return;
    if(personalGroup){setGid(personalGroup.id);return;}
    setMakingSolo(true);
    try{
      const tempId="g_local_"+Date.now();
      const draft={id:tempId,name:"Just me",emoji:"🧍",memberIds:me?[me]:[],
        inviteEmails:[],wallet:0,tags:[],plans:[]};
      setGroups(gs=>[...gs,draft]);
      const realId=saveGroupToServer?await saveGroupToServer(draft):null;
      if(!realId)throw new Error("Couldn't set up a solo trip — please try again");
      setGid(realId);
    }catch(e){toast(e.message);}
    finally{setMakingSolo(false);}
  };

  // Auto-save draft whenever state changes
  //
  // A plan started from a Home idea is filled in on mount, and saving that
  // straight away would replace a half-finished draft of theirs with a stub
  // for a town they only tapped on. So a seeded plan is saved from the first
  // change they make, not before.
  const seededAs=useRef(null);
  useEffect(()=>{
    if(!planType&&!gid)return; // nothing to save yet
    const draft={step,gid,planName,planType,eventDate,eventTime,startDate,endDate,vibe,dest,cuisine,concertGenre,accom,bks,budget,voting,vopts,where,suggestedNights};
    if(seed&&seededAs.current!=="changed"){
      const now=JSON.stringify(draft);
      if(seededAs.current===null){seededAs.current=now;return;}
      if(seededAs.current===now)return;
      seededAs.current="changed";
    }
    saveDraft(draft);
  },[step,gid,planName,planType,eventDate,eventTime,startDate,endDate,vibe,dest,cuisine,concertGenre,accom,bks,budget,voting,vopts,where,suggestedNights]);

  const hasDraftProgress=!!(planType||gid);
  // The first day, and the return date with it when the idea had a length.
  const pickStart=(v)=>{
    setStartDate(v);
    if(suggestedNights>0&&v){
      const [y,m,d]=v.split("-").map(Number);
      if(y&&m&&d)setEndDate(today(new Date(y,m-1,d+suggestedNights)));
    }
  };
  const pickEnd=(v)=>{setEndDate(v);setSuggestedNights(0);};

  const handleBack=()=>{
    // A Home idea they only looked at: nothing of theirs was typed, so there
    // is nothing to save or discard, and "Discard" must not clear an older
    // draft that is still sitting there.
    if(seed&&seededAs.current!=="changed"){onBack();return;}
    if(hasDraftProgress&&step>0){
      setShowExitConfirm(true);
    } else if(hasDraftProgress&&step===0){
      setShowExitConfirm(true);
    } else {
      clearDraft();
      onBack();
    }
  };

  // ── Type config: controls which steps show and what they say ─
  const isEvent=planType==="restaurant"||planType==="concert";
  const isWeekend=planType==="weekend";
  const isTrip=planType==="trip";

  // Steps adapt based on plan type
  const STEPS=createPlanSteps(planType);

  const nights=()=>{
    if(isEvent)return 0;
    if(!startDate||!endDate)return 0;
    return Math.max(0,(new Date(endDate)-new Date(startDate))/86400000);
  };

  const getDurationLabel=()=>{
    const n=nights();
    if(isEvent)return"Single event";
    if(n===0)return"Select dates";
    if(n===1)return"1 night";
    if(n<=3)return`${n} nights · Weekend`;
    if(n<=7)return`${n} nights · Week trip`;
    return`${n} nights · Extended trip`;
  };

  const getDefaultBudget=()=>{
    if(planType==="restaurant")return"150";
    if(planType==="concert")return"200";
    if(planType==="weekend")return"500";
    if(nights()<=3)return"800";
    if(nights()<=7)return"2000";
    return"3500";
  };

  const getBudgetPresets=()=>{
    if(planType==="restaurant")return["50","100","150","300"];
    if(planType==="concert")return["100","200","350","500"];
    if(planType==="weekend")return["300","500","800","1500"];
    return["1000","2000","3500","5000"];
  };

  const getBudgetLabel=()=>{
    if(planType==="restaurant")return"per person, dinner & drinks";
    if(planType==="concert")return"per person, tickets & transport";
    if(planType==="weekend")return"per person, all-in";
    return"per person, everything included";
  };

  // A dinner has one date; a trip has two, at least a night apart.
  const datesWrong=isEvent?nightProblem(eventDate):dateRangeProblem(startDate,endDate,{today:today()});
  // A grey button says no without saying why. This is the why.
  const stillNeeded=()=>{
    const label=STEPS[step];
    if(canContinue())return null;
    if(label==="Type")return gid?"Pick what kind of plan this is to carry on.":"Pick who's going to carry on.";
    if(label==="Where")return "Pick a place from the list to carry on.";
    if(label==="When")return datesWrong?null:isEvent?"Pick a date to carry on.":"Pick your first and last day to carry on.";
    if(label==="Stay")return "Pick where to stay to carry on.";
    if(label==="Budget")return "Type a budget per person to carry on.";
    return null;
  };
  const canContinue=()=>{
    const label=STEPS[step];
    if(label==="Type")return !!(gid&&planType);
    if(label==="Where")return !!(where?.city);
    if(label==="When"){
      if(datesWrong)return false;
      if(isEvent)return !!(eventDate);
      return !!(startDate&&endDate&&nights()>0);
    }
    if(label==="Cuisine"||label==="Genre"||label==="Vibe"||label==="Details")return true;
    if(label==="Stay")return !!(accom);
    if(label==="Rules")return true;
    if(label==="Budget")return !!(budget);
    return true;
  };

  // Cold weather and Extreme heat are hidden until something can check them
  // (lib/weather-no-go.ts) — this screen says Reach won't cross these lines.
  const DBS=offeredNoGos(["Cold weather","Extreme heat","Crowds","Long flights","Hiking","Nightlife","Spicy food","Early starts","Camping","Loud venues","Outdoor dining"],d=>d);

  // Which screen this is, by name. Screens were picked by position —
  // step===3 was always "Where to stay?" — while the list of steps differs by
  // type, so a dinner ended on the hotel picker with "Plan dinner 🍽️" under
  // it, a weekend ended on dealbreakers, and only a full trip ever reached the
  // budget. A draft saved under a longer list is brought back inside it.
  const label=STEPS[Math.min(step,STEPS.length-1)];
  useEffect(()=>{ if(step>STEPS.length-1)setStep(STEPS.length-1); },[STEPS.length]);
  // A starting figure, offered on the budget screen itself — never saved
  // behind somebody's back. Plan bcdc05c4 carries a $500 budget nobody chose.
  useEffect(()=>{
    if(label==="Budget"&&planType&&!budget)setBudget(getDefaultBudget());
  },[label]);

  // Load AI recs when vibe+dest+budget are set (trips only)
  //
  // Never for a group. These are places suggested from one person's answers
  // on one person's form, and the owner's rule is that a group's trip ideas
  // are built from everybody's — so a group is offered the group trip, which
  // waits for them all, instead (the card on the Vibe step). /api/recommendations
  // is not told the group and cannot tell, so the rule is held here; the
  // options themselves are held on the server, which refuses to build a
  // group's trips without a group trip behind them.
  useEffect(()=>{
    if(!isTrip||!isSoloGroup||!vibe||!dest||!budget)return;
    const timer=setTimeout(async()=>{
      try{
        setLoadingRecs(true);
        // Where this group actually is. Without it the server refuses rather
        // than letting the model pick a city it has heard of — which is how
        // somebody in Aberdeen was offered San Francisco restaurants.
        const location=user?.homeCity||departure?.city||"";
        const res=await fetch("/api/recommendations",{
          method:"POST",
          headers:{"Content-Type":"application/json"},
          body:JSON.stringify({vibe,destStyle:dest,accommodation:accom,dealbreakers:bks,budget:parseInt(budget),nights:nights(),travelers:selGroup?.memberIds?.length||2,location}),
        });
        if(res.ok){const {recommendations}=await res.json();setAiRecs(recommendations||[]);setNeedLocation(false);}
        else if(res.status===422){
          // Nothing on file and nothing from the browser. Ask, rather than
          // showing six places in a city nobody is in.
          setNeedLocation(true);setAiRecs([]);
          console.error("[createPlan] recommendations need a location");
        }
        else console.error("[createPlan] recommendations returned",res.status);
      }catch(e){console.error("[createPlan] recommendations failed",e);}
      finally{setLoadingRecs(false);}
    },800);
    return()=>clearTimeout(timer);
  },[vibe,dest,budget,accom]);

  // Set when the server has nothing to place these suggestions near.
  const [needLocation,setNeedLocation]=useState(false);

  const [finishing,setFinishing]=useState(false);
  // One trip and one night out at a time per group (the owner's rule, 25
  // September; the server holds the same line). Asked before anything is
  // made on this phone, so a second plan is never created and then taken
  // back. A night out is never held up by a trip, nor a trip by a night out.
  const [already,setAlready]=useState(null);
  // Which slot a type takes is lib/one-active.ts kindOf, the same one the
  // server and the index read: a concert is a night out, not a trip. And
  // never for a group of one — the server exempts it (refusalFor), because
  // Lisbon in December must not stop the same person planning Tokyo in March.
  const activeIn=activePlanIn;
  const finish=({ignore=null}={})=>{
    if(!gid||finishing)return;
    const live=activeIn(selGroup,planType||"trip",ignore);
    if(live){setAlready(live);return;}
    setFinishing(true);
    const dateRange=isEvent
      ?formatDates(eventDate,null,eventTime)
      :formatDates(startDate,endDate);
    const np={
      id:"p"+Date.now(),
      title:planName||(planType==="restaurant"?"Dinner out":planType==="concert"?"Concert Night":planType==="weekend"?"Weekend Away":selGroup?.name+" Trip"),
      status:(voting&&!isSoloGroup)?"voting":"planning",
      dates:dateRange,
      startDate:(isEvent?eventDate:startDate)||null,
      endDate:isEvent?null:(endDate||null),
      budget:parseInt(budget)||0,
      type:planType||"trip",
      // Carried, not discarded: the quiz reads these and skips what it
      // already knows instead of asking twice.
      vibe:vibe||null,
      destStyle:dest||null,
      accommodation:accom||null,
      dealbreakers:bks||[],
      // Where, as the map confirmed it, and whether anybody else is on it —
      // both were asked about and neither was ever saved.
      destinationCity:where?.city||null,
      destinationCountry:where?.country||null,
      soloMode:isSoloGroup,
      ...(seed?.fromClose?{fromClose:seed.fromClose}:{}),
      // What the flow asked, kept as this person's answers for the plan — the
      // itinerary reads tonight's food and time from exactly here. The
      // cuisine, the genre and the time were asked and then thrown away.
      // Only when there is something: an empty set still records "answered",
      // which would start a group plan waiting on everybody else.
      tripAnswers:(()=>{const t={
        ...(planType==="restaurant"&&cuisine&&cuisine!=="any"?{nightFood:[cuisine]}:{}),
        ...(planType==="concert"&&concertGenre?{nightKind:["live music",concertGenre]}:{}),
        // And what it is the time of: "Dinner out" asked when dinner is, a
        // concert when the show is. Every night out is saved as type
        // "restaurant", so the type alone cannot say this.
        ...(isEvent&&eventTime?{nightTime:eventTime,nightTimeOf:planType==="concert"?"show":"dinner"}:{}),
      };return Object.keys(t).length?t:null;})(),
      participants:selGroup?.memberIds||[],
      itinerary:[],
      votes:(voting&&!isSoloGroup)?Object.fromEntries(vopts.filter(Boolean).map(o=>[o,0])):{},
      options:voting?vopts.filter(Boolean):[],
    };
    updateGroup(gid,g=>({...g,plans:[...g.plans,np]}));
    // "Plan created" and the draft cleared only once the server has not
    // refused it as a second of its kind: a refusal opens the one that
    // exists instead, with its own word, and keeps what they filled in.
    const created=()=>{toast("Plan created! 🎉");clearDraft();};
    // Finishing a plan used to put you back on the list you came from, with
    // the thing you just spent six screens on somewhere in it. The plan opens
    // instead, where the next step — build the days — is waiting. Replace
    // rather than push, so Back goes to the list and not to a finished form.
    const land=(id)=>{
      const go=replace||push;
      go("planDetail",{planId:id||np.id,groupId:gid});
    };
    if(typeof savePlanToServer==="function"){
      // Refused because another device started one first: that one opens.
      let other=null;
      Promise.resolve(savePlanToServer(gid,np,{onOneActive:id=>{other=id;}}))
        .then(id=>{if(!other)created();land(other||id);}).catch(()=>{created();land(np.id);});
    }else{
      created();land(np.id);
    }
    setTimeout(()=>setFinishing(false),1500);
  };

  // ── Cuisine options for restaurants ─────────────────────────
  const CUISINES=[
    {id:"italian",e:"🍝",l:"Italian"},{id:"japanese",e:"🍣",l:"Japanese"},
    {id:"mexican",e:"🌮",l:"Mexican"},{id:"american",e:"🍔",l:"American"},
    {id:"seafood",e:"🦞",l:"Seafood"},{id:"steakhouse",e:"🥩",l:"Steakhouse"},
    {id:"indian",e:"🍛",l:"Indian"},{id:"any",e:"🍽️",l:"Surprise us"},
  ];

  // ── Concert genres ───────────────────────────────────────────
  const GENRES=[
    {id:"pop",e:"🎤",l:"Pop / R&B"},{id:"rock",e:"🎸",l:"Rock / Indie"},
    {id:"hiphop",e:"🎧",l:"Hip-Hop"},{id:"edm",e:"🎛️",l:"EDM / Dance"},
    {id:"jazz",e:"🎷",l:"Jazz / Soul"},{id:"country",e:"🤠",l:"Country"},
    {id:"classical",e:"🎻",l:"Classical"},{id:"any",e:"🎵",l:"Any genre"},
  ];

  return(
    <div className="sc">
      {/* Already planning one of these with this group. Open it, or call it
          off (the organiser's, with its own "are you sure") and carry on
          with this one. Nothing is deleted from here without asking. */}
      {already&&(
        <Sheet onClose={()=>setAlready(null)} label="Already planning one">
            <div style={{padding:"20px 20px 24px"}}>
              <div style={{fontFamily:"var(--font-display)",fontSize:21,color:C.t1,marginBottom:8,lineHeight:1.3}}>
                {/* Another member may have started it: said of the group,
                    as refusalCopy and nextBlockedWords say it. */}
                {isSoloGroup
                  ?`You're already planning ${already.title||"one"}`
                  :`${selGroup?.name||"This group"} is already planning ${already.title||"one"}`}
              </div>
              <div style={{fontSize:13.5,color:C.t2,lineHeight:1.55,marginBottom:16}}>
                {`One ${planKind(already.type)==="night"?"night out":"trip"} is planned at a time in a group, so nothing is asked twice. A ${planKind(already.type)==="night"?"trip":"night out"} can still be planned alongside it.`}
              </div>
              <button className="bp" onClick={()=>{const id=already.id;setAlready(null);clearDraft();(replace||push)("planDetail",{planId:id,groupId:gid});}}>Open it</button>
              <CallOffPlan plan={already} group={selGroup} me={me} um={um} updatePlanOnServer={updatePlanOnServer}
                updateGroup={updateGroup} toast={toast} label="Call it off to start a new one" explain
                onDone={()=>{const id=already.id;setAlready(null);finish({ignore:id});}}/>
            </div>
        </Sheet>
      )}
      {/* Exit confirmation sheet */}
      {showExitConfirm&&(
        <Sheet onClose={()=>setShowExitConfirm(false)} label="Save your progress?">
            <div style={{padding:"20px 20px 10px",textAlign:"center"}}>
              <div style={{fontSize:28,marginBottom:10}}>💾</div>
              <div style={{fontFamily:"var(--font-display)",fontSize:22,color:C.t1,marginBottom:8}}>Save your progress?</div>
              <div style={{fontSize:14,color:C.t2,lineHeight:1.6,marginBottom:20}}>Your plan is saved as a draft. You can pick up exactly where you left off.</div>
              <div style={{display:"flex",flexDirection:"column",gap:10,padding:"0 0 20px"}}>
                <button className="bp" onClick={()=>{setShowExitConfirm(false);toast("Draft saved — pick up where you left off anytime");onBack();}}>Save draft & exit</button>
                <button className="bs" style={{color:C.red,borderColor:C.red}} onClick={()=>{clearDraft();setShowExitConfirm(false);onBack();}}>Discard and exit</button>
                <button style={{background:"none",border:"none",color:C.accentText,fontSize:14,fontWeight:500,cursor:"pointer",padding:"8px 0"}} onClick={()=>setShowExitConfirm(false)}>Keep planning</button>
              </div>
            </div>
        </Sheet>
      )}
      <div style={{padding:"12px 20px 14px"}}>
        <div style={{display:"flex",alignItems:"center",gap:12,marginBottom:14}}>
          <ScreenHeader onBack={handleBack}/>
          <div style={{flex:1}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6}}>
              <div style={{fontSize:11,color:C.t3,textTransform:"uppercase",letterSpacing:".08em"}}>{STEPS[step]}</div>
              {/* Out of how many is the kind's to say: a dinner has five
                  screens and a trip seven, so before the kind is picked
                  any total would be one that changes on the next screen. */}
              <div style={{fontSize:11,color:C.t3}}>{planType?`${step+1} / ${STEPS.length}`:`Step ${step+1}`}</div>
            </div>
            <div style={{display:"flex",gap:3,marginBottom:2}}>
              {/* The bar says the same total as the count: none before the
                  kind is picked, so only the screens seen so far. */}
              {(planType?STEPS:STEPS.slice(0,step+1)).map((_,i)=><div key={i} style={{flex:1,height:3,borderRadius:2,background:i<=step?C.accent:C.s3,transition:"background .3s"}}/>)}
            </div>
          </div>
        </div>
        {planType&&(
          <div style={{display:"flex",alignItems:"center",gap:8,padding:"6px 0 2px"}}>
            <span style={{fontSize:16}}>{planType==="restaurant"?"🍽️":planType==="concert"?"🎵":planType==="weekend"?"🏡":"✈️"}</span>
            <span style={{fontSize:12,color:C.accentText,fontWeight:600}}>{planType==="restaurant"?"Dinner out":planType==="concert"?"Concert":planType==="weekend"?"Weekend away":"Trip"}</span>
            {!isEvent&&nights()>0&&<span style={{fontSize:12,color:C.t3}}>· {getDurationLabel()}</span>}
            {isEvent&&eventDate&&<span style={{fontSize:12,color:C.t3}}>· {eventDate}</span>}
          </div>
        )}
      </div>
      <div style={{padding:"0 20px"}}>

        {label==="Type"&&(
          <div>
            <div className="pt" style={{marginBottom:6}}>Who's joining?</div>
            <div style={{fontSize:13,color:C.t2,marginBottom:18}}>{withOthers.length?"Pick who it's for and what you're planning.":"Who it's for, and what you're planning."}</div>
            <input aria-label="Plan name" className="inp" value={planName} onChange={e=>setPlanName(e.target.value)}
              placeholder={planType==="restaurant"||(evening&&!planType)?"Plan name (e.g., Friday dinner)":planType==="concert"?"Plan name (e.g., Saturday's gig)":planType==="weekend"?"Plan name (e.g., Lake weekend)":"Plan name (e.g., Summer beach trip)"} style={{marginBottom:14}}/>
            <div className="sl" style={{marginBottom:10}}>Who is this for?</div>
            <div {...pressable} onClick={chooseSolo}
              style={{display:"flex",alignItems:"center",gap:12,padding:13,borderRadius:14,
                border:`2px solid ${isSoloGroup&&gid?C.accentText:C.border}`,
                background:isSoloGroup&&gid?C.accentDim:C.s2,marginBottom:8,
                cursor:makingSolo?"progress":"pointer",opacity:makingSolo?.6:1}}>
              <span style={{fontSize:22}}>🧍</span>
              <div style={{flex:1}}>
                <div style={{fontSize:14,fontWeight:600,color:C.t1}}>
                  {makingSolo?"Setting up…":"Just me"}
                </div>
                <div style={{fontSize:12,color:C.t2}}>{planType==="restaurant"||planType==="concert"||(evening&&!planType)?"Just you — no voting, no splitting":"A solo trip — no voting, no splitting"}</div>
              </div>
              {isSoloGroup&&gid&&<div style={{color:C.accentText}}><Ic.Check/></div>}
            </div>
            {withOthers.length>0&&(
              <div className="sl" style={{margin:"14px 0 10px"}}>Or with a group</div>
            )}
            {/* Nobody to pick yet: the way to plan with friends is to start a
                group, and the screen used to offer only "Just me" — a dinner
                with friends had no way in (new-user walk, 2026-11-06). */}
            {withOthers.length===0&&(
              <div {...pressable} onClick={()=>push("createGroup")}
                style={{display:"flex",alignItems:"center",gap:12,padding:13,borderRadius:14,border:`2px solid ${C.border}`,background:C.s2,marginBottom:8,cursor:"pointer"}}>
                <span style={{fontSize:22}}>👥</span>
                <div style={{flex:1}}>
                  <div style={{fontSize:14,fontWeight:600,color:C.t1}}>With friends</div>
                  <div style={{fontSize:12,color:C.t2}}>Start a group and invite them with a link</div>
                </div>
                <span style={{color:C.accentText,fontSize:13,fontWeight:600}}>→</span>
              </div>
            )}
            {withOthers.map(g=>(
              <div key={g.id} {...pressable} onClick={()=>setGid(g.id)} style={{display:"flex",alignItems:"center",gap:12,padding:13,borderRadius:14,border:`2px solid ${gid===g.id?C.accentText:C.border}`,background:gid===g.id?C.accentDim:C.s2,marginBottom:8,cursor:"pointer"}}>
                <span style={{fontSize:22}}>{g.emoji}</span>
                <div style={{flex:1}}><div style={{fontSize:14,fontWeight:600,color:C.t1}}>{g.name}</div><div style={{fontSize:12,color:C.t2}}>{g.memberIds.length} members</div></div>
                {gid===g.id&&<div style={{color:C.accentText}}><Ic.Check/></div>}
              </div>
            ))}
            <div className="sl" style={{margin:"14px 0 10px"}}>What are you planning?</div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
              {[{id:"trip",e:"✈️",l:"Trip"},{id:"restaurant",e:"🍽️",l:"Dinner out"},{id:"concert",e:"🎵",l:"Concert"},{id:"weekend",e:"🏡",l:"Weekend away"}]
                .filter(t=>allKinds||t.id===planType||t.id==="restaurant"||t.id==="concert").map(t=>(
                <button key={t.id} onClick={()=>{
                  // A Home idea's length belonged to its kind: "4 nights in
                  // Seattle" turned into a weekend is Friday to Sunday, not
                  // Friday to Tuesday, so the length goes with the change.
                  if(t.id!==planType)setSuggestedNights(0);
                  setPlanType(t.id);
                }} style={{padding:"16px 12px",borderRadius:14,border:`2px solid ${planType===t.id?C.accentText:C.border}`,background:planType===t.id?C.accentDim:C.s2,cursor:"pointer",textAlign:"center"}}>
                  <div style={{fontSize:26,marginBottom:6}}>{t.e}</div><div style={{fontSize:13,fontWeight:600,color:C.t1}}>{t.l}</div>
                </button>
              ))}
            </div>
            {!allKinds&&(
              <button onClick={()=>setAllKinds(true)}
                style={{marginTop:12,background:"none",border:"none",padding:"6px 0",color:C.accentText,fontSize:13,fontWeight:600,cursor:"pointer"}}>
                Planning something bigger? A trip or a weekend →
              </button>
            )}
          </div>
        )}

        {label==="Where"&&(
          <div>
            <div className="pt" style={{marginBottom:6}}>Where is it?</div>
            <div style={{fontSize:13,color:C.t2,marginBottom:14}}>The town or city. Everything Reach suggests is found there.</div>
            {where?(
              <div style={{padding:"12px 14px",borderRadius:14,border:`2px solid ${C.accentText}`,background:C.accentDim,display:"flex",justifyContent:"space-between",alignItems:"center",gap:10}}>
                <div style={{fontSize:14,color:C.t1,fontWeight:600}}>{where.label}</div>
                <button className="bsm" onClick={()=>{setWhere(null);setWhereQuery("");}}>Change</button>
              </div>
            ):(
              <>
                <input className="inp" autoFocus value={whereQuery} placeholder="Charlotte, NC"
                  onChange={e=>{setWhereQuery(e.target.value);findWhere(e.target.value);}}/>
                {whereLooking&&<div style={{fontSize:12,color:C.t3,marginTop:8}}>Looking…</div>}
                {whereHits.map((h,i)=>(
                  <div key={i} {...pressable}
                    onClick={()=>{setWhere({city:h.city||h.label.split(",")[0].trim(),country:h.country||null,label:h.label.split(",").slice(0,3).join(","),lat:Number.isFinite(h.lat)?h.lat:null,lng:Number.isFinite(h.lng)?h.lng:null});setWhereHits([]);}}
                    style={{padding:"10px 2px",borderTop:`1px solid ${C.border}`,fontSize:13,color:C.t1,cursor:"pointer",lineHeight:1.4}}>
                    {h.label}
                  </div>
                ))}
              </>
            )}
          </div>
        )}

        {label==="When"&&(
          <div>
            {isEvent?(
              <>
                <div className="pt" style={{marginBottom:6}}>When is it?</div>
                <div style={{fontSize:13,color:C.t2,marginBottom:18}}>
                  {planType==="restaurant"?"Pick the date and time for your dinner.":"Pick the date for the concert or event."}
                </div>
                <div style={{marginBottom:12}}>
                  <div style={{fontSize:11,color:C.t3,textTransform:"uppercase",letterSpacing:".06em",marginBottom:6}}>Date</div>
                  <input aria-label="Date" type="date" className="inp" value={eventDate} min={today()} {...fieldProps("bad-plandates",datesWrong)} onChange={e=>setEventDate(e.target.value)} style={{color:C.t1}}/>
                  <FieldNote id="bad-plandates" text={datesWrong?.text}/>
                </div>
                {planType==="restaurant"&&(
                  <div style={{marginBottom:14}}>
                    <div style={{fontSize:11,color:C.t3,textTransform:"uppercase",letterSpacing:".06em",marginBottom:6}}>Reservation time (optional)</div>
                    <input aria-label="Time" type="time" className="inp" value={eventTime} onChange={e=>setEventTime(e.target.value)} style={{color:C.t1}}/>
                  </div>
                )}
                {planType==="concert"&&(
                  <div style={{marginBottom:14}}>
                    <div style={{fontSize:12,color:C.t2,marginBottom:8}}>Do you already have a specific event in mind?</div>
                    <input aria-label="Plan name" className="inp" value={planName} onChange={e=>setPlanName(e.target.value)} placeholder="Artist or event name (optional)" style={{marginBottom:8}}/>
                  </div>
                )}
                {eventDate&&(
                  <div style={{background:C.accentDim,border:`1px solid ${C.accentBorder}`,borderRadius:14,padding:"12px 16px",textAlign:"center",marginBottom:14}}>
                    <div style={{fontFamily:"var(--font-display)",fontSize:22,color:C.t1}}>
                      {new Date(eventDate+"T12:00:00").toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric"})}
                    </div>
                    {eventTime&&<div style={{fontSize:13,color:C.accentText,marginTop:4}}>{eventTime}</div>}
                  </div>
                )}
              </>
            ):(
              <>
                <div className="pt" style={{marginBottom:6}}>When?</div>
                <div style={{fontSize:13,color:C.t2,marginBottom:18}}>
                  {/* Nothing checks anyone's availability. Saying so was a
                      promise the app had no way to keep, and it is the sort
                      a group finds out about the hard way. */}
                  {isWeekend?"Pick your weekend getaway dates.":"Pick the dates. Everyone gets asked before anything is booked."}
                </div>
                {where?.city&&(
                  <PlaceClimate hint city={where.city} country={where.country} lat={where.lat??null} lng={where.lng??null}
                    startDate={startDate||null} endDate={endDate||null}/>
                )}
                {isWeekend&&(
                  <div style={{display:"flex",gap:8,marginBottom:14,flexWrap:"wrap"}}>
                    {["This weekend","Next weekend","In 2 weeks","In a month"].map(preset=>(
                      <button key={preset} onClick={()=>{
                        // Always a Friday to a Sunday, in the person's own
                        // days. "In 2 weeks" used to be twelve days out
                        // whatever today was — a Tuesday-to-Thursday weekend
                        // when asked on a Saturday — and the dates were UTC,
                        // so after 8pm Eastern "This weekend" slid a day.
                        const d=new Date();
                        const toFri=(5-d.getDay()+7)%7;
                        const offset=toFri+(preset.includes("Next")?7:preset.includes("2 weeks")?14:preset.includes("month")?28:0);
                        const fri=new Date(d.getFullYear(),d.getMonth(),d.getDate()+offset);
                        const sun=new Date(fri.getFullYear(),fri.getMonth(),fri.getDate()+2);
                        setStartDate(today(fri));
                        setEndDate(today(sun));
                        // The preset chose both days; the idea's length no
                        // longer decides the return date.
                        setSuggestedNights(0);
                      }} style={{padding:"7px 14px",borderRadius:20,border:`1px solid ${C.border}`,background:C.s2,color:C.t2,fontSize:12,fontWeight:500,cursor:"pointer"}}>
                        {preset}
                      </button>
                    ))}
                  </div>
                )}
                <div style={{display:"flex",gap:10,marginBottom:12}}>
                  <div style={{flex:1}}>
                    <div style={{fontSize:11,color:C.t3,textTransform:"uppercase",letterSpacing:".06em",marginBottom:6}}>{isWeekend?"Friday":"Departure"}</div>
                    <input aria-label="First day" type="date" className="inp" value={startDate} min={today()} {...fieldProps("bad-plandates",datesWrong?.field==="start")} onChange={e=>pickStart(e.target.value)} style={{color:C.t1}}/>
                  </div>
                  <div style={{flex:1}}>
                    <div style={{fontSize:11,color:C.t3,textTransform:"uppercase",letterSpacing:".06em",marginBottom:6}}>{isWeekend?"Sunday":"Return"}</div>
                    <input aria-label="Last day" type="date" className="inp" value={endDate} min={startDate||today()} {...fieldProps("bad-plandates",datesWrong?.field==="end")} onChange={e=>pickEnd(e.target.value)} style={{color:C.t1}}/>
                  </div>
                </div>
                <FieldNote id="bad-plandates" text={datesWrong?.text}/>
                {suggestedNights>0&&(
                  <div style={{fontSize:12,color:C.t3,marginBottom:12,lineHeight:1.5}}>
                    The idea was {suggestedNights} night{suggestedNights===1?"":"s"}, so the return date follows the first day. Change either.
                  </div>
                )}
                {nights()>0&&(
                  <div style={{background:C.accentDim,border:`1px solid ${C.accentBorder}`,borderRadius:14,padding:"12px 16px",marginBottom:14,textAlign:"center"}}>
                    <div style={{fontFamily:"var(--font-display)",fontSize:28,color:C.t1}}>{getDurationLabel()}</div>
                    <div style={{fontSize:12,color:C.t2,marginTop:2}}>{selGroup?.name} · {selGroup?.memberIds?.length||"?"} people</div>
                  </div>
                )}
              </>
            )}
            {selGroup&&(
              <div style={{background:C.s2,borderRadius:14,padding:14,border:`1px solid ${C.border}`}}>
                <div style={{fontSize:12,color:C.t2,marginBottom:8}}><strong style={{color:C.t1}}>{isEvent?"Going with:":"Traveling with:"}</strong></div>
                <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
                  {selGroup.memberIds.map(uid=>{const u=um[uid];return u?(<div key={uid} style={{display:"flex",alignItems:"center",gap:6,background:C.s3,borderRadius:20,padding:"4px 10px"}}><div className="av" style={{background:u.color,width:18,height:18,fontSize:10}}>{u.initials}</div><span style={{fontSize:12,color:C.t1}}>{u.name.split(" ")[0]}</span></div>):null;})}
                </div>
              </div>
            )}
          </div>
        )}

        {(label==="Cuisine"||label==="Genre"||label==="Vibe")&&(
          <div>
            {planType==="restaurant"?(
              <>
                <div className="pt" style={{marginBottom:6}}>What are you in the mood for?</div>
                <div style={{fontSize:13,color:C.t2,marginBottom:18}}>Reach will find the best options for your group.</div>
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:16}}>
                  {CUISINES.map(c=>(
                    <button key={c.id} onClick={()=>setCuisine(c.id)} style={{padding:"14px 10px",borderRadius:14,border:`2px solid ${cuisine===c.id?C.accentText:C.border}`,background:cuisine===c.id?C.accentDim:C.s2,cursor:"pointer",textAlign:"center"}}>
                      <div style={{fontSize:24,marginBottom:4}}>{c.e}</div><div style={{fontSize:12,fontWeight:600,color:C.t1}}>{c.l}</div>
                    </button>
                  ))}
                </div>
                <div className="sl" style={{marginBottom:8}}>Atmosphere</div>
                <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
                  {["Casual & fun","Date night vibes","Special occasion","Lively & loud","Quiet & intimate"].map(a=>(
                    <button key={a} onClick={()=>setVibe(v=>v===a?null:a)} style={{padding:"8px 14px",borderRadius:20,border:`1.5px solid ${vibe===a?C.accentText:C.border}`,background:vibe===a?C.accentDim:C.s2,color:vibe===a?C.accentText:C.t2,fontSize:13,cursor:"pointer"}}>{a}</button>
                  ))}
                </div>
              </>
            ):planType==="concert"?(
              <>
                <div className="pt" style={{marginBottom:6}}>What kind of show?</div>
                <div style={{fontSize:13,color:C.t2,marginBottom:18}}>This helps us find events your whole group will love.</div>
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:16}}>
                  {GENRES.map(g=>(
                    <button key={g.id} onClick={()=>setConcertGenre(g.id)} style={{padding:"14px 10px",borderRadius:14,border:`2px solid ${concertGenre===g.id?C.accentText:C.border}`,background:concertGenre===g.id?C.accentDim:C.s2,cursor:"pointer",textAlign:"center"}}>
                      <div style={{fontSize:24,marginBottom:4}}>{g.e}</div><div style={{fontSize:12,fontWeight:600,color:C.t1}}>{g.l}</div>
                    </button>
                  ))}
                </div>
                <div className="sl" style={{marginBottom:8}}>Venue type</div>
                <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
                  {["Arena","Club / Bar","Outdoor festival","Intimate venue","Theater"].map(v=>(
                    <button key={v} onClick={()=>setDest(d=>d===v?null:v)} style={{padding:"8px 14px",borderRadius:20,border:`1.5px solid ${dest===v?C.accentText:C.border}`,background:dest===v?C.accentDim:C.s2,color:dest===v?C.accentText:C.t2,fontSize:13,cursor:"pointer"}}>{v}</button>
                  ))}
                </div>
              </>
            ):(
              <>
                <div className="pt" style={{marginBottom:6}}>What's the vibe?</div>
                <div style={{fontSize:13,color:C.t2,marginBottom:18}}>This shapes every AI recommendation.</div>
                <div className="sl" style={{marginBottom:10}}>Energy</div>
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:18}}>
                  {[{id:"chill",e:"🧘",l:"Chill & Relax"},{id:"active",e:"⚡",l:"High Energy"},{id:"culture",e:"🎭",l:"Culture & Arts"},{id:"mix",e:"🎲",l:"Mix It Up"}].map(v=>(
                    <button key={v.id} onClick={()=>setVibe(v.id)} style={{padding:"16px 12px",borderRadius:14,border:`2px solid ${vibe===v.id?C.accentText:C.border}`,background:vibe===v.id?C.accentDim:C.s2,cursor:"pointer",textAlign:"center"}}>
                      <div style={{fontSize:28,marginBottom:6}}>{v.e}</div><div style={{fontSize:13,fontWeight:600,color:C.t1}}>{v.l}</div>
                    </button>
                  ))}
                </div>
                <div className="sl" style={{marginBottom:10}}>Destination style</div>
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
                  {[{id:"city",e:"🏙️",l:"City"},{id:"beach",e:"🏖️",l:"Beach"},{id:"mountains",e:"🏔️",l:"Mountains"},{id:"nature",e:"🌿",l:"Nature"}].map(d=>(
                    <button key={d.id} onClick={()=>setDest(d.id)} style={{padding:"16px 12px",borderRadius:14,border:`2px solid ${dest===d.id?C.accentText:C.border}`,background:dest===d.id?C.accentDim:C.s2,cursor:"pointer",textAlign:"center"}}>
                      <div style={{fontSize:28,marginBottom:6}}>{d.e}</div><div style={{fontSize:13,fontWeight:600,color:C.t1}}>{d.l}</div>
                    </button>
                  ))}
                </div>
                {/* Nothing on file and nothing from the browser. Say what is
                    missing and where to put it, rather than showing six
                    places in a city nobody is in. */}
                {needLocation&&(
                  <div style={{marginTop:16,background:C.s2,border:`1px solid ${C.border}`,borderRadius:16,padding:14}}>
                    <div style={{fontSize:13.5,color:C.t1,fontWeight:600,marginBottom:5}}>Where are you?</div>
                    <div style={{fontSize:12.5,color:C.t2,lineHeight:1.55,marginBottom:10}}>
                      Suggestions are real places you can get to, so we need the town to look in.
                      Add it once and every suggestion after this reads it.
                    </div>
                    <button className="bsm bsm-p" onClick={()=>{onBack();push("profile");}}>Add your town →</button>
                  </div>
                )}
                {isTrip&&!isSoloGroup&&(
                  <div style={{marginTop:16,background:C.s2,border:`1px solid ${C.border}`,borderRadius:16,padding:14}}>
                    <div style={{fontSize:13.5,color:C.t1,fontWeight:600,marginBottom:5}}>Want Reach to find the places?</div>
                    <div style={{fontSize:12.5,color:C.t2,lineHeight:1.55,marginBottom:10}}>
                      For {selGroup?.name||"a group"}, Reach finds trips from what every one of you
                      wants: everybody answers the same questions, then you get three trip ideas.
                      Or carry on here and name the places yourself.
                    </div>
                    <button className="bsm bsm-p" onClick={()=>{clearDraft();(replace||push)("groupTrip",{groupId:gid});}}>
                      Plan it as a group trip →
                    </button>
                  </div>
                )}
                {isSoloGroup&&aiRecs.length>0&&(
                  <div style={{marginTop:16}}>
                    <div className="sl" style={{marginBottom:10}}>✨ AI picks for you</div>
                    <div style={{display:"flex",gap:10,overflowX:"auto",scrollbarWidth:"none",paddingBottom:4}}>
                      {aiRecs.slice(0,3).map((r,i)=>(
                        <div key={i} style={{minWidth:160,background:C.s2,border:`1px solid ${C.border}`,borderRadius:14,padding:12,flexShrink:0}}>
                          <div style={{fontSize:22,marginBottom:4}}>{r.emoji}</div>
                          <div style={{fontSize:13,fontWeight:600,color:C.t1,marginBottom:2}}>{r.title}</div>
                          <div style={{fontSize:11,color:C.t2,marginBottom:4}}>{r.price}</div>
                          <div style={{fontSize:11,color:C.t3,lineHeight:1.4}}>{r.reason}</div>
                        </div>
                      ))}
                      {loadingRecs&&<div style={{minWidth:120,background:C.s2,border:`1px solid ${C.border}`,borderRadius:14,padding:12,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}><div style={{fontSize:12,color:C.t3}}>Loading AI picks…</div></div>}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {label==="Stay"&&(
          <div>
            <div className="pt" style={{marginBottom:6}}>Where to stay?</div>
            <div style={{fontSize:13,color:C.t2,marginBottom:18}}>Choose your preferred accommodation type.</div>
            <div style={{display:"flex",flexDirection:"column",gap:10}}>
              {[{id:"hotel",e:"🏨",l:"Hotel",s:"Service & convenience"},{id:"rental",e:"🏡",l:"Vacation rental",s:"Space & flexibility"},{id:"luxury",e:"✨",l:"Luxury resort",s:"Premium all-inclusive"},{id:"boutique",e:"🎪",l:"Boutique / Unique",s:"One-of-a-kind stays"},{id:"hostel",e:"🎒",l:"Budget / Hostel",s:"Save money, meet people"}].map(a=>(
                <button key={a.id} onClick={()=>setAccom(a.id)} style={{padding:"14px 16px",borderRadius:14,border:`2px solid ${accom===a.id?C.accentText:C.border}`,background:accom===a.id?C.accentDim:C.s2,cursor:"pointer",textAlign:"left",display:"flex",alignItems:"center",gap:14}}>
                  <span style={{fontSize:26}}>{a.e}</span>
                  <div style={{flex:1}}><div style={{fontSize:14,fontWeight:600,color:C.t1}}>{a.l}</div><div style={{fontSize:12,color:C.t2}}>{a.s}</div></div>
                  {accom===a.id&&<div style={{color:C.accentText}}><Ic.Check/></div>}
                </button>
              ))}
            </div>
          </div>
        )}

        {label==="Rules"&&(
          <div>
            <div className="pt" style={{marginBottom:6}}>Any dealbreakers?</div>
            <div style={{fontSize:13,color:C.t2,marginBottom:18}}>Reach won't recommend anything that crosses these lines.</div>
            <div style={{display:"flex",flexWrap:"wrap",gap:8,marginBottom:18}}>
              {DBS.map(d=>{const sel=bks.includes(d);return(
                <button key={d} onClick={()=>setBks(b=>sel?b.filter(x=>x!==d):[...b,d])} style={{padding:"8px 14px",borderRadius:20,border:`1.5px solid ${sel?C.red:C.border}`,background:sel?C.redDim:C.s2,color:sel?C.red:C.t2,fontSize:13,fontWeight:500,cursor:"pointer"}}>
                  {sel?"✕ ":""}{d}
                </button>
              );})}
            </div>
          </div>
        )}

        {label==="Budget"&&(
          <div>
            <div className="pt" style={{marginBottom:6}}>What's the budget?</div>
            <div style={{fontSize:13,color:C.t2,marginBottom:18}}>Per person, everything in. We plan three options around it.</div>
            {/* No "AI cost estimate" here: it was this very answer multiplied by
                0.7 and 1.05, labelled as if something had worked it out. A real
                estimate comes after the plan is built, from its own lines. */}
            <div style={{background:C.s1,border:`2px solid ${C.accentText}`,borderRadius:16,padding:"14px 20px",display:"flex",alignItems:"center",gap:8,marginBottom:14}}>
              <span style={{fontFamily:"var(--font-display)",fontSize:28,color:C.t3}}>$</span>
              <input aria-label="Budget per person" style={{background:"none",border:"none",fontFamily:"var(--font-display)",fontSize:36,color:C.t1,width:"100%"}} value={budget} onChange={e=>setBudget(e.target.value.replace(/\D/g,""))} inputMode="numeric" placeholder="2500"/>
              <span style={{fontSize:12,color:C.t3}}>max</span>
            </div>
            <div style={{fontSize:12,color:C.t2,margin:"-6px 0 12px"}}>
              {isEvent
                ?`${plural(selGroup?.memberIds?.length||1,"person","people")} · ${getBudgetLabel()}`
                :`${plural(selGroup?.memberIds?.length||1,"traveller")} · ${nights()>0?plural(nights(),"night")+" · ":""}${getBudgetLabel()}`}
            </div>
            <div style={{display:"flex",gap:8,marginBottom:18}}>
              {getBudgetPresets().map(v=>(
                <button key={v} onClick={()=>setBudget(v)} style={{flex:1,padding:"8px 4px",borderRadius:10,border:`1px solid ${budget===v?C.accentText:C.border}`,background:budget===v?C.accentDim:C.s2,color:budget===v?C.accentText:C.t2,fontSize:12,fontWeight:600,cursor:"pointer"}}>${parseInt(v).toLocaleString()}</button>
              ))}
            </div>
            {/* Solo mode is first-class: a group of one gets the same flow with
                the voting UI absent, never a toggle asking them to vote
                against themselves. */}
            {!isSoloGroup&&(
              <div style={{background:C.s2,border:`1px solid ${C.border}`,borderRadius:14,padding:14,marginBottom:6}}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:voting?12:0}}>
                  <div><div style={{fontSize:14,fontWeight:500,color:C.t1}}>Enable destination voting</div><div style={{fontSize:12,color:C.t2,marginTop:2}}>Let everyone have a say on where you end up</div></div>
                  <button onClick={()=>setVoting(v=>!v)} aria-pressed={voting} style={{width:44,height:26,borderRadius:13,background:voting?C.accentText:C.s3,border:`1px solid ${voting?C.accentText:C.border}`,cursor:"pointer",position:"relative",transition:"background .2s",flexShrink:0}}>
                    <div style={{width:20,height:20,borderRadius:"50%",background:C.s1,position:"absolute",top:2,left:voting?21:2,transition:"left .2s"}}/>
                  </button>
                </div>
                {voting&&vopts.map((opt,i)=>(
                  <input aria-label="Something to vote on" key={i} className="inp" style={{fontSize:13,marginTop:8}} placeholder={`Option ${i+1} (e.g. Lisbon)`} value={opt} onChange={e=>setVopts(v=>v.map((x,j)=>j===i?e.target.value:x))}/>
                ))}
              </div>
            )}
          </div>
        )}

        {stillNeeded()&&<div style={{fontSize:12,color:C.t2,textAlign:"center",paddingTop:14,lineHeight:1.45}}>{stillNeeded()}</div>}
        <div style={{display:"flex",gap:10,paddingTop:16,paddingBottom:30}}>
          {step>0&&<button className="bs" style={{flex:1}} onClick={()=>setStep(s=>s-1)}>← Back</button>}
          {step===0&&<button className="bs" style={{flex:1}} onClick={handleBack}>Cancel</button>}
          {step<STEPS.length-1
            ?<button className="bp" style={{flex:2}} disabled={!canContinue()} onClick={()=>setStep(s=>s+1)}>Continue →</button>
            :<button className="bp" style={{flex:2}} disabled={!budget||finishing} onClick={finish}>
              {planType==="restaurant"?"Plan dinner 🍽️"
              :planType==="concert"?"Plan this night 🎵"
              :planType==="weekend"?"Plan this weekend 🏡"
              :"Create trip 🎉"}
            </button>
          }
        </div>
      </div>
    </div>
  );
}

// ─── What now, and how far along ──────────────────────────────────────────
// One answer to "what now" for a plan, and every screen asks it: the Home
// "Waiting on you" list, the chips on Home, the group and the plan, the plan
// screen's rail and the checkout's button. It is lib/next-action.ts
// getNextAction, fed from the rows the server holds — never from
// plans.status on its own, which said "Approved" over a trip nobody could
// book and "Planning" over one that was paid for.
//
// The rail is the owner's decision of 25 September: Plan → Vote → Lock in →
// Pay → Booked, replacing the three sign-off tabs. It comes on the same
// answer (`rail`), so the dots and the button under them cannot disagree.

/** What a screen hands getNextAction for one plan. */
function nextInput(plan,group,me,{bookings,funding,readiness,vote,outcome,reservations}={}){
  return {
    plan:{
      id:plan.id,groupId:group?.id||null,status:plan.status||null,type:plan.type||null,
      title:plan.title||null,destStyle:plan.destStyle||null,
      // A vote exists: the group's saved ideas, or options put to the group
      // (a plan still "planning" with options has not been sent round yet).
      hasOptions:!!plan.hasIdeas||((plan.options||[]).length>0&&plan.status!=="planning"),
      createdBy:plan.createdBy||null,itinerary:plan.itinerary||[],
      organiserIsMe:!!me&&isOrganiser({role:group?.role,createdBy:plan.createdBy||null,userId:me}),
    },
    bookings:bookings||[],funding:funding||null,
    // Null when the read failed: then nobody is named and nothing is asked.
    readiness:readiness?.preferences||null,
    essentials:Array.isArray(readiness?.travelers)?{travelers:readiness.travelers}:null,
    memberCount:(group?.memberIds||[]).length,me:me||null,vote:vote||null,outcome:outcome||null,
    bookableSkipped:BOOKABLE_SKIPS.get(plan.id)??null,
    // How each table will be reserved (GET …/reservations), where it was
    // read: without it a table Reach can book reads as a hand-off.
    reservations:Array.isArray(reservations)?reservations:null,
  };
}

/**
 * The answer, or null where it cannot be given honestly: a plan not saved
 * yet, or the bookings or the money unread. A chip that guessed would be the
 * status pill all over again.
 */
function nextFor(plan,group,me,got){
  if(!plan||!group||isTempId(plan.id)||!got)return null;
  if(!Array.isArray(got.bookings)||!got.funding)return null;
  try{
    const na=getNextAction(nextInput(plan,group,me,got));
    // `allBooked` is the plan's rows; `bookedForMe` is whether this person is
    // on them. Somebody who joined after the flight was bought is not, and
    // "Your trip", "See your trip" and the celebration read this one.
    return na?{...na,bookedForMe:bookedForMe(na.allBooked,got.funding?.notOnBooked,me)}:na;
  }
  catch(e){console.error("[next] could not work out what's next",{planId:plan.id},e);return null;}
}

// The reads behind a list of plans (Home, a group). Shared, and kept for a
// short while, so Home and the group tab opening one after the other ask
// once. forgetNext drops a plan's after anything changes it.
const NEXT_READS=new Map();
// What POST /bookable said it skipped, by plan, this session: the checkout
// writes it on the way in. Without it a line with no row reads as "not
// priced yet" — and "Checkout prices it" on a line checkout already could
// not price sends them round in a loop.
const BOOKABLE_SKIPS=new Map();
function readNextInputs(plan){
  const hit=NEXT_READS.get(plan.id);
  if(hit&&Date.now()-hit.at<30000)return hit.p;
  const get=u=>fetch(u).then(r=>r.ok?r.json():null).catch(()=>null);
  const p=Promise.all([
    get(`/api/bookings?planId=${plan.id}`),
    get(`/api/plans/${plan.id}/funding`),
    get(`/api/plans/${plan.id}/readiness`),
    plan.status==="voting"?get(`/api/plans/${plan.id}/vote`):Promise.resolve(null),
    (plan.itinerary||[]).some(i=>i.type==="restaurant")?readTables(plan.id):Promise.resolve(null),
  ]).then(([b,f,r,v,t])=>({
    bookings:b?(Array.isArray(b)?b:(b.bookings||[])):null,
    funding:f,readiness:r,vote:v,reservations:t,
  }));
  NEXT_READS.set(plan.id,{at:Date.now(),p});
  return p;
}
function forgetNext(planId){NEXT_READS.delete(planId);}

/** planId → the next action (or null), for each { plan, group }. */
function useNextActions(entries,me){
  const key=entries.map(({plan:p})=>`${p.id}:${p.status}:${p.destStyle}:${(p.itinerary||[]).length}`).join(",");
  const [got,setGot]=useState({});
  useEffect(()=>{
    let live=true;
    const saved=entries.filter(({plan:p})=>!isTempId(p.id));
    if(!saved.length)return;
    Promise.all(saved.map(({plan:p})=>readNextInputs(p).then(d=>[p.id,d])))
      .then(rows=>{if(live)setGot(Object.fromEntries(rows));});
    return()=>{live=false;};
  },[key]);
  const out={};
  for(const {plan:p,group:g} of entries)out[p.id]=nextFor(p,g,me,got[p.id]);
  return out;
}

/** The CTA's id for instrumentation: what it does, never what it says. */
/** A chip's colour, from the answer: green when nothing is left, amber when it needs somebody. */
const nextTone=na=>na.state==="booked"?"pill-g":na.state==="needs_attention"||na.state==="needs_travel_details"?"pill-a":"pill-p";
/** The same tones over a dark photo or gradient, whatever the theme: light text on a tint. */
const HEADER_CHIP={
  "pill-g":{background:"rgba(16,185,129,.30)",color:"#ecfdf5"},
  "pill-a":{background:"rgba(245,158,11,.32)",color:"#fffbeb"},
  "pill-p":{background:"rgba(255,255,255,.18)",color:"white"},
};

const ctaId=c=>!c?"none":c.kind==="navigate"?`${c.route.screen}${c.route.params?.initialTab?`:${c.route.params.initialTab}`:""}`
  :c.kind==="nudge"?`nudge:${c.nudge}`:c.kind==="confirm"?(c.bookingId?"confirm:booking":"confirm:line"):c.kind==="reserve"?`reserve:${c.path}`:"link";

/** Once per screen, plan and state: which answer somebody was shown. */
function useNextShown(na,{planId,groupId,screen}){
  const said=useRef(null);
  useEffect(()=>{
    if(!na||!planId)return;
    const k=`${planId}:${na.state}`;
    if(said.current===k)return;
    said.current=k;
    trackEvent("checkout_state_shown",{state:na.state,cta:ctaId(na.cta),screen},{planId,groupId});
  },[na?.state,planId]);
}

/**
 * "I've got it": a booking somebody finished on the seller's own site, with
 * the confirmation number they were given, if any. POST
 * /api/bookings/[id]/confirmation answers { booking, kept }. Throws the
 * server's own sentence when it refuses.
 */
async function saySorted(bookingId,number){
  const r=await fetchWithin(`/api/bookings/${bookingId}/confirmation`,{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({confirmationNumber:number||null})});
  const d=await r.json().catch(()=>({}));
  if(!r.ok)throw new Error(d.error||"Couldn't save that — try again");
  return d;
}

/**
 * Doing what a CTA says. `local` goes first, for a screen that can do the
 * thing itself rather than open another one (the plan screen locking the
 * plan in, the checkout paying). Resolves true when something changed, so
 * the caller reads the plan again and shows the next state where it is.
 */
async function runNextCta(cta,{na,screen,planId,groupId,push,toast,goToProfileSection,markItem,local}){
  if(!cta)return false;
  trackEvent("checkout_cta_tapped",{state:na?.state||"none",cta:ctaId(cta),screen},{planId,groupId});
  if(local){const done=await local(cta);if(done!==undefined)return done;}
  if(cta.kind==="navigate"){
    const {screen:to,params}=cta.route;
    if(to==="profile"){goToProfileSection?goToProfileSection("flying"):toast("Add them in Profile, under flying details");return false;}
    push(to,params);
    return false;
  }
  // A table: the plan's Book tab holds it, and opens it in a sheet pressed
  // once — the press just made. A screen that can show the table itself
  // (the plan, checkout) does so through `local` above.
  if(cta.kind==="reserve"){
    push("planDetail",{planId,groupId,initialTab:"bookings",tableId:cta.bookingId,tablePath:cta.path||null,tableTime:cta.time||null});
    return false;
  }
  if(cta.kind==="link"){
    if(/^(tel|mailto):/.test(cta.href))window.location.href=cta.href;
    else window.open(cta.href,"_blank","noopener,noreferrer");
    return false;
  }
  if(isTempId(planId)){toast("This plan is still saving — try again in a moment");return false;}
  if(cta.kind==="nudge"){
    try{
      const r=await fetch(`/api/plans/${planId}/notify`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({kind:cta.nudge})});
      const d=await r.json().catch(()=>({}));
      toast(nudgeOutcome(r.status,d).text);
    }catch(e){console.error("[next] reminder failed",{planId,kind:cta.nudge},e);toast("Couldn't send that nudge — try again in a moment.");}
    return false;
  }
  if(cta.kind==="confirm"&&cta.itemId){
    const ok=await markItem?.(cta.itemId);
    return ok!==false;
  }
  if(cta.kind==="confirm"&&cta.bookingId){
    // "I've got it" on a row somebody bought on the seller's own site. The
    // number goes on the booking (bookings.confirmation_number), through the
    // one route that records something booked elsewhere. `kept` is false only
    // before that column exists: the booking is still marked done, and the
    // number is not lost quietly — they are told to keep it.
    const number=String(cta.confirmation||"").trim();
    try{
      const d=await saySorted(cta.bookingId,number);
      toast(number&&!d.kept?"Marked as got — keep that number somewhere handy":number?`Marked as got · you entered ${number}`:"Marked as got");
      forgetNext(planId);
      return true;
    }catch(e){console.error("[next] could not record it as got",{bookingId:cta.bookingId},e);toast(e.message);return false;}
  }
  return false;
}

// ─── The moment it is all booked ──────────────────────────────────────────
// Owner, 25 September: celebrate only when every booking that is not opted
// out is confirmed — getNextAction's `allBooked`, nothing looser — and once
// per plan per person. "Once" is the server's to say (POST
// /api/plans/[planId]/celebrated, a claim that answers { first: true } the
// one time it is new), so it does not come back after a refresh or on a
// second phone. A server without that route yet answers 404 as a page, not
// JSON; then this device remembers it in localStorage, which is the best
// that can be done until the route is there.
//
// Asked at most once per plan per tab, from whichever screen sees it first:
// the checkout that just finished it, or the plan screen opened later.
const CELEBRATION_ASKED=new Set();
function useCelebration(planId,allBooked,{groupId,screen}){
  const [show,setShow]=useState(false);
  useEffect(()=>{
    if(!allBooked||!planId||isTempId(planId)||CELEBRATION_ASKED.has(planId))return;
    CELEBRATION_ASKED.add(planId);
    const seenHere=()=>{try{return !!localStorage.getItem(celebratedKey(planId));}catch{return false;}};
    const remember=()=>{try{localStorage.setItem(celebratedKey(planId),"1");}catch{}};
    (async()=>{
      let first=false;
      try{
        const r=await fetch(`/api/plans/${planId}/celebrated`,{method:"POST"});
        const json=/json/.test(r.headers.get("content-type")||"");
        if(!json&&(r.status===404||r.status===405))first=!seenHere();
        else if(r.ok)first=claimWasFirst(await r.json().catch(()=>null));
        else console.error("[celebration] the claim was refused",{planId,status:r.status});
      }catch(e){
        // Unsure is not shown. A celebration twice is worse than none.
        console.error("[celebration] could not ask whether this is new",{planId},e);
      }
      remember();
      if(first){setShow(true);trackEvent("celebration_shown",{screen},{planId,groupId});}
    })();
  },[planId,allBooked]);
  return [show,()=>setShow(false)];
}

/**
 * Full screen, about two and a half seconds, gone at a tap or Escape.
 * Someone who has asked their system for less movement gets the same card
 * standing still — no confetti, no pop.
 */
function Celebration({title,sub,onDone}){
  const reduced=prefersReducedMotion();
  const done=useRef(onDone);done.current=onDone;
  useEffect(()=>{
    const t=setTimeout(()=>done.current(),2500);
    const key=e=>{if(e.key==="Escape")done.current();};
    window.addEventListener("keydown",key);
    return()=>{clearTimeout(t);window.removeEventListener("keydown",key);};
  },[]);
  const bits=reduced?[]:Array.from({length:40},(_,i)=>i);
  return(
    <div role="dialog" aria-modal="true" aria-label={title} onClick={()=>done.current()}
      style={{position:"fixed",inset:0,zIndex:1000,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",
        padding:"28px",textAlign:"center",overflow:"hidden",cursor:"pointer",
        background:`linear-gradient(160deg,#064E3B,${C.green})`}}>
      {!reduced&&<style dangerouslySetInnerHTML={{__html:`@keyframes rfall{0%{transform:translateY(-20px) rotate(0deg);opacity:1}100%{transform:translateY(110vh) rotate(540deg);opacity:0}}@keyframes rpop{0%{transform:scale(.6);opacity:0}60%{transform:scale(1.08);opacity:1}100%{transform:scale(1)}}`}}/>}
      {bits.map(i=>(<span key={i} aria-hidden="true" style={{position:"absolute",left:(i*137)%100+"%",top:-12,width:8,height:12,borderRadius:2,
        background:[C.accent,"#FFFFFF",C.blue,"#F472B6"][i%4],animation:`rfall ${1.8+(i%5)*.3}s ${(i%7)*.12}s ease-in forwards`}}/>))}
      {/* The same gold pin that drops for paid and joined: booked. */}
      <div aria-hidden="true" style={{width:84,height:84,borderRadius:"50%",background:"rgba(255,255,255,.16)",display:"flex",alignItems:"center",
        justifyContent:"center",marginBottom:20,animation:reduced?"none":"rpop .5s ease-out both"}}><PinDrop size={30} label="Booked"/></div>
      <div style={{fontFamily:"var(--font-display)",fontSize:32,lineHeight:1.15,color:"white",maxWidth:340}}>{title}</div>
      {sub&&<div style={{fontSize:14.5,color:"rgba(255,255,255,.8)",marginTop:10,maxWidth:320,lineHeight:1.5}}>{sub}</div>}
      <button onClick={e=>{e.stopPropagation();done.current();}}
        style={{position:"absolute",bottom:"max(28px, env(safe-area-inset-bottom))",background:"rgba(255,255,255,.16)",border:"none",color:"white",
          fontSize:13,fontWeight:700,padding:"10px 22px",borderRadius:999,cursor:"pointer",minHeight:44}}>Skip</button>
    </div>
  );
}

/** The celebration's words for one plan. */
function celebrationFor(plan,group){
  return {
    title:celebrationTitle({city:plan?.destinationCity||null,title:plan?.title||null,
      night:planKind(plan?.type)==="night",solo:(group?.memberIds||[]).length<=1}),
    sub:[plan?.startDate?plan.dates:null,"Every booking is confirmed."].filter(Boolean).join(" · "),
  };
}

/**
 * Plan → Vote → Lock in → Pay → Booked. A dot already done opens what it was about.
 *
 * Read aloud as well as drawn: the step the plan is on differs from the
 * others only by fill, ring and weight, so each item says its state in
 * words and the current one carries aria-current="step". A done dot is a
 * button at least 44px tall, the whole column, not the 14px dot.
 */
function ProgressRail({rail,onDot}){
  if(!rail?.length)return null;
  const SAID={done:"done",current:"current step",todo:"to do"};
  return(
    <ol aria-label="Where this plan is up to" style={{display:"flex",alignItems:"flex-start",padding:"14px 12px 0",margin:0,listStyle:"none"}}>
      {rail.map((d,i)=>{
        const done=d.state==="done", now=d.state==="current";
        const dot=(
          <div aria-hidden="true" style={{width:14,height:14,borderRadius:"50%",margin:"0 auto",
            background:done?C.accentText:now?C.s1:C.s3,
            border:`2px solid ${done||now?C.accentText:C.s3}`,
            boxShadow:now?`0 0 0 3px ${C.accentDim}`:"none",boxSizing:"border-box"}}/>
        );
        const label=(
          <div style={{fontSize:10.5,marginTop:6,textAlign:"center",letterSpacing:".02em",
            color:done||now?C.accentText:C.t3,fontWeight:now?700:done?600:500}}>
            {d.label}<span style={SR_ONLY}>{`, ${SAID[d.state]||d.state}`}</span>
          </div>
        );
        return(
          <li key={d.key} aria-current={now?"step":undefined} style={{flex:1,position:"relative",minWidth:0}}>
            {i>0&&<div aria-hidden="true" style={{position:"absolute",top:6,right:"50%",width:"100%",height:2,
              background:done||now?C.accentText:C.s3,zIndex:0}}/>}
            <div style={{position:"relative",zIndex:1}}>
              {done&&onDot
                ?<button onClick={()=>onDot(d.key)} aria-label={`${d.label}, done — open it`}
                  style={{background:"none",border:"none",padding:0,width:"100%",minHeight:44,cursor:"pointer",display:"block",color:"inherit",font:"inherit"}}>{dot}{label}</button>
                :<>{dot}{label}</>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
/** Visually hidden, still read aloud. */
const SR_ONLY={position:"absolute",width:1,height:1,padding:0,margin:-1,overflow:"hidden",clip:"rect(0,0,0,0)",whiteSpace:"nowrap",border:0};

/**
 * The rail and the one thing to do now, as one card. `busy` while its own
 * press is working. The confirmation number is asked for here, beside the
 * button that records it, rather than on another screen.
 */
/**
 * Why "Plan my days for me" did not write the days, kept under the button
 * that was pressed. The retry is that button, relabelled "Try again" — a
 * second button beside it doing the same thing is the redundancy rule. When
 * it waits on the reader's own answers, the questions are the next thing.
 */
function BuildNote({e,onAnswer,night,style}){
  if(!e)return null;
  return(
    <div role="status" style={{padding:"11px 13px",background:C.amberDim,border:`1px solid ${C.amber}`,
      borderRadius:14,fontSize:12.5,color:C.t1,lineHeight:1.5,textAlign:"left",...style}}>
      {e.msg}
      {e.answer&&(
        <div style={{marginTop:8}}>
          <button className="bsm bsm-p" onClick={onAnswer}>Say what you want from this {night?"night out":"trip"}</button>
        </div>
      )}
    </div>
  );
}

function NextStepCard({na,onCta,onDot,busy,unknown}){
  const [asking,setAsking]=useState(false);
  const [number,setNumber]=useState("");
  if(!na){
    return unknown?(
      <div style={{margin:"0 20px 16px",padding:"12px 16px",background:C.s1,border:`1px solid ${C.border}`,
        borderRadius:18,fontSize:12.5,color:C.t3,lineHeight:1.5}}>{unknown}</div>
    ):null;
  }
  const second=na.secondary;
  return(
    <div style={{margin:"0 20px 16px",background:C.s1,border:`1px solid ${C.border}`,borderRadius:18,overflow:"hidden"}}>
      <ProgressRail rail={na.rail} onDot={onDot}/>
      <div style={{padding:"14px 16px 16px"}}>
        <div style={{fontSize:14.5,color:C.t1,fontWeight:600,lineHeight:1.4}}>{na.title}</div>
        {na.body&&<div style={{fontSize:12.5,color:C.t2,lineHeight:1.55,marginTop:4}}>{na.body}</div>}
        {na.cta&&(
          <button className="bp" disabled={busy} style={{marginTop:12,width:"100%"}} onClick={()=>onCta(na.cta)}>
            {busy?"Working…":na.cta.label}
          </button>
        )}
        {second&&second.kind==="confirm"&&second.bookingId&&asking?(
          <div style={{marginTop:10,display:"flex",gap:8}}>
            <input className="inp" aria-label="Confirmation number" placeholder="Confirmation number (optional)"
              value={number} onChange={e=>setNumber(e.target.value)} style={{flex:1,minWidth:0,color:C.t1}}/>
            <button className="bsm bsm-p" disabled={busy} onClick={async()=>{await onCta({...second,confirmation:number});setAsking(false);setNumber("");}}>
              {busy?"…":"Save"}
            </button>
          </div>
        ):second?(
          <button className="bs" disabled={busy} style={{marginTop:8,width:"100%"}}
            onClick={()=>second.kind==="confirm"&&second.bookingId?setAsking(true):onCta(second)}>
            {second.label}
          </button>
        ):null}
      </div>
    </div>
  );
}

// ─── A table: what Reach will do, and doing it ────────────────────────────
// Owner, 4 November: "the point of this app is we do it all, they just tell
// us what they want." One component draws a restaurant line wherever one is
// on screen — the plan's Book tab, checkout, the rail's next step — so the
// words and the buttons cannot drift apart between them.
//
// Everything it says comes from the server: GET /api/plans/[id]/reservations
// says how each table goes (Reach books it on a platform, Reach calls, or it
// is theirs to book) and every press goes to the one booking path, POST
// /api/bookings/[id]/reserve — or approval in checkout, which runs the same
// code. lib/reservations/table-screen.ts turns each answer into what is shown
// and what may be pressed, and is tested there.
//
// Instant booking is two presses, exactly as the route's header says: the
// first holds the slot and shows the restaurant's policy, the platform's
// terms and their links, any fee exactly as given, and a countdown; the
// button reads the label the server returned; the second books it. A table
// is never charged for here — Stripe is not on this path.

/** GET /api/plans/[planId]/reservations, shared per plan for a few seconds. */
const TABLE_READS=new Map();
function readTables(planId,fresh=false){
  const hit=TABLE_READS.get(planId);
  if(!fresh&&hit&&Date.now()-hit.at<8000)return hit.p;
  const p=fetchWithin(`/api/plans/${planId}/reservations`,{},15000,"the tables on this plan")
    .then(async r=>{
      if(!r.ok){console.error("[tables] could not read how each table goes",{planId,status:r.status});return null;}
      const d=await r.json().catch(()=>null);
      return Array.isArray(d?.reservations)?d.reservations:null;
    })
    .catch(e=>{console.error("[tables] could not read how each table goes",{planId},e);return null;});
  TABLE_READS.set(planId,{at:Date.now(),p});
  return p;
}
function forgetTables(planId){TABLE_READS.delete(planId);}

/** A table moving on its own — a call ringing, a platform answering — is read again until it settles. */
const tableMoving=t=>!!t&&(t.state==="calling"||t.state==="requested"||(!t.open&&t.status==="booking"&&t.state!=="in_doubt"));

/** The plan's tables, read when `on`, and again every few seconds while one is moving. */
function useTables(planId,{on=true,rev=0}={}){
  const [list,setList]=useState(null);
  const load=async(fresh=false)=>{
    if(!on||!planId||isTempId(planId))return null;
    const got=await readTables(planId,fresh);
    if(got)setList(got);
    return got;
  };
  useEffect(()=>{load(true);},[planId,on,rev]);
  const moving=(list||[]).some(tableMoving);
  useEffect(()=>{
    if(!moving)return;
    return pollWhileVisible(async()=>{const got=await load(true);if(got&&!got.some(tableMoving))return "stop";},6000);
  },[moving,planId]);
  return {list,reload:()=>load(true)};
}
/** The reservation for one itinerary line, or one booking row. */
const tableFor=(list,{itemId=null,bookingId=null}={})=>
  (list||[]).find(t=>(itemId&&t.itemId===itemId)||(bookingId&&t.bookingId===bookingId))||null;

const tableLink={display:"inline-flex",alignItems:"center",gap:6,border:`1px solid ${C.border}`,color:C.accentText,
  fontSize:12.5,fontWeight:600,padding:"7px 12px",borderRadius:999,textDecoration:"none",background:"none",cursor:"pointer"};

/**
 * One restaurant line. `entry` is its GET …/reservations answer. `via` is
 * the route a press goes to: "reserve", or "approve" in checkout's Book it.
 * `seed` is an answer already in hand (checkout's Book it pressed once for
 * every table), so its hold or refusal shows without pressing again.
 * `noPrimary` where the screen's own button already books this table
 * (checkout's Book it), so the same press is not on screen twice.
 */
function TableReserve({entry,planId,solo,toast,onChanged,via="reserve",seed=null,onMarkLine,makeRow,noPrimary=false,noWatch=false}){
  const [answer,setAnswer]=useState(seed);
  const [warning,setWarning]=useState(seed?.warning||null);
  const [busy,setBusy]=useState(false);
  const [pick,setPick]=useState({date:entry?.when?.date||"",time:entry?.when?.time||""});
  const [notes,setNotes]=useState("");
  const [now,setNow]=useState(()=>Date.now());
  const [number,setNumber]=useState(null);
  const [callInfo,setCallInfo]=useState(null);
  const [cancel,setCancel]=useState(null);
  const [changing,setChanging]=useState(false);
  const last=useRef({});
  const pressing=useRef(false);
  const wasOpen=useRef(entry?.open);
  const id=entry?.bookingId||null;

  // Whether Reach may ring: asked of the call route only where the server
  // offered a call, or one is under way. Hidden entirely otherwise.
  const callRelevant=!!id&&!!entry&&(entry.path==="call"||(entry.alternatives||[]).some(a=>a.kind==="call"));
  useEffect(()=>{
    if(!callRelevant)return;
    let live=true;
    fetchWithin(`/api/bookings/${id}/call`,{},12000,"the calling assistant")
      .then(r=>r.ok?r.json():null).then(d=>{if(live)setCallInfo(d);})
      .catch(e=>{console.error("[tables] could not ask whether Reach may call",{bookingId:id},e);if(live)setCallInfo(null);});
    return()=>{live=false;};
  },[id,callRelevant,entry?.state,entry?.status]);

  // A table that has just settled says so in its own row's words; the
  // press's answer would say it a second time. Its warning stays.
  useEffect(()=>{
    if(wasOpen.current&&entry&&!entry.open&&answer&&answer.kind!=="hold"){
      if(answer.warning)setWarning(answer.warning);
      setAnswer(null);
    }
    wasOpen.current=entry?.open;
  },[entry?.open,entry?.state]);

  // The hold's countdown, to its own time: a tick a second, reaching nobody.
  useEffect(()=>{
    if(answer?.kind!=="hold")return;
    const t=setTimeout(()=>setNow(Date.now()),1000);
    return()=>clearTimeout(t);
  },[answer?.kind,now]);

  if(!entry)return null;
  const name=entry.restaurant;

  const press=async(body={},{pressTwo=false}={})=>{
    if(pressing.current||(!id&&!makeRow))return;
    pressing.current=true;setBusy(true);
    if(!pressTwo)last.current=body;
    // A line with no booking row yet gets one first — the same bridge
    // checkout runs on the way in — and is then booked through it.
    let bid=id;
    if(!bid){
      const list=await makeRow().catch(e=>{console.error("[tables] could not set the table up",{itemId:entry.itemId},e);return null;});
      bid=tableFor(list,{itemId:entry.itemId})?.bookingId||null;
      if(!bid){
        setAnswer({kind:"refused",code:null,error:"Reach couldn't set this table up to book just now. Nothing was booked — try again in a moment.",alternatives:[],platformUrl:null});
        pressing.current=false;setBusy(false);return;
      }
    }
    let status=0,json=null;
    try{
      // Longer than the route's own 60 seconds, so a table that was booked
      // is never read here as one that was not.
      const r=await fetchWithin(`/api/bookings/${bid}/${via}`,{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify(body)},70000,"the table");
      status=r.status;json=await r.json().catch(()=>({}));
    }catch(e){console.error("[tables] the press did not answer",{bookingId:bid,via},e);}
    const a=readTableAnswer(status,json,{asked:body.time||entry.when?.time||null,pressTwo,path:body.path||entry.path});
    setAnswer(a);
    if(a.warning)setWarning(a.warning);
    if(a.kind==="done"){haptic();setChanging(false);}
    pressing.current=false;setBusy(false);
    forgetTables(planId);forgetNext(planId);
    if(a.kind!=="hold"&&a.kind!=="other_time")await onChanged?.();
  };
  const chosen=()=>{
    const need=new Set([...(entry.needs||[]),...(answer?.kind==="needs"?answer.missing:[])]);
    return {...(need.has("date")&&pick.date?{date:pick.date}:{}),...(need.has("time")&&pick.time?{time:pick.time}:{})};
  };

  const gotIt=async()=>{
    const n=String(number||"").trim();
    let bid=id;
    setBusy(true);
    // A line with no booking row yet: a number is kept on a row, so one is
    // set up first. Without one, the line is marked and the toast says the
    // number went nowhere — never dropped in silence.
    if(!bid&&n&&makeRow){
      const list=await makeRow().catch(e=>{console.error("[tables] could not set the table up",{itemId:entry.itemId},e);return null;});
      bid=tableFor(list,{itemId:entry.itemId})?.bookingId||null;
    }
    if(!bid){
      if(onMarkLine&&entry.itemId){
        await onMarkLine(entry.itemId);setNumber(null);
        if(n)toast(`Saved as booked — Reach couldn't keep ${n} just now, so note it somewhere`);
      }
      setBusy(false);return;
    }
    try{
      await saySorted(bid,n);
      toast(n?(solo?`Saved · you entered ${n}`:`Saved · ${n} is on the plan`):"Saved as booked");
      setNumber(null);forgetTables(planId);forgetNext(planId);await onChanged?.();
    }catch(e){console.error("[tables] could not record it as booked",{bookingId:bid},e);toast(e.message);}
    setBusy(false);
  };
  const askCancel=async(confirm)=>{
    if(!id||busy)return;
    setBusy(true);
    try{
      const r=await fetchWithin(`/api/bookings/${id}/cancel`,{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify(confirm?{confirm:true}:{})},70000,"the cancellation");
      const d=await r.json().catch(()=>({}));
      if(!r.ok){setCancel({error:d.error||"That table could not be cancelled just now. It is still booked."});}
      else if(d.status==="quoted"){setCancel({quoted:d});}
      else{
        setCancel(null);
        toast(d.warning||d.body||"Cancelled");
        forgetTables(planId);forgetNext(planId);await onChanged?.();
      }
    }catch(e){
      console.error("[tables] the cancellation did not answer",{bookingId:id},e);
      setCancel({error:confirm?"We didn't hear back, so it may be cancelled. Check again in a minute before booking anything else.":"We didn't hear back. Nothing was cancelled — try again."});
    }
    setBusy(false);
  };

  // What is shown about where it stands: the call's own words where there
  // is a call, else the row's, else what Reach will do.
  const words=callWords(entry,callInfo);
  const mayCall=callShown(entry,callInfo);
  // An answer the row has caught up with is said once, in the row's words.
  const shownAnswer=answerShown(answer,entry);
  const settled=!entry.open;
  // What the row offers (lib/reservations/table-screen.ts tableControls):
  // nothing more to book with beside a confirmation or a hand-off; a press's
  // own next options in place of the row's, so none is on screen twice;
  // night and time inputs only where a press sends them.
  const ctl=tableControls(entry,shownAnswer,{noPrimary,mayCall});
  const alternatives=ctl.alternatives;
  const needs=ctl.pickers;
  const missing=needs.some(n=>!pick[n]);
  const phoneAlt=(entry.alternatives||[]).find(a=>a.kind==="phone")||null;
  const inDoubt=shownAnswer?.kind==="unknown"||entry.state==="in_doubt";
  const quiet={fontSize:12,color:C.t2,lineHeight:1.5};

  const option=(a,i)=>{
    if(a.kind==="call")return mayCall&&entry.path!=="call"?(
      <button key={`c${i}`} disabled={busy} onClick={()=>press({path:"call",...chosen()})} style={tableLink}>📞 Have Reach call</button>
    ):null;
    if(a.kind==="confirm")return number===null?(
      <button key={`g${i}`} disabled={busy} onClick={()=>setNumber("")} style={tableLink}>{a.label}</button>
    ):null;
    if(!a.href)return null;
    return(
      <a key={`l${i}`} href={a.href} {...(a.kind==="link"?{target:"_blank",rel:"noopener noreferrer"}:{})} style={tableLink}>
        {a.kind==="phone"?`📞 ${a.label}`:`${a.label} →`}
      </a>
    );
  };

  return(
    <div style={{marginTop:8}}>
      {/* Where it stands, or what Reach will do. */}
      {words?(
        <div>
          <div style={{fontSize:13,fontWeight:600,lineHeight:1.45,color:entry.state==="confirmed"?C.green:C.t1}}>
            {entry.state==="confirmed"?"✓ ":""}{words.title}
          </div>
          {words.body&&<div style={{...quiet,marginTop:2}}>{words.body}</div>}
        </div>
      ):ctl.showWhat?(
        <div style={{fontSize:12.5,color:C.t1,lineHeight:1.5}}>{entry.what}</div>
      ):null}
      {warning&&<div style={{...quiet,color:C.amber,marginTop:4}}>{warning}</div>}

      {/* What is needed before anything can go: never defaulted. */}
      {needs.length>0&&(
        <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:8}}>
          {needs.includes("date")&&(
            <input className="inp" type="date" aria-label={`Which night for ${name}`} value={pick.date}
              onChange={e=>setPick(p=>({...p,date:e.target.value}))} style={{flex:"1 1 140px",minWidth:0}}/>
          )}
          {needs.includes("time")&&(
            <input className="inp" type="time" aria-label={`What time at ${name}`} value={pick.time}
              onChange={e=>setPick(p=>({...p,time:e.target.value}))} style={{flex:"1 1 110px",minWidth:0}}/>
          )}
        </div>
      )}

      {/* The press's answer. */}
      {shownAnswer?.kind==="hold"&&(()=>{
        const hold=shownAnswer.hold;
        const left=holdLeft(hold.expiresAt,now);
        const lapsed=left===0;
        const fee=feeSaid(hold.fee);
        return(
          <div style={{marginTop:10,padding:"12px 14px",background:C.s2,border:`1px solid ${C.border}`,borderRadius:14}}>
            <div style={{fontSize:13,fontWeight:600,color:C.t1,lineHeight:1.4}}>{shownAnswer.title}</div>
            {shownAnswer.body&&<div style={{...quiet,marginTop:3}}>{shownAnswer.body}</div>}
            {left!==null&&(
              <div role="timer" aria-live="off" style={{fontSize:12,fontWeight:600,marginTop:6,color:lapsed?C.red:C.accentText}}>
                {lapsed?"The hold ran out. Nothing was booked.":`Held for ${leftSaid(left)} more`}
              </div>
            )}
            {(hold.cancellationPolicy||(hold.policies||[]).length>0)&&(
              <div style={{marginTop:8}}>
                <div style={{fontSize:11,color:C.t3,textTransform:"uppercase",letterSpacing:".06em"}}>{name}'s policy</div>
                {hold.cancellationPolicy&&<div style={{...quiet,color:C.t1}}>{hold.cancellationPolicy}</div>}
                {(hold.policies||[]).map((p,i)=><div key={i} style={{...quiet,color:C.t1}}>{p}</div>)}
              </div>
            )}
            {hold.notes&&<div style={{...quiet,marginTop:6}}>{hold.notes}</div>}
            {fee&&<div style={{fontSize:12.5,color:C.t1,fontWeight:600,marginTop:8}}>{fee}</div>}
            {hold.terms&&(
              <div style={{marginTop:8}}>
                <div style={quiet}>{hold.terms.text}</div>
                {(hold.terms.links||[]).length>0&&(
                  <div style={{display:"flex",gap:12,flexWrap:"wrap",marginTop:3}}>
                    {hold.terms.links.map((l,i)=>(
                      <a key={i} href={l.url} target="_blank" rel="noopener noreferrer" style={{fontSize:12,color:C.accentText,fontWeight:600,textDecoration:"none"}}>{l.label} →</a>
                    ))}
                  </div>
                )}
              </div>
            )}
            {shownAnswer.changeNote&&<div style={{...quiet,marginTop:8}}>{shownAnswer.changeNote}</div>}
            {lapsed?(
              <button className="bp" disabled={busy} style={{marginTop:10,width:"100%"}}
                onClick={()=>press({...last.current})}>{busy?"Holding it…":"Hold it again"}</button>
            ):(
              <>
                <input className="inp" maxLength={300} aria-label={`A note for ${name}`} placeholder={`A note for ${name} (optional)`}
                  value={notes} onChange={e=>setNotes(e.target.value)} style={{marginTop:10}}/>
                <button className="bp" disabled={busy} style={{marginTop:8,width:"100%"}}
                  onClick={()=>press({holdId:hold.holdId,accept:{terms:hold.terms?.version??null,policy:true},...(notes.trim()?{notes:notes.trim()}:{})},{pressTwo:true})}>
                  {busy?"Booking…":answer.button}
                </button>
                <div style={{fontSize:11,color:C.t3,lineHeight:1.5,marginTop:6,textAlign:"center"}}>
                  Tapping it accepts {hold.platformLabel||"the platform"}'s terms and {name}'s policy above. Reach takes no payment for a table.
                </div>
              </>
            )}
          </div>
        );
      })()}
      {shownAnswer?.kind==="other_time"&&(
        <div style={{marginTop:8}}>
          <div style={{fontSize:13,fontWeight:600,color:C.t1}}>{shownAnswer.title}</div>
          {shownAnswer.error&&<div style={quiet}>{shownAnswer.error}</div>}
          <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:8}}>
            {shownAnswer.offered.map(t=>(
              <button key={t} className="bsm bsm-p" disabled={busy} onClick={()=>press({...chosen(),...(last.current.date?{date:last.current.date}:{}),time:t})}>
                Take {timeLabel(t)}
              </button>
            ))}
          </div>
        </div>
      )}
      {shownAnswer?.kind==="hold_again"&&(
        <div style={{marginTop:8}}>
          <div style={quiet}>{shownAnswer.error}</div>
          <button className="bsm bsm-p" disabled={busy} style={{marginTop:6}} onClick={()=>press({...last.current})}>{busy?"Holding it…":"Hold it again"}</button>
        </div>
      )}
      {shownAnswer?.kind==="ask_first"&&(
        <div style={{marginTop:8}}>
          <div style={quiet}>{shownAnswer.error}</div>
          <button className="bsm bsm-p" disabled={busy} style={{marginTop:6}} onClick={()=>press({...last.current,notBookedElsewhere:true})}>
            {solo?"I haven't booked it — go ahead":"Nobody has booked it — go ahead"}
          </button>
        </div>
      )}
      {(shownAnswer?.kind==="needs"||shownAnswer?.kind==="busy"||shownAnswer?.kind==="refused")&&(
        <div style={{...quiet,color:C.t1,marginTop:8}}>{shownAnswer.error}</div>
      )}
      {shownAnswer?.kind==="refused"&&shownAnswer.platformUrl&&(
        <a href={shownAnswer.platformUrl} target="_blank" rel="noopener noreferrer" style={{...tableLink,marginTop:6}}>Open their page →</a>
      )}
      {shownAnswer?.kind==="unknown"&&(
        <div style={{marginTop:8,padding:"10px 12px",background:C.amberDim,borderRadius:12}}>
          <div style={{fontSize:13,fontWeight:600,color:C.t1}}>{shownAnswer.title}</div>
          <div style={quiet}>{shownAnswer.error}</div>
        </div>
      )}
      {(shownAnswer?.kind==="done"||shownAnswer?.kind==="not_yet")&&entry.open&&(
        <div style={{marginTop:8}}>
          <div style={{fontSize:13,fontWeight:600,color:shownAnswer.kind==="done"?C.green:C.t1}}>{shownAnswer.title}</div>
          {shownAnswer.body&&<div style={quiet}>{shownAnswer.body}</div>}
          {shownAnswer.warning&&<div style={{...quiet,color:C.amber}}>{shownAnswer.warning}</div>}
          {shownAnswer.href&&(
            <a href={shownAnswer.href} target="_blank" rel="noopener noreferrer" style={{...tableLink,marginTop:6}}>
              {shownAnswer.kind==="done"?"See the confirmation →":shownAnswer.outcome==="card_owed"?"Add the card there →":"Book it there →"}
            </a>
          )}
        </div>
      )}

      {/* Open: the one thing Reach will do, then every other way in. */}
      {(ctl.primary||ctl.ownAccount)&&(
        <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:8,alignItems:"center"}}>
          {ctl.primary==="take"?entry.offeredTimes.map(t=>(
            <button key={t} className="bsm bsm-p" disabled={busy} onClick={()=>press({...chosen(),time:t})}>Take {timeLabel(t)}</button>
          ))
          // Reach makes one call per table, and never takes another time
          // on its own: they ring to take it.
          :ctl.primary==="call_take"?<a href={phoneAlt.href} style={tableLink}>📞 Call to take {timeLabel(entry.offeredTimes[0])}</a>
          :ctl.primary==="book"?(
            <button className="bsm bsm-p" disabled={busy||missing||(!id&&!makeRow)} onClick={()=>press(chosen())}>
              {busy?"Holding it…":"Book it"}
            </button>
          ):ctl.primary==="call"?(
            <button className="bsm bsm-p" disabled={busy||missing} onClick={()=>press({path:"call",...chosen()})}>
              {busy?"Asking…":"📞 Have Reach call"}
            </button>
          ):null}
          {ctl.ownAccount&&(
            <a href={entry.ownAccount.href} target="_blank" rel="noopener noreferrer" style={tableLink}>{entry.ownAccount.label} →</a>
          )}
        </div>
      )}
      {ctl.ownAccount&&entry.ownAccount?.perk&&(
        <div style={{fontSize:11,color:C.t3,lineHeight:1.5,marginTop:4}}>{entry.ownAccount.perk}</div>
      )}
      {alternatives.length>0&&(
        <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:8}}>{alternatives.map(option)}</div>
      )}
      {number!==null&&(
        <div style={{display:"flex",gap:8,marginTop:8}}>
          <input className="inp" autoFocus aria-label={`Confirmation number for ${name}`} placeholder="Confirmation number (optional)"
            value={number} onChange={e=>setNumber(e.target.value)} style={{flex:1,minWidth:0}}/>
          <button className="bsm bsm-p" disabled={busy} onClick={gotIt}>{busy?"…":"Save"}</button>
        </div>
      )}

      {/* Confirmed: changed or cancelled where it was confirmed. */}
      {settled&&entry.manage?.by==="platform"&&!changing&&(
        <div style={{marginTop:8}}>
          {!entry.manage.canChange&&(
            <div style={quiet}>{entry.manage.platformName} can't move a booking. To change it, cancel this one, then book the new time — the new time isn't held until you do.</div>
          )}
          {cancel?.quoted?(
            <div style={{marginTop:6}}>
              {cancel.quoted.body&&<div style={quiet}>{cancel.quoted.body}</div>}
              {cancel.quoted.cancellationPolicy&&<div style={{...quiet,color:C.t1,marginTop:2}}>{cancel.quoted.cancellationPolicy}</div>}
              <div style={{display:"flex",gap:8,marginTop:8}}>
                <button className="bsm" disabled={busy} style={{color:C.red}} onClick={()=>askCancel(true)}>{busy?"Cancelling…":"Yes, cancel it"}</button>
                <button className="bsm" disabled={busy} onClick={()=>setCancel(null)}>Keep it</button>
              </div>
            </div>
          ):(
            <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:6}}>
              {entry.manage.canChange&&<button disabled={busy} style={tableLink} onClick={()=>{setChanging(true);setPick({date:entry.when?.date||"",time:entry.when?.time||""});}}>Change the time</button>}
              <button disabled={busy} style={tableLink} onClick={()=>askCancel(false)}>Cancel on {entry.manage.platformName}</button>
            </div>
          )}
          {cancel?.error&&<div style={{...quiet,color:C.t1,marginTop:6}}>{cancel.error}</div>}
        </div>
      )}
      {settled&&entry.manage?.by==="platform"&&changing&&shownAnswer?.kind!=="hold"&&(
        <div style={{marginTop:8}}>
          <div style={quiet}>Pick the new night and time. {entry.manage.platformName} holds it first; your table stays as it is until you confirm.</div>
          <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:6}}>
            <input className="inp" type="date" aria-label="New night" value={pick.date} onChange={e=>setPick(p=>({...p,date:e.target.value}))} style={{flex:"1 1 140px",minWidth:0}}/>
            <input className="inp" type="time" aria-label="New time" value={pick.time} onChange={e=>setPick(p=>({...p,time:e.target.value}))} style={{flex:"1 1 110px",minWidth:0}}/>
          </div>
          <div style={{display:"flex",gap:8,marginTop:8}}>
            <button className="bsm bsm-p" disabled={busy||!pick.time} onClick={()=>press({change:true,time:pick.time,...(pick.date?{date:pick.date}:{})})}>{busy?"Holding it…":"Hold the new time"}</button>
            <button className="bsm" disabled={busy} onClick={()=>setChanging(false)}>Keep it as it is</button>
          </div>
        </div>
      )}
      {settled&&entry.manage?.by==="restaurant"&&(
        <div style={{...quiet,marginTop:6}}>
          {name} took it on the phone, so {name} changes or cancels it.{" "}
          {entry.manage.phone&&<a href={`tel:${String(entry.manage.phone).replace(/[^\d+]/g,"")}`} style={{color:C.accentText,fontWeight:600,textDecoration:"none"}}>📞 Call them</a>}
        </div>
      )}

      {/* Hard to get into: Reach watches for a table on the nights picked,
          where it really can (WatchTable). Not beside a hold, a booking, or
          a booking in doubt — and not in checkout, whose Book it is the one
          thing to press there. */}
      {via==="reserve"&&!noWatch&&id&&entry.open&&!inDoubt&&shownAnswer?.kind!=="hold"&&shownAnswer?.kind!=="done"&&(
        <WatchTable bookingId={id} restaurant={name} party={entry.partySize} toast={toast}/>
      )}
    </div>
  );
}

/**
 * The rail's "Book it" / "Ask Reach to call" for one table: the same
 * component, in a sheet, pressed once on the way in — the press the person
 * just made. Press two is still theirs, on the terms in front of them.
 */
function TableSheet({ask,list,planId,solo,toast,onChanged,onClose}){
  const entry=tableFor(list,{bookingId:ask?.bookingId});
  const started=useRef(false);
  const [seed,setSeed]=useState(null);
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    if(!entry||started.current)return;
    started.current=true;
    // Only a platform hold is pressed on the way in: it books nothing, and
    // its terms are the next thing on screen. A call is offered by the
    // component itself, and only once the call route says Reach may ring.
    if(!entry.open||(ask.path||entry.path)!=="instant"||entry.path!=="instant"||((entry.needs||[]).length&&!ask.time)){setReady(true);return;}
    (async()=>{
      const body={...(ask.time?{time:ask.time}:{})};
      let status=0,json=null;
      try{
        const r=await fetchWithin(`/api/bookings/${entry.bookingId}/reserve`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)},70000,"the table");
        status=r.status;json=await r.json().catch(()=>({}));
      }catch(e){console.error("[tables] the rail's press did not answer",{bookingId:entry.bookingId},e);}
      setSeed(readTableAnswer(status,json,{asked:ask.time||entry.when?.time||null,path:"instant"}));
      setReady(true);
      forgetTables(planId);forgetNext(planId);
      if(status&&!(json&&(json.code==="terms_required"||json.code==="other_time")))await onChanged?.();
    })();
  },[entry?.bookingId]);
  return(
    <Sheet onClose={onClose} label={entry?.restaurant||"Table"}>
      <div style={{padding:"4px 20px 24px"}}>
        <div style={{fontFamily:"var(--font-display)",fontSize:20,color:C.t1,marginBottom:4}}>{entry?.restaurant||"Table"}</div>
        {!entry?<div style={{fontSize:13,color:C.t2}}>Reading how this table goes…</div>
          :!ready?<div style={{fontSize:13,color:C.t2}}>{`Asking for ${entry.when?.said||"the table"}…`}</div>
          :<TableReserve entry={entry} planId={planId} solo={solo} toast={toast} onChanged={onChanged} seed={seed}/>}
      </div>
    </Sheet>
  );
}

// ─── Watch for a table ───────────────────────────────────────────────────
// Owner, 5 November: a restaurant that is really hard to get into, watched
// until a table opens inside the trip. What Reach can and can't do is the
// server's to say (GET /api/watches/options, lib/watch/tables.ts offerFor):
// only where Reach really checks a platform does the panel say it will, and
// otherwise it hands over the platform's own alert or the restaurant's
// number. A table that opens is HELD, never booked: the notification lands
// on the same terms and the same button as Book it (WatchLanding below).

/** GET /api/watches, shared for a few seconds across every line on screen. */
const WATCH_READ={at:0,p:null};
function readWatches(fresh=false){
  if(!fresh&&WATCH_READ.p&&Date.now()-WATCH_READ.at<8000)return WATCH_READ.p;
  WATCH_READ.at=Date.now();
  WATCH_READ.p=fetchWithin("/api/watches",{},12000,"your table watches")
    .then(async r=>{
      if(!r.ok){console.error("[watch] could not read the watches",{status:r.status});return null;}
      return await r.json().catch(()=>null);
    })
    .catch(e=>{console.error("[watch] could not read the watches",e);return null;});
  return WATCH_READ.p;
}
/** Every watch list on screen reads again after a change. */
function watchesChanged(){WATCH_READ.p=null;try{window.dispatchEvent(new Event("reach:watches"));}catch(e){console.error("[watch] could not tell the lists to read again",e);}}
function useWatches(){
  const [got,setGot]=useState(null);
  useEffect(()=>{
    let live=true;
    const load=async(fresh)=>{const d=await readWatches(fresh);if(live&&d)setGot(d);};
    load(false);
    const again=()=>load(true);
    window.addEventListener("reach:watches",again);
    return()=>{live=false;window.removeEventListener("reach:watches",again);};
  },[]);
  return {ready:got?.ready===true,list:Array.isArray(got?.watches)?got.watches:[]};
}
/** Opens the landing for one watch from anywhere (ReachApp listens). */
const openWatch=id=>{try{window.dispatchEvent(new CustomEvent("reach:watch",{detail:id}));}catch(e){console.error("[watch] could not open the watch",e);}};

const nightLabel=d=>{const t=Date.parse(`${d}T12:00:00Z`);return Number.isFinite(t)?new Date(t).toLocaleDateString("en-US",{weekday:"short",month:"short",day:"numeric",timeZone:"UTC"}):d;};
const shiftClock=(hhmm,mins)=>{
  const m=/^(\d{2}):(\d{2})$/.exec(hhmm||"");if(!m)return null;
  const t=Math.max(0,Math.min(23*60+59,Number(m[1])*60+Number(m[2])+mins));
  return `${String(Math.floor(t/60)).padStart(2,"0")}:${String(t%60).padStart(2,"0")}`;
};

/**
 * "Watch for a table" for one restaurant: a plan's table (bookingId) or a
 * Discover card's venue row (venueRef). Shows the live watch, with Stop,
 * when there is one; otherwise the offer, read only when pressed.
 */
function WatchTable({bookingId=null,venueRef=null,restaurant,party=null,toast}){
  const {ready,list}=useWatches();
  const [open,setOpen]=useState(false);
  const [view,setView]=useState(null);
  const [err,setErr]=useState(null);
  const [busy,setBusy]=useState(false);
  const [pick,setPick]=useState({nights:[],from:"",to:"",party:party||2});
  // The table was handed to them: asked once, here, whether they booked it
  // themselves (POST answers ask_first), never at each table that opens.
  const [askFirst,setAskFirst]=useState(null);
  const mine=list.find(w=>w.live&&(bookingId?w.bookingId===bookingId:(!w.bookingId&&w.targetRef===venueRef)));
  const quiet={fontSize:12,color:C.t2,lineHeight:1.5};

  const load=async()=>{
    setOpen(true);setErr(null);
    if(view)return;
    const q=bookingId?`bookingId=${encodeURIComponent(bookingId)}`:`venueRef=${encodeURIComponent(venueRef)}&party=${encodeURIComponent(party||2)}`;
    try{
      const r=await fetchWithin(`/api/watches/options?${q}`,{},15000,"whether Reach can watch this");
      const d=await r.json().catch(()=>({}));
      if(!r.ok){setErr(d.error||"Couldn't check that just now.");return;}
      setView(d);
      const t=d.start?.time||null;
      setPick({nights:d.nights?.length===1?[d.nights[0]]:[],from:t?shiftClock(t,-60):"18:00",to:t?shiftClock(t,60):"21:00",party:d.start?.party||party||2});
    }catch(e){console.error("[watch] could not read the offer",e);setErr("Couldn't check that just now. Nothing is being watched.");}
  };
  const start=async(notBookedElsewhere=false)=>{
    if(busy)return;
    setBusy(true);setErr(null);setAskFirst(null);
    try{
      const r=await fetchWithin("/api/watches",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({...(bookingId?{bookingId}:{venueRef}),nights:pick.nights,from:pick.from,to:pick.to,party:Number(pick.party),...(notBookedElsewhere?{notBookedElsewhere:true}:{})})},20000,"the table watch");
      const d=await r.json().catch(()=>({}));
      if(!r.ok&&d.code==="ask_first")setAskFirst(d.error||`Have you already booked ${restaurant} yourself?`);
      else if(!r.ok){setErr(d.error||"Couldn't start watching. Nothing is being watched.");if(d.offer)setView(v=>v?{...v,offer:d.offer}:v);}
      else{setOpen(false);toast(`Watching ${restaurant}`);watchesChanged();}
    }catch(e){console.error("[watch] could not start a watch",e);setErr("We didn't hear back. Check your watches before trying again.");watchesChanged();}
    setBusy(false);
  };
  const stop=async()=>{
    if(busy||!mine)return;
    setBusy(true);
    try{
      const r=await fetchWithin(`/api/watches/${mine.id}`,{method:"DELETE"},15000,"stopping the watch");
      const d=await r.json().catch(()=>({}));
      if(!r.ok)toast(d.error||"Couldn't stop it just now. Reach is still watching.");
      else{toast(`Stopped watching ${restaurant}`);watchesChanged();}
    }catch(e){console.error("[watch] could not stop a watch",e);toast("We didn't hear back. Check again in a moment.");}
    setBusy(false);
  };

  if(mine){
    return(
      <div style={{marginTop:8,padding:"10px 12px",background:C.s2,border:`1px solid ${C.border}`,borderRadius:12}}>
        <div style={{fontSize:12.5,fontWeight:600,color:C.t1}}>👀 {mine.said}</div>
        <div style={{...quiet,marginTop:2}}>{mine.window}</div>
        <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:8}}>
          {mine.held&&<button className="bsm bsm-p" onClick={()=>openWatch(mine.id)}>See the held table</button>}
          <button disabled={busy} style={tableLink} onClick={stop}>{busy?"Stopping…":"Stop watching"}</button>
        </div>
      </div>
    );
  }
  if(!open)return(
    <button style={{...tableLink,marginTop:8}} onClick={load}>👀 Watch for a table</button>
  );
  const offer=view?.offer;
  const can=offer&&offer.can!=="none";
  const toggle=d=>setPick(p=>({...p,nights:p.nights.includes(d)?p.nights.filter(n=>n!==d):p.nights.length>=(view?.limits?.nights||7)?p.nights:[...p.nights,d].sort()}));
  const ok=pick.nights.length>0&&/^\d{2}:\d{2}$/.test(pick.from)&&/^\d{2}:\d{2}$/.test(pick.to)&&pick.from<=pick.to&&Number(pick.party)>=1;
  return(
    <div style={{marginTop:8,padding:"12px 14px",background:C.s2,border:`1px solid ${C.border}`,borderRadius:14}}>
      <div style={{display:"flex",justifyContent:"space-between",gap:8}}>
        <div style={{fontSize:13,fontWeight:600,color:C.t1}}>Watch {restaurant} for a table</div>
        <button onClick={()=>setOpen(false)} aria-label="Close" style={{background:"none",border:"none",color:C.t3,cursor:"pointer",fontSize:14}}>✕</button>
      </div>
      {!view&&!err&&<div style={{...quiet,marginTop:4}}>Checking what Reach can do here…</div>}
      {offer&&<div style={{...quiet,color:C.t1,marginTop:4}}>{offer.what}</div>}
      {can&&(
        <>
          <div style={{fontSize:11,color:C.t3,textTransform:"uppercase",letterSpacing:".06em",marginTop:10}}>Which nights (up to {view.limits?.nights||7})</div>
          <div style={{display:"flex",gap:6,flexWrap:"wrap",marginTop:4}}>
            {(view.nights||[]).map(d=>(
              <button key={d} onClick={()=>toggle(d)} aria-pressed={pick.nights.includes(d)}
                className={pick.nights.includes(d)?"bsm bsm-p":"bsm"}>{nightLabel(d)}</button>
            ))}
            {!(view.nights||[]).length&&<div style={quiet}>No nights left on this trip to watch.</div>}
          </div>
          <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:10,alignItems:"center"}}>
            <label style={{...quiet,display:"flex",gap:6,alignItems:"center",flex:"1 1 130px"}}>From
              <input className="inp" type="time" value={pick.from} onChange={e=>setPick(p=>({...p,from:e.target.value}))} style={{flex:1,minWidth:0}}/></label>
            <label style={{...quiet,display:"flex",gap:6,alignItems:"center",flex:"1 1 130px"}}>to
              <input className="inp" type="time" value={pick.to} onChange={e=>setPick(p=>({...p,to:e.target.value}))} style={{flex:1,minWidth:0}}/></label>
            <label style={{...quiet,display:"flex",gap:6,alignItems:"center",flex:"0 1 110px"}}>Party
              <input className="inp" type="number" min={1} max={view.limits?.partyMax||20} value={pick.party} onChange={e=>setPick(p=>({...p,party:e.target.value}))} style={{flex:1,minWidth:0}}/></label>
          </div>
          {askFirst?(
            <div style={{marginTop:10}}>
              <div style={{...quiet,color:C.t1}}>{askFirst}</div>
              <button className="bp" disabled={busy||!ok} style={{marginTop:8,width:"100%"}} onClick={()=>start(true)}>{busy?"Starting…":"I haven't booked it — start watching"}</button>
            </div>
          ):(
            <button className="bp" disabled={busy||!ok} style={{marginTop:10,width:"100%"}} onClick={()=>start(false)}>{busy?"Starting…":"Start watching"}</button>
          )}
          {offer.can==="platform"&&(
            <div style={{fontSize:11,color:C.t3,lineHeight:1.5,marginTop:6,textAlign:"center"}}>
              Reach never books on its own: when a table opens you read {offer.platformName}'s terms and tap to book.
            </div>
          )}
        </>
      )}
      {offer&&offer.can==="none"&&(
        <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:8}}>
          {offer.alert&&<a href={offer.alert.href} target="_blank" rel="noopener noreferrer" style={tableLink}>{offer.alert.label} →</a>}
          {offer.phone&&<a href={`tel:${String(offer.phone).replace(/[^\d+]/g,"")}`} style={tableLink}>📞 Call {restaurant}</a>}
        </div>
      )}
      {offer?.alert&&offer.can==="none"&&<div style={{...quiet,marginTop:6}}>{offer.alert.say}</div>}
      {err&&<div style={{...quiet,color:C.t1,marginTop:8}}>{err}</div>}
      {!ready&&view&&can&&<div style={{...quiet,marginTop:6}}>Reach can't save watches yet.</div>}
    </div>
  );
}

/** "Tables you're watching", with Stop and the held table's button. Nothing shown when there are none. */
function WatchesCard({toast}){
  const {list}=useWatches();
  const [busy,setBusy]=useState(null);
  const live=list.filter(w=>w.live);
  if(!live.length)return null;
  const stop=async w=>{
    if(busy)return;
    setBusy(w.id);
    try{
      const r=await fetchWithin(`/api/watches/${w.id}`,{method:"DELETE"},15000,"stopping the watch");
      const d=await r.json().catch(()=>({}));
      if(!r.ok)toast(d.error||"Couldn't stop it just now. Reach is still watching.");
      else{toast(`Stopped watching ${w.restaurant}`);watchesChanged();}
    }catch(e){console.error("[watch] could not stop a watch",e);toast("We didn't hear back. Check again in a moment.");}
    setBusy(null);
  };
  return(
    <div style={{margin:"0 20px 16px",padding:"12px 14px",background:C.s2,border:`1px solid ${C.border}`,borderRadius:16}}>
      <div style={{fontSize:11,color:C.t3,textTransform:"uppercase",letterSpacing:".06em",marginBottom:6}}>Tables you're watching</div>
      {live.map((w,i)=>(
        <div key={w.id} style={{padding:"8px 0",borderTop:i?`1px solid ${C.border}`:"none"}}>
          <div style={{fontSize:13.5,fontWeight:600,color:C.t1}}>{w.restaurant}</div>
          <div style={{fontSize:12,color:C.t2,lineHeight:1.45}}>{w.window}</div>
          <div style={{fontSize:12,color:w.held?C.accentText:C.t2,lineHeight:1.45,marginTop:2}}>{w.said}</div>
          <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:6}}>
            {w.held&&<button className="bsm bsm-p" onClick={()=>openWatch(w.id)}>See the held table</button>}
            <button disabled={busy===w.id} style={tableLink} onClick={()=>stop(w)}>{busy===w.id?"Stopping…":"Stop watching"}</button>
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Where a watch's notification lands (/home?watch=<id>). A table held for it
 * is shown on the same TableReserve as Book it, seeded with the hold the
 * watch took, so the restaurant's policy, the platform's terms, the
 * countdown and the button are the ones press two always has. A hold that
 * has run out is said as that, with the watch's own words.
 */
function WatchLanding({id,toast,push,onClose}){
  const [d,setD]=useState(null);
  const [entry,setEntry]=useState(null);
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    let live=true;
    (async()=>{
      try{
        const r=await fetchWithin(`/api/watches/${encodeURIComponent(id)}`,{},15000,"the table watch");
        const got=await r.json().catch(()=>null);
        if(!r.ok||!got){if(live)setFailed(true);return;}
        if(got.seed&&got.planId&&got.bookingId){
          const list=await readTables(got.planId,true);
          if(live)setEntry(tableFor(list,{bookingId:got.bookingId}));
        }
        if(live)setD(got);
      }catch(e){console.error("[watch] could not open the watch",e);if(live)setFailed(true);}
    })();
    return()=>{live=false;};
  },[id]);
  const w=d?.watch;
  const seed=d?.seed&&entry?readTableAnswer(409,d.seed,{path:"instant"}):null;
  return(
    <Sheet onClose={onClose} label={w?.restaurant||"Table watch"}>
      <div style={{padding:"4px 20px 24px"}}>
        <div style={{fontFamily:"var(--font-display)",fontSize:20,color:C.t1,marginBottom:4}}>{w?.restaurant||"Table watch"}</div>
        {failed?<div style={{fontSize:13,color:C.t2}}>Couldn't open this watch just now. Nothing was booked.</div>
          :!d?<div style={{fontSize:13,color:C.t2}}>Reading the watch…</div>
          :seed?(
            <TableReserve entry={entry} planId={d.planId} solo={d.solo} toast={toast} seed={seed} noWatch
              onChanged={async()=>{watchesChanged();}}/>
          ):(
            <div>
              {/* The table the notification was about, kept until it has
                  gone (lib/watch/tables.ts kept), with where to book it. */}
              {w.opened&&(
                <div style={{fontSize:13,color:C.t1,lineHeight:1.5,marginBottom:8}}>
                  A table opened for {w.opened.when}{w.opened.card?`. ${w.restaurant} wants a card for it, which only ${w.platformName||"their page"} takes`:""}. It may have gone since.
                </div>
              )}
              <div style={{fontSize:13,color:C.t1,lineHeight:1.5}}>{w.said}</div>
              <div style={{fontSize:12,color:C.t2,marginTop:2}}>{w.window}</div>
              <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:10}}>
                {w.link&&<a href={w.link} target="_blank" rel="noopener noreferrer" style={tableLink}>Book it on {w.platformName||"their page"} →</a>}
                {d.planId&&d.groupId&&<button style={tableLink} onClick={()=>{onClose();push("planDetail",{planId:d.planId,groupId:d.groupId});}}>Open the plan</button>}
              </div>
            </div>
          )}
      </div>
    </Sheet>
  );
}

// ─── PLAN DETAIL ──────────────────────────────────────────────────────────────
// ─── How you actually sort one line out ──────────────────────────────────
// The ticket link, the venue's own site, the phone number. Defined once
// because it had already been written once, on the itinerary row, and the
// Budget tab listed the very same items as prices with nothing to tap —
// "Reach will book these" and "You pay on the day", both read-only, both
// naming places whose website and phone number we hold.
//
// That is the fault this codebase makes most often: a fact the app holds
// stopping one layer short. Here it stopped one *tab* short. Anything that
// renders a bookable line renders this, so a second copy cannot drift from
// the first.
// Everything Reach books goes in one press; this is the way to leave a part
// out of it for now, and put it back. Only while nobody has paid — the
// server refuses after that and says why.
function HoldToggle({bookingId,status,toast,onChanged}){
  const [busy,setBusy]=useState(false);
  if(status!=="awaiting_approval"&&status!=="quoted")return null;
  const held=status==="quoted";
  const flip=async()=>{
    if(busy)return;
    setBusy(true);
    try{
      const r=await fetchWithin(`/api/bookings/${bookingId}/hold`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({hold:!held})},15000,"saving that");
      const d=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error(d.error||"Couldn't change that");
      // Let go of after the group changed size: it was held at the old
      // number, and is priced again for who is on it now, before anybody
      // pays (the server refuses money against it until it is).
      if(d.stale){
        const rp=await fetchWithin(`/api/bookings/${bookingId}/options`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({reprice:true})},30000,"pricing it again");
        const rd=await rp.json().catch(()=>({}));
        toast(rp.ok?"Back in, and priced again for who's going now":(d.message||"Back in — it needs pricing again before anybody pays")+(rd.error?` (${rd.error})`:""));
      }else{
        toast(held?"Back in — it books with the rest":"Held — it won't be booked or charged this time");
      }
      await onChanged?.();
    }catch(e){
      console.error("[hold] could not change",{bookingId},e);
      toast(e.message);
    }
    setBusy(false);
  };
  return(
    <button onClick={flip} disabled={busy}
      style={{background:"none",border:"none",padding:"5px 0 0",color:C.t2,fontSize:12,cursor:"pointer",textDecoration:"underline"}}>
      {busy?"…":held?"Book it with the rest":"Hold off on this for now"}
    </button>
  );
}

// ─── The real trip behind one of the three options ───────────────────────
// The cards carry estimates. This asks what is actually on sale for those
// dates — flights from home, hotels by name, the car when it is a fly-and-
// drive — so people choose between trips on what Reach would really book.
// Asked for on a tap, not on load: three cards each searching two providers
// the moment they appear is a lot of waiting for a screen nobody scrolled.
function RealTrip({trip,startDate,endDate,seats}){
  const [state,setState]=useState({loading:false,data:null,error:null});
  const usd=c=>"$"+((c||0)/100).toLocaleString(undefined,{maximumFractionDigits:0});
  if(!trip.city||!trip.country_code||!startDate||!endDate)return null;
  const load=async()=>{
    setState({loading:true,data:null,error:null});
    try{
      const r=await fetchWithin("/api/trips/preview",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({city:trip.city,countryCode:trip.country_code,start:startDate,end:endDate,seats,
          // The tier's class of stay and flight timing rank what comes back
          // (lib/away-lines.ts flightsForTier / hotelsForTier).
          ...(trip.tier?{tier:trip.tier}:{}),
          // How many are on the flight: none on a drive away, so no fares
          // are searched for and none shown for a trip nobody flies to.
          flying:previewFlying(trip.away,seats)})},60000,"checking prices");
      const d=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error(d.error||"Couldn't check prices just now");
      setState({loading:false,data:d,error:null});
    }catch(e){
      console.error("[realTrip] preview failed",{city:trip.city},e);
      setState({loading:false,data:null,error:e.message});
    }
  };
  const d=state.data;
  return(
    <div style={{padding:"14px 18px",borderBottom:"1px solid "+C.border}}>
      <div style={{fontSize:11,color:C.t3,textTransform:"uppercase",letterSpacing:".08em",marginBottom:10}}>
        The real flights & hotels
      </div>
      {!d?(
        <>
          <button className="bs" disabled={state.loading} onClick={load}>
            {state.loading?"Checking what's on sale…":"See the real flights & hotels"}
          </button>
          {state.error&&<div style={{fontSize:12,color:C.t2,marginTop:8}}>{state.error}</div>}
        </>
      ):(
        <div>
          <div style={{fontSize:12.5,fontWeight:600,color:C.t1,marginBottom:6}}>
            ✈️ Flights{d.from&&d.to?` · ${d.from} → ${d.to}`:""}{seats>1?` · ${seats} seats`:""}
          </div>
          {d.gateway&&(
            <div style={{fontSize:11.5,color:C.t2,marginBottom:6,lineHeight:1.5}}>
              {trip.city} has no airport of its own — this is the nearest with flights from home, {d.gateway.name} ({d.gateway.iata}), about {d.gateway.miles} miles away as the crow flies.
            </div>
          )}
          {d.flights.length===0&&<div style={{fontSize:12,color:C.t3,marginBottom:6}}>{d.flightsWhy||"No flights found for those dates."}</div>}
          {d.flights.map(o=>(
            <div key={o.key} style={{padding:"7px 0",borderTop:`1px solid ${C.border}`}}>
              <div style={{display:"flex",justifyContent:"space-between",fontSize:12.5,color:C.t1,fontWeight:600}}>
                <span>{o.airline}</span><span>{usd(o.priceCents)}</span>
              </div>
              <LegLine leg={o.out} label="Out"/>
              <LegLine leg={o.back} label="Back"/>
            </div>
          ))}
          <div style={{fontSize:12.5,fontWeight:600,color:C.t1,margin:"12px 0 6px"}}>🏨 Places to stay{d.rooms>1?` · ${d.rooms} rooms`:""}</div>
          {d.hotels.length===0&&<div style={{fontSize:12,color:C.t3}}>{d.hotelsWhy||"No hotels with rooms for those dates."}</div>}
          {d.hotels.map(h=>(
            <div key={h.key} style={{display:"flex",gap:10,alignItems:"center",padding:"7px 0",borderTop:`1px solid ${C.border}`}}>
              {h.photo&&<img src={h.photo} alt="" style={{width:52,height:52,borderRadius:8,objectFit:"cover",flexShrink:0}}/>}
              <div style={{flex:1,minWidth:0}}>
                <div style={{fontSize:12.5,color:C.t1,fontWeight:600}}>{h.name}{h.stars?` · ${h.stars}★`:""}</div>
                <div style={{fontSize:11,color:C.t3}}>{[h.room,h.board].filter(Boolean).join(" · ")}</div>
              </div>
              <div style={{fontSize:12.5,fontWeight:600,color:C.t1}}>{usd(h.priceCents)}</div>
            </div>
          ))}
          {d.car?.url&&(
            <div style={{marginTop:12,fontSize:12,color:C.t2,lineHeight:1.5}}>
              🚗 A rental car from {d.car.from.iata} gets you to {trip.city}.{" "}
              <a href={d.car.url} target="_blank" rel="noopener noreferrer" style={{color:C.accentText,fontWeight:600,textDecoration:"none"}}>See cars at {d.car.from.iata} →</a>
            </div>
          )}
          <div style={{fontSize:10.5,color:C.t3,marginTop:10,lineHeight:1.5}}>
            On sale right now, for the whole trip. Pick this trip and Reach starts from the cheapest — you can change the hotel or the flights before anything is booked.
          </div>
        </div>
      )}
    </div>
  );
}

// ─── What Reach picked, and what else there is ────────────────────────────
// Reach chooses a hotel and a flight so nobody has to; nobody has to keep
// them either. This shows the choice properly — the hotel by name with its
// photo, the flights with their times — and, while it is still a quote,
// the other options for the same dates with what each would change.
// Departure times come from the airline as the airport's local clock with no
// zone, so they are read as written rather than converted.
const clock=iso=>{
  const m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(iso||""));
  if(!m)return "";
  const d=new Date(Date.UTC(+m[1],+m[2]-1,+m[3]));
  const day=d.toLocaleDateString("en-US",{weekday:"short",month:"short",day:"numeric",timeZone:"UTC"});
  const h=+m[4],ap=h<12?"AM":"PM";
  return `${day}, ${((h+11)%12)+1}:${m[5]} ${ap}`;
};
function LegLine({leg,label}){
  if(!leg)return null;
  return(
    <div style={{fontSize:12,color:C.t2,lineHeight:1.5}}>
      <b style={{color:C.t1,fontWeight:600}}>{label}</b> {leg.from} {clock(leg.departs)} → {leg.to} {clock(leg.arrives)}
      {" · "}{leg.stops===0?"nonstop":`${leg.stops} stop${leg.stops>1?"s":""}`}{leg.flights?` · ${leg.flights}`:""}
    </div>
  );
}
// Inside the Change sheet (ChangeSheet), for a hotel or a flight line, and
// on checkout when a provider refused one. Not beside the line any more: a
// link to the hotel's options next to a "Change" on the same line was two
// doors into one room.
//
// Each other option says what it changes per person, as an estimate
// (deltaPerPersonCents, /api/bookings/[id]/options). Once the trip is locked
// in (`confirmFirst`) a change is the organiser's and is asked about before
// it is made — "+$40 each — ok?" — because everybody's share moves with it.
function deltaWords(cents,solo){
  if(typeof cents!=="number"||!Number.isFinite(cents))return null;
  const n=Math.round(Math.abs(cents)/100);
  if(n===0)return "No change in price";
  return `${cents>0?"+":"−"}$${n.toLocaleString()}${solo?"":" each"}`;
}
// Cheaper on another day (tester item 12). One button, asked for rather
// than searched on its own: each day is a search at the airline for every
// flight on the trip. Only days that are cheaper are listed, and moving the
// trip is the organiser's date change, with everything it disturbs shown
// first (PlanDetailScreen moveDates).
function FlexDays({planId,solo,organiser,onMove}){
  const [s,setS]=useState({loading:false,days:null,why:null});
  const usd=c=>"$"+((c||0)/100).toLocaleString(undefined,{maximumFractionDigits:0});
  const look=async()=>{
    setS({loading:true,days:null,why:null});
    try{
      const r=await fetchWithin(`/api/plans/${planId}/flexible`,{},60000,"checking other days");
      const d=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error(d.error||"Couldn't check other days just now");
      setS({loading:false,days:d.days||[],why:d.why||null});
    }catch(e){console.error("[flex] could not check other days",{planId},e);setS({loading:false,days:[],why:e.message});}
  };
  if(s.days===null)return(
    <button className="bs" style={{marginTop:8}} disabled={s.loading} onClick={look}>
      {s.loading?"Checking the days either side…":"Check other days"}
    </button>
  );
  return(
    <div style={{marginTop:10,paddingTop:8,borderTop:`1px solid ${C.border}`}}>
      {s.days.length===0&&<div style={{fontSize:12,color:C.t2,lineHeight:1.5}}>{s.why||"Nothing cheaper a day or two either side."}</div>}
      {s.days.map(d=>(
        <div key={d.start} style={{display:"flex",alignItems:"center",gap:10,padding:"8px 0"}}>
          <div style={{flex:1,minWidth:0}}>
            <div style={{fontSize:12.5,color:C.t1,fontWeight:600}}>{formatDates(d.start,d.end)}</div>
            <div style={{fontSize:11.5,color:C.green}}>{`Flights about ${usd(d.perPersonSavingCents)} less${solo?"":" per person"}`}</div>
          </div>
          {organiser&&onMove&&<button className="bsm" onClick={()=>onMove(d.start,d.end)}>Move to these dates</button>}
        </div>
      ))}
      {s.days.length>0&&(
        <div style={{fontSize:11,color:C.t3,lineHeight:1.5,marginTop:2}}>
          Flights only, as searched just now. The hotel is priced again for whatever dates you pick.
          {!organiser&&!solo?" Whoever set the trip up can move its dates.":""}
        </div>
      )}
    </div>
  );
}

function ChoicePanel({booking,vertical,toast,onChanged,autoLoad=false,confirmFirst=false,solo=false,flex=null}){
  const [state,setState]=useState({loading:false,options:null,why:null});
  const [choosing,setChoosing]=useState(null);
  const [asking,setAsking]=useState(null);
  const raw=booking.response_payload||{};
  const hotel=raw.hotel, flight=raw.option;
  const usd=c=>"$"+((c||0)/100).toLocaleString(undefined,{maximumFractionDigits:0});
  const changeable=booking.status==="awaiting_approval"||booking.status==="quoted";
  const load=async()=>{
    setState({loading:true,options:null,why:null});
    try{
      const r=await fetchWithin(`/api/bookings/${booking.id}/options`,{},30000,"finding other options");
      const d=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error(d.error||"Couldn't look just now");
      // Refused by the server — booked already, or locked in and not this
      // person's to change — says why, rather than offering a list.
      setState({loading:false,options:d.changeable===false?[]:(d.options||[]),why:d.why||null});
    }catch(e){
      console.error("[choices] could not load options",{booking:booking.id},e);
      setState({loading:false,options:[],why:e.message});
    }
  };
  useEffect(()=>{if(autoLoad&&changeable)load();},[booking.id]);
  const choose=async(key)=>{
    if(choosing)return;
    setAsking(null);
    setChoosing(key);
    try{
      const r=await fetchWithin(`/api/bookings/${booking.id}/options`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({key})},30000,"switching");
      const d=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error(d.error||"Couldn't switch to that one");
      toast(vertical==="hotel"?"Hotel changed":"Flights changed");
      setState({loading:false,options:null,why:null});
      await onChanged?.();
    }catch(e){
      console.error("[choices] could not switch",{booking:booking.id,key},e);
      toast(e.message);
    }
    setChoosing(null);
  };
  return(
    <div style={{marginTop:10,padding:12,borderRadius:12,background:C.s1,border:`1px solid ${C.border}`}}>
      {vertical==="hotel"&&hotel?(
        <div style={{display:"flex",gap:10}}>
          {hotel.photo&&<img src={hotel.photo} alt="" style={{width:72,height:72,borderRadius:10,objectFit:"cover",flexShrink:0}}/>}
          <div style={{minWidth:0}}>
            <div style={{fontSize:13,fontWeight:600,color:C.t1}}>{hotel.name}{hotel.stars?` · ${hotel.stars}★`:""}</div>
            {hotel.address&&<div style={{fontSize:11.5,color:C.t3,marginTop:2}}>{hotel.address}</div>}
            <div style={{fontSize:12,color:C.t2,marginTop:4}}>{[raw.name&&String(raw.name).toLowerCase().replace(/\b\w/g,c=>c.toUpperCase()),raw.boardName].filter(Boolean).join(" · ")}</div>
          </div>
        </div>
      ):vertical==="flight"&&flight?(
        <div>
          <div style={{fontSize:13,fontWeight:600,color:C.t1,marginBottom:4}}>{flight.airline}</div>
          <LegLine leg={flight.out} label="Out"/>
          <LegLine leg={flight.back} label="Back"/>
          {Array.isArray(raw.conditions)&&raw.conditions.length>0&&(
            <div style={{fontSize:11.5,color:C.t3,marginTop:4}}>{raw.conditions.join(" · ")}</div>
          )}
        </div>
      ):(
        <div style={{fontSize:12,color:C.t2}}>{booking.detail}</div>
      )}
      <div style={{fontSize:12.5,color:C.t1,fontWeight:600,marginTop:8}}>
        {booking.price_cents>0?`${usd(booking.price_cents)} ${booking.status==="confirmed"?"paid":"total, as quoted"}`:null}
      </div>
      {!changeable?(
        <div style={{fontSize:11.5,color:C.t3,marginTop:6,lineHeight:1.5}}>
          {booking.status==="confirmed"?"Booked — this one stays on the plan as it is.":"This one can't be changed right now."}
        </div>
      ):state.options===null?(
        <>
          <button className="bs" style={{marginTop:10}} disabled={state.loading} onClick={load}>
            {state.loading?"Looking…":vertical==="hotel"?"See other hotels":"See other flights"}
          </button>
          {vertical==="flight"&&flex&&<FlexDays {...flex} solo={solo}/>}
        </>
      ):(
        <div style={{marginTop:10}}>
          {state.options.length===0&&<div style={{fontSize:12,color:C.t2}}>{state.why||"Nothing else for those dates."}</div>}
          {state.options.map(o=>{
            const diff=(o.priceCents||0)-(booking.price_cents||0);
            const isCurrent=vertical==="hotel"?o.key===raw.hotelId:o.key===raw.offerKey;
            // Per person where the server worked it out; the whole
            // booking's difference otherwise, as it always was.
            const each=deltaWords(o.deltaPerPersonCents,solo);
            return(
              <div key={o.key} style={{display:"flex",gap:10,alignItems:"center",padding:"9px 0",borderTop:`1px solid ${C.border}`}}>
                {vertical==="hotel"&&o.photo&&<img src={o.photo} alt="" style={{width:52,height:52,borderRadius:8,objectFit:"cover",flexShrink:0}}/>}
                <div style={{flex:1,minWidth:0}}>
                  {vertical==="hotel"?(
                    <>
                      <div style={{fontSize:12.5,color:C.t1,fontWeight:600}}>{o.name}{o.stars?` · ${o.stars}★`:""}</div>
                      <div style={{fontSize:11,color:C.t3}}>{[o.room,o.board].filter(Boolean).join(" · ")}</div>
                    </>
                  ):(
                    <>
                      <div style={{fontSize:12.5,color:C.t1,fontWeight:600}}>{o.airline}</div>
                      <LegLine leg={o.out} label="Out"/>
                      <LegLine leg={o.back} label="Back"/>
                    </>
                  )}
                  <div style={{fontSize:11.5,color:C.t2,marginTop:2}}>
                    {usd(o.priceCents)}{isCurrent?" · your current choice":each?` · ${each}, estimate`:diff===0?"":` · ${diff>0?"+":"−"}${usd(Math.abs(diff))}`}
                  </div>
                  {asking===o.key&&(
                    <div style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap",marginTop:6}}>
                      <span style={{fontSize:12.5,color:C.t1,fontWeight:600}}>{each||"The price changes"} — ok?</span>
                      <button className="bsm bsm-p" disabled={!!choosing} onClick={()=>choose(o.key)}>{choosing===o.key?"…":"OK, change it"}</button>
                      <button className="bsm bsm-g" disabled={!!choosing} onClick={()=>setAsking(null)}>Keep the current one</button>
                    </div>
                  )}
                </div>
                {!isCurrent&&asking!==o.key&&(
                  <button className="bsm" disabled={!!choosing} onClick={()=>confirmFirst?setAsking(o.key):choose(o.key)}>
                    {choosing===o.key?"…":"Choose"}
                  </button>
                )}
              </div>
            );
          })}
          <div style={{fontSize:10.5,color:C.t3,marginTop:6}}>Prices checked again when you choose. Nothing is booked until you pay and press Book.</div>
        </div>
      )}
    </div>
  );
}

// ─── Change: one line of the plan, and what else could go there ─────────
// The checkout spec's Task 7. Every line a menu or a provider can replace
// gets one "Change", and it opens this sheet:
//
//   a place      three of the same kind from the verified menu, near the
//                rest of the day and open then, each with one line on why
//                (GET .../itinerary/:itemId/alternatives); and "Something
//                else…", where they say what instead and the one stop is
//                written again from the same menu (POST /api/trips/generate
//                with `slot`) and read back before it is offered.
//   a hotel or   the booking's own priced options (ChoicePanel), each with
//   a flight     what it changes per person.
//
// What a tap does is the server's to say (`right`), never guessed here:
// the organiser — or the one person on a trip for one — changes the line
// (PATCH .../itinerary/:itemId), keeping its id and every other line's
// booking. Before Lock it in anybody else suggests instead, and the group 👍s
// it under the line; never on a trip for one, because there is nobody to
// suggest to. After Lock it in only the organiser changes anything, and a
// hotel or flight asks "+$40 each — ok?" first. "Skip this one" is not here:
// sitting a line out is the participation list's, and it is a different
// thing from changing what the line is.
//
// Prices stay estimates. No venue row holds a price, so swapping a dinner
// says the line's estimate stays rather than inventing a difference.
const CHANGEABLE_TYPES=new Set(["restaurant","activity","hotel","flight"]);
const PRICED_TYPES=new Set(["hotel","flight"]);

/** Which stop a line is, as the one-slot rewrite asks for it. */
function slotOfLine(item,lines,nightOut){
  const t=String(item?.time||"");
  const NIGHT={"To start":"morning","The main event":"afternoon","After":"evening"};
  // "The main event · 7:30 PM" is still the main event: a time somebody set
  // rides after the part of the evening (lib/line-when.ts), so the part is
  // read without it.
  const said=lineWhen(t,{}).part||t;
  if(nightOut&&NIGHT[said])return {day:1,part:NIGHT[said]};
  if(t==="Earlier that day"||t==="Then"){
    const index=(lines||[]).filter(l=>l.time==="Earlier that day"||l.time==="Then").indexOf(item);
    return index>=0?{day:1,part:"daytime",index}:null;
  }
  const m=/^Day (\d+) · (Morning|Afternoon|Evening)\b/.exec(t);
  return m?{day:Number(m[1]),part:m[2].toLowerCase()}:null;
}
/** That day's stops as the screen has them — context for the rewrite, never written back. */
function daySlots(day,lines,nightOut){
  const out={morning:null,afternoon:null,evening:null,daytime:[]};
  for(const l of lines||[]){
    const s=slotOfLine(l,lines,nightOut);
    if(!s||s.day!==day||!l.title)continue;
    if(s.part==="daytime")out.daytime.push({plan:l.title});
    else if(!out[s.part])out[s.part]={plan:l.title};
  }
  return out;
}

/** "Sam suggests Vic's · 👍 2", under the line it is about. */
function LineSuggestions({planId,item,list,canApply,toast,onList,onSwapped}){
  const [busy,setBusy]=useState(null);
  if(!list?.length)return null;
  const act=async(s,action)=>{
    if(busy)return;
    setBusy(s.id+action);
    try{
      const r=await fetchWithin(`/api/plans/${planId}/itinerary/${item.id}/suggestions`,{method:"POST",
        headers:{"Content-Type":"application/json"},body:JSON.stringify({action,suggestionId:s.id})},20000,"saving that");
      const d=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error(d.error||"Couldn't save that — try again");
      if(Array.isArray(d.suggestions))onList(item.id,d.suggestions);
      if(action==="apply"&&d.item){
        onSwapped(d.item);
        toast(d.notice||`Changed to ${s.candidate?.name||"that one"}`);
      }
    }catch(e){
      console.error("[suggestions] could not save",{item:item.id,action},e);
      toast(e.message);
    }
    setBusy(null);
  };
  return(
    <div style={{marginTop:8,display:"flex",flexDirection:"column",gap:6}}>
      {list.map(s=>{
        const name=s.candidate?.name||"somewhere else";
        const who=s.mine?"You suggest":`${s.suggestedBy?.name||"Someone"} suggests`;
        return(
          <div key={s.id} style={{padding:"8px 10px",borderRadius:10,background:C.s2,border:`1px solid ${C.border}`}}>
            <div style={{fontSize:12.5,color:C.t1,lineHeight:1.4}}>
              {who} <b style={{fontWeight:600}}>{s.candidate?.title||name}</b> · 👍 {s.votes}
            </div>
            {s.candidate?.why&&<div style={{fontSize:11,color:C.t3,marginTop:2,lineHeight:1.4}}>{s.candidate.why}</div>}
            {s.note&&<div style={{fontSize:11.5,color:C.t2,marginTop:2}}>“{s.note}”</div>}
            <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:6}}>
              {s.mine
                ?<button className="bsm bsm-g" disabled={!!busy} onClick={()=>act(s,"withdraw")}>{busy===s.id+"withdraw"?"…":"Take it back"}</button>
                :<button className={`bsm ${s.votedByMe?"bsm-p":"bsm-g"}`} disabled={!!busy} aria-pressed={s.votedByMe}
                  onClick={()=>act(s,s.votedByMe?"unvote":"vote")}>{busy===s.id+"vote"||busy===s.id+"unvote"?"…":"👍"}</button>}
              {canApply&&(
                <>
                  <button className="bsm bsm-p" disabled={!!busy} onClick={()=>act(s,"apply")}>{busy===s.id+"apply"?"…":"Use it"}</button>
                  <button className="bsm bsm-g" disabled={!!busy} onClick={()=>act(s,"dismiss")}>{busy===s.id+"dismiss"?"…":"Not this one"}</button>
                </>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ChangeSheet({plan,planId,groupId,item,booking,solo,locked,toast,onClose,onSwapped,onList,onBookingsChanged,organiser=false,onMoveDates=null}){
  const nightOut=plan?.type==="restaurant";
  const priced=PRICED_TYPES.has(item.type);
  const [alt,setAlt]=useState({loading:!priced||!booking,data:null,error:null});
  const [busy,setBusy]=useState(null);
  const [said,setSaid]=useState(null);
  const [ask,setAsk]=useState("");
  const [other,setOther]=useState({loading:false,data:null,error:null});
  const slot=slotOfLine(item,plan?.itinerary||[],nightOut);

  useEffect(()=>{
    // A hotel or flight with a booking goes straight to its priced options.
    if(priced&&booking)return;
    let live=true;
    (async()=>{
      try{
        const r=await fetchWithin(`/api/plans/${planId}/itinerary/${item.id}/alternatives`,{},30000,"finding other places");
        const d=await r.json().catch(()=>({}));
        if(!r.ok)throw new Error(d.error||"Couldn't look just now");
        if(live)setAlt({loading:false,data:d,error:null});
      }catch(e){
        console.error("[change] could not read the alternatives",{item:item.id},e);
        if(live)setAlt({loading:false,data:null,error:e.message});
      }
    })();
    return()=>{live=false;};
  },[item.id]);

  const d=alt.data;
  const right=d?.right||null;
  const held=d?.held||null;
  const mayApply=right==="apply"&&!held;
  const maySuggest=!solo&&!!d?.canSuggest&&!held;

  // `cost` only with a title: "Something else…" can be another kind of
  // place, so it carries the rewrite's own estimate for the new stop.
  const freeBody=(to,title,cost)=>title?{to,title,...(typeof cost==="number"&&cost>=0?{cost}:{})}:{to};
  // The line changes on screen at once, with Undo for five seconds; the one
  // PATCH goes when the toast runs out (lib/undo.ts). The server's own line
  // then replaces the stand-in, and a refusal — the place was booked in the
  // meantime, say — puts the old line back and says why.
  const apply=(to,title,cost,name,url)=>{
    if(busy)return;
    setSaid(null);
    haptic();
    const was=item;
    const named=title||name||item.title;
    undoable(toast,{
      msg:`Changed to ${name||named}`,
      what:item.title,
      // The stand-in says only what is known of the new place: its name and
      // its link when it came with one. Everything else on the line — the
      // phone, the photo, what's on, the site — was the old venue's, and
      // stays off until the server's own line comes back.
      apply:()=>{onSwapped({...item,...STAND_IN_CLEARS,title:named,venue_name:name||null,venue_website:url||null});onClose();},
      // Merged into the line, so every field the stand-in cleared comes back.
      revert:()=>onSwapped({...was,...Object.fromEntries(Object.keys(STAND_IN_CLEARS).map(k=>[k,was[k]??null]))}),
      commit:async key=>{
        const out=await sendOnce(`/api/plans/${planId}/itinerary/${item.id}`,{method:"PATCH",body:freeBody(to,title,cost),key});
        if(out.item)onSwapped(out.item);
        if(out.retiredBookingId)await onBookingsChanged?.();
        if(out.notice)toast(out.notice);
      },
    });
  };
  const suggest=async(to,title,cost)=>{
    if(busy)return;
    setBusy(to);setSaid(null);
    try{
      const r=await fetchWithin(`/api/plans/${planId}/itinerary/${item.id}/suggestions`,{method:"POST",
        headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"suggest",...freeBody(to,title,cost)})},20000,"suggesting that");
      const out=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error(out.error||"Couldn't suggest that — try again");
      if(Array.isArray(out.suggestions))onList(item.id,out.suggestions);
      toast(out.joined?"Somebody suggested that already — your 👍 is on it":"Suggested — the group can 👍 it");
      onClose();
    }catch(e){
      console.error("[change] could not suggest",{item:item.id,to},e);
      setSaid(e.message);
    }
    setBusy(null);
  };
  const somethingElse=async()=>{
    if(other.loading||!slot)return;
    setOther({loading:true,data:null,error:null});setSaid(null);
    try{
      const r=await fetchWithin("/api/trips/generate",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({
          groupId,detailTripId:planId,
          startDate:plan.startDate||null,endDate:nightOut?(plan.startDate||null):(plan.endDate||null),
          mode:nightOut?"night":"trip",
          tripData:{destination:plan.destinationCity||plan.title,city:plan.destinationCity||null,country_code:plan.destinationCountry||null},
          slot:{...slot,ask:ask.trim()||null,current:daySlots(slot.day,plan.itinerary||[],nightOut)},
        })},90000,"finding something else");
      const out=await r.json().catch(()=>({}));
      // 422 is the honest "nothing we have verified fits" — said as written.
      if(!r.ok)throw new Error(out.error||"Couldn't find something else just now");
      setOther({loading:false,data:out,error:null});
    }catch(e){
      console.error("[change] something else failed",{item:item.id},e);
      setOther({loading:false,data:null,error:e.message});
    }
  };

  const fresh=other.data?.slot||null;
  const freshTo=other.data?.to||null;
  return(
    <Sheet fixed onClose={onClose} label={`Change ${item.title}`}
      style={{maxHeight:"82vh",borderRadius:"20px 20px 0 0",padding:"0 20px 28px"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:12,marginBottom:12}}>
          <div style={{minWidth:0}}>
            <div style={{fontSize:17,fontWeight:700,color:C.t1}}>Change</div>
            <div style={{fontSize:12.5,color:C.t2,marginTop:2,lineHeight:1.4}}>{item.title}</div>
          </div>
          <button onClick={onClose} style={{background:"none",border:"none",color:C.t2,fontSize:14,cursor:"pointer",flexShrink:0}}>Done</button>
        </div>

        {priced&&booking?(
          <ChoicePanel booking={booking} vertical={booking.vertical} toast={toast} autoLoad
            confirmFirst={locked} solo={solo} flex={{planId,organiser:organiser||solo,onMove:onMoveDates}}
            onChanged={async()=>{await onBookingsChanged?.();onClose();}}/>
        ):alt.loading?(
          <div style={{fontSize:12.5,color:C.t3,padding:"10px 0"}}>Looking at what else is near the rest of the day…</div>
        ):alt.error?(
          <div style={{fontSize:12.5,color:C.t2,padding:"10px 0"}}>{alt.error}</div>
        ):(
          <>
            {/* Somebody holds a booking here: said before anybody picks. */}
            {held&&<div style={{fontSize:12.5,color:C.amber,lineHeight:1.5,marginBottom:10}}>{held.why}</div>}
            {right==="locked_out"&&d?.why&&<div style={{fontSize:12.5,color:C.t2,lineHeight:1.5,marginBottom:10}}>{d.why}</div>}
            {d?.status==="ok"&&(
              <>
                <div className="sl" style={{marginBottom:6}}>{/* "Others like it" only where they are: a hand-written line
                    whose words name no kind gets what is near, called that. */}
                  {d.like===false?"Nearby":mayApply?"Pick another":"Others like it"}</div>
                {d.alternatives.map(a=>(
                  <div key={a.ref} style={{display:"flex",gap:10,alignItems:"flex-start",padding:"10px 0",borderTop:`1px solid ${C.border}`}}>
                    <div style={{flex:1,minWidth:0}}>
                      <div style={{fontSize:13.5,color:C.t1,fontWeight:600}}>{a.name}</div>
                      <div style={{fontSize:11.5,color:C.t2,marginTop:2,lineHeight:1.45}}>{a.why}</div>
                      {a.url&&<a href={a.url} target="_blank" rel="noopener noreferrer" style={{fontSize:11.5,color:C.accentText,textDecoration:"none",fontWeight:600}}>Their site →</a>}
                    </div>
                    {mayApply?(
                      <button className="bsm bsm-p" disabled={!!busy} onClick={()=>apply(a.ref,undefined,undefined,a.name,a.url)}>Use this</button>
                    ):maySuggest?(
                      <button className="bsm" disabled={!!busy} onClick={()=>suggest(a.ref)}>{busy===a.ref?"…":"Suggest"}</button>
                    ):null}
                  </div>
                ))}
                {/* Once, not on every row: no venue holds a price. */}
                <div style={{fontSize:11,color:C.t3,marginTop:4,lineHeight:1.5}}>
                  {d.alternatives[0]?.price?.note||"This line's estimate stays as it is."}
                </div>
              </>
            )}
            {(d?.status==="none"||d?.status==="booking_line")&&d.reason&&(
              <div style={{fontSize:12.5,color:C.t2,lineHeight:1.5,marginBottom:8}}>{d.reason}</div>
            )}
            {d?.status==="not_a_place"&&(
              <div style={{fontSize:12.5,color:C.t2,lineHeight:1.5,marginBottom:8}}>This line isn't a place from the map, so there's nothing to put in its place here.</div>
            )}

            {/* Something else: their words, one stop, from the same menu. */}
            {!priced&&slot&&(mayApply||maySuggest)&&(
              <div style={{marginTop:16,paddingTop:14,borderTop:`1px solid ${C.border}`}}>
                <div className="sl" style={{marginBottom:6}}>Something else…</div>
                <input className="inp" aria-label="What would you like there instead?" maxLength={200}
                  placeholder="What would you like there instead?" value={ask} onChange={e=>setAsk(e.target.value)}
                  style={{width:"100%",color:C.t1}}/>
                <button className="bs" style={{marginTop:8}} disabled={other.loading} onClick={somethingElse}>
                  {other.loading?"Looking…":"Find something else"}
                </button>
                {other.error&&<div style={{fontSize:12,color:C.t2,marginTop:8,lineHeight:1.5}}>{other.error}</div>}
                {fresh&&(
                  <div style={{marginTop:10,padding:"10px 12px",borderRadius:12,background:C.s2,border:`1px solid ${C.border}`}}>
                    <div style={{fontSize:13.5,color:C.t1,fontWeight:600,lineHeight:1.4}}>{fresh.plan}</div>
                    {fresh.tip&&<div style={{fontSize:11.5,color:C.t2,marginTop:3,lineHeight:1.45}}>{String(fresh.tip).replace(/^\s*💡\s*/u,"")}</div>}
                    {/* Not "the estimate stays": this may be another kind of
                        place, so the line takes this stop's own estimate. */}
                    {freshTo&&<div style={{fontSize:11,color:C.t3,marginTop:4,lineHeight:1.5}}>
                      {typeof fresh.cost==="number"&&fresh.cost>0
                        ?`About $${Math.round(fresh.cost).toLocaleString()} ${solo?"for you":"a person"}, an estimate — the line takes this in place of its old one.`
                        :fresh.cost===0?"Free, as far as we know — the line's estimate becomes $0."
                        :"No estimate for this stop, so the line keeps the one it had."}
                    </div>}
                    {freshTo?(
                      <button className="bsm bsm-p" style={{marginTop:8}} disabled={!!busy}
                        onClick={()=>mayApply?apply(freshTo,fresh.plan,fresh.cost):suggest(freshTo,fresh.plan,fresh.cost)}>
                        {busy===freshTo?"…":mayApply?"Use this":"Suggest"}
                      </button>
                    ):(
                      <div style={{fontSize:11.5,color:C.t3,marginTop:6}}>This names no place we've verified, so it can't go on the line.</div>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}
        {said&&<div style={{fontSize:12.5,color:C.amber,marginTop:10,lineHeight:1.5}}>{said}</div>}
    </Sheet>
  );
}

function ItemActions({item,markGot,tight,city}){
  if(!item)return null;
  const ticketed=item.type==="event"&&item.venue_website;
  const site=item.type!=="event"&&item.venue_website;
  // A number we hold is shown wherever we hold it. It was gated on
  // type==="restaurant", and once rows were typed by the place they cite a
  // bar, a pub or a museum became "activity" and kept its number in the row
  // with no Call button — a fact held and not passed on. A ticketed line
  // has its sellers instead, and never carries a phone (slotRow).
  const phone=!ticketed&&item.venue_phone;
  // Book-ahead with nothing named: somewhere to look, said as a search
  // (lib/find-links.ts), so the line can still be done from here.
  const looks=!ticketed&&!site&&!phone&&item.booking_mode==="ahead"?findLinks({title:item.title,type:item.type,city,date:item.date,clock:item.clock}):[];
  if(!ticketed&&!site&&!phone&&!looks.length)return null;
  // Anything somebody has to arrange can be said to be arranged. Only a
  // ticket could be marked done, so a table you had just rung stayed on the
  // "still needs you" list for the rest of the trip — a checklist that
  // cannot be finished is a screen telling you something untrue, every time
  // you open it.
  const needsDoing=ticketed||item.booking_mode==="ahead";
  if(item.filled&&needsDoing)return(
    <div style={{display:"flex",alignItems:"center",gap:6,flexWrap:"wrap",marginTop:tight?6:8,
      fontSize:12.5,fontWeight:600,color:C.green}}>
      ✓ {ticketed?"Tickets sorted":item.type==="restaurant"?"Table reserved":"Sorted"}
    </div>
  );
  const gap=tight?6:8;
  return(
    <div style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap",marginTop:gap}}>
      {/* A ticket is bought from whoever sells it. Reach cannot sell one, and
          the honest complete answer is to hand somebody to the page that can. */}
      {/* One seller is a single point of failure. J. Cole sold out on
          Ticketmaster in Fayetteville and the plan stopped there, with the
          resale sites and the box office still selling.
          Only the first of these is a claim: it is the URL a source gave us
          for this exact event. The rest are searches on real marketplaces,
          offered as somewhere to look — Reach has not asked StubHub whether
          anything is available and does not imply that it has. */}
      {/* No venueWebsite passed, on purpose. On an event line venue_website
          already holds the TICKET url, and there is no column for the
          venue's own site — so a box office link needs
          sql/venue-box-office-2026-09-22.sql, which the owner runs. Passing
          a field that does not exist would have rendered nothing and looked
          like a working feature, which is the fault this file is full of. */}
      {ticketed&&ticketSources({title:item.title,venueName:item.venue_name,
        primaryUrl:item.venue_website}).map((src,i)=>(
        <a key={src.url} href={src.url} target="_blank" rel="noopener noreferrer"
          style={src.exact&&i===0
            ?{display:"inline-flex",alignItems:"center",gap:6,background:C.accent,color:C.onAccent,
              fontSize:12.5,fontWeight:700,padding:"8px 14px",borderRadius:999,textDecoration:"none"}
            :{display:"inline-flex",alignItems:"center",gap:6,border:`1px solid ${C.border}`,
              color:src.exact?C.accentText:C.t2,fontSize:12,fontWeight:600,
              padding:"7px 11px",borderRadius:999,textDecoration:"none"}}>
          {i===0&&src.exact
            ?`🎟️ ${src.label}${item.venue_name?` · ${item.venue_name}`:""} →`
            :`${src.label} →`}
        </a>
      ))}
      {/* Anything we hold an address for gets a way in — a place's own site
          for a table or a class. Every verified venue has one. */}
      {site&&(
        <a href={item.venue_website} target="_blank" rel="noopener noreferrer"
          style={{display:"inline-flex",alignItems:"center",gap:6,
            border:`1px solid ${C.border}`,color:C.accentText,fontSize:12.5,fontWeight:600,
            padding:"7px 12px",borderRadius:999,textDecoration:"none"}}>
          {item.venue_name||"Their site"} →
        </a>
      )}
      {/* Most restaurants, bars and small venues are not on a booking
          platform. For those the phone is the answer, and it is the one we
          hold most often. */}
      {phone&&(
        <a href={`tel:${String(item.venue_phone).replace(/[^0-9+]/g,"")}`}
          style={{display:"inline-flex",alignItems:"center",gap:6,
            border:`1px solid ${C.border}`,color:C.accentText,fontSize:12.5,fontWeight:600,
            padding:"7px 12px",borderRadius:999,textDecoration:"none"}}>
          📞 {item.venue_phone}
        </a>
      )}
      {looks.map(l=>(
        <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer"
          style={{display:"inline-flex",alignItems:"center",gap:6,border:`1px solid ${C.border}`,
            color:C.t2,fontSize:12,fontWeight:600,padding:"7px 11px",borderRadius:999,textDecoration:"none"}}>
          {l.label} →
        </a>
      ))}
      {/* Reach cannot know somebody bought a ticket on a site it does not run,
          or got through on the phone. So it asks — and once told, stops
          asking, and the line leaves the list. */}
      {/* Only where there is something to sort. A walk-in needs no booking,
          so "I've sorted it" beside one is an action that means nothing —
          and the Budget tab, which lists every priced line, offered it
          against a state park you just drive to. The link stays: opening
          hours and directions are worth having wherever the place appears.
          Marking it done is what has to be earned. */}
      {markGot&&(ticketed||item.booking_mode==="ahead")&&(
        <button onClick={()=>markGot(item)}
          style={{background:"none",border:`1px solid ${C.border}`,color:C.t2,
            fontSize:12.5,fontWeight:600,padding:"7px 12px",borderRadius:999,cursor:"pointer"}}>
          {ticketed?"I've got them":item.type==="restaurant"?"I've reserved a table":"I've sorted it"}</button>
      )}
    </div>
  );
}

// The plan screen's sections. Once three sign-offs walked in order; since
// 25 September the progress is the rail (NextStepCard), and these are only
// where things are. The sign-off route and plans.review are still there,
// read by nothing.
const TAB_LABEL={overview:"Overview",budget:"Budget",bookings:"Book",vote:"Vote"};

// ─── The Book tab, once everything is booked ──────────────────────────────
// Not a second itinerary screen: the same days, in time order, with what was
// booked written on each row (lib/booked-trip.ts). This is the part that
// sits above them, once — what it cost and the calendar file.
const dollars=c=>"$"+((c||0)/100).toLocaleString(undefined,{minimumFractionDigits:(c||0)%100?2:0,maximumFractionDigits:2});

/** "Add to calendar": every row of the plan in one .ics file, made here from what the screen holds. */
function downloadTripCalendar(plan,bookings,toast){
  const events=calendarEvents({id:plan.id,title:plan.title,startDate:plan.startDate,
    city:plan.destinationCity||plan.destination||null},plan.itinerary||[],bookings);
  if(!events.length){toast("None of these days has a date yet, so there's nothing to put in a calendar");return;}
  try{
    const file=buildIcs(events,{name:plan.title||"Trip"});
    const url=URL.createObjectURL(new Blob([file],{type:"text/calendar;charset=utf-8"}));
    const a=document.createElement("a");
    a.href=url;a.download=calendarFileName(plan.title);
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
    toast(`Calendar file saved · ${events.length} ${events.length===1?"event":"events"}`);
  }catch(e){
    console.error("[trip] could not make the calendar file",{planId:plan.id},e);
    toast("Couldn't make the calendar file — try again");
  }
}

function BookedTripHead({plan,funding,bookings,solo,toast}){
  const lines=moneyLines(funding,solo);
  return(
    <div style={{padding:"4px 20px 14px"}}>
      {lines.length>0&&(
        <div role="group" aria-label="What this trip cost" style={{display:"flex",background:C.s2,border:`1px solid ${C.border}`,borderRadius:14,overflow:"hidden",marginBottom:10}}>
          {lines.map((l,i)=>(
            <div key={l.key} style={{flex:1,padding:"11px 8px",textAlign:"center",borderLeft:i?`1px solid ${C.border}`:"none",minWidth:0}}>
              <div style={{fontFamily:"var(--font-display)",fontSize:19,color:C.t1}}>{dollars(l.cents)}</div>
              <div style={{fontSize:10,color:C.t3,textTransform:"uppercase",letterSpacing:".05em",marginTop:2}}>{l.label}</div>
            </div>
          ))}
        </div>
      )}
      <button className="bs" onClick={()=>downloadTripCalendar(plan,bookings,toast)}>📅 Add to calendar</button>
    </div>
  );
}

/**
 * What was booked, on the row it was booked for: whose reference it is, and
 * where it is. One line where the "how to book it" pills and buttons were.
 */
function BookedRowFacts({item,booking,tracked,city,onUndo,quietDone=false,reachHasIt=false}){
  const ref=referenceLine(item,booking);
  const where=whereOf(item,booking,city);
  // What Reach found (the hotel by name, the airline and route) and how to
  // reach the place — both were on the screen before it was booked, and
  // being booked does not make either less worth having.
  const detail=bookedDetail(item,booking);
  const contacts=bookedContacts(item);
  // A table says where its confirmation came from itself (TableReserve), so
  // the tick is not said a second time beside it.
  const done=quietDone?null:ref||(tracked?.done?(tracked.who==="reach"?"Booked by Reach":item.type==="restaurant"?"Table reserved":"Sorted"):null);
  // Somebody said they sorted it; somebody can say it fell through. The To
  // book list is gone once it is all booked, so the way back lives here.
  // Not on a table Reach booked or that was confirmed on a call: that is
  // changed or cancelled where it was confirmed, never set by hand.
  const undo=onUndo&&!reachHasIt&&tracked?.who==="you"&&tracked.done;
  if(!done&&!where&&!detail&&!contacts.length)return null;
  const link={color:C.accentText,fontWeight:600,textDecoration:"none"};
  return(
    <div style={{marginTop:6,fontSize:12,lineHeight:1.45}}>
      {detail&&<div style={{color:C.t2,marginBottom:3}}>{detail}</div>}
      <div style={{display:"flex",flexWrap:"wrap",alignItems:"baseline",gap:"4px 14px"}}>
        {done&&<span style={{color:C.green,fontWeight:600}}>✓ {done}</span>}
        {where&&(
          <a href={where.url} target="_blank" rel="noopener noreferrer"
            aria-label={`Open ${where.query} in maps`} style={link}>
            📍 {where.address||"Map"} →
          </a>
        )}
        {contacts.map(c=>(
          <a key={c.kind} href={c.url} {...(c.kind==="site"?{target:"_blank",rel:"noopener noreferrer"}:{})} style={link}>
            {c.kind==="phone"?`📞 ${c.label}`:`${c.label} →`}
          </a>
        ))}
        {undo&&(
          <button onClick={()=>onUndo(item)}
            style={{background:"none",border:"none",padding:0,color:C.t3,fontSize:11.5,cursor:"pointer",textDecoration:"underline",minHeight:24}}>
            Not booked after all
          </button>
        )}
      </div>
    </div>
  );
}

// ─── Who the group is waiting on, as faces ───────────────────────────────
// Wherever a group plan waits on its people — answers, the vote, the money —
// one face per person: ✓ for done, grey for still to do. Never an amount,
// never a vote choice, never what anybody said (owner decision 13). A grey
// face is a button: tapping it nudges that one person (POST /notify with a
// userId), and the toast says who it reached, as the server said it. The
// organiser also gets "Remind everyone". Never on a plan for one — there is
// nobody to wait on, so the component draws nothing.
function WaitFace({f,u,busy,onTap}){
  const tappable=!f.done&&!f.isYou&&f.canNudge&&!!onTap;
  const nudged=!f.done&&!f.isYou&&!f.canNudge&&!!f.nudgedUntil;
  const label=f.isYou?"You":f.name;
  const initials=u?.initials||String(f.name||"?").slice(0,2).toUpperCase();
  return(
    <button type="button" onClick={tappable?onTap:undefined} disabled={!tappable||busy}
      aria-label={f.done?`${label}, done`:tappable?`Nudge ${label}`:nudged?`${label}, nudged lately`:`${label}, still to do`}
      style={{background:"none",border:"none",padding:0,display:"flex",flexDirection:"column",alignItems:"center",gap:4,width:56,cursor:tappable?"pointer":"default"}}>
      <span style={{position:"relative",width:40,height:40,display:"block"}}>
        <span style={{width:40,height:40,borderRadius:"50%",display:"flex",alignItems:"center",justifyContent:"center",
          background:f.done?(u?.color||C.accent):C.s3,color:f.done?"#fff":C.t2,fontSize:13,fontWeight:700,
          opacity:f.done?1:.6,border:tappable?`1px dashed ${C.t3}`:"1px solid transparent"}}>{initials}</span>
        {f.done&&(
          <span aria-hidden="true" style={{position:"absolute",right:-3,bottom:-3,width:18,height:18,borderRadius:"50%",
            background:C.green,color:"#fff",fontSize:10,fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",
            border:`2px solid ${C.s1}`}}>✓</span>
        )}
      </span>
      <span style={{fontSize:11,color:f.done?C.t1:C.t2,maxWidth:56,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>
        {busy?"…":label}
      </span>
      {nudged&&<span style={{fontSize:9.5,color:C.t3,marginTop:-3}}>nudged</span>}
    </button>
  );
}

function WaitFaces({planId,kind,um,toast,organiser=false,solo=false,rev=0,onNudged}){
  const [faces,setFaces]=useState(null);
  const [failed,setFailed]=useState(false);
  const [busy,setBusy]=useState(null);
  // Held presses, by person (or "*" for everyone), until when. The server's
  // own number — a 429 can mean twelve hours, never capped at a minute.
  const [heldTill,setHeldTill]=useState({});
  const live=!solo&&!!planId&&!isTempId(planId);
  const load=async()=>{
    try{
      const r=await fetch(`/api/plans/${planId}/notify?kind=${kind}`);
      const d=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error(d.error||String(r.status));
      setFaces(facesShown(d.people));
      setFailed(false);
    }catch(e){console.error("[faces] could not read who is done",{planId,kind},e);setFailed(true);}
  };
  useEffect(()=>{
    if(!live)return;
    return pollWhileVisible(load,20000);
  },[planId,kind,rev,live]);
  if(!live)return null;
  if(!faces)return failed?<div style={{fontSize:12,color:C.t3}}>Couldn't check who's done just now.</div>:null;
  if(!faces.length)return null;
  const now=Date.now();
  const heldFor=k=>(heldTill[k]&&heldTill[k]>now)?heldTill[k]:null;
  const press=async(userId)=>{
    const k=userId||"*";
    if(busy||isTempId(planId))return;
    setBusy(k);
    try{
      const r=await fetch(`/api/plans/${planId}/notify`,{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify(userId?{kind,userId}:{kind})});
      const d=await r.json().catch(()=>({}));
      const o=nudgeOutcome(r.status,d);
      if(o.waitSeconds)setHeldTill(h=>({...h,[k]:Date.now()+o.waitSeconds*1000}));
      toast(o.text);
      if(o.ok&&onNudged)onNudged();
      load();
    }catch(e){
      console.error("[faces] nudge failed",{planId,kind},e);
      toast("Couldn't send that nudge — try again in a moment.");
    }
    setBusy(null);
  };
  const pending=othersPending(faces);
  const canTap=faces.some(f=>!f.done&&!f.isYou&&f.canNudge);
  const allHeld=heldFor("*");
  return(
    <div>
      <div style={{display:"flex",flexWrap:"wrap",gap:6}}>
        {faces.map(f=>(
          <WaitFace key={f.userId} f={heldFor(f.userId)?{...f,canNudge:false,nudgedUntil:new Date(heldFor(f.userId)).toISOString()}:f}
            u={um?.[f.userId]} busy={busy===f.userId} onTap={()=>press(f.userId)}/>
        ))}
      </div>
      {canTap&&<div style={{fontSize:11.5,color:C.t3,marginTop:6}}>Tap a grey face to nudge them.</div>}
      {organiser&&pending&&(
        <button className="bs" style={{marginTop:10,width:"100%"}} disabled={!!busy||!!allHeld} onClick={()=>press(null)}>
          {busy==="*"?"Nudging…":allHeld?`Remind everyone again in ${waitWords((allHeld-now)/1000)}`:"Remind everyone"}
        </button>
      )}
    </div>
  );
}

// ─── "How was it?" ───────────────────────────────────────────────────────
// After the trip (GET /api/plans/[id]/close says when: over by its own
// dates, something on it was actually held, and this person was there).
// One answer per person, changeable; the money still to move between
// friends, said as totals with the way to the settle-up screen; and the one
// door back in — the next plan, with the same group, or the one this group
// is already planning when there is one (one trip and one night out at a
// time). Nothing about anybody's taste is shown here, or anywhere.
function CloseCard({planId,groupId,push,toast}){
  const [c,setC]=useState(null);
  const [saving,setSaving]=useState(null);
  useEffect(()=>{
    if(!planId||isTempId(planId))return;
    let off=false;
    fetch(`/api/plans/${planId}/close`)
      .then(r=>r.ok?r.json():null)
      .then(d=>{if(!off)setC(d);})
      .catch(e=>console.error("[close] could not read the close card",{planId},e));
    return()=>{off=true;};
  },[planId]);
  if(!c?.ask)return null;
  const answer=async(score)=>{
    if(saving)return;
    setSaving(score);
    try{
      const r=await fetch(`/api/plans/${planId}/close`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({score})});
      const d=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error(d.error||"Couldn't save that — try again");
      setC(x=>({...x,answer:d.answer??score}));
    }catch(e){console.error("[close] answer not saved",{planId},e);toast(e.message);}
    setSaving(null);
  };
  const owed=closeSettleLine(c.settle);
  const settleText=owed||(c.settle?.pending?CLOSE_PENDING_LINE:null);
  const next=c.next;
  const planNext=()=>{
    if(!next)return;
    if(next.blockedBy){push("planDetail",{planId:next.blockedBy.id,groupId:next.groupId});return;}
    // The same group and the same kind of plan; `fromClose` goes to POST
    // /api/plans as from_close, which counts it once the plan exists.
    push("createPlan",{fresh:true,defaultGroupId:next.groupId,seed:{planType:next.type,fromClose:next.fromClose}});
  };
  const chosen=CLOSE_SCORES.find(s=>s.score===c.answer);
  return(
    <div style={{margin:"0 20px 16px",padding:"16px",background:C.s1,border:`1px solid ${C.border}`,borderRadius:18}}>
      <div style={{fontFamily:"var(--font-display)",fontSize:20,color:C.t1,marginBottom:10}}>How was it?</div>
      <div style={{display:"flex",gap:8}} role="group" aria-label="How was it?">
        {CLOSE_SCORES.map(s=>{
          const on=c.answer===s.score;
          return(
            <button key={s.score} type="button" aria-pressed={on} aria-label={s.label} disabled={!!saving} onClick={()=>answer(s.score)}
              style={{flex:1,padding:"10px 0",borderRadius:14,fontSize:26,cursor:saving?"progress":"pointer",
                border:`1px solid ${on?C.accentText:C.border}`,background:on?C.accentDim:"none"}}>
              {saving===s.score?"…":s.emoji}
            </button>
          );
        })}
      </div>
      {chosen&&<div style={{fontSize:12,color:C.t3,marginTop:8}}>{chosen.label} — thanks. Tap another to change it.</div>}
      {settleText&&(
        <button type="button" onClick={()=>push("settleUp",{planId,groupId})}
          style={{display:"flex",justifyContent:"space-between",alignItems:"center",width:"100%",marginTop:14,padding:"12px 14px",
            background:C.s2,border:`1px solid ${C.border}`,borderRadius:14,color:C.t1,fontSize:13.5,cursor:"pointer",textAlign:"left"}}>
          <span>{settleText}</span><span style={{color:C.accentText,fontWeight:700,flexShrink:0,marginLeft:10}}>Settle up →</span>
        </button>
      )}
      {c.settleKnown===false&&(
        <div style={{fontSize:12,color:C.t3,marginTop:12}}>Couldn't check what's owed on this trip just now.</div>
      )}
      {next&&(
        <button className="bp" style={{marginTop:14,width:"100%"}} onClick={planNext}>
          {next.blockedBy?nextBlockedWords(next.blockedBy,{solo:c.solo,type:next.type}):"Plan the next one?"}
        </button>
      )}
    </div>
  );
}

// ─── "Mute reminders for this trip" ──────────────────────────────────────
// One switch per person per plan (plan_notification_mutes, through
// /api/plans/[id]/mute). lib/notify-user.ts checks it before anything about
// this plan reaches the bell or the phone — the countdown pings, the
// settle-up reminder and a friend's nudge alike. Hidden until the table is
// there, rather than a switch that does nothing.
function MuteReminders({planId,toast,solo=false,night=false}){
  const [m,setM]=useState(null);
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    if(!planId||isTempId(planId))return;
    let off=false;
    fetch(`/api/plans/${planId}/mute`).then(r=>r.ok?r.json():null).then(d=>{if(!off)setM(d);})
      .catch(e=>console.error("[mute] could not read",{planId},e));
    return()=>{off=true;};
  },[planId]);
  if(!m?.available)return null;
  const flip=async()=>{
    if(busy)return;
    setBusy(true);
    try{
      const r=await fetch(`/api/plans/${planId}/mute`,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({muted:!m.muted})});
      const d=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error(d.error||"Couldn't save that — try again");
      setM(x=>({...x,muted:d.muted===true}));
      toast(d.muted?"Reminders for this trip are off":"Reminders for this trip are back on");
    }catch(e){console.error("[mute] not saved",{planId},e);toast(e.message);}
    setBusy(false);
  };
  return(
    <label style={{display:"flex",alignItems:"center",gap:12,marginTop:14,padding:"12px 14px",background:C.s2,
      border:`1px solid ${C.border}`,borderRadius:14,cursor:busy?"progress":"pointer"}}>
      <span style={{flex:1}}>
        <span style={{display:"block",fontSize:13.5,color:C.t1,fontWeight:600}}>{night?"Mute reminders for this night out":"Mute reminders for this trip"}</span>
        <span style={{display:"block",fontSize:12,color:C.t2,lineHeight:1.5,marginTop:2}}>
          {solo
            ?(m.muted?"Nothing about this trip reaches your bell or your phone.":"Reminders about this trip come to your bell and your phone.")
            :(m.muted?"Nothing about this trip reaches your bell or your phone — not reminders, not nudges from the group.":"Reminders and nudges about this trip come to your bell and your phone.")}
        </span>
      </span>
      <input type="checkbox" checked={!!m.muted} disabled={busy} onChange={flip} aria-label={night?"Mute reminders for this night out":"Mute reminders for this trip"}
        style={{width:20,height:20,accentColor:C.accent}}/>
    </label>
  );
}

// ─── Settle up ───────────────────────────────────────────────────────────
// GET /api/plans/[id]/ledger: this person's lines ("You owe Sam $42 · Alex
// owes you $18"), and on the lines they pay, the ways the other person chose
// to be paid. Reach never moves this money — Venmo and Cash App open the
// payer's own app already filled in, Zelle is the contact with a copy button,
// and "Mark as paid" records what the payer says happened. Opening an app
// is said as only that (lib/settle-view.ts pendingWords). Nothing reads as
// received until the person it was paid to says so: a line the payer marked
// paid on their own is "marked as paid" on the payee's screen, with "It never
// arrived" beside it, until the payee confirms or withdraws it.
const SETTLE_HANDLE_ASKED="reach_settle_handle_asked";
function newSettleKey(){
  try{ if(typeof crypto!=="undefined"&&crypto.randomUUID)return crypto.randomUUID().replace(/-/g,"").slice(0,16); }
  catch(e){console.error("[settle] no randomUUID here, minting a key without it",e);}
  return Math.random().toString(36).slice(2,10)+Date.now().toString(36);
}
function SettleUpScreen({onBack,planId,groupId,groups,um,toast,me}){
  const group=groups.find(g=>g.id===groupId);
  const plan=group?.plans?.find(p=>p.id===planId);
  const [l,setL]=useState(null);
  const [failed,setFailed]=useState(false);
  const [done,setDone]=useState([]);
  const [busy,setBusy]=useState(null);
  // "Mark as paid" and "Mark received" take the line off at once, with Undo
  // for five seconds before the one request goes (lib/undo.ts). That window
  // replaces the "are you sure?" the payer's mark used to ask: it closes the
  // line on their word alone, and a mistap is now one tap to take back.
  // Lines waiting on their Undo, by lineKeyPart.
  const [marked,setMarked]=useState(()=>new Set());
  // One key per line, minted when it is drawn and sent on every tap.
  const keys=useRef({});
  const keyFor=line=>{const k=lineKeyPart(line);if(!keys.current[k])keys.current[k]=`${k}.${newSettleKey()}`;return keys.current[k];};
  const [askDismissed,setAskDismissed]=useState(true);
  useEffect(()=>{try{setAskDismissed(!!localStorage.getItem(`${SETTLE_HANDLE_ASKED}:${me||""}`));}catch(e){setAskDismissed(false);}},[me]);
  const [handles,setHandles]=useState({venmo:"",cashtag:"",zelle:""});
  const [savingHandles,setSavingHandles]=useState(false);

  const load=async()=>{
    try{
      const [r,s]=await Promise.all([fetch(`/api/plans/${planId}/ledger`),fetch(`/api/plans/${planId}/settlements`)]);
      const d=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error(d.error||String(r.status));
      setL(d);setFailed(false);
      const sd=s.ok?await s.json().catch(()=>null):null;
      setDone((sd?.settlements||[]).filter(x=>x.status==="paid"));
    }catch(e){console.error("[settle] could not read the ledger",{planId},e);setFailed(true);}
  };
  useEffect(()=>{if(planId&&!isTempId(planId))load();},[planId]);

  const nameOf=id=>l?.people?.[id]?.name?nameFor(l.people,id):firstNameOf(um?.[id],"Someone");
  const send=async(method,body,{quiet=false,keepalive=false}={})=>{
    const r=await fetch(`/api/plans/${planId}/settlements`,{method,headers:{"Content-Type":"application/json"},body:JSON.stringify(body),keepalive});
    const d=await r.json().catch(()=>({}));
    if(!r.ok){
      const text=settleRefusal(r.status,d);
      if(!quiet)toast(text);
      console.error("[settle] not recorded",{planId,status:r.status,reason:d.reason});
      return false;
    }
    return true;
  };
  // Leaving for Venmo or Cash App: said as "on its way" (pending) as they go,
  // so the line asks them on the way back whether it went.
  // Leaving for an app is not paying: the row says only that it was opened,
  // and the pay buttons stay, for a payment that did not go through.
  const opened=(line,app)=>{
    trackEvent("settle_up_link_opened",{app,amount:line.amountCents},{planId,groupId});
    send("POST",{toUserId:line.with,amountCents:line.amountCents,method:app,status:"pending",idempotencyKey:keyFor(line)},{quiet:true,keepalive:true})
      .then(()=>load());
  };
  const act=async(id,fn)=>{if(busy)return;setBusy(id);try{await fn();}finally{setBusy(null);}await load();};
  // A mark that landed is done with its key: the same line drawn again (the
  // payee said it never arrived) is a new mark, not a replay of that one.
  // Marking a payment made elsewhere is a record, not a payment — Reach
  // moves no money here — so it can be shown at once and taken back.
  const markLater=(line,{msg,what,body})=>{
    const k=lineKeyPart(line);
    haptic();
    undoable(toast,{
      msg,what,
      apply:()=>setMarked(m=>new Set(m).add(k)),
      revert:()=>{setMarked(m=>{const n=new Set(m);n.delete(k);return n;});load();},
      commit:async()=>{
        const [method,payload]=body();
        const r=await fetch(`/api/plans/${planId}/settlements`,{method,keepalive:true,
          headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
        const d=await r.json().catch(()=>({}));
        if(!r.ok){console.error("[settle] not recorded",{planId,status:r.status,reason:d.reason});throw new Error(settleRefusal(r.status,d));}
        delete keys.current[k];
        await load();
        setMarked(m=>{const n=new Set(m);n.delete(k);return n;});
      },
    });
  };
  // A mark that landed is done with its key: the same line drawn again (the
  // payee said it never arrived) is a new mark, not a replay of that one.
  const markPaid=line=>markLater(line,{
    msg:`Marked as paid — ${nameOf(line.with)} can say if it never arrived`,
    what:`what you owe ${nameOf(line.with)}`,
    body:()=>line.pending
      ?["PATCH",{id:line.pending.id,status:"paid"}]
      :["POST",{toUserId:line.with,amountCents:line.amountCents,method:"other",status:"paid",idempotencyKey:keyFor(line)}],
  });
  const markReceived=line=>markLater(line,{
    msg:`Marked as received from ${nameOf(line.with)}`,
    what:`what ${nameOf(line.with)} owes you`,
    body:()=>line.pending
      ?["PATCH",{id:line.pending.id,status:"paid"}]
      :["POST",{fromUserId:line.with,amountCents:line.amountCents,method:"other",status:"paid",idempotencyKey:keyFor(line)}],
  });
  // The payee's answer to a line the payer closed alone: it never came. The
  // server lets only the payee withdraw a paid row; the line comes back owed.
  const neverArrived=row=>act(`never:${row.id}`,async()=>{
    if(await send("PATCH",{id:row.id,status:"cancelled"}))toast(`Back on the list — ${nameOf(row.from_user_id)} still owes you ${settleDollars(row.amount_cents)}`);
  });
  const withdraw=line=>act(`undo:${line.with}`,async()=>{
    if(!line.pending)return;
    // A claim taken back is a new start: the next tap is a new key, or it
    // would replay the cancelled one and record nothing.
    if(await send("PATCH",{id:line.pending.id,status:"cancelled"}))delete keys.current[lineKeyPart(line)];
  });
  const copy=async(value)=>{
    try{await navigator.clipboard.writeText(value);toast("Copied");}
    catch(e){toast(value);}
  };
  const dismissAsk=()=>{try{localStorage.setItem(`${SETTLE_HANDLE_ASKED}:${me||""}`,"1");}catch(e){}setAskDismissed(true);};
  // Which handle was refused and why; typing in any of them clears it.
  const [badHandles,setBadHandles]=useState({});
  useEffect(()=>{setBadHandles({});},[handles]);
  const saveHandles=async()=>{
    if(savingHandles)return;
    const body={};
    if(handles.venmo.trim())body.venmoHandle=handles.venmo.trim();
    if(handles.cashtag.trim())body.cashtag=handles.cashtag.trim();
    if(handles.zelle.trim())body.zelleContact=handles.zelle.trim();
    if(!Object.keys(body).length){toast("Add at least one, or tap Not now");return;}
    setSavingHandles(true);
    try{
      const r=await fetch("/api/profile",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      const d=await r.json().catch(()=>({}));
      if(!r.ok){setBadHandles(d.fields||{});throw new Error(d.error||"Couldn't save that — try again");}
      dismissAsk();
      toast("Saved — friends who owe you can pay you there now");
      await load();
    }catch(e){console.error("[settle] handles not saved",e);toast(e.message);}
    setSavingHandles(false);
  };

  const ua=typeof navigator!=="undefined"?navigator.userAgent:"";
  // A line waiting on its Undo is already off the screen, and out of the
  // headline with it, so the two cannot disagree.
  const shownRaw=(Array.isArray(l?.lines)?l.lines:[]).filter(x=>!marked.has(lineKeyPart(x)));
  const lines=openLines(shownRaw);
  const headline=l?settleHeadline(shownRaw,l.people):null;
  const marking=l?.settlementsAvailable!==false;
  const btn={padding:"10px 12px",borderRadius:12,fontSize:13,fontWeight:700,textDecoration:"none",textAlign:"center",cursor:"pointer"};
  const primary={...btn,background:C.accent,color:C.onAccent,border:"none"};
  const quiet={...btn,background:"none",color:C.t1,border:`1px solid ${C.border}`};

  return(
    <div>
      <ScreenHeader onBack={onBack} title="Settle up"/>
      <div style={{padding:"0 20px 30px"}}>
        <div style={{fontSize:12.5,color:C.t3,marginBottom:6}}>{plan?.title||"This trip"}{group?.name?` · ${group.name}`:""}</div>
        {!l&&!failed&&<div style={{fontSize:13,color:C.t3}}>Working out who owes whom…</div>}
        {failed&&!l&&(
          <div style={{fontSize:13,color:C.t1,lineHeight:1.5}}>
            Couldn't read what's owed just now.{" "}
            <button onClick={load} style={{background:"none",border:"none",padding:0,color:C.accentText,fontWeight:600,cursor:"pointer",fontSize:13}}>Try again</button>
          </div>
        )}
        {l?.solo&&<div style={{fontSize:14,color:C.t2,lineHeight:1.6}}>A trip for one has nobody to settle up with.</div>}
        {l&&!l.solo&&(
          <>
            <div style={{fontFamily:"var(--font-display)",fontSize:22,color:C.t1,lineHeight:1.3,marginBottom:14}}>
              {headline||"You're all square"}
            </div>
            {!marking&&(
              <div style={{fontSize:12.5,color:C.t2,lineHeight:1.5,marginBottom:12}}>
                Marking a payment isn't switched on yet, so lines here don't move when someone pays.
              </div>
            )}
            {l.you?.askForHandle&&!askDismissed&&(
              <div style={{padding:14,background:C.accentDim,border:`1px solid ${C.accentText}`,borderRadius:14,marginBottom:14}}>
                <div style={{fontSize:13.5,color:C.t1,fontWeight:600,marginBottom:4}}>Add your Venmo so friends can pay you back</div>
                <div style={{fontSize:12,color:C.t2,lineHeight:1.5,marginBottom:10}}>Only people who owe you see it. Any one is enough.</div>
                <input className="inp" placeholder="Venmo username" aria-label="Venmo username" {...fieldProps("bad-venmo",badHandles.venmoHandle)} value={handles.venmo}
                  onChange={e=>setHandles(h=>({...h,venmo:e.target.value}))} style={{width:"100%",marginBottom:8,color:C.t1}}/>
                <FieldNote id="bad-venmo" text={badHandles.venmoHandle}/>
                <input className="inp" placeholder="$Cashtag" aria-label="Cash App $Cashtag" {...fieldProps("bad-cashtag",badHandles.cashtag)} value={handles.cashtag}
                  onChange={e=>setHandles(h=>({...h,cashtag:e.target.value}))} style={{width:"100%",marginBottom:8,color:C.t1}}/>
                <FieldNote id="bad-cashtag" text={badHandles.cashtag}/>
                <input className="inp" placeholder="Zelle email or phone" aria-label="Zelle email or phone" {...fieldProps("bad-zelle",badHandles.zelleContact)} value={handles.zelle}
                  onChange={e=>setHandles(h=>({...h,zelle:e.target.value}))} style={{width:"100%",marginBottom:10,color:C.t1}}/>
                <FieldNote id="bad-zelle" text={badHandles.zelleContact}/>
                <div style={{display:"flex",gap:8}}>
                  <button className="bp" style={{flex:1}} disabled={savingHandles} onClick={saveHandles}>{savingHandles?"Saving…":"Save"}</button>
                  <button className="bs" style={{flex:1}} onClick={dismissAsk}>Not now</button>
                </div>
              </div>
            )}
            {lines.map(line=>{
              const name=nameOf(line.with);
              const pend=pendingWords(line,name);
              const venmo=venmoHref(line.pay?.venmo,ua);
              const k=line.with;
              return(
                <div key={`${line.direction}:${line.with}`} style={{padding:14,background:C.s1,border:`1px solid ${C.border}`,borderRadius:14,marginBottom:10}}>
                  <div style={{fontSize:15,color:C.t1,fontWeight:600}}>{line.amountCents>0?lineWords(line,name):line.direction==="you_owe"?`To ${name}`:`From ${name}`}</div>
                  {pend&&<div style={{fontSize:12.5,color:C.t2,lineHeight:1.5,marginTop:6}}>⏳ {pend}</div>}
                  {line.direction==="you_owe"&&line.amountCents>0&&(
                    <div style={{display:"flex",flexDirection:"column",gap:8,marginTop:12}}>
                      {venmo&&<a href={venmo} {...(/^https?:/.test(venmo)?{target:"_blank",rel:"noopener noreferrer"}:{})} style={primary} onClick={()=>opened(line,"venmo")}>Pay on Venmo</a>}
                      {line.pay?.cashApp&&<a href={line.pay.cashApp} target="_blank" rel="noopener noreferrer" style={venmo?quiet:primary} onClick={()=>opened(line,"cashapp")}>Pay on Cash App</a>}
                      {line.pay?.zelle&&(
                        <div style={{display:"flex",alignItems:"center",gap:8,fontSize:12.5,color:C.t2}}>
                          <span style={{flex:1,minWidth:0,overflow:"hidden",textOverflow:"ellipsis"}}>Zelle: <strong style={{color:C.t1}}>{line.pay.zelle.value}</strong></span>
                          <button className="bsm" onClick={()=>copy(line.pay.zelle.value)}>Copy</button>
                        </div>
                      )}
                      {!hasWayToPay(line)&&(
                        <div style={{fontSize:12.5,color:C.t2,lineHeight:1.5}}>{name} hasn't added a way to be paid yet — pay them however you usually do.</div>
                      )}
                    </div>
                  )}
                  {marking&&(
                    <div style={{display:"flex",gap:8,marginTop:10}}>
                      {line.direction==="you_owe"?(
                        <>
                          <button style={{...quiet,flex:1}} disabled={!!busy} onClick={()=>markPaid(line)}>Mark as paid</button>
                          {line.pending&&<button style={{...quiet,flex:1}} disabled={!!busy} onClick={()=>withdraw(line)}>{busy===`undo:${k}`?"…":"It didn't go through"}</button>}
                        </>
                      ):(
                        <button style={{...quiet,flex:1}} disabled={!!busy} onClick={()=>markReceived(line)}>Mark received</button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            {done.length>0&&(
              <div style={{marginTop:16}}>
                <div className="sl" style={{marginBottom:8}}>Settled</div>
                {done.map(s=>{
                  const w=settledWords(s,me,nameOf);
                  return(
                    <div key={s.id} style={{display:"flex",alignItems:"center",gap:8,fontSize:13,color:C.t2,padding:"6px 0",borderBottom:`1px solid ${C.border}`}}>
                      <span style={{flex:1,minWidth:0}}>
                        {w.confirmed?<span style={{color:C.green,fontWeight:700}}>✓ </span>:null}{w.text}
                      </span>
                      {w.canDispute&&marking&&(
                        <button className="bsm" disabled={!!busy} onClick={()=>neverArrived(s)}>{busy===`never:${s.id}`?"…":"It never arrived"}</button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
        <div style={{fontSize:12,color:C.t3,marginTop:22,textAlign:"center"}}>{SETTLE_FOOTER}</div>
      </div>
    </div>
  );
}

// ─── "Where is this?" for a plan that never said ──────────────────────────
// Plans made before the create flow asked where have no place, and their
// days were being written for the title — "Test", "Weekend Away". This asks
// once, saves the place on the plan, and lets the build carry on.
function PlacePrompt({onPick,onCancel,toast}){
  const [q,setQ]=useState("");
  const [hits,setHits]=useState([]);
  const [looking,setLooking]=useState(false);
  const find=async(term)=>{
    if((term||"").trim().length<3){setHits([]);return;}
    setLooking(true);
    try{
      const r=await fetch("/api/geo?limit=6&q="+encodeURIComponent(term.trim()));
      if(!r.ok)throw new Error(String(r.status));
      const d=await r.json();
      setHits(d.hits||[]);
    }catch(e){console.error("[place prompt] search failed",e);toast("Couldn't search for that just now — try again in a moment");}
    setLooking(false);
  };
  return(
    <div style={{margin:"0 20px 14px",padding:"12px 14px",background:C.s2,border:`1px solid ${C.accentBorder}`,borderRadius:14}}>
      <div style={{fontSize:13.5,fontWeight:600,color:C.t1,marginBottom:4}}>Where is this?</div>
      <div style={{fontSize:12,color:C.t2,marginBottom:8,lineHeight:1.5}}>This plan doesn't say where it happens yet, so there is nowhere to plan the days around.</div>
      <input className="inp" autoFocus value={q} placeholder="Charlotte, NC" onChange={e=>{setQ(e.target.value);find(e.target.value);}}/>
      {looking&&<div style={{fontSize:12,color:C.t3,marginTop:8}}>Looking…</div>}
      {hits.map((h,i)=>(
        <div key={i} {...pressable} onClick={()=>onPick({city:h.city||h.label.split(",")[0].trim(),country:h.country||null})}
          style={{padding:"9px 2px",borderTop:`1px solid ${C.border}`,fontSize:13,color:C.t1,cursor:"pointer"}}>{h.label}</div>
      ))}
      <button className="bs" style={{marginTop:10}} onClick={onCancel}>Not now</button>
    </div>
  );
}

// "hotel already booked", "flight on hold": one thing somebody who joined
// later is not on (lib/joining.ts). Booked, held and paid-towards said apart.
const notOnWords=({vertical:kind,booked,held})=>kind+" "+(booked?"already booked":held?"on hold":"already paid towards");
function PlanDetailScreen({onBack,planId,groupId,groups,um,updateGroup,push,toast,updatePlanOnServer,castVoteOnServer,refreshGroup,saveItineraryToServer,me,initialTab,departure,goToProfileSection,tableId=null,tablePath=null,tableTime=null,changeLineId=null}){
  const group=groups.find(g=>g.id===groupId);
  const plan=group?.plans.find(p=>p.id===planId);
  // Opens where the caller asked. "See my itinerary" after a payment means
  // the itinerary, not the overview.
  // "itinerary" was a tab; the days now live on the Book step.
  // A group trip whose ideas are out for a vote opens on the vote: it is the
  // one thing that trip is waiting on.
  const [atab,setAtab]=useState(initialTab==="itinerary"?"bookings"
    :(initialTab||(plan?.hasIdeas&&plan?.status==="voting"&&plan?.destStyle==="undecided"?"vote":"overview")));
  // The Vote tab goes once the pick is made — somebody arriving from
  // "<place> it is", or watching when the vote closes, lands on the
  // overview rather than on a tab that is not there. Above the guard below,
  // because it is a hook.
  const ideasDecided=!!plan?.hasIdeas&&plan?.destStyle!=="undecided";
  useEffect(()=>{
    // Not before the plan has loaded: a notification opens this screen
    // before the groups arrive, and it asked for the vote.
    if(!plan)return;
    if(atab==="vote"&&(ideasDecided||(plan.options||[]).length===0))setAtab("overview");
  },[atab,ideasDecided,!!plan,plan?.options?.length]);
  const [myVote,setMyVote]=useState(null);
  // Which option a vote, veto or tie-break press is working on.
  const [voteBusy,setVoteBusy]=useState(null);
  const [loading,setLoading]=useState(false);

  const [loadFailed,setLoadFailed]=useState(false);
  const [building,setBuilding]=useState(false);
  // Plan the morning they leave too (lib/leave-day.ts), fitted to the flight
  // home. On unless they switch it off.
  const [homeDay,setHomeDay]=useState(true);
  // The vote closed on the server, so nobody pressed anything and the trip
  // has a place but no days. The first phone to open it writes them; the
  // server says which that is, and says no to a trip no vote decided.
  const daysAsked=useRef(false);
  const noDaysYet=ideasDecided&&plan?.status==="planning"&&(plan?.itinerary||[]).length===0;
  useEffect(()=>{
    if(!noDaysYet||daysAsked.current||isTempId(planId))return;
    daysAsked.current=true;
    (async()=>{
      try{
        const r=await fetch(`/api/plans/${planId}/vote`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({writeDays:true})});
        const d=r.ok?await r.json().catch(()=>null):null;
        if(!d?.yours||!d.idea)return;
        setBuilding(true);
        await writePickedDays(d.idea,{planId,groupId,plan,departure,updateGroup,saveItineraryToServer,toast});
        forgetNext(planId);
      }catch(e){console.error("[planDetail] could not write the days of the winning idea",e);}
      finally{setBuilding(false);}
    })();
  },[noDaysYet,planId]);
  const [emailing,setEmailing]=useState(false);
  // The line whose Change sheet is open, and every open suggestion on the
  // plan ("Sam suggests … · 👍 2"), each under the line it is about.
  const [changing,setChanging]=useState(null);
  const [suggestions,setSuggestions]=useState({list:[],canApply:false});

  // What this person is in for, and when the group can go. Both come from the
  // server, so the figure here is the figure checkout charges, and both stay
  // hidden until the database has somewhere to keep the answers.
  const [share,setShare]=useState(null);
  const [dates,setDates]=useState(null);
  const [myFrom,setMyFrom]=useState("");
  const [myTo,setMyTo]=useState("");
  const [savingDates,setSavingDates]=useState(false);
  const [skipping,setSkipping]=useState(null);

  const loadShare=async()=>{
    if(!planId||isTempId(planId))return;
    try{
      const r=await fetch(`/api/plans/${planId}/participation`);
      if(r.ok)setShare(await r.json());
      else console.error("[planDetail] participation returned",r.status);
    }catch(e){console.error("[planDetail] could not load who's in for what",e);}
  };
  const loadDates=async()=>{
    if(!planId||isTempId(planId))return;
    try{
      const r=await fetch(`/api/plans/${planId}/availability`);
      if(r.ok)setDates(await r.json());
      else console.error("[planDetail] availability returned",r.status);
    }catch(e){console.error("[planDetail] could not load dates",e);}
  };

  // The last one off a flight takes it off for everybody: the server says so
  // first (needsConfirm), and this holds the question until they answer.
  const [dropAsk,setDropAsk]=useState(null);
  const setSkip=async(item,optOut,{confirm=false}={})=>{
    if(skipping)return;
    if(isTempId(planId)){toast("This trip is still saving — try again in a moment");return;}
    // Sitting out a dinner or an activity: shown at once, Undo for five
    // seconds, then the one request (lib/undo.ts). Not a flight — coming off
    // one reprices the seats for everybody on it and can take it off the
    // plan, so that one waits for the server.
    if(item.vertical!=="flight"){
      const was=share;
      undoable(toast,{
        msg:optOut?`You're sitting out ${item.title}`:`You're in for ${item.title}`,
        what:item.title,
        apply:()=>setShare(s=>s&&{...s,items:(s.items||[]).map(i=>i.ref!==item.ref?i:{...i,imIn:!optOut,
          inCount:Math.max(0,(i.inCount||0)+(optOut?-1:1)),myCents:optOut?0:i.myCents})}),
        revert:()=>{setShare(was);loadShare();},
        commit:async key=>{
          await sendOnce(`/api/plans/${planId}/participation`,{body:{itemRef:item.ref,optOut},key});
          await loadShare();
        },
      });
      return;
    }
    if(isTempId(planId))return;
    setSkipping(item.ref);
    try{
      const r=await fetch(`/api/plans/${planId}/participation`,{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({itemRef:item.ref,optOut,...(confirm?{confirm:true}:{})}),
      });
      const d=await r.json().catch(()=>({}));
      if(r.status===409&&d.needsConfirm){setDropAsk({ref:item.ref,item,warning:d.warning||d.error});setSkipping(null);return;}
      if(!r.ok)throw new Error(d.error||"That didn't save — try again");
      setDropAsk(null);
      await loadShare();
      if(item.vertical==="flight"){
        // The flight's seats moved, so its row and the totals did too.
        await refreshBookings();
        // The last one off took the flight off the plan — its line now says
        // nobody is flying, and the car from the airport went with it — or
        // "I'm flying" put it back, with them.
        flightLinesMoved(d);
        toast(d.notice||(optOut?"You're off the flight":"You're back on the flight"));
      }else{
        toast(optOut?`You're sitting out ${item.title}`:`You're in for ${item.title}`);
      }
    }catch(e){
      console.error("[planDetail] could not change who's in",e);
      toast(e.message);
    }
    setSkipping(null);
  };

  // Submitting a set of ranges, whatever produced them. The append behaviour
  // lives in saveMyDates; this is the plumbing both it and the flexible
  // button share.
  const submitRanges=async(ranges,note)=>{
    if(savingDates)return;
    if(isTempId(planId)){toast("This trip is still saving — try again in a moment");return;}
    setSavingDates(true);
    try{
      const r=await fetch(`/api/plans/${planId}/availability`,{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({ranges}),
      });
      const d=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error(d.error||"Those dates didn't save — try again");
      await loadDates();
      if(note)toast(note);
    }catch(e){
      console.error("[planDetail] saving dates failed",e);
      toast(e.message);
    }
    setSavingDates(false);
  };

  // Somebody with no constraints should not have to invent a range to say so.
  // Four months is wide enough to overlap anybody and short enough that the
  // overlap maths stays about this trip.
  const sayImFlexible=async()=>{
    const from=new Date();
    const to=new Date(from.getFullYear(),from.getMonth(),from.getDate()+120);
    await submitRanges([{start:today(from),end:today(to)}],
      "Noted — you're easy either way");
  };

  // Append-only was wrong the moment somebody typed a date wrong: there was
  // no way to take it back, and the overlap kept using it for ever.
  const clearMyDates=async()=>{
    if(!dates?.mine?.length||savingDates)return;
    if(isTempId(planId))return;
    setSavingDates(true);
    try{
      // Its own verb: POST refuses an empty list on purpose, so that an
      // accidental empty submission cannot wipe what somebody entered.
      const r=await fetch(`/api/plans/${planId}/availability`,{method:"DELETE"});
      if(!r.ok){
        const d=await r.json().catch(()=>({}));
        throw new Error(d.error||"Couldn't clear those — try again");
      }
      await loadDates();
      toast("Cleared — tell us again when you know");
    }catch(e){
      console.error("[planDetail] clearing dates failed",e);
      toast(e.message);
    }
    setSavingDates(false);
  };

  const [otherDates,setOtherDates]=useState(false);
  const saidPlanDates=!!plan?.startDate&&(dates?.mine||[]).some(x=>x.start<=plan.startDate&&x.end>=(plan.endDate||plan.startDate));
  // Added to whatever they said before, like any other dates they give.
  const planDatesWork=()=>submitRanges([...(dates?.mine||[]),{start:plan.startDate,end:plan.endDate||plan.startDate}].slice(-20),"Got it — those dates work for you");
  const myDatesWrong=dateRangeProblem(myFrom,myTo,{today:today(),overnight:false});
  const saveMyDates=async()=>{
    if(savingDates||!myFrom||!myTo||myDatesWrong)return;
    if(isTempId(planId)){toast("This trip is still saving — try again in a moment");return;}
    setSavingDates(true);
    try{
      // Adding to what you said before, not replacing it: most people have
      // more than one weekend that works.
      const seen=new Set();
      const ranges=[...(dates?.mine||[]),{start:myFrom,end:myTo}]
        .filter(x=>{const k=x.start+"|"+x.end;if(seen.has(k))return false;seen.add(k);return true;})
        .slice(-20);
      const r=await fetch(`/api/plans/${planId}/availability`,{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({ranges}),
      });
      const d=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error(d.error||"Those dates didn't save — try again");
      setMyFrom("");setMyTo("");setOtherDates(false);
      await loadDates();
      toast("Got it — we'll find the dates that suit most of you");
    }catch(e){
      console.error("[planDetail] could not save dates",e);
      toast(e.message);
    }
    setSavingDates(false);
  };

  // Moving the dates of a trip with bookings on it is not a field edit: a
  // hotel is held for particular nights and a table exists at a particular
  // hour. The server says what would be disturbed and waits; this is where
  // the person reads that and decides.
  const [dateChange,setDateChange]=useState(null);

  const moveDates=async(start,end,{confirmed=false}={})=>{
    if(savingDates)return;
    setSavingDates(true);
    const result=await updatePlanOnServer(planId,{
      start_date:start,end_date:end,
      ...(confirmed?{confirmDateChange:true}:{}),
    });
    setSavingDates(false);
    if(result&&result.needsConfirmation){
      setDateChange({...result,start,end});
      return;
    }
    if(result!==false){
      setDateChange(null);
      if(refreshGroup)await refreshGroup(groupId);
      toast(`Dates set: ${formatDates(start,end)}`);
    }
  };

  const applyBestDates=async()=>{
    const best=dates?.bestWindows?.[0];
    if(!best)return;
    await moveDates(best.start,best.end);
  };

  // Every plan made before the itinerary was persisted has no days, and there
  // was no way to get them: the empty state offered only a manual builder. A
  // trip the model already chose can have its day-by-day plan generated on
  // demand, which is also the repair path for those older plans.
  const [needsPlace,setNeedsPlace]=useState(false);
  // Why the last "Plan my days for me" did not write the days, while it is
  // still true: {msg, retry, answer}. Cleared when it is pressed again.
  const [buildError,setBuildError]=useState(null);
  // Build once the place has landed on the plan — the build reads the plan,
  // and calling it in the same tick would still see no place.
  const [buildWhenPlaced,setBuildWhenPlaced]=useState(false);
  useEffect(()=>{
    if(buildWhenPlaced&&plan?.destinationCity){setBuildWhenPlaced(false);buildItinerary();}
  },[buildWhenPlaced,plan?.destinationCity]);
  // Whether these days were built before we knew the town. Asked once per
  // plan and again after a rebuild; a failed check just shows nothing.
  const [fresh,setFresh]=useState(null);
  useEffect(()=>{
    if(!planId||isTempId(planId)||building)return;
    let gone=false;
    fetch(`/api/plans/${planId}/freshness`).then(r=>r.ok?r.json():null)
      .then(d=>{if(!gone)setFresh(d);}).catch(()=>{});
    return()=>{gone=true;};
  },[planId,building]);
  const buildItinerary=async()=>{
    if(building)return;
    if(isTempId(planId)){toast("This trip is still saving — try again in a moment");return;}
    setBuilding(true);setBuildError(null);
    try{
      // The group's dates beat the plan's once people have said which work:
      // build the days for the stretch most of them can make, and put those
      // dates on the plan so the days and the plan agree.
      let startDate=plan.startDate||null,endDate=plan.endDate||null;
      const best=dates?.ready?dates.bestWindows?.[0]:null;
      if(best&&(best.start!==startDate||best.end!==endDate)){
        const saved=await updatePlanOnServer(planId,{start_date:best.start,end_date:best.end});
        // The server can answer "these dates would disturb things" instead of
        // saving. That object is truthy, so treating it as success would have
        // built the days for dates the plan does not have — the itinerary and
        // the trip disagreeing from the moment it was written.
        if(saved&&saved.needsConfirmation){
          setDateChange({...saved,start:best.start,end:best.end});
          setBuilding(false);
          return;
        }
        if(saved===false){setBuilding(false);return;}
        startDate=best.start;endDate=best.end;
        if(refreshGroup)refreshGroup(groupId);
      }
      // An evening, or a trip.
      //
      // A plan's type is trip, restaurant, concert or weekend, and only
      // restaurant was checked — so a concert fell through to "trip", ran
      // the full-day prompt, and answered one gig with four days of
      // mornings and afternoons.
      const oneEvening=plan?.type==="restaurant"||plan?.type==="concert";
      // Where it is, separately from what it is called. A concert's title is
      // the act's name, so sending that as the destination asked for a trip
      // to "The Milk Carton Kids" — which is how a Washington gig came back
      // full of Los Angeles.
      const where=plan.destinationCity||null;
      // No place, no plan: ask, rather than write days for the title.
      if(!where){setNeedsPlace(true);setBuilding(false);return;}
      // What this plan is about, in the words somebody used.
      //
      // Nothing was sent, so the server had no act to look up and no reason
      // to think there was one: rebuilding a concert produced a perfectly
      // good evening in the right city with no concert in it. The title is
      // the best thing we hold — for a gig it IS the act's name, which is
      // exactly what the listing search needs.
      // Never a title the model wrote: "Greek Dinner & Jazz at The Pit" was
      // being sent as what the person said, and looked up as a show. A
      // concert's title is the act, which is the one case it is theirs.
      const about=plan.goalBlurb||(plan.type==="concert"?plan.title:null)||null;
      const res=await fetch("/api/trips/generate",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({
          groupId, startDate, endDate, detailTripId:planId,
          mode:oneEvening?"night":"trip",
          homeDay:!oneEvening&&homeDay,
          location:where, goalBlurb:about,
          tripData:{
            destination:where, city:where,
            country_code:plan.destinationCountry||null,
            vibe:plan.vibe||null, costs:null,
          },
        }),
      });
      const d=await res.json().catch(()=>({}));
      // 409 is not a failure. It is the trip waiting for somebody, and the
      // server says who — "Marco hasn't said what they want from this trip
      // yet". Treating it as an error would put "couldn't build the plan" on
      // screen when nothing is broken and there is something to do about it.
      // Said in the second person when the reader is who it waits on: the
      // server names everybody, the reader included.
      // Only a 409 that names who it waits on is re-said: the same route
      // answers 409 for a trip called off or one with no destination, and a
      // stale read of who has answered must not paper over those.
      if(res.status===409){
        const w=waitRefusal(res.status,d)?waitingFor(readiness?.preferences,me,{night:oneEvening}):{mine:false,sentence:null};
        setBuildError({msg:(w.mine&&w.sentence)||d.error||((group?.memberIds||[]).length>1?"Waiting on the rest of the group":"Not ready to plan the days yet"),retry:false,answer:w.mine});
        setBuilding(false);return;
      }
      // The server's own words, as they are: it says when the problem is on
      // our side, and "try again" is the button under it, not more words.
      if(!res.ok)throw new Error(d.error||"Couldn't build the day-by-day plan.");
      // A restaurant-type plan is the night out. Labelled as an evening
      // rather than a day, same as the generate path.
      // The flights, the stay and the transfers survive a rebuild.
      //
      // This was `itineraryRows(...)` alone, and saving an itinerary replaces
      // it wholesale — so pressing "Plan my days for me" on an existing trip
      // deleted the three lines Reach can actually book and left only the
      // restaurants and walks, which it cannot. The generate path builds
      // `[...awayRows(trip), ...itineraryRows(...)]`; this path had the
      // second half and not the first, and the two quietly disagreed.
      //
      // A real plan in the table shows the damage: Moab, thirteen nights,
      // $1,474 a head, thirty-nine lines and not one of them bookable, with
      // $893 of flights and accommodation missing from its own budget.
      //
      // Rebuilding the days is not a reason to unbook the trip. These belong
      // to the trip, not to the day-by-day plan, so they are carried over
      // exactly as they were.
      //
      // An away plan is told which of getting there and its bed it has lost
      // (`restore`, Task 6a), and only those go back — never a second flight.
      const fresh=itineraryRows(d.itinerary,oneEvening,{startDate:plan.startDate,endDate:plan.endDate});
      const rows=d.away&&!oneEvening
        ?afterAwayRebuild(plan.itinerary,fresh,d.restore||null,{
          nights:d.away.nights||0,
          byRoad:!(Array.isArray(d.fixed)?d.fixed:[]).some(l=>l?.type==="flight"),
        })
        :afterRebuild(plan.itinerary,fresh);
      // The day around the evening, offered rather than assumed.
      //
      // The generate path keeps these as `dayOffer` and shows "let's make a
      // day of it"; this path dropped them on the floor, so rebuilding a
      // night out quietly removed the offer. A night out answered with a
      // whole day is the app deciding how long somebody's evening is, and
      // losing the choice is the same decision made the other way.
      const offered=oneEvening?daytimeRows(d.itinerary,{startDate:plan.startDate,endDate:plan.endDate}):[];
      if(!rows.length)throw new Error("Nothing came back for these days.");
      updateGroup(groupId,g=>({...g,plans:g.plans.map(x=>x.id===planId?{...x,itinerary:rows,dayOffer:offered}:x)}));
      const saved=await saveItineraryToServer(planId,rows);
      toast(saved===false?"Built, but couldn't save — try again":`${plural(d.itinerary.length,"day","days")} planned 🗺️`);
    }catch(e){
      console.error("[planDetail] build itinerary failed",e);
      // Kept on screen under the button, with the way to try again — a toast
      // went in four seconds and left a button that looked as if nothing
      // had happened.
      setBuildError({msg:e?.message||"Couldn't build the day-by-day plan.",retry:true});
    }
    setBuilding(false);
  };

  // Who on this trip could be put on a flight today. Status only — the API
  // returns names and which fields are outstanding, never anybody's answers.
  // Asked for once with the plan, because a flight line that cannot be booked
  // should say who to go and ask before anyone pays for the rest of the trip.
  const [readiness,setReadiness]=useState(null);
  // What the server would actually charge. The overview used to price the
  // booking button off the itinerary's own estimates while checkout priced it
  // off the booking rows, so the same trip read $1,474 on one screen and $404
  // on the next. There is one answer to "how much", and the server owns it.
  const [funding,setFunding]=useState(null);
  // Whether the money read has actually failed, as against not being back
  // yet. "Couldn't check where this plan stands" was shown the moment the
  // bookings arrived ahead of the money — on a read still on its way.
  const [fundingFailed,setFundingFailed]=useState(false);
  useEffect(()=>{
    if(!planId||isTempId(planId))return;
    let live=true;
    fetch(`/api/plans/${planId}/readiness`)
      .then(r=>r.ok?r.json():null)
      .then(d=>{if(live&&d)setReadiness(d);})
      // A readiness check that fails shows no chips rather than a wrong "Ready".
      .catch(()=>{});
    setFundingFailed(false);
    fetch(`/api/plans/${planId}/funding`)
      .then(r=>r.ok?r.json():null)
      .then(d=>{if(!live)return;if(d)setFunding(d);else setFundingFailed(true);})
      // No answer means the button falls back to the itinerary estimate and
      // says "estimated", rather than showing a confident wrong number.
      .catch(()=>{if(live)setFundingFailed(true);});
    return()=>{live=false;};
  },[planId]);

  // The booking rows that say whether Reach's own lines are actually booked
  // — the itinerary line is never written back, so without these a confirmed
  // hotel would read "to book" for ever. They and the money are what the
  // next action is worked out from.
  const [planBookings,setPlanBookings]=useState([]);
  // Whether planBookings is an answer or only the empty list it starts as.
  const [bookingsLoaded,setBookingsLoaded]=useState(false);
  // Where the vote stands for me, while there is one. The next action reads
  // it to know whether I have voted and whether the pick is mine.
  const [voteView,setVoteView]=useState(null);
  const loadVote=async()=>{
    if(!planId||isTempId(planId)||plan?.status!=="voting")return;
    // Home's read of this same vote, where it holds one, while ours is on
    // its way: the vote read is slow (each idea's weather), and until it
    // came back the card said "… is being voted on" where Home, on the
    // same vote, said "It's a tie · Settle it →". Same read, same answer
    // (tied, myVote and the rest), so the two screens cannot disagree.
    // Only a read as fresh as readNextInputs would reuse (30 s): Home's can
    // be minutes old, and an old myVote or tie is a false statement about
    // the vote. And only until ours answers: if ours fails, Home's is
    // dropped rather than left standing with nothing to correct it.
    const held=NEXT_READS.get(planId);
    let heldVote=null,settled=false;
    if(held&&Date.now()-held.at<30000)held.p.then(d=>{if(!settled&&d?.vote){heldVote=d.vote;setVoteView(v=>v||d.vote);}}).catch(()=>{});
    let fresh=null;
    try{const r=await fetch(`/api/plans/${planId}/vote`);if(r.ok)fresh=await r.json();}
    catch(e){console.error("[planDetail] could not read the vote",e);}
    settled=true;
    if(fresh)setVoteView(fresh);
    else setVoteView(v=>heldVote&&v===heldVote?null:v);
  };
  const votesCast=Object.values(plan?.votes||{}).reduce((a,b)=>a+b,0);
  useEffect(()=>{loadVote();},[planId,plan?.status,votesCast]);
  // After a hotel or flight is swapped, or anything else changes what is
  // next: the rows and the total both moved, and so did the answer.
  const refreshBookings=async()=>{
    forgetNext(planId);
    try{
      const [b,f]=await Promise.all([fetch(`/api/bookings?planId=${planId}`),fetch(`/api/plans/${planId}/funding`)]);
      if(b.ok){const d=await b.json();setPlanBookings(Array.isArray(d)?d:(d.bookings||[]));setBookingsLoaded(true);}
      if(f.ok){setFunding(await f.json());setFundingFailed(false);}
      else setFundingFailed(true);
    }catch(e){console.error("[planDetail] could not refresh bookings",e);setFundingFailed(true);}
    await loadVote();
  };
  useEffect(()=>{
    if(!planId||isTempId(planId))return;
    let live=true;
    fetch(`/api/bookings?planId=${planId}`)
      .then(r=>r.ok?r.json():null)
      .then(d=>{if(!live)return;if(d){setPlanBookings(Array.isArray(d)?d:(d.bookings||[]));setBookingsLoaded(true);}else setBookingsFailed(true);})
      .catch(()=>{if(live)setBookingsFailed(true);});
    return()=>{live=false;};
  },[planId]);
  // The same for the bookings: without it a failed read said "Checking…" for ever.
  const [bookingsFailed,setBookingsFailed]=useState(false);
  // Opened from the weather ping's link (`&change=<line>`): the Change sheet
  // on that line, once — the ping says "this line has weather against it",
  // and the sheet is where something can be done about it. The ping goes to
  // every member, so the link opens the sheet only where the screen's own
  // Change button would be there (`mayChange`, which reads the bookings and
  // the funding — so it waits for both). Anything else says why, in words
  // true of this line, and leaves the plan open; a failed read says so too,
  // rather than opening nothing and saying nothing.
  const changeOpened=useRef(false);
  const mayChangeRef=useRef(null);
  useEffect(()=>{
    if(!changeLineId||changeOpened.current||!plan)return;
    if(bookingsFailed&&!bookingsLoaded){
      changeOpened.current=true;
      toast("Couldn't load this plan's bookings, so Change can't open yet — try the link again in a moment.");
      return;
    }
    if(!bookingsLoaded||(!funding&&!fundingFailed)||!mayChangeRef.current)return;
    changeOpened.current=true;
    const line=(plan.itinerary||[]).find(i=>i?.id!=null&&String(i.id)===String(changeLineId));
    const said=changeRefusal(line,mayChangeRef.current);
    if(said)toast(said);else setChanging(line);
  },[changeLineId,!!plan,bookingsLoaded,bookingsFailed,!!funding,fundingFailed]);

  // Suggestions are a group's, before Lock it in; the server answers empty
  // on a trip for one and once it is locked, and before its SQL is run.
  const loadSuggestions=async()=>{
    if(!planId||isTempId(planId)||(group?.memberIds||[]).length<=1)return;
    try{
      const r=await fetch(`/api/plans/${planId}/itinerary/suggestions`);
      if(!r.ok)return;
      const d=await r.json();
      setSuggestions({list:Array.isArray(d.suggestions)?d.suggestions:[],canApply:!!d.canApply});
    }catch(e){console.error("[planDetail] could not read the suggestions",e);}
  };
  useEffect(()=>{loadSuggestions();},[planId,(group?.memberIds||[]).length]);
  const suggestionsFor=item=>suggestions.list.filter(x=>item?.id&&x.itemId===item.id);
  const setLineSuggestions=(itemId,list)=>setSuggestions(prev=>({...prev,
    list:[...prev.list.filter(x=>x.itemId!==itemId),...list.map(x=>({...x,itemId}))]}));
  // A line changed on the server keeps its id: only that line is replaced.
  const lineSwapped=(row)=>{
    if(!row?.id)return;
    updateGroup(groupId,g=>({...g,plans:g.plans.map(p=>p.id!==planId?p:{...p,
      itinerary:(p.itinerary||[]).map(i=>i.id===row.id?{...i,...row}:i)})}));
    loadSuggestions();
  };
  // A flight taken off or put back (participation POST): its line, the car
  // and transfers from the airport that went with it, and those coming back.
  const flightLinesMoved=({item,items,removed}={})=>{
    const rows=[...(item?[item]:[]),...(Array.isArray(items)?items:[])].filter(r=>r?.id);
    const gone=new Set(Array.isArray(removed)?removed.map(String):[]);
    if(!rows.length&&!gone.size)return;
    updateGroup(groupId,g=>({...g,plans:g.plans.map(p=>{
      if(p.id!==planId)return p;
      const kept=(p.itinerary||[]).filter(i=>!gone.has(String(i.id)));
      const known=new Set(kept.map(i=>i.id));
      return {...p,itinerary:[
        ...kept.map(i=>{const r=rows.find(x=>x.id===i.id);return r?{...i,...r}:i;}),
        ...rows.filter(r=>!known.has(r.id)),
      ]};
    })}));
    loadSuggestions();
  };

  // Fetch latest plan data on mount
  useEffect(()=>{
    // A temp id means the plan has not reached the server yet; asking for it
    // is a guaranteed 404 that silently does nothing.
    if(!planId||!groupId||isTempId(planId))return;
    const fetchPlan=async()=>{
      try{
        const r=await fetch(`/api/plans/${planId}`);
        if(!r.ok){
          console.error("[planDetail] plan fetch returned",r.status);
          setLoadFailed(true);
          return;
        }
        const data=await r.json();
        if(data.participants?.length)updateGroup(groupId,g=>({...g,plans:g.plans.map(p=>p.id===planId?{...p,participants:data.participants}:p)}));
        // Update vote tally from server
        if(data.votes)updateGroup(groupId,g=>({...g,plans:g.plans.map(p=>p.id===planId?{...p,votes:data.votes,myVote:data.myVote}:p)}));
        if(data.myVote)setMyVote(data.myVote);
        // Update itinerary
        if(data.itinerary)updateGroup(groupId,g=>({...g,plans:g.plans.map(p=>p.id===planId?{...p,itinerary:itemsFromRows(data.itinerary,data.plan?{startDate:data.plan.start_date,endDate:data.plan.end_date}:{startDate:p.startDate,endDate:p.endDate})}:p)}));
        setLoadFailed(false);
      }catch(e){
        // Swallowing this made the itinerary tab say "No itinerary yet" when
        // the truth was "we could not ask" — the same screen for a plan with
        // no days and a plan whose days failed to load.
        console.error("[planDetail] could not load plan",e);
        setLoadFailed(true);
      }
    };
    fetchPlan();
  },[planId]);
  useEffect(()=>{loadShare();loadDates();},[planId]);

  // Your own hard nos for this trip — only to know whether one of them is a
  // weather no-go, which nothing can check yet (lib/weather-no-go.ts). Your
  // own answers only: the group never sees what anybody said.
  const [myNoGos,setMyNoGos]=useState([]);
  useEffect(()=>{
    if(CLIMATE_CHECKS_ENABLED||!planId||isTempId(planId))return;
    let alive=true;
    (async()=>{
      try{
        const r=await fetch(`/api/plans/${planId}/preferences`);
        if(!r.ok)return;
        const d=await r.json();
        const a=d.answers&&typeof d.answers==="object"?d.answers:{};
        if(alive)setMyNoGos([...(Array.isArray(a.noWayJose)?a.noWayJose:[]),...(Array.isArray(a.noWay)?a.noWay:[])]);
      }catch(e){console.error("[plan] could not read your answers for this trip",e);}
    })();
    return()=>{alive=false;};
  },[planId]);

  // "Results update in real time" was written on the screen and nothing was
  // refreshing it. Somebody waiting on the last vote watched a static number
  // and concluded Reach was broken. Now the claim is true, and only while the
  // tab is open and a vote is actually outstanding — an idle plan screen has
  // no business polling. It sits above the guard below because a hook that
  // runs only on some renders is a crash waiting for a slow load.
  useEffect(()=>{
    if(atab!=="vote"||!refreshGroup||isTempId(groupId))return;
    return pollWhileVisible(()=>refreshGroup(groupId),12000);
  },[atab,groupId]);

  // What now, from the rows, the money, the answers and the vote this screen
  // already holds — no second read, and no second opinion.
  // How each table on the plan will be reserved, and where it stands — read
  // only when there is a restaurant line, and again after anything moves it.
  const hasTables=(plan?.itinerary||[]).some(i=>i.type==="restaurant");
  const tables=useTables(planId,{on:hasTables&&!isTempId(planId)});
  // The rail's "Book it" for a table, or one opened from Home: shown in a
  // sheet, pressed once.
  const [tableAsk,setTableAsk]=useState(tableId?{bookingId:tableId,path:tablePath,time:tableTime}:null);
  // A table with no booking row yet: the bridge checkout runs on the way in.
  const makeTableRow=async()=>{
    const r=await fetchWithin(`/api/plans/${planId}/bookable`,{method:"POST"},20000,"setting the table up");
    if(!r.ok)console.error("[planDetail] could not set the table up",{planId,status:r.status});
    forgetTables(planId);
    const list=await tables.reload();
    await refreshBookings();
    return list;
  };
  const tablesChanged=async()=>{
    forgetTables(planId);
    // A table booked at another time moves its line: the plan is read again.
    if(refreshGroup)await refreshGroup(groupId);
    await Promise.all([tables.reload(),refreshBookings()]);
  };
  const na=nextFor(plan,group,me,bookingsLoaded&&funding?{bookings:planBookings,funding,readiness,vote:voteView,reservations:tables.list}:null);
  useNextShown(na,{planId,groupId,screen:"plan"});
  const [acting,setActing]=useState(false);
  // Everything on the plan is booked: the Book tab becomes the trip itself
  // rather than a list of things to book, and the first time this person
  // sees it, the celebration.
  const booked=!!na?.bookedForMe;
  // Not over a trip that has already happened: "You're going to Lisbon" on
  // one that ended last month is a sentence about the past.
  const [celebrating,endCelebration]=useCelebration(planId,
    celebrationDue(booked,plan?tripTiming({startDate:plan.startDate,endDate:plan.endDate},today()):null),{groupId,screen:"plan"});

  if(!plan||!group)return <NotLoaded what={group?"This plan":"This group"} onBack={onBack}/>;
  // Travelling alone means there is nobody to ask. Every voting affordance is
  // absent rather than disabled — a greyed-out "put this to the group" is
  // still a reminder that the app thinks you are a committee.
  const soloTrip=(group.memberIds||[]).length<=1;
  // A flight on the itinerary is what makes travel details anybody's business.
  // Without one, nothing on this screen asks for a date of birth.
  const hasFlight=(plan?.itinerary||[]).some(i=>i.type==="flight");
  const usd=c=>"$"+((c||0)/100).toLocaleString(undefined,{minimumFractionDigits:(c||0)%100?2:0,maximumFractionDigits:2});
  // What Reach itself will put on a card, as opposed to what the traveller
  // pays at the door. Only the first belongs on a "book everything" button.
  const reachItems=(plan?.itinerary||[]).filter(i=>i.booking_mode==="reach");
  // Things that have to be got, whether or not Reach is the one getting
  // them. A ticket bought from the seller is still a thing standing between
  // this plan and being ready, and counting only what Reach books meant a
  // concert read "0/0 confirmed" — nothing to do, nothing done, nothing that
  // could ever move. A plan you cannot finish is not a finished plan.
  const ticketed=(plan?.itinerary||[]).filter(i=>i.type==="event"&&i.venue_website);
  const mustGet=[...reachItems,...ticketed];
  const gotAlready=mustGet.filter(i=>i.conf||i.filled).length;
  const reachBookable=reachItems.length;
  // Nothing on this plan is Reach's to buy, and nothing has been bought:
  // no money to collect and no "Book everything" to press.
  const nothingToBuy=reachBookable===0&&!planBookings.some(b=>b.status!=="failed"&&b.status!=="cancelled");

  /**
   * "I have the tickets."
   *
   * Reach cannot sell a ticket and will not pretend it did. What it can do
   * is stop asking once somebody has one — so this records that, and the
   * plan moves. No confirmation number, because we do not hold one and a
   * made-up reference is worse than none.
   */
  const markGot=async(row)=>{
    haptic();
    const next=(plan.itinerary||[]).map(r=>r===row?{...r,filled:true}:r);
    updateGroup(groupId,g=>({...g,plans:g.plans.map(p=>p.id===planId?{...p,itinerary:next}:p)}));
    const ok=await saveItineraryToServer(planId,next);
    if(ok===false)toast("Couldn't save that — try again in a moment");
  };
  // The lines Reach cannot book, that somebody still has to. A ticket from
  // whoever sells it, a table the restaurant takes by phone. Reach booking it
  // means there is nothing to do; `filled` means somebody has already said
  // they did it; and without a website or a number there is nothing to offer
  // but a sentence, which is what the old screen was.
  const needsYou=(plan.itinerary||[]).filter(i=>
    i.booking_mode!=="reach"&&i.booking_mode!=="walk_in"&&!i.filled
    &&(i.venue_website||i.venue_phone));

  // One list of everything that has to be booked, and whether it is — see
  // lib/plan-steps.ts. The Book step reads from this and nothing else.
  const tracker=bookingTracker(plan.itinerary||[],planBookings);
  const trackedOf=item=>tracker.items.find(t=>t.line===item)||null;

  // Who may open Change on a line. The server decides what a tap does
  // (`right`); this only keeps the button off where it could do nothing:
  // after Lock it in, a line is the organiser's to change (decision 14) —
  // and the change is also theirs who booked that line on the seller's own
  // site, which the server already allows (lib/itinerary-change.ts bookedBy,
  // the same rule) and the button hid from them — and a hotel or flight
  // with nothing priced yet has nothing to compare with.
  const lockedNow=lockedIn(plan.status,planBookings,funding?.collectedCents||0);
  const organiserHere=!!me&&isOrganiser({role:group.role,createdBy:plan.createdBy||null,userId:me});
  const bookedItMyself=item=>!!me&&planBookings.some(b=>String(b.itinerary_item_id)===String(item?.id)&&bookedBy(b,me));
  const mayChange=item=>!booked&&!!item?.id&&!isTempId(planId)&&CHANGEABLE_TYPES.has(item.type)
    &&(soloTrip||!lockedNow||organiserHere||bookedItMyself(item))
    &&(!PRICED_TYPES.has(item.type)||!!bookingFor(item,planBookings));
  mayChangeRef.current={
    may:mayChange,
    changeable:item=>CHANGEABLE_TYPES.has(item.type),
    locked:item=>!soloTrip&&lockedNow&&!organiserHere&&!bookedItMyself(item),
    unpriced:item=>PRICED_TYPES.has(item.type)&&!bookingFor(item,planBookings),
  };
  const ChangeLink=({item})=>mayChange(item)?(
    <button onClick={()=>setChanging(item)}
      style={{background:"none",border:"none",padding:"5px 0 0",color:C.accentText,fontSize:12,fontWeight:600,cursor:"pointer"}}>
      Change
    </button>
  ):null;

  /**
   * Taking back "I reserved it" — plans change, and a tick you cannot undo is
   * a lie waiting to happen. It undoes whatever made the tick (the tracker's
   * `via`): `filled` on the line, and the booking row "I've got it" confirmed.
   * Clearing only `filled` left a row-confirmed dinner ticked, with a button
   * that did nothing.
   */
  const unmarkGot=async(row)=>{
    const t=trackedOf(row);
    const via=t?.via||["line"];
    let ok=true;
    if(via.includes("booking")){
      for(const id of t.bookingIds||[]){
        try{
          const r=await fetchWithin(`/api/bookings/${id}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({status:"pending"})});
          if(!r.ok){const d=await r.json().catch(()=>({}));console.error("[book] could not take back the booking",{bookingId:id,status:r.status});toast(d.error||"Couldn't save that — try again in a moment");ok=false;}
        }catch(e){console.error("[book] could not take back the booking",{bookingId:id},e);toast("Couldn't save that — try again in a moment");ok=false;}
      }
      forgetNext(planId);
      await refreshBookings();
    }
    if(via.includes("line")||row.filled){
      const next=(plan.itinerary||[]).map(r=>r===row?{...r,filled:false}:r);
      updateGroup(groupId,g=>({...g,plans:g.plans.map(p=>p.id===planId?{...p,itinerary:next}:p)}));
      const saved=await saveItineraryToServer(planId,next);
      if(saved===false&&ok)toast("Couldn't save that — try again in a moment");
    }
  };

  // The itinerary's own estimate, used only until there are real booking rows
  // to price against. Once there are, the server's figure wins: it is the one
  // a card is actually charged for, and two screens disagreeing about the
  // price of the same trip is worse than one screen saying "estimated".
  // The figure itself is lib/checkout.ts bookEverythingLabel: the same one the
  // rail's "Pay"/"Chip in" and checkout's "Your share" show. This read
  // myShareCents rounded to the dollar while the rail read what is left, so a
  // part-paid member saw two buttons to checkout with two different numbers.
  const estimateCents=reachItems.reduce((a,i)=>a+(i.cost_cents||0),0);

  // Where this trip is relative to today. Worked out once, from the dates on
  // the plan, and read by the booking button and the line above it.
  const timing=tripTiming({startDate:plan.startDate,endDate:plan.endDate},today());

  const tIc={flight:"✈️",hotel:"🏨",activity:"🎯",restaurant:"🍽️",transport:"🚗"};
  const totalV=Object.values(plan.votes||{}).reduce((a,b)=>a+b,0);

  // Votes open when everyone's in. The server refuses early votes outright;
  // this stops somebody tapping a card that is about to be refused, and says
  // who the trip is waiting on so there is something to do about it.
  const prefs=readiness?.preferences;
  const votingOpen=!prefs||prefs.solo||prefs.allReady;
  // Who it waits on, said to the reader — "you" when it is them. The
  // server's `waiting` names everybody, so a member read "Waiting on NEW…"
  // about herself.
  const nightPlan=plan?.type==="restaurant";
  const voteWait=waitingFor(prefs,me,{votes:true,night:nightPlan});
  const daysWait=waitingFor(prefs,me,{night:nightPlan});
  // The vote's own state, where it was read (GET /vote): the vetoes on each
  // option and mine, the organiser, a tie.
  const vetoCounts=voteView?.vetoes||{};
  const myVetoes=voteView?.myVetoes||[];

  // Changeable until the vote closes — the server takes a second vote as a
  // change (POST /vote updates the row). This returned early once a vote was
  // cast, so the first tap was final on this screen and on no other.
  const castVote=async opt=>{
    if(myVote===opt||voteBusy)return;
    if(plan.status!=="voting"){toast("The vote on this has closed.");return;}
    if(!votingOpen){toast(voteWait.sentence||"Votes open when everyone's in");return;}
    // Showing the vote immediately is right — waiting on a round trip to tick
    // a box feels broken. Leaving it there when the server refused is not:
    // the screen went on saying "✓ Your vote" and "your vote has been
    // recorded" under a toast explaining it had not been, and the count stayed
    // up by one for as long as the screen was open.
    haptic();
    const before=myVote;
    // Moving a vote takes one off the old option as it adds one to the new.
    const moved=(votes,from,to)=>{
      const v={...votes};
      if(from&&v[from]>0)v[from]-=1;
      if(to)v[to]=(v[to]||0)+1;
      return v;
    };
    setVoteBusy(opt);
    setMyVote(opt);
    updateGroup(groupId,g=>({...g,plans:g.plans.map(p=>p.id===planId?{...p,votes:moved(p.votes||{},before,opt)}:p)}));
    const ok=castVoteOnServer?await castVoteOnServer(planId,opt):true;
    setVoteBusy(null);
    if(ok){
      toast(before?`Changed your vote to ${opt}`:`Voted for ${opt}!`);
      loadVote();
      return;
    }
    // castVoteOnServer has already said what went wrong. Put the screen back
    // the way it was so it agrees with what it just told them.
    setMyVote(before);
    updateGroup(groupId,g=>({...g,plans:g.plans.map(p=>p.id===planId?{...p,votes:moved(p.votes||{},opt,before)}:p)}));
  };

  // "I won't do this one", on an option put to the group — POST /vote takes
  // a veto on any of the plan's options, not only saved ideas, and counts
  // them; nobody is told whose. Not on the one you voted for: the server
  // refuses that (move your vote first), so the button is not offered.
  const vetoOption=async(opt,on)=>{
    if(voteBusy||isTempId(planId))return;
    if(!votingOpen){toast(voteWait.sentence||"Votes open when everyone's in");return;}
    setVoteBusy(opt);
    try{
      const r=await fetch(`/api/plans/${planId}/vote`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({veto:opt,on})});
      const d=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error(d.error||"That veto didn't save — try again");
      forgetNext(planId);
      toast(on?`Vetoed ${opt}`:`Took back your veto of ${opt}`);
    }catch(e){console.error("[vote] veto failed",{planId},e);toast(e.message);}
    await loadVote();
    setVoteBusy(null);
  };

  // A tie on options put to the group is the organiser's to settle. The
  // plan's own PATCH takes it from them (patchDecides: rewriting the options
  // or moving the status off "voting" while the vote is open is the
  // organiser's): the option they pick becomes the one the plan goes with,
  // and that closes the vote — on a set place, locking in is what closes it.
  const settleTie=async(opt)=>{
    if(voteBusy||loading)return;
    setVoteBusy(opt);
    setLoading(true);
    const ok=updatePlanOnServer?await updatePlanOnServer(planId,{vote_options:[opt],status:"approved"}):false;
    setLoading(false);
    setVoteBusy(null);
    // updatePlanOnServer has said what went wrong when it is not true.
    if(ok!==true)return;
    updateGroup(groupId,g=>({...g,plans:g.plans.map(p=>p.id===planId?{...p,options:[opt],status:"approved"}:p)}));
    forgetNext(planId);
    toast(`${opt} it is — locked in for everyone`);
    if(refreshGroup)refreshGroup(groupId);
  };

  // Two of the three status buttons bypassed this and changed local state
  // only. "Send to the group for a vote" moved the pill to Voting, said so,
  // and told the server nothing — so nobody else ever saw a vote open, and
  // the plan was back to Planning on the next load. Same for approving one.
  // Every transition goes through here, and every one can fail.
  const updateStatus=async(newStatus,done)=>{
    if(loading)return false;
    setLoading(true);
    const previous=plan.status;
    updateGroup(groupId,g=>({...g,plans:g.plans.map(p=>p.id===planId?{...p,status:newStatus}:p)}));
    const ok=updatePlanOnServer?await updatePlanOnServer(planId,{status:newStatus}):true;
    setLoading(false);
    if(ok){
      if(done)done();
      return true;
    }
    // updatePlanOnServer has already said what went wrong. Put the pill back.
    updateGroup(groupId,g=>({...g,plans:g.plans.map(p=>p.id===planId?{...p,status:previous}:p)}));
    return false;
  };
  // Where things are, not steps: every tab can be read at any time, and the
  // rail says how far along the plan is.
  // Not once a group trip's ideas are decided: the vote is over, and where
  // it went is the trip's title.
  const tabs=[(!soloTrip&&plan.options.length>0&&!ideasDecided)?"vote":null,"overview","budget","bookings"].filter(Boolean);

  // The rail's button, done here where the screen can: locking the plan in
  // is a status change on this plan, and anything that moved reads the plan
  // again so the next state shows where the person is standing.
  const act=async(cta)=>{
    if(acting)return;
    setActing(true);
    try{
      const changed=await runNextCta(cta,{na,screen:"plan",planId,groupId,push,toast,goToProfileSection,
        markItem:async(itemId)=>{
          const row=(plan.itinerary||[]).find(i=>i.id===itemId);
          if(!row)return false;
          await markGot(row);
          return true;
        },
        local:async(c)=>{
          if(c.kind==="reserve"){setTableAsk({bookingId:c.bookingId,path:c.path||null,time:c.time||null});return false;}
          if(c.kind!=="navigate"||c.route.screen!=="planDetail")return undefined;
          // Only the organiser is ever told "Lock it in"; everyone else is
          // told who they are waiting on, and their button shows the plan.
          if(na?.state==="lock_in"){
            if(!await updateStatus("approved"))return false;
            // Locking in is when the itinerary becomes bookings (the bridge,
            // POST /bookable — safe to repeat; checkout asks it again on the
            // way in). Each line it could not price is named, never a count.
            let answer=null;
            try{
              const r=await fetchWithin(`/api/plans/${planId}/bookable`,{method:"POST"},60000,"pricing your trip");
              answer=r.ok?await r.json().catch(()=>null):null;
              if(!r.ok)console.error("[planDetail] the bridge did not answer on lock-in",{planId,status:r.status});
            }catch(e){console.error("[planDetail] the bridge did not answer on lock-in",{planId},e);}
            if(answer)BOOKABLE_SKIPS.set(planId,(answer.skipped||[]).map(x=>x?.title).filter(Boolean));
            forgetNext(planId);
            toast(lockInReport(answer,{solo:soloTrip}).message);
            return true;
          }
          const t=c.route.params?.initialTab;
          if(t==="itinerary"&&!(plan.itinerary||[]).length){setAtab("bookings");await buildItinerary();return true;}
          if(t)setAtab(t==="itinerary"?"bookings":t);
          return false;
        }});
      if(changed){if(refreshGroup)await refreshGroup(groupId);await refreshBookings();}
    }finally{setActing(false);}
  };
  // A dot already done opens what it was about, to read: the days, the
  // decided vote, the plan as it was locked in, what was paid, what is booked.
  const openDot=(key)=>{
    if(key==="plan"||key==="booked")setAtab("bookings");
    else if(key==="vote"&&plan.hasIdeas)push("groupTrip",{groupId,planId});
    else if(key==="vote"&&tabs.includes("vote"))setAtab("vote");
    else if(key==="pay")push("checkout",{planId,groupId});
    else setAtab("overview");
  };
  // A tab that is not there is the overview, not a blank screen.
  // (Setting this component's own state while rendering is allowed; React
  // re-renders straight away with the corrected tab.)
  if(!tabs.includes(atab))setAtab("overview");

  return(
    <div className="sc" style={{paddingBottom:0}}>
      {celebrating&&<Celebration {...celebrationFor(plan,group)} onDone={endCelebration}/>}
      {tableAsk&&(
        <TableSheet ask={tableAsk} list={tables.list} planId={planId} solo={soloTrip} toast={toast}
          onChanged={tablesChanged} onClose={()=>setTableAsk(null)}/>
      )}
      {changing&&(
        <ChangeSheet plan={plan} planId={planId} groupId={groupId} item={changing}
          booking={bookingFor(changing,planBookings)} solo={soloTrip} locked={lockedNow}
          toast={toast} onClose={()=>setChanging(null)} onSwapped={lineSwapped}
          onList={setLineSuggestions} onBookingsChanged={refreshBookings}
          organiser={organiserHere} onMoveDates={(s,e)=>{setChanging(null);moveDates(s,e);}}/>
      )}
      <div style={{background:`linear-gradient(145deg,#1a1060,${C.accent})`,padding:"calc(18px + env(safe-area-inset-top)) 20px 22px",flexShrink:0}}>
        {/* The back button floats (position:absolute), so it is not in this
            row: with space-between the pill was the row's only item and sat
            at the left, under the back button. The row keeps the button's
            44px, and the pill goes right. The button sits at 16px plus the
            safe-area inset (.hd-ov), so the hero's top padding carries the
            same inset: without it, in the installed app (viewportFit cover)
            the button dropped below this row onto the plan's title. */}
        <div style={{display:"flex",justifyContent:"flex-end",alignItems:"center",minHeight:44,marginBottom:14}}>
          <ScreenHeader onBack={onBack} overlay/>
          <button className="bsm" style={{marginLeft:"auto",background:"rgba(255,255,255,.15)",color:"white",border:"none"}} onClick={()=>push("editItinerary",{planId,groupId})}>Edit plan</button>
        </div>
        <div style={{fontFamily:"var(--font-display)",fontSize:26,color:"white",marginBottom:4}}>{plan.title}</div>
        <div style={{fontSize:13,color:"rgba(255,255,255,.65)",marginBottom:12}}>{plan.dates} · {group.name}</div>
        <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
          {/* On the header's own dark gradient, in both themes: the theme's
              pill colours are for the page, and in light mode the dark
              green "Voting" sat unreadable on the dark hero. Fixed light on
              dark, like the $/person chip beside it, the tone kept as a tint. */}
          {na&&<span className="pill" style={HEADER_CHIP[nextTone(na)]||HEADER_CHIP["pill-p"]}>{na.chip}</span>}
          {/* The budget is what somebody hoped to spend. Once it is all
              booked, what it cost is on the trip itself, and a second money
              figure up here that is not that one would be a wrong number. */}
          {!booked&&moneyChip(funding,plan.budget,soloTrip)&&<span className="pill" style={{background:"rgba(255,255,255,.15)",color:"white"}}>{moneyChip(funding,plan.budget,soloTrip)}</span>}
        </div>
      </div>
      <div style={{display:"flex",borderBottom:`1px solid ${C.border}`,background:C.s1,flexShrink:0}}>
        {tabs.map(t=>(
          <button key={t} onClick={()=>setAtab(t)} style={{flex:1,padding:"11px 0",background:"none",border:"none",borderBottom:`2px solid ${atab===t?C.accentText:"transparent"}`,color:atab===t?C.accentText:C.t2,fontSize:12,fontWeight:600,cursor:"pointer"}}>
            {t==="bookings"&&booked?"Your trip":(TAB_LABEL[t]||t)}
          </button>
        ))}
      </div>
      <div style={{flex:1,overflowY:"auto",paddingBottom:20}}>
        {atab==="overview"&&(
          <div style={{padding:"16px 0"}}>
            {/* After the trip: the server says whether to ask (over by its
                own clock, something on it held, and this person there). */}
            {timing==="over"&&<CloseCard planId={planId} groupId={groupId} push={push} toast={toast}/>}
            {/* The form asks only the organiser, once, after a trip that happened
                (debriefGate in components/pilot/rules.ts); otherwise it renders nothing. */}
            {timing==="over"&&<DebriefForm planId={planId} toast={toast}/>}
            {/* A weather no-go was saved, and nothing can check it. Said once,
                quietly — never as though it was applied. */}
            {!CLIMATE_CHECKS_ENABLED&&savedWeatherNoGo({dealbreakers:plan.dealbreakers,noWayJose:myNoGos})&&(
              <div style={{margin:"0 20px 12px",fontSize:12.5,color:C.t3,lineHeight:1.5}}>{CANT_CHECK_WEATHER}</div>
            )}
            {/* Built before we held places for this town, and we hold them
                now: the rebuild is worth doing, and says by how much. */}
            {/* The organiser's to act on: rebuilding replaces everybody's
                days, and a member shown "rebuild the days" was offered a
                button about a plan that is not theirs to rewrite. */}
            {fresh?.stale&&!building&&(soloTrip||organiserHere)&&(
              <div style={{margin:"0 20px 14px",padding:"14px",background:C.accentDim,
                border:`1px solid ${C.accentText}`,borderRadius:14}}>
                <div style={{fontSize:13.5,color:C.t1,fontWeight:600,marginBottom:4}}>
                  We know {fresh.city||"this town"} better now
                </div>
                <div style={{fontSize:12.5,color:C.t2,lineHeight:1.55,marginBottom:10}}>
                  {`These days name ${fresh.named} real ${fresh.named===1?"place":"places"} in ${fresh.lines} ${fresh.lines===1?"line":"lines"}. We've since checked ${fresh.held} places there — rebuild the days to use them.`}
                </div>
                <button className="bsm bsm-p" onClick={buildItinerary}>{buildError?.retry?"↻ Try again":"Rebuild the days"}</button>
                <BuildNote e={buildError} night={plan.type==="restaurant"}
                  onAnswer={()=>push("planPrefs",{planId,groupId})} style={{marginTop:10}}/>
              </div>
            )}
            {/* Not while the trip has no destination: its first step is "plan
                the days", and there is no place to write days about yet — the
                server refuses it. The card above is the step that trip is on. */}
            {needsPlace&&(
              <PlacePrompt toast={toast} onCancel={()=>setNeedsPlace(false)}
                onPick={async({city,country})=>{
                  const saved=await updatePlanOnServer(planId,{destination_city:city,...(country?{destination_country:country}:{})});
                  if(saved===false)return;
                  updateGroup(groupId,g=>({...g,plans:g.plans.map(p=>p.id===planId?{...p,destinationCity:city,destinationCountry:country||p.destinationCountry||null}:p)}));
                  setNeedsPlace(false);
                  setBuildWhenPlaced(true);
                  toast(`${city} it is — planning the days now`);
                }}/>
            )}
            {/* The rail and the one thing to do now, for every plan. A trip
                still deciding where it goes had two cards of its own here —
                "say what you want", "the ideas are in" — each with its own
                button, and they were this same answer said a second way. */}
            {!isTempId(planId)&&<NextStepCard na={na} busy={acting||building||loading}
              onCta={act} onDot={openDot}
              unknown={planStandsLine({fundingFailed:fundingFailed||(bookingsFailed&&!bookingsLoaded),funding:bookingsFailed&&!bookingsLoaded?null:funding,bookingsLoaded})}/>}
            <div style={{display:"flex",gap:10,padding:"0 20px 14px"}}>
              {[{l:plan.type==="restaurant"?"Going":soloTrip?"Traveller":"Travellers",v:soloTrip?"Just you":plan.participants.length,e:soloTrip?"🧍":"👥"},{l:"Budget",v:`$${plan.budget}`,e:"💳"},(plan.startDate&&plan.startDate===plan.endDate)?{l:"When",v:dayLabel(plan.startDate)||"—",e:"🌃"}:{l:"Nights",v:nightsBetween(plan.startDate,plan.endDate)??"—",e:"🌙"}].map((s,i)=>(
                <div key={i} style={{flex:1,background:C.s2,border:`1px solid ${C.border}`,borderRadius:14,padding:12,textAlign:"center"}}>
                  <div style={{fontSize:20}}>{s.e}</div>
                  <div style={{fontFamily:"var(--font-display)",fontSize:18,color:C.t1,marginTop:4}}>{s.v}</div>
                  <div style={{fontSize:10,color:C.t3,textTransform:"uppercase",letterSpacing:".06em"}}>{s.l}</div>
                </div>
              ))}
            </div>
            {/* What the weather is usually like on the plan's dates. Worked
                out from the place and the dates the plan holds, every time it
                is opened, so it moves with the dates and survives a reload —
                nothing about the weather is stored on the plan to go stale. */}
            {(plan.type==="trip"||plan.type==="weekend")&&plan.destinationCity&&plan.startDate&&(
              <div style={{padding:"0 20px"}}>
                <PlaceClimate city={plan.destinationCity} country={plan.destinationCountry} startDate={plan.startDate} endDate={plan.endDate}/>
              </div>
            )}
            {/* Why this trip. It was on the card they chose from and then
                disappeared the moment they chose — so the one screen everybody
                comes back to said nothing about why the trip is what it is.
                For a group these lines are in general terms, never whose wish
                or whose words: the prompt says so and the server takes out any
                line that names somebody (PRIVATE_ANSWERS_RULE in
                lib/group-answers). */}
            {(plan.aiData?.used_suggestions||[]).length>0&&(
              <div style={{padding:"0 20px 14px"}}>
                <div className="sl" style={{marginBottom:10}}>Why this trip</div>
                <div style={{background:C.s2,border:`1px solid ${C.border}`,borderRadius:14,padding:14}}>
                  {plan.aiData.used_suggestions.slice(0,4).map((line,i)=>(
                    <div key={i} style={{display:"flex",gap:8,marginBottom:i<Math.min(3,plan.aiData.used_suggestions.length-1)?8:0}}>
                      <span style={{color:C.accentText,flexShrink:0,fontSize:13}}>›</span>
                      <span style={{fontSize:13,color:C.t2,lineHeight:1.55}}>{line}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div style={{padding:"0 20px 14px"}}>
              <div className="sl" style={{marginBottom:10}}>Who's coming</div>
              {plan.participants.map(uid=>{const u=um[uid];return u?(
                <div key={uid} style={{display:"flex",alignItems:"center",gap:12,padding:"8px 0",borderBottom:`1px solid ${C.border}`}}>
                  <div className="av-lg" style={{background:u.color}}>{u.initials}</div>
                  <div style={{flex:1}}>
                    <div style={{fontSize:14,fontWeight:500,color:C.t1}}>{u.name}</div>
                    <div style={{fontSize:12,color:C.t2}}>{u.handle}</div>
                  </div>
                  {/* Only when a flight is on the table: nobody needs a date of
                      birth for a weekend somebody is driving to. The chip says
                      ready or not and which fields are outstanding — never a
                      value, not even to the person's own group. */}
                  {hasFlight&&!(funding?.notOnBooked?.[uid]||[]).some(i=>i.vertical==="flight")&&(()=>{
                    const r=readiness?.travelers?.find(t=>t.userId===uid);
                    // Off every flight (driving, or a seat of their own): no
                    // airline needs anything from them, so neither chip.
                    if(!r||r.flying===false)return null;
                    return r.ready
                      ?<span className="pill pill-g" style={{fontSize:10}}>✓ Ready to fly</span>
                      :<span className="pill" style={{fontSize:10,background:C.amberDim,color:C.amber,border:`1px solid ${C.amber}`}}
                         title={`Still needed: ${r.missing.join(", ")}`}>Needs details</span>;
                  })()}
                  {/* Somebody who joined after the flight or hotel was bought,
                      or paid for, is not on it (lib/joining.ts), and "✓ In"
                      beside their name said they were. Booked and paid-for are
                      said apart: a flight only paid towards is not booked. When
                      the server could not read it (null), neither is said. */}
                  {(funding?.notOnBooked?.[uid]||[]).length
                    ?<span className="pill" style={{fontSize:10,background:C.amberDim,color:C.amber,border:`1px solid ${C.amber}`}}>Not on the {funding.notOnBooked[uid].map(notOnWords).join(" or the ")}</span>
                    :funding?.notOnBooked===null?null:<span className="pill pill-g" style={{fontSize:10}}>✓ In</span>}
                </div>
              ):null;})}
              {/* Plans change, and a trip for one is allowed to become a trip
                  for two. The invite is the group's own (Edit group → Add
                  someone), not a second mechanism. What it must not do is
                  suggest the newcomer's seat or room came with it. The note
                  says what the server does: they are kept off what is bought
                  or paid for (lib/joining.ts), and flights and rooms not yet
                  bought are re-sized for them (lib/booking/resize.ts). */}
              {soloTrip&&group.role==="admin"&&(
                <div style={{marginTop:12}}>
                  <button className="bs" onClick={()=>push("editGroup",{groupId,focus:"add"})}>+ Bring someone along</button>
                  <div style={{fontSize:12,color:C.t2,marginTop:8,lineHeight:1.5}}>
                    {/* Only once both the bookings and the payments are in hand.
                        Before that — or if either fails to load — an empty list
                        and no money read as "Nothing's bought yet" on a trip
                        that was paid for. The known:false sentence is true
                        either way. */}
                    {bringAlongNote(funding&&bookingsLoaded
                      ?tripHolds(planBookings,funding.collectedCents||0)
                      :{known:false,bought:false,unbought:false,paidCents:0})}
                  </div>
                </div>
              )}
              {/* The person it happened to. Only the organiser saw the note
                  before they joined, and nothing on this screen told the
                  newcomer that the seat and room already here are not theirs. */}
              {(funding?.notOnBooked?.[me]||[]).length>0&&(
                <div style={{fontSize:12,color:C.t2,marginTop:10,lineHeight:1.5}}>
                  {notOnSentence(funding.notOnBooked[me])}
                  {/* Somewhere they can actually get it, prefilled from the
                      row: the same airports and dates, or the hotel by name. */}
                  {funding.notOnBooked[me].filter(i=>i.link).map((i,k)=>(
                    <div key={k} style={{marginTop:6}}>
                      <a href={i.link.href} target="_blank" rel="noopener noreferrer" style={{color:C.accentText,fontWeight:600}}>{i.link.label} ↗</a>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {/* When the group can go. Everybody says which dates work; Reach
                finds the stretch most of them can make, and one tap puts it on
                the plan. */}
            {!soloTrip&&dates?.ready&&plan.status!=="booked"&&(
              <div style={{padding:"0 20px 14px"}}>
                {/* About dates only. Under "Everyone has answered" a bare
                    "0 of 2 have answered" read as contradicting it. */}
                <div className="sl" style={{marginBottom:10}}>{plan.type==="restaurant"?"Which evening works for you?":"Which dates work for you?"}</div>
                <div style={{background:C.s2,border:`1px solid ${C.border}`,borderRadius:14,padding:14}}>
                  {dates.bestWindows?.[0]&&(
                    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,marginBottom:12}}>
                      <div style={{minWidth:0}}>
                        <div style={{fontSize:14,color:C.t1,fontWeight:600}}>{formatDates(dates.bestWindows[0].start,dates.bestWindows[0].end)}</div>
                        <div style={{fontSize:12,color:C.t2}}>
                          {dates.bestWindows[0].count>=dates.members?"Everyone can make it":`${dates.bestWindows[0].count} of ${dates.members} can make it`}
                        </div>
                      </div>
                      {(plan.startDate!==dates.bestWindows[0].start||plan.endDate!==dates.bestWindows[0].end)&&(
                        <button className="bsm bsm-p" disabled={savingDates} onClick={applyBestDates}>
                          {savingDates?"Saving…":"Use these dates"}
                        </button>
                      )}
                    </div>
                  )}
                  {/* The dates were already chosen when the trip was started.
                      Asking for them again in two empty boxes was the second
                      of two date pickers; now it is a yes, or other dates. */}
                  {plan.startDate&&!otherDates&&(
                    <>
                      <div style={{fontSize:14,color:C.t1,fontWeight:600}}>{formatDates(plan.startDate,plan.endDate||null)}</div>
                      <div style={{display:"flex",gap:8,marginTop:10}}>
                        {saidPlanDates
                          ?<div style={{flex:1,alignSelf:"center",fontSize:13,color:C.green,fontWeight:600}}>✓ Works for you</div>
                          :<button className="bp" style={{flex:1}} disabled={savingDates} onClick={planDatesWork}>{savingDates?"Saving…":"Works for me"}</button>}
                        <button className="bs" style={{flex:1}} disabled={savingDates} onClick={()=>setOtherDates(true)}>Suggest other dates</button>
                      </div>
                    </>
                  )}
                  {(!plan.startDate||otherDates)&&<>
                  <div style={{display:"flex",gap:8}}>
                    <input aria-label="Dates that work for you, from" type="date" min={today()} {...fieldProps("bad-mydates",myDatesWrong?.field==="start")} className="inp" value={myFrom} onChange={e=>setMyFrom(e.target.value)} style={{flex:1,minWidth:0,color:C.t1}}/>
                    <input aria-label="Dates that work for you, to" type="date" {...fieldProps("bad-mydates",myDatesWrong?.field==="end")} className="inp" value={myTo} min={myFrom||today()} onChange={e=>setMyTo(e.target.value)} style={{flex:1,minWidth:0,color:C.t1}}/>
                  </div>
                  <FieldNote id="bad-mydates" text={myDatesWrong?.text}/>
                  <div style={{display:"flex",gap:8,marginTop:10}}>
                    <button className="bs" style={{flex:2}} disabled={savingDates||!myFrom||!myTo||!!myDatesWrong} onClick={saveMyDates}>
                      {savingDates?"Saving…":"These dates work for me"}
                    </button>
                    {/* Somebody with no constraints should not have to invent
                        a range in order to say so. */}
                    <button className="bs" style={{flex:1}} disabled={savingDates} onClick={sayImFlexible}>
                      I'm flexible
                    </button>
                  </div>
                  </>}
                  <div style={{fontSize:11.5,color:C.t3,marginTop:8,lineHeight:1.5}}>
                    {dates.mine?.length?`You said ${dates.mine.map(x=>formatDates(x.start,x.end)).join(", ")}. `:""}
                    {datesTally(dates.respondents,dates.members)}
                    {dates.mine?.length?(
                      <span {...pressable} onClick={clearMyDates}
                        style={{color:C.accentText,cursor:"pointer",marginLeft:6,fontWeight:600}}>
                        Clear mine
                      </span>
                    ):null}
                  </div>
                  {/* The other stretches that nearly work, and who each one
                      leaves out. A count tells somebody the shape of the
                      problem; a name tells them who to go and ask. */}
                  {(dates.bestWindows||[]).slice(1,3).length>0&&(
                    <div style={{marginTop:12,paddingTop:10,borderTop:`1px solid ${C.border}`}}>
                      <div style={{fontSize:10.5,color:C.t3,textTransform:"uppercase",
                        letterSpacing:".06em",marginBottom:6}}>Also possible</div>
                      {(dates.bestWindows||[]).slice(1,3).map((w,i)=>{
                        const out=(w.missing||[]).map(id=>um[id]?.name?.split(" ")[0]).filter(Boolean);
                        return(
                          <div key={i} style={{fontSize:12.5,color:C.t2,lineHeight:1.55,marginBottom:4}}>
                            {formatDates(w.start,w.end)} — works for {w.count} of {dates.members}
                            {out.length?` · ${out.join(" and ")} can't make it`:""}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
            {/* What you're in for. Somewhere to sleep is the trip; a dinner or
                a day out is yours to sit out, and your share moves to the
                people going. The flight too, for somebody driving or already
                holding a seat (decision 8) — while it is only proposed. Set
                once anyone has paid, because moving shares after money has
                moved leaves somebody overpaid. */}
            {!soloTrip&&share?.ready&&share.items?.length>0&&(
              <div style={{padding:"0 20px 14px"}}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:10}}>
                  <div className="sl">What you're in for</div>
                  <div style={{fontSize:13,color:C.t1,fontWeight:600}}>Your trip: {share.estimate?"about ":""}{usd(share.yourShare_cents)}</div>
                </div>
                {share.items.map(it=>{
                  const flight=it.vertical==="flight";
                  return(
                  <div key={it.ref} style={{display:"flex",alignItems:"center",gap:10,padding:"10px 0",borderBottom:`1px solid ${C.border}`}}>
                    <span style={{fontSize:18}}>{tIc[it.vertical]||"🎟️"}</span>
                    <div style={{flex:1,minWidth:0}}>
                      <div style={{fontSize:14,color:it.imIn?C.t1:C.t3,fontWeight:500}}>{it.title}</div>
                      <div style={{fontSize:12,color:C.t2}}>
                        {/* Said of them only what they said, or what we know:
                            off a flight because they joined after its seats
                            were booked is not "driving" (lib/participation.ts). */}
                        {it.dropped
                          ?"Off the plan — nobody's flying"
                          :it.imIn
                          ?(it.held?"On hold — in nobody's total until it's let go"
                            :`${it.repriced?"about ":""}${usd(it.myCents)} for you`)
                          :flight?(it.joinedLate?"You joined after these seats were booked — book your own"
                            :it.joinedLate===null?"You're off this flight":"You're driving or have a flight")
                          :"Sitting this one out"}
                        {!it.dropped&&` · ${plural(it.inCount,"person","people")} ${flight?"flying":"going"}`}
                        {it.imIn&&it.repriced&&!it.held&&<span style={{color:C.t3}}>{` · fare for ${it.inCount} is quoted again at checkout`}</span>}
                      </div>
                      {dropAsk?.ref===it.ref&&(
                        <div role="alert" style={{marginTop:8,fontSize:12,color:C.amber,lineHeight:1.45}}>
                          {dropAsk.warning}
                          <div style={{display:"flex",gap:8,marginTop:8}}>
                            <button className="bsm bsm-p" disabled={!!skipping} onClick={()=>setSkip(it,true,{confirm:true})}>Take the flight off</button>
                            <button className="bsm bsm-g" disabled={!!skipping} onClick={()=>setDropAsk(null)}>Keep it</button>
                          </div>
                        </div>
                      )}
                    </div>
                    {!share.locked&&it.open!==false&&dropAsk?.ref!==it.ref&&(
                      <button className={`bsm ${it.imIn?"bsm-g":"bsm-p"}`} disabled={!!skipping} onClick={()=>setSkip(it,it.imIn)}>
                        {skipping===it.ref?"…":flight?(it.imIn?"I'll drive / already have a flight":"I'm flying"):(it.imIn?"Skip this one":"I'm in")}
                      </button>
                    )}
                  </div>
                  );
                })}
                {share.locked&&(
                  <div style={{fontSize:11.5,color:C.t3,marginTop:8}}>Someone's already paid, so who's in for what is set now.</div>
                )}
              </div>
            )}
            <div style={{padding:"0 20px"}}>
              {/* A vote needs something to vote on. With no options this opened
                  a Vote tab that does not exist — a blank screen — so a plan
                  with nothing to choose between is agreed instead. */}
              {/* Agreeing, locking in and approving were three buttons here,
                  each a status change, beside a progress card that said the
                  same thing. Locking in is the rail's button now. Putting
                  the options to the group is a different thing, and stays.
                  Before everyone's in nobody can vote yet (POST /vote
                  refuses), and the server asks who is still to answer
                  rather than telling anybody to vote — so the toast says
                  that, not "Sent round for a vote". */}
              {plan.status==="planning"&&!soloTrip&&plan.destStyle!=="undecided"&&plan.options?.length>0&&<button className="bs" style={{marginBottom:10}} disabled={loading} onClick={()=>updateStatus("voting",()=>{setAtab("vote");toast(votingOpen?"Sent round for a vote":"Sent for a vote. Voting opens once everyone has answered — whoever hasn't has been asked, and everyone hears when it opens");})}>{loading?"Sending…":"Send to the group for a vote"}</button>}
              <button className="bs" onClick={()=>push("editItinerary",{planId,groupId})}>Edit plan details</button>
              {/* Settle-up reminders come after the trip, so this stays then too. */}
              <MuteReminders planId={planId} toast={toast} solo={soloTrip} night={plan.type==="restaurant"}/>
              {/* Only where a plan can be stuck — still deciding where it goes.
                  A decided plan may have money in it, and calling it off
                  from here says nothing about that. */}
              {plan.destStyle==="undecided"&&<CallOffPlan plan={plan} group={group} me={me} um={um} updatePlanOnServer={updatePlanOnServer}
                updateGroup={updateGroup} toast={toast} onDone={onBack}/>}
            </div>
          </div>
        )}
        {atab==="bookings"&&(
          <div style={{padding:"12px 0"}}>
            {/* Booked: this tab is the trip, not a list of things to book.
                The "To book" list, the booking button and the "how to book
                it" pills under each row all go — every one of them would be
                telling somebody to do what is done. What it cost and the
                calendar file take their place, once, at the top. */}
            {booked&&<BookedTripHead plan={plan} funding={funding} bookings={planBookings} solo={soloTrip} toast={toast}/>}
            {/* Everything that has to be booked for this trip, in one list,
                each with where it stands. Reach's lines are ticked when their
                booking is confirmed; yours when you say so, and you can take
                that back. Nothing else on this page offers the same buttons. */}
            {tracker.total>0&&!booked&&(
              <div style={{padding:"4px 20px 14px"}}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:8}}>
                  <div className="sl">To book</div>
                  <span style={{fontSize:13,fontWeight:600,color:tracker.done===tracker.total?C.green:C.t2}}>
                    {tracker.done} of {tracker.total} done
                  </span>
                </div>
                <div className="pb-t" style={{marginBottom:10}}><div className="pb-f" style={{width:`${(tracker.done/tracker.total)*100}%`,background:C.green}}/></div>
                <div style={{background:C.s2,borderRadius:14,padding:"4px 14px",border:`1px solid ${C.border}`}}>
                  {tracker.items.map((t,i)=>{
                    const item=t.line;
                    // A table: what Reach will do with it, and doing it, in
                    // place of the hand-off buttons it used to get.
                    // A line somebody has said they booked is done, and stays
                    // done: Reach offering to book it again would be a second table.
                    const found=item.type==="restaurant"?tableFor(tables.list,{itemId:item.id}):null;
                    const table=found&&!(t.done&&found.open)?found:null;
                    return(
                      <div key={item.id||i} style={{padding:"11px 0",borderTop:i?`1px solid ${C.border}`:"none"}}>
                        <div style={{display:"flex",gap:10,alignItems:"flex-start"}}>
                          <span style={{fontSize:16,lineHeight:1.2,color:t.done?C.green:C.t3}}>{t.done?"✓":"○"}</span>
                          <div style={{flex:1,minWidth:0}}>
                            <div style={{fontSize:13,color:C.t1,lineHeight:1.4}}>{item.title}</div>
                            {/* What Reach actually found for this line — the hotel by
                                name, the airline and route — and what it costs. The
                                line itself only ever says "7 nights in Puerto Vallarta". */}
                            {t.who==="reach"&&!table&&(()=>{
                              const b=planBookings.find(b=>b.itinerary_item_id===item.id&&b.status!=="failed"&&b.status!=="cancelled");
                              if(!b||!b.detail)return null;
                              return(
                                <>
                                  <div style={{fontSize:12,color:C.t2,marginTop:3,lineHeight:1.4}}>
                                    {b.detail}{b.price_cents>0?` · ${usd(b.price_cents)}${b.status==="confirmed"?"":b.status==="quoted"?" · held, not booking yet":" quoted"}`:""}
                                  </div>
                                  <div><HoldToggle bookingId={b.id} status={b.status} toast={toast} onChanged={refreshBookings}/></div>
                                </>
                              );
                            })()}
                            <div style={{fontSize:11,color:C.t3,marginTop:2}}>
                              {[item.time,
                                // A table says where it stands itself, below.
                                table?null:t.who==="reach"?(t.done?"Booked by Reach":(plan.status==="approved"?"Reach books this — Book everything below":"Reach books this once you lock the plan in")):(t.done?(item.type==="restaurant"?"Table reserved":"Sorted"):"You book this"),
                                item.cost_cents>0?`about $${Math.round(item.cost_cents/100)} a person, estimate`:null].filter(Boolean).join(" · ")}
                            </div>
                            {table
                              ?<TableReserve entry={table} planId={planId} solo={soloTrip} toast={toast} onChanged={tablesChanged} makeRow={makeTableRow}
                                onMarkLine={async(itemId)=>{const row=(plan.itinerary||[]).find(r=>r.id===itemId);if(row)await markGot(row);}}/>
                              :t.who==="you"&&!t.done&&<ItemActions item={item} markGot={markGot} tight city={plan?.destinationCity||plan?.destination}/>}
                            {/* One Change per line on this tab: here for a line
                                in the list to book, on the day below otherwise. */}
                            {!t.done&&<ChangeLink item={item}/>}
                            {!t.done&&<LineSuggestions planId={planId} item={item} list={suggestionsFor(item)} canApply={suggestions.canApply}
                              toast={toast} onList={setLineSuggestions} onSwapped={lineSwapped}/>}
                            {t.who==="you"&&t.done&&!table?.manage&&(
                              <button onClick={()=>unmarkGot(item)}
                                style={{background:"none",border:"none",padding:"4px 0 0",color:C.t3,fontSize:11.5,cursor:"pointer",textDecoration:"underline"}}>
                                Not booked after all
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            <div style={{padding:"0 20px"}}>
              {/* A trip that has started cannot be booked ahead of itself.
                  This offered "Book everything" on a trip five days into its
                  own dates; pressing it reached a hotel provider and came
                  back "No rates available", which is true and is a strange
                  way to find out. The dates are on the plan and nothing in
                  the booking path had ever looked at them. */}
              {plan.status==="approved"&&timing&&timing!=="upcoming"&&(
                <div style={{marginBottom:10,padding:"12px 14px",background:C.s2,
                  border:`1px solid ${C.border}`,borderRadius:14,fontSize:12.5,
                  color:C.t2,lineHeight:1.5}}>
                  {timing==="on_now"
                    ?"This trip is happening now, so there is nothing left to book ahead. Anything still open is in the list above."
                    :"This trip has finished."}
                </div>
              )}
              {plan.status==="approved"&&timing!=="over"&&!nothingToBuy&&!booked&&(
                <>
                  <button className="bp" style={{marginBottom:6}} onClick={()=>push("checkout",{planId,groupId})}>
                    {/* The server's figure is this person's share, not a
                        per-head price: somebody who joined after the flight
                        was bought pays nothing towards it, so "each" was
                        false the moment shares differed. */}
                    {timing==="on_now"?"Open the booking list →":bookEverythingLabel({funding,estimateCents,solo:soloTrip})}
                  </button>
                  {/* The biggest commitment in the app used to be a button
                      with no number on it. People do not press those. Say
                      what it covers and that nothing moves until they say so. */}
                  <div style={{fontSize:11.5,color:C.t3,textAlign:"center",marginBottom:10,lineHeight:1.5}}>
                    {reachBookable>0
                        ?`${plural(reachBookable,"booking","bookings")} Reach handles. You'll see every one before anything is charged.`
                        :"You'll see everything before anything is charged."}
                  </div>
                </>
              )}
            </div>
            {plan.itinerary.length===0?(
              <div style={{padding:"40px 20px",textAlign:"center"}}>
                <div style={{fontSize:40,marginBottom:12}}>{loadFailed?"⚠️":"📋"}</div>
                <div style={{fontSize:16,fontWeight:600,color:C.t1,marginBottom:6}}>
                  {loadFailed?"Couldn't load this plan":"No itinerary yet"}
                </div>
                <div style={{fontSize:13,color:C.t2,marginBottom:20,lineHeight:1.55}}>
                  {loadFailed
                    ?"Your days may already be saved. Check your connection and reopen this plan."
                    :!votingOpen&&prefs
                      // Promising twenty seconds and then refusing is the
                      // worst version of this screen. The plan is not
                      // written until everyone has said what they want, so
                      // say that here rather than after the tap.
                      // What waits on the answers, said for this plan: the
                      // ideas on a plan still finding its place, the evening
                      // on a night out, the days on a trip.
                      ?`${daysWait.sentence||"We're waiting on the rest of the group."} ${plan.destStyle==="undecided"
                        ?plan.hasIdeas?"The vote on the ideas opens once everyone's in."
                        :`The ${nightPlan?"ideas for the night":"trip ideas"} are found once everyone's in, so they're built from every answer.`
                        :nightPlan
                          ?"We plan the evening once everyone's in, so nobody's night is planned around half the answers."
                          :"We write the days once everyone's in, so nobody's trip is planned around half the answers."}`
                      // No place yet, no days: the days are planned around
                      // a place, so the next step is finding where. This
                      // offered "Plan my days for me" on "Where next?",
                      // and named the placeholder as if it were the trip.
                      // Where the ideas are already found, the step is
                      // picking one — as the Overview's card says — and
                      // "find them first" would be untrue.
                      :plan.destStyle==="undecided"
                        ?plan.hasIdeas
                          ?`The ${nightPlan?"ideas for the night":"trip ideas"} for ${planCalled(plan)} are ready. ${soloTrip?"Pick the one you want":"Vote on the one you want"}, then the ${nightPlan?"evening is":"days are"} planned around ${soloTrip?"it":"the one that's picked"}.`
                          :`Where ${planCalled(plan)} goes isn't picked yet, so there's ${nightPlan?"no evening":"no days"} to plan. Find the ${nightPlan?"ideas for the night":"trip ideas"} first, then the ${nightPlan?"evening is":"days are"} planned around the one ${soloTrip?"you pick":"you all pick"}.`
                        :`Give us twenty seconds and we'll write the plan for ${planCalled(plan)} — where to eat, what it costs, which places only take cash. Or do it yourself, if that's the fun bit for you.`}
                </div>
                {!loadFailed&&plan.destStyle==="undecided"&&plan.hasIdeas&&(
                  // The same step as the next-step card's "See them →": the
                  // ideas, to vote on or pick from — never found again.
                  <button className="bp" onClick={()=>push("groupTrip",{planId,groupId})} style={{marginBottom:10}}>
                    See them →
                  </button>
                )}
                {!loadFailed&&plan.destStyle==="undecided"&&!plan.hasIdeas&&!(!votingOpen&&prefs)&&(
                  // The same step as the next-step card's "Find them →".
                  // Not while the answers are still coming: the copy above
                  // says the ideas wait on them.
                  <button className="bp" onClick={()=>push("groupTrip",{planId,groupId,find:"1"})} style={{marginBottom:10}}>
                    Find them →
                  </button>
                )}
                {!loadFailed&&plan.destStyle!=="undecided"&&(
                  <>
                    {plan.type!=="restaurant"&&plan.endDate&&plan.endDate!==plan.startDate&&(
                      <label style={{display:"flex",alignItems:"center",gap:10,minHeight:44,fontSize:13,color:C.t1,marginBottom:6,cursor:"pointer"}}>
                        <input type="checkbox" checked={homeDay} onChange={e=>setHomeDay(e.target.checked)} style={{width:20,height:20}}/>
                        <span>Plan the day {soloTrip?"you leave":"you all leave"} too <span style={{color:C.t2}}>— fitted to the flight home, or a light morning if there isn't one</span></span>
                      </label>
                    )}
                    <button className="bp" disabled={building||(!votingOpen&&!!prefs)} onClick={buildItinerary} style={{marginBottom:10}}>
                      {building?"Building your days…":(!votingOpen&&prefs)?"Waiting on the group":buildError?.retry?"↻ Try again":"✨ Plan my days for me"}
                    </button>
                    {!building&&<BuildNote e={buildError} night={plan.type==="restaurant"}
                      onAnswer={()=>push("planPrefs",{planId,groupId})} style={{marginBottom:10}}/>}
                    <button className="bs" onClick={()=>push("editItinerary",{planId,groupId})}>I'll do it myself</button>
                  </>
                )}
              </div>
            ):(
              <>
                {/* An evening is the plan; the day around it is an offer.
                    Generation returns both and only the evening is on the
                    itinerary, so somebody who wanted a drink with a friend
                    gets a drink with a friend — and somebody who wants more
                    can ask for it. Added once, then the button is gone,
                    because after that it is simply their plan. */}
                {(plan.dayOffer||[]).length>0&&(
                  <div style={{padding:"0 20px 12px"}}>
                    <button className="bs" onClick={()=>{
                      const extra=plan.dayOffer||[];
                      updateGroup(groupId,g=>({...g,plans:g.plans.map(pp=>pp.id===planId
                        ?{...pp,itinerary:[...extra,...(pp.itinerary||[])],dayOffer:[]}:pp)}));
                      if(saveItineraryToServer)saveItineraryToServer(planId,[...extra,...(plan.itinerary||[])]);
                      toast("Added to your day");
                    }}>
                      ☀️ Let's make a day of it
                    </button>
                    <div style={{fontSize:11.5,color:C.t3,marginTop:6,lineHeight:1.5}}>
                      {(plan.dayOffer||[]).length} more{" "}
                      {(plan.dayOffer||[]).length===1?"thing":"things"} nearby, earlier the same day —
                      {" "}{(plan.dayOffer||[]).map(d=>String(d.title).split(/[,.]/)[0]).join(" · ")}
                    </div>
                  </div>
                )}
                {/* On the trip itself, the day you are having should not take
                    a scroll to find. Only shown while the trip is running —
                    there is no "today" on a plan for March. */}
                {itineraryDays(plan.itinerary,plan.startDate).some(d=>d.isToday)&&(
                  <div style={{padding:"0 20px 10px"}}>
                    <button className="bs" onClick={()=>{
                      const day=itineraryDays(plan.itinerary,plan.startDate).find(d=>d.isToday);
                      const el=day&&document.getElementById(`itin-${day.key}`);
                      if(el)el.scrollIntoView({behavior:"smooth",block:"start"});
                    }}>Jump to today ↓</button>
                  </div>
                )}
                {itineraryDays(plan.itinerary,plan.startDate).map(day=>(
                  <div key={day.key} id={`itin-${day.key}`}>
                    <div style={{display:"flex",alignItems:"baseline",gap:8,flexWrap:"wrap",
                      padding:"14px 20px 8px",background:day.isToday?C.accentDim:"transparent"}}>
                      <div style={{fontFamily:"var(--font-display)",fontSize:20,
                        color:day.isPast&&!day.isToday?C.t3:C.t1}}>{day.label}</div>
                      {day.dateLabel&&<div style={{fontSize:12,color:C.t3}}>{day.dateLabel}</div>}
                      {day.isToday&&<span className="pill pill-a" style={{fontSize:10}}>Today</span>}
                    </div>
                {/* In the order the day happens, once it is the trip. */}
                {(booked?inTimeOrder(day.items):day.items).map((item,i)=>(
                  <div key={i} className="it-item">
                    <div className="it-time">{(item.time||"").replace(/^Day \d+ · /,"")}</div>
                    <div className="it-lc">
                      <div className={`it-dot ${item.filled?"fi":""}`}/>
                      {i<day.items.length-1&&<div className="it-cn"/>}
                    </div>
                    <div className="it-cont">
                      <div style={{display:"flex",alignItems:"center",gap:6}}><span>{tIc[item.type]||"📌"}</span><div className="it-tt">{item.title}</div></div>
                      {/* The slot's own tip. A 💡 line saved before
                          2026-09-25 is the day's tip pinned to this row, and
                          is not shown as this place's description. */}
                      <div className="it-sb">{itemNote(item.sub)}</div>
                      {/* The place or act this line names, from the row it
                          cited or the listing that sold the ticket. A box of
                          fixed height, so a picture loading late moves
                          nothing; gone entirely if it will not load. */}
                      <PhotoFrame src={item.venue_image_url&&item.venue_image_credit?item.venue_image_url:null}
                        alt={photoAlt(item.venue_image_of,item.title)}>{({ok,img})=>ok?(
                        <div style={{marginTop:8,maxWidth:360}}>
                          <div style={{height:120,position:"relative",overflow:"hidden",borderRadius:10,background:C.s2}}>{img}</div>
                          <PhotoCredit credit={item.venue_image_credit} link={item.venue_image_link} style={{marginTop:3}}/>
                        </div>
                      ):null}</PhotoFrame>
                      {/* Reach books what it can. For the rest, the practical
                          details belong here rather than at the door. */}
                      {(item.booking_mode||item.payment_note)&&(
                        <div style={{display:"flex",flexWrap:"wrap",gap:6,marginTop:6}}>
                          {/* Reach does not take a table. The member does, on
                              their own account and their own card, because
                              that is where their card's dining benefits live
                              — Amex on Resy, Chase on OpenTable. A row that
                              said "Reach will book this" over a restaurant
                              was promising something the app has never done
                              and cannot do.
                              A flight or a hotel is different: those it
                              genuinely books. */}
                          {/* A ticketed event says what it is, not what to
                              do — the button underneath is what to do, and
                              "Reserve ahead" above a ticket link is two
                              instructions for one action. */}
                          {booked?null:item.type==="event"&&item.venue_website
                            ?<span className="pill pill-a">Ticketed — buy from the seller</span>
                            :<>
                          {item.booking_mode==="reach"&&(
                            item.type==="restaurant"
                              ?<span className="pill pill-a">You book it — we'll show you how</span>
                              :<span className="pill pill-p">Reach will book this</span>
                          )}
                          {/* Only where there is something to reserve with.
                              Six lines in the table carry "ahead" with no
                              venue, no website and no number — among them
                              "Flight home." and "Head to the airport or next
                              stop" — and each one printed "Reserve ahead"
                              over nothing to press. A plan that tells you to
                              book something and cannot say what or where is
                              the same fault as a table it wanted and gave
                              you no way to get. */}
                          {/* "Yours to book", not "Reserve ahead".
                              "Reserve ahead" is a claim about the venue's
                              policy, and nothing here has checked it. Pasta
                              Jay's in Moab is walk-in only and the plan said
                              reserve ahead; Vic's Italian takes no
                              reservations at all and the plan said the same.
                              The column that would settle it —
                              discovery_venues.reservation_platform — is in a
                              migration that has not been run, so at present
                              the honest answer for every one of them is that
                              this is the traveller's to sort and here is
                              their site.
                              When that migration lands, a venue we know
                              takes bookings can say so again. */}
                          {item.booking_mode==="ahead"&&(item.venue_name||item.venue_website||item.venue_phone)&&(
                            <span className="pill pill-a">Yours to book</span>
                          )}
                          </>}
                          {item.booking_mode==="walk_in"&&(
                            <span className="pill pill-m">Just turn up</span>
                          )}
                        </div>
                      )}
                      {/* How they take a table, where we have actually found
                          out. A number is a fact we hold; "call ahead" with no
                          number is our uncertainty handed to somebody to
                          resolve at the door, so it is not said. */}
                      {/* A ticket is bought from whoever sells it. Reach
                          cannot sell one, and the honest complete answer is
                          to hand somebody straight to the page that can —
                          not "Reserve ahead" with nothing behind it, which
                          is what a concert used to get. The price is
                          whatever the seller says; we do not restate it. */}
                      {/* What is actually on there, in the venue's own
                          words, read off their own page. This is the most
                          useful thing we hold about a place — it is a real
                          reason to be somewhere on a particular night — and
                          it is shown rather than left to whether the
                          sentence above happened to mention it. If we do not
                          tell somebody there is a quiz on Wednesday, they
                          do not know, and they cannot invite anybody to it. */}
                      {item.venue_note&&(
                        <div style={{display:"flex",gap:6,marginTop:6,fontSize:12,lineHeight:1.5,color:C.t2}}>
                          <span style={{flexShrink:0}}>🗓️</span>
                          <span>
                            {item.venue_note}
                            {item.venue_note_credit&&(
                              <a href={item.venue_note_credit} target="_blank" rel="noopener noreferrer"
                                style={{color:C.accentText,marginLeft:6,textDecoration:"none"}}>source →</a>
                            )}
                          </span>
                        </div>
                      )}
                      {/* One definition, in ItemActions. The Budget tab
                          lists these same items and had no way to act on any
                          of them; it renders this now, so the two cannot
                          drift apart the way hand-written field lists in this
                          file have three times. */}
                      {booked&&!(trackedOf(item)&&!trackedOf(item).done)
                        ?<>
                          <BookedRowFacts item={item} booking={bookingFor(item,planBookings)} tracked={trackedOf(item)}
                            city={plan?.destinationCity||plan?.destination} onUndo={unmarkGot}
                            quietDone={item.type==="restaurant"&&tableFor(tables.list,{itemId:item.id})?.open===false}
                            reachHasIt={item.type==="restaurant"&&!!tableFor(tables.list,{itemId:item.id})?.manage}/>
                          {/* Where the table's confirmation came from, and the
                              way to change or cancel it there. */}
                          {item.type==="restaurant"&&tableFor(tables.list,{itemId:item.id})?.open===false&&(
                            <TableReserve entry={tableFor(tables.list,{itemId:item.id})} planId={planId} solo={soloTrip} toast={toast} onChanged={tablesChanged}/>
                          )}
                        </>
                        :trackedOf(item)&&!booked
                        ?<div style={{fontSize:11.5,marginTop:6,fontWeight:600,color:trackedOf(item).done?C.green:C.accentText}}>
                          {trackedOf(item).done?"✓ Done":"In your list to book above ↑"}
                        </div>
                        :<ItemActions item={item} markGot={markGot} city={plan?.destinationCity||plan?.destination}/>}
                      {!trackedOf(item)&&<ChangeLink item={item}/>}
                      {!trackedOf(item)&&<LineSuggestions planId={planId} item={item} list={suggestionsFor(item)} canApply={suggestions.canApply}
                        toast={toast} onList={setLineSuggestions} onSwapped={lineSwapped}/>}
                      {/* A real payment note runs to a sentence — "cards at the
                          restaurant, cash only for drinks and cover" — so it is
                          a line, not a pill. Cash-only gets the warm colour
                          because it is the one that ruins an evening. */}
                      {item.payment_note&&(
                        <div style={{display:"flex",gap:6,marginTop:6,fontSize:12,lineHeight:1.5,
                          color:/cash only/i.test(item.payment_note)?C.amber:C.t2}}>
                          <span style={{flexShrink:0}}>{/cash only/i.test(item.payment_note)?"💵":"💳"}</span>
                          <span>{item.payment_note}</span>
                        </div>
                      )}
                      {/* Whose wish this answers. The itinerary is written
                          from what each member said about this trip, and
                          without this it could answer somebody and never
                          tell them — the plan reads like a guidebook rather
                          than like their trip. */}
                      {item.because&&(
                        <div style={{display:"flex",gap:6,marginTop:6,fontSize:12,lineHeight:1.5,color:C.accentText}}>
                          <span style={{flexShrink:0}}>›</span>
                          <span>{item.because}</span>
                        </div>
                      )}
                      {item.conf&&!booked&&<div className="it-cf">✓ Confirmed · {item.conf}</div>}
                    </div>
                  </div>
                ))}
                  </div>
                ))}
                <div style={{padding:"14px 20px",display:"flex",flexDirection:"column",gap:8}}>
                  {/* A plan is only useful on the day if it is somewhere you
                      can find it without signal. */}
                  <button className="bs" disabled={emailing} onClick={async()=>{
                    if(emailing)return;
                    if(isTempId(planId)){toast("This trip is still saving — try again in a moment");return;}
                    setEmailing(true);
                    try{
                      const r=await fetch(`/api/plans/${planId}/itinerary/email`,{
                        method:"POST",headers:{"Content-Type":"application/json"},
                        body:JSON.stringify({everyone:(group.memberIds||[]).length>1}),
                      });
                      const d=await r.json().catch(()=>({}));
                      if(!r.ok)throw new Error(d.error||"Couldn't send that");
                      toast(d.sent>1?`Sent to all ${d.sent} of you 📬`:"Sent to your inbox 📬");
                    }catch(e){
                      console.error("[planDetail] itinerary email failed",e);
                      toast(e.message);
                    }
                    setEmailing(false);
                  }}>{emailing?"Sending…":(group.memberIds||[]).length>1?"📬 Email this to everyone":"📬 Email this to me"}</button>
                  <button className="bs" onClick={()=>push("editItinerary",{planId,groupId})}>+ Add or edit items</button>
                  <OsmCredit style={{padding:"4px 0 0"}}/>
                </div>
              </>
            )}

          </div>
        )}
        {/* A group trip's saved ideas: every member sees the same ones,
            votes here, and most votes wins (TripIdeas). */}
        {atab==="vote"&&plan.hasIdeas&&(
          <div style={{padding:"16px 0"}}>
            <TripIdeas planId={planId} groupId={groupId} group={group} plan={plan} toast={toast} um={um}
              updateGroup={updateGroup} refreshGroup={refreshGroup} saveItineraryToServer={saveItineraryToServer}
              departure={departure}
              onRegenerate={()=>push("groupTrip",{groupId,planId,regenerate:true})}
              onPicked={()=>setAtab("overview")}/>
          </div>
        )}
        {atab==="vote"&&!plan.hasIdeas&&plan.options.length>0&&(
          <div style={{padding:"16px 20px"}}>
            {/* What is being voted on. On a plan whose place is set, it is
                which plan for that place — not "Where should we go?". */}
            <div className="pt" style={{fontSize:22,marginBottom:6}}>
              {voteHeading({night:nightPlan,undecided:plan.destStyle==="undecided",city:plan.destinationCity})}
            </div>
            {/* Closed until everyone has answered: that is said first, with
                who it waits on — "you" when it is the reader, with the way
                to answer — and the options below are greyed. The tally and
                the vote faces were shown over a vote nobody could cast. */}
            {!votingOpen&&prefs&&(
              <div style={{margin:"6px 0 14px",padding:"12px 14px",background:voteWait.mine?C.accentDim:C.amberDim,
                border:`1px solid ${voteWait.mine?C.accentText:C.amber}`,borderRadius:14}}>
                <div style={{fontSize:13,color:C.t1,fontWeight:600,marginBottom:8,lineHeight:1.5}}>
                  {voteWait.sentence||"Votes open when everyone's in"}
                </div>
                {voteWait.mine&&(
                  <>
                    <div style={{fontSize:12.5,color:C.t2,lineHeight:1.55,marginBottom:10}}>
                      The same questions everyone going answers, about this {nightPlan?"night out":"trip"} only. Your profile stays as it is.
                    </div>
                    <button className="bp" style={{marginBottom:10}} onClick={()=>push("planPrefs",{planId,groupId})}>
                      Say what you want from this {nightPlan?"night out":"trip"}
                    </button>
                  </>
                )}
                {/* Who has had their say. A yes or a no and a name — never
                    what anybody answered, which is theirs. */}
                <div style={{display:"flex",flexWrap:"wrap",gap:6}}>
                  {prefs.members.map(m=>(
                    <span key={m.userId} style={{fontSize:11,fontWeight:600,padding:"3px 10px",borderRadius:20,
                      background:m.ready?"rgba(16,185,129,.15)":"rgba(255,255,255,.08)",
                      color:m.ready?C.green:C.t2}}>
                      {m.ready?"✓ ":""}{m.userId===me?"You":(m.name.trim().split(/\s+/)[0]||"Someone")}{m.ready?"":" · waiting…"}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {votingOpen&&(()=>{
              // Said as the group's decision, not the organiser's, so nobody
              // has to carry the choice on their own.
              const ranked=Object.entries(plan.votes||{}).filter(([,v])=>v>0).sort((a,b)=>b[1]-a[1]);
              const tied=ranked.length>1&&ranked[1][1]===ranked[0][1]?ranked.filter(x=>x[1]===ranked[0][1]).map(x=>x[0]):[];
              const everyone=totalV>=plan.participants.length;
              const open=plan.status==="voting";
              const orgName=voteView?.organiser?.name||String(um?.[plan.createdBy]?.name||"").trim().split(/\s+/)[0]||null;
              const tie=everyone&&open?tieWords({tied,organiserIsMe:organiserHere,organiserName:orgName}):null;
              return(
                <>
                  <div style={{fontSize:13,color:C.t2,marginBottom:18,lineHeight:1.55}}>
                    {!open&&plan.options.length===1
                      ?`The group is going with ${plan.options[0]}.`
                      :tie
                      ?tie
                      :everyone
                      ?(!ranked.length?"Everyone's voted.":`The group picked ${ranked[0][0]} — ${ranked[0][1]} of ${plan.participants.length}.`)
                      :plan.participants.length-totalV===1
                        ?"One vote away."
                        :`${totalV} of ${plan.participants.length} voted.`}
                  </div>
                  {/* The tie is the organiser's to settle, between the tied
                      options only. Picking one locks the plan in with it. */}
                  {tie&&organiserHere&&(
                    <div style={{display:"flex",flexDirection:"column",gap:8,marginBottom:18}}>
                      {tied.map(opt=>(
                        <button key={opt} className="bp" disabled={!!voteBusy||loading} onClick={()=>settleTie(opt)}>
                          {voteBusy===opt?"Settling…":`Go with ${opt}`}
                        </button>
                      ))}
                    </div>
                  )}
                  {/* A plan could sit needing one vote for a week with no way
                      to tell anyone. One face each, ✓ voted or grey: a grey
                      face nudges that person, and the organiser can remind
                      everyone. */}
                  {!everyone&&open&&!soloTrip&&(
                    <div style={{marginBottom:18}}>
                      <WaitFaces planId={planId} kind="vote" um={um} toast={toast} organiser={organiserHere} rev={totalV}/>
                    </div>
                  )}
                </>
              );
            })()}
            {/* What moving the dates would disturb, read before it happens
                rather than discovered afterwards. Each line names who has to
                act: a table booked on somebody's own account can only be
                moved by them, on that platform. */}
            {dateChange&&(
              <div style={{margin:"0 0 12px",padding:"14px",background:C.amberDim,
                border:`1px solid ${C.amber}`,borderRadius:14}}>
                <div style={{fontSize:13.5,color:C.t1,fontWeight:600,marginBottom:6}}>
                  Moving to {formatDates(dateChange.start,dateChange.end)}
                </div>
                {dateChange.outOf>0&&(
                  <div style={{fontSize:12.5,color:C.t2,marginBottom:8}}>
                    These dates work for {dateChange.worksFor} of {dateChange.outOf}.
                  </div>
                )}
                {(dateChange.consequences||[]).map((line,i)=>(
                  <div key={i} style={{display:"flex",gap:7,marginBottom:5}}>
                    <span style={{color:C.amber,flexShrink:0,fontSize:12}}>•</span>
                    <span style={{fontSize:12.5,color:C.t2,lineHeight:1.5}}>{line}</span>
                  </div>
                ))}
                <div style={{display:"flex",gap:8,marginTop:10}}>
                  <button className="bp" style={{flex:1}} disabled={savingDates}
                    onClick={()=>moveDates(dateChange.start,dateChange.end,{confirmed:true})}>
                    {savingDates?"Moving…":"Move them anyway"}
                  </button>
                  <button className="bs" style={{flex:1}} disabled={savingDates}
                    onClick={()=>setDateChange(null)}>
                    Leave the dates
                  </button>
                </div>
              </div>
            )}
            {plan.options.map(opt=>{
              const v=plan.votes[opt]||0; const pct=totalV>0?(v/totalV)*100:0; const mine=myVote===opt;
              // Counted as trip ideas count them: how many, never whose.
              const x=vetoCounts[opt]||0;
              const vetoed=myVetoes.includes(opt);
              const canVote=votingOpen&&plan.status==="voting";
              return(
                <div key={opt} style={{background:mine?C.accentDim:C.s2,border:`2px solid ${mine?C.accentText:C.border}`,borderRadius:16,padding:16,marginBottom:10,opacity:votingOpen?1:.55,transition:"all .15s"}}>
                  <div style={{display:"flex",justifyContent:"space-between",marginBottom:8,gap:10}}>
                    <div style={{fontFamily:"var(--font-display)",fontSize:20,color:C.t1,minWidth:0}}>{opt}</div>
                    <div style={{fontSize:13,fontWeight:600,color:mine?C.accentText:C.t2,flexShrink:0}}>
                      {v} vote{v!==1?"s":""}{x>0?` · ${plural(x,"veto","vetoes")}`:""}
                    </div>
                  </div>
                  <div className="pb-t" style={{marginBottom:10}}><div className="pb-f" style={{width:`${pct}%`}}/></div>
                  {/* Closed: the box above already says who it waits on, once —
                      the greyed card says the rest. A line on every card
                      repeated it (no redundancy). */}
                  {!votingOpen?null:canVote?(
                    <div style={{display:"flex",gap:8}}>
                      {voteView?.vetoesAvailable&&!mine&&(
                        <button disabled={!!voteBusy} onClick={()=>vetoOption(opt,!vetoed)}
                          style={{flex:1,padding:"10px 8px",borderRadius:12,border:"1px solid rgba(239,68,68,.4)",
                            background:vetoed?"rgba(239,68,68,.18)":"rgba(239,68,68,.08)",color:C.red,fontSize:13,fontWeight:600,
                            cursor:voteBusy?"default":"pointer"}}>
                          {voteBusy===opt?"…":vetoed?"Vetoed · undo":"Veto"}
                        </button>
                      )}
                      {/* Not beside your own veto — "Vetoed · undo" is the way back. */}
                      {!vetoed&&<button disabled={!!voteBusy||mine} onClick={()=>castVote(opt)}
                        style={{flex:1,padding:"10px 8px",borderRadius:12,border:"1px solid "+(mine?C.accentText:C.border),
                          background:mine?C.accentDim:"none",color:mine?C.accentText:C.t2,fontSize:13,fontWeight:600,
                          cursor:voteBusy||mine?"default":"pointer"}}>
                        {mine?"✓ Your vote":myVote?"Change vote to this":"Vote for this"}
                      </button>}
                    </div>
                  ):mine?(
                    <div style={{fontSize:12,color:C.accentText,fontWeight:500}}>✓ Your vote</div>
                  ):null}
                </div>
              );
            })}
            {myVote&&votingOpen&&plan.status==="voting"&&<div style={{fontSize:12,color:C.t3,textAlign:"center",marginTop:4,lineHeight:1.5}}>Your vote is in. You can change it until the vote closes.</div>}
          </div>
        )}
        {atab==="budget"&&(
          <div style={{padding:"16px 20px"}}>
            <div style={{background:C.accentDim,border:`1px solid ${C.accentBorder}`,borderRadius:20,padding:20,marginBottom:18,textAlign:"center"}}>
              <div style={{fontSize:12,color:C.accentText,textTransform:"uppercase",letterSpacing:".08em",marginBottom:6}}>Budget per person</div>
              <div style={{fontFamily:"var(--font-display)",fontSize:44,color:C.t1}}>${plan.budget.toLocaleString()}</div>
              <div style={{fontSize:12,color:C.t2,marginTop:4}}>{soloTrip?"Travelling on your own":`${plural(plan.participants.length,"traveller")} total`}</div>
            </div>
            {/* Itemised from the plan itself. This was a percentage split of
                the budget — flights 28%, accommodation 34% — which told you
                nothing about the trip you are actually taking. Fixed costs are
                the ones Reach books and commits to; variable costs are what
                you spend on the day, and are estimates by nature. Keeping them
                apart is the honest way to show a number somebody will budget
                against. */}
            {(()=>{
              const items=plan.itinerary||[];
              const money=c=>`$${Math.round((c||0)/100).toLocaleString()}`;
              // Flights and beds are itinerary items like anything else, so
              // this reads from one place and survives a reload.
              // `sub` is never a description of the item. itineraryRows puts
              // the day's title on the morning slot and the day's insider tip
              // on the evening one, so a seafood dinner was captioned "Mesa
              // Arch at sunrise means a crowd of photographers…" — a tip
              // about a different thing entirely, printed as if it described
              // the line being charged for. When it happens is the useful
              // fact on a cost line anyway.
              // `it` carries the whole item through. This mapped to four
              // fields and dropped the rest, so a tab that lists the places
              // you have to book yourself printed their names and prices and
              // not the website or phone number sitting on the same row.
              // Not what you came off: the flight you are driving instead
              // of, a dinner you sit out. "What you're in for" leaves them
              // out of your trip, and this is your budget too.
              const priced=share?.costs||share?.items;
              const youreOff=linesYoureOff(planBookings,priced);
              // Yours and everybody's, from the booking rows' own party and
              // who is on each (lib/budget.ts lineCosts): a flyer's share is
              // the fare split among those flying, a driver's is nothing,
              // and "altogether" is the party price — never the per-person
              // fare times every head.
              const costs=lineCosts(items,planBookings,priced,plan.participants.length||1);
              // Priced from the line or from its booking rows — one split,
              // so this tab and checkout cannot disagree (UX F08-01). A
              // quoted hotel used to sit under "priced when you book" here
              // while checkout charged for it.
              const heads=plan.participants.length||1;
              const split=budgetSplit(items,costs,youreOff,heads);
              const notYours=split.notYours;
              const fixed=split.fixed.map(f=>({l:f.line.title,d:f.line.time,c:f.c,g:f.g,it:f.line}));
              // Everything you pay for yourself, as it happens.
              const variable=split.variable.map(v=>({l:v.line.title,d:v.line.time,c:v.c,pay:v.line.payment_note,it:v.line}));
              // Bookable and not yet priced, on the line or on any booking
              // row. Inventing a price for where somebody sleeps is exactly
              // the thing this app does not do, so these are named with no
              // number.
              const unpriced=split.unpriced.map(i=>({l:i.title,d:i.time,it:i}));
              const {fixedTotal,varTotal,altogether}=split;

              if(!fixed.length&&!variable.length&&!unpriced.length&&!notYours.length)return(
                <div style={{fontSize:13,color:C.t2,lineHeight:1.6,padding:"4px 0 8px"}}>
                  {/* The days are on the Book tab — there has been no Itinerary
                      tab since the rail — and a night out is one evening. */}
                  {nightPlan
                    ?"Costs appear here once the evening has a plan. Build it on the Book tab and each stop gets an estimate."
                    :"Costs appear here once this trip has a day-by-day plan. Build it on the Book tab and each line gets an estimate."}
                </div>
              );

              const Section=({title,note,rows,total,tone})=>(
                <div style={{marginBottom:18}}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:4}}>
                    <span style={{fontSize:13.5,fontWeight:600,color:C.t1}}>{title}</span>
                    <span style={{fontSize:14,fontWeight:700,color:tone}}>{money(total)}</span>
                  </div>
                  <div style={{fontSize:11.5,color:C.t3,lineHeight:1.5,marginBottom:10}}>{note}</div>
                  {rows.map((r,i)=>(
                    <div key={i} style={{display:"flex",justifyContent:"space-between",gap:12,
                      padding:"7px 0",borderTop:i?`1px solid ${C.border}`:"none"}}>
                      <div style={{minWidth:0}}>
                        <div style={{fontSize:13,color:C.t1,lineHeight:1.35}}>{r.l}</div>
                        {r.d&&<div style={{fontSize:11,color:C.t3,marginTop:1}}>{r.d}</div>}
                        {r.pay&&/cash only/i.test(r.pay)&&(
                          <div style={{fontSize:11,color:C.amber,marginTop:2}}>💵 {r.pay}</div>
                        )}
                        {/* The way to sort it out, on the tab that tells you
                            what it costs. "Cash only" above is a fact that
                            asks somebody to do something; until now this
                            screen stated it and offered nothing to do. */}
                        <ItemActions item={r.it} markGot={markGot} tight city={plan?.destinationCity||plan?.destination}/>
                      </div>
                      <div style={{fontSize:13,color:C.t2,flexShrink:0,fontVariantNumeric:"tabular-nums"}}>{money(r.c)}</div>
                    </div>
                  ))}
                </div>
              );

              return(
                <>
                  {fixed.length>0&&(
                    <Section title="Reach will book these" tone={C.accentText}
                      note="Committed once the group funds the trip. You pay this through Reach and it is done."
                      rows={fixed} total={fixedTotal}/>
                  )}
                  {notYours.length>0&&(
                    <div style={{fontSize:11.5,color:C.t3,lineHeight:1.5,margin:"-8px 0 18px"}}>
                      Not in your budget: {notYours.map(i=>i.title).join(", ")} — you're not in for {notYours.length===1?"it":"them"}.
                    </div>
                  )}
                  {/* Named, with no number, because there is not a true one
                      yet. The old screen dropped these entirely and left the
                      difference between the budget and the list unexplained. */}
                  {unpriced.length>0&&(
                    <div style={{marginBottom:18}}>
                      <div style={{fontSize:13.5,fontWeight:600,color:C.t1,marginBottom:4}}>
                        Reach prices these when you book
                      </div>
                      <div style={{fontSize:11.5,color:C.t3,lineHeight:1.5,marginBottom:10}}>
                        Not in the totals below. The number comes from the provider, so
                        there is not an honest one to show until Reach has asked.
                      </div>
                      {unpriced.map((r,i)=>(
                        <div key={i} style={{display:"flex",justifyContent:"space-between",gap:12,
                          padding:"7px 0",borderTop:i?`1px solid ${C.border}`:"none"}}>
                          <div style={{minWidth:0}}>
                            <div style={{fontSize:13,color:C.t1,lineHeight:1.35}}>{r.l}</div>
                            {r.d&&<div style={{fontSize:11,color:C.t3,marginTop:1}}>{r.d}</div>}
                          </div>
                          <div style={{fontSize:12,color:C.t3,flexShrink:0}}>priced at booking</div>
                        </div>
                      ))}
                    </div>
                  )}
                  {/* Day by day, because a total answers "can I afford
                      this" and the days answer "where is it going" — which
                      is the question somebody asks when the total is too
                      high. A thirteen-night trip was one run of forty
                      numbers with no way to see which day was the expensive
                      one. */}
                  {variable.length>0&&(()=>{
                    const days=byDay(variable);
                    const dear=dearestDay(days);
                    return(
                      <div style={{marginBottom:18}}>
                        <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:4}}>
                          <span style={{fontSize:13.5,fontWeight:600,color:C.t1}}>You pay on the day</span>
                          <span style={{fontSize:14,fontWeight:700,color:C.t1}}>{money(varTotal)}</span>
                        </div>
                        <div style={{fontSize:11.5,color:C.t3,lineHeight:1.5,marginBottom:10}}>
                          Estimates for what you spend as you go. Nobody collects this up front.
                          {dear?` ${dear.label} is the dearest at ${money(dear.totalCents)}.`:""}
                        </div>
                        {days.map(g=>(
                          <div key={g.key} style={{marginBottom:10}}>
                            <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",
                              padding:"6px 0 2px",borderTop:`1px solid ${C.border}`}}>
                              <span style={{fontSize:12,fontWeight:600,color:C.t2}}>{g.label}</span>
                              <span style={{fontSize:12,color:C.t2,fontVariantNumeric:"tabular-nums"}}>{money(g.totalCents)}</span>
                            </div>
                            {g.rows.map((r,i)=>(
                              <div key={i} style={{display:"flex",justifyContent:"space-between",gap:12,padding:"5px 0"}}>
                                <div style={{minWidth:0}}>
                                  <div style={{fontSize:13,color:C.t1,lineHeight:1.35}}>{r.l}</div>
                                  {r.pay&&/cash only/i.test(r.pay)&&(
                                    <div style={{fontSize:11,color:C.amber,marginTop:2}}>💵 {r.pay}</div>
                                  )}
                                  <ItemActions item={r.it} markGot={markGot} tight city={plan?.destinationCity||plan?.destination}/>
                                </div>
                                <div style={{fontSize:13,color:C.t2,flexShrink:0,fontVariantNumeric:"tabular-nums"}}>{money(r.c)}</div>
                              </div>
                            ))}
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                  <div style={{height:1,background:C.border,margin:"4px 0 14px"}}/>
                  <div style={{display:"flex",justifyContent:"space-between",marginBottom:4}}>
                    <span style={{fontSize:14,color:C.t1,fontWeight:600}}>
                      {unpriced.length>0?"Per person, priced so far":"Per person, all in"}
                    </span>
                    <span style={{fontSize:16,color:C.t1,fontWeight:700}}>{money(fixedTotal+varTotal)}</span>
                  </div>
                  {heads>1&&(
                    <div style={{display:"flex",justifyContent:"space-between",fontSize:12,color:C.t3}}>
                      <span>{heads} of you</span>
                      <span>{money(altogether)} altogether</span>
                    </div>
                  )}
                  {plan.budget>0&&(
                    <div style={{marginTop:12,padding:"10px 12px",borderRadius:12,
                      background:(fixedTotal+varTotal)/100>plan.budget?C.amberDim:C.greenDim,
                      border:`1px solid ${(fixedTotal+varTotal)/100>plan.budget?C.amber:C.green}`,
                      fontSize:12.5,lineHeight:1.5,
                      color:C.t1}}>
                      {budgetLine(split,plan.budget,money)}
                    </div>
                  )}
                </>
              );
            })()}

          </div>
        )}
      </div>
    </div>
  );
}

// ─── EDIT ITINERARY ───────────────────────────────────────────────────────────
function EditItineraryScreen({onBack,planId,groupId,groups,updateGroup,toast,saveItineraryToServer}){
  const group=groups.find(g=>g.id===groupId);
  const plan=group?.plans.find(p=>p.id===planId);
  const [items,setItems]=useState(plan?.itinerary||[]);
  const [adding,setAdding]=useState(false);
  const [ni,setNi]=useState({time:"",title:"",sub:"",type:"activity",conf:""});
  const [saving,setSaving]=useState(false);
  // Leaving with unsaved edits used to throw them away without a word. A day
  // somebody typed out by hand is not something to lose on a stray back tap.
  const [dirty,setDirty]=useState(false);
  const [confirmLeave,setConfirmLeave]=useState(false);
  useEscape(confirmLeave,()=>setConfirmLeave(false));
  if(!plan)return <NotLoaded what="This plan" onBack={onBack}/>;
  // Where this trip is relative to today. Worked out once, from the dates on
  // the plan, and read by the booking button and the line above it.
  const timing=tripTiming({startDate:plan.startDate,endDate:plan.endDate},today());

  const tIc={flight:"✈️",hotel:"🏨",activity:"🎯",restaurant:"🍽️",transport:"🚗"};
  const addItem=()=>{if(!ni.title.trim())return;setItems(p=>[...p,{...ni,filled:!!ni.conf}]);setNi({time:"",title:"",sub:"",type:"activity",conf:""});setAdding(false);setDirty(true);};
  const rm=idx=>{setItems(p=>p.filter((_,i)=>i!==idx));setDirty(true);};
  const save=async()=>{
    if(saving)return;
    setSaving(true);
    updateGroup(groupId,g=>({...g,plans:g.plans.map(p=>p.id===planId?{...p,itinerary:items}:p)}));
    // "Your days are saved" used to fire before the request went out, so a
    // rejected save produced a cheerful confirmation followed by a failure —
    // in that order. The answer waits for the answer.
    const ok=saveItineraryToServer?await saveItineraryToServer(planId,items):true;
    setSaving(false);
    if(ok)toast("Your days are saved");
    setDirty(false);
    onBack();
  };

  const leave=()=>{ if(dirty)setConfirmLeave(true); else onBack(); };
  return(
    <div className="sc">
      {confirmLeave&&(
        <Sheet onClose={()=>setConfirmLeave(false)} label="Keep what you wrote?">
            <div style={{padding:"18px 20px 24px",textAlign:"center"}}>
              <div style={{fontSize:28,marginBottom:10}}>✍️</div>
              <div style={{fontFamily:"var(--font-display)",fontSize:22,color:C.t1,marginBottom:6}}>
                Keep what you wrote?
              </div>
              <div style={{fontSize:13.5,color:C.t2,lineHeight:1.6,marginBottom:18}}>
                You've changed these days and not saved them yet.
              </div>
              <button className="bp" style={{width:"100%",marginBottom:8}} disabled={saving}
                onClick={()=>{setConfirmLeave(false);save();}}>
                {saving?"Saving…":"Save and go back"}
              </button>
              <button className="bs" style={{width:"100%"}}
                onClick={()=>{setConfirmLeave(false);onBack();}}>
                Throw them away
              </button>
            </div>
        </Sheet>
      )}
      <div style={{padding:"12px 20px 14px"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <ScreenHeader onBack={leave} label="Back"/>
          <button className="bsm bsm-p" disabled={saving} onClick={save}>{saving?"Saving…":"Save"}</button>
        </div>
        <div className="pt" style={{fontSize:24,marginTop:12}}>Edit itinerary</div>
        <div style={{fontSize:13,color:C.t2,marginTop:2}}>{plan.title}</div>
      </div>
      {items.map((item,i)=>(
        <div key={i} style={{margin:"0 20px 8px",background:C.s2,borderRadius:14,padding:14,border:`1px solid ${C.border}`}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
            <div style={{display:"flex",gap:10,flex:1}}>
              <span style={{fontSize:20}}>{tIc[item.type]||"📌"}</span>
              <div>
                <div style={{fontSize:14,fontWeight:500,color:C.t1}}>{item.title}</div>
                <div style={{fontSize:12,color:C.t2}}>{item.time}</div>
                {item.conf&&<div style={{fontSize:11,color:C.green,marginTop:2}}>✓ {item.conf}</div>}
              </div>
            </div>
            <button onClick={()=>rm(i)} style={{background:"none",border:"none",cursor:"pointer",color:C.red,padding:4}}><Ic.Trash/></button>
          </div>
        </div>
      ))}
      {adding?(
        <div style={{margin:"0 20px 12px",background:C.s2,borderRadius:16,padding:16,border:`1px solid ${C.accentBorder}`}}>
          <div className="sl" style={{marginBottom:12}}>New item</div>
          <div style={{display:"flex",gap:6,marginBottom:10,flexWrap:"wrap"}}>
            {Object.entries(tIc).map(([type,icon])=>(
              <button key={type} onClick={()=>setNi(n=>({...n,type}))} style={{padding:"6px 10px",borderRadius:10,border:`1.5px solid ${ni.type===type?C.accentText:C.border}`,background:ni.type===type?C.accentDim:C.s3,cursor:"pointer",fontSize:12,color:C.t1}}>{icon} {type}</button>
            ))}
          </div>
          <div style={{display:"flex",gap:8,marginBottom:8}}>
            <input aria-label="Time or day" className="inp" style={{width:88,fontSize:13}} placeholder="Time / Day" value={ni.time} onChange={e=>setNi(n=>({...n,time:e.target.value}))}/>
            <input aria-label="Title" className="inp" style={{flex:1,fontSize:13}} placeholder="Title (required)" value={ni.title} onChange={e=>setNi(n=>({...n,title:e.target.value}))}/>
          </div>
          <input aria-label="Details or location" className="inp" style={{marginBottom:8,fontSize:13}} placeholder="Details or location" value={ni.sub} onChange={e=>setNi(n=>({...n,sub:e.target.value}))}/>
          <input aria-label="Confirmation number" className="inp" style={{marginBottom:12,fontSize:13}} placeholder="Confirmation number (if booked)" value={ni.conf} onChange={e=>setNi(n=>({...n,conf:e.target.value}))}/>
          <div style={{display:"flex",gap:8}}>
            <button className="bsm bsm-p" style={{flex:1}} onClick={addItem} disabled={!ni.title.trim()}>Add item</button>
            <button className="bsm bsm-g" style={{flex:1}} onClick={()=>setAdding(false)}>Cancel</button>
          </div>
        </div>
      ):(
        <div style={{padding:"8px 20px 14px"}}><button className="bs" onClick={()=>setAdding(true)}>+ Add flight, hotel, activity, or restaurant…</button></div>
      )}
      <div style={{padding:"0 20px 30px"}}><button className="bp" onClick={save}>Save itinerary</button></div>
    </div>
  );
}

// ─── CHECKOUT ─────────────────────────────────────────────────────────────────

// ============ CHECKOUT V2 — real propose -> fund -> approve ============
// What a booking failure is actually asking for, and where that is fixed.
// "We need the name of whoever the room is under before this can be booked"
// is a true, specific answer and, printed on its own, still leaves somebody
// hunting through Profile for the page that takes it.
const FIX_FOR=[
  {when:/name of whoever|date of birth|gender|passenger|traveller|traveler|essentials/i,
   section:"flying", label:"Add flying details →"},
  {when:/home airport/i, section:"flying", label:"Add your home airport →"},
  {when:/passport|document/i, section:"documents", label:"Add travel documents →"},
];
function fixFor(why){ return FIX_FOR.find(f=>f.when.test(String(why||"")))||null; }

/** How far a share runs past the per-person budget, in cents; 0 when it does not or there is no budget. */
function overBudgetCents(shareCents,budgetDollars){
  const share=Number(shareCents),budget=Number(budgetDollars);
  if(!Number.isFinite(share)||!Number.isFinite(budget)||budget<=0)return 0;
  return Math.max(0,Math.round(share-budget*100));
}

function CheckoutScreenV2({onBack,replace,planId,groupId,groups,um,updateGroup,toast,returnedIntent,redirectStatus,saveItineraryToServer,goToProfileSection,me}){
  const group=groups.find(g=>g.id===groupId);
  const plan=group?.plans?.find(p=>p.id===planId);
  // phases: loading | review | pay | approving | waiting | priceUp | reprice | problems | done | error
  const [phase,setPhase]=useState("loading");
  // Approval's refusals, each with the booking it is about and its way on.
  const [problems,setProblems]=useState([]);
  // The rise approval stopped on: which booking, from what, to what.
  const [priceRise,setPriceRise]=useState(null);
  // A sentence from the server to show at the top of the review screen —
  // "the price went up by $12, so there is $12 more to pay".
  const [notice,setNotice]=useState("");
  // The payment reference an error screen is about, for the email link.
  const [errorRef,setErrorRef]=useState(null);
  // Bookings priced for a different number of people than are going: the
  // "reprice" screen prices exactly these again (options { reprice: true }).
  const [repriceIds,setRepriceIds]=useState([]);
  // Pricing again was refused in a way pressing it again cannot fix.
  const [repriceStuck,setRepriceStuck]=useState(false);
  const [nudging,setNudging]=useState(false);
  // Bumped after a nudge, so the faces read who was nudged straight away.
  const [facesRev,setFacesRev]=useState(0);
  const [funding,setFunding]=useState(null);
  const [bookings,setBookings]=useState([]);
  const [clientSecret,setClientSecret]=useState(null);
  const [busy,setBusy]=useState(false);
  const [msg,setMsg]=useState("");
  // Whether the screen may offer another go. Every error used to, and the
  // ones that follow a card being charged came back to the review screen
  // where "Looks good" started a second payment — the app telling somebody
  // "do not pay again" directly above the button that did.
  const [retryable,setRetryable]=useState(true);
  // Lines of the itinerary that did not become bookings, and why.
  const [unbooked,setUnbooked]=useState([]);
  const [unsettled,setUnsettled]=useState([]);
  const [skipBroken,setSkipBroken]=useState(false);
  // Who can be put on a flight: the next action asks for my travel details
  // before a flight is paid for or booked, and never names anyone else's.
  const [ckReadiness,setCkReadiness]=useState(null);

  // Everything on this trip that Reach is not going to book, with the way to
  // book it attached. "Book everything" books what Reach can; the rest is the
  // traveller's to arrange, and until now this screen said so and stopped
  // there — a list of four titles and a reason, no link, no number, nothing
  // to press. A plan you cannot finish from the screen that took your money
  // is not finished.
  // Anything already represented by a booking row is left out. Those rows
  // are listed above with their own "Reserve on Resy" or "Call to reserve",
  // and showing the same dinner twice on one screen under two headings is
  // the duplication rule in CLAUDE.md, committed on the screen where being
  // confusing costs the most.
  const bookedRefs=new Set((bookings||[]).map(b=>b.itinerary_item_id).filter(Boolean));
  const yoursToBook=(plan?.itinerary||[]).filter(i=>
    i.booking_mode!=="reach"&&i.booking_mode!=="walk_in"
    &&(i.venue_website||i.venue_phone)
    &&!bookedRefs.has(i.id));
  const stillOpen=yoursToBook.filter(i=>!i.filled);

  // The same "I've sorted it" the plan screen has, so a thing marked done
  // here is done everywhere. Without this the checklist on the screen at the
  // end of the money path would have been the one place you could not tick
  // anything off.
  const markGot=async(row)=>{
    haptic();
    const next=(plan?.itinerary||[]).map(r=>r===row?{...r,filled:true}:r);
    updateGroup(groupId,g=>({...g,plans:g.plans.map(p=>p.id===planId?{...p,itinerary:next}:p)}));
    const ok=await saveItineraryToServer?.(planId,next);
    if(ok===false)toast("Couldn't save that — try again in a moment");
  };
  // Who has been sent off to a booking platform this visit, so the app can
  // ask how it went without nagging about rows they have not touched.
  const [handedOver,setHandedOver]=useState({});
  const [capturing,setCapturing]=useState(null);
  // The confirmation number each of those came back with, as typed.
  const [capturedRef,setCapturedRef]=useState({});

  // Only the member knows whether there was a table. Reach never books it
  // for them — that is the point, their card's benefits only apply to a
  // reservation on their own account — so the answer has to come from them.
  const captureBooking=async(id,status)=>{
    // A booking id always comes from the server — these rows are read back
    // from /api/bookings — so anything that is not one is not a booking, and
    // a local id would PATCH a row that does not exist.
    if(!id||isTempId(id)||capturing)return;
    setCapturing(id);
    try{
      if(status==="confirmed"){
        // "Booked it" is "I've got it": the same route as the rail's button,
        // with the number the seller gave them, so the trip can show it.
        const number=String(capturedRef[id]||"").trim();
        const d=await saySorted(id,number);
        setBookings(bs=>(bs||[]).map(b=>b.id===id?{...b,status,...(d.booking||{}),...(number&&d.kept?{confirmation_number:number}:{})}:b));
        toast(number&&!d.kept?"Nice — that's on the trip. Keep that number somewhere handy":"Nice — that's on the trip");
        forgetNext(planId);
        setCapturing(null);
        return;
      }
      const r=await fetchWithin(`/api/bookings/${id}`,{
        method:"PATCH",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({status}),
      });
      if(!r.ok){
        const d=await r.json().catch(()=>({}));
        throw new Error(d.error||"Couldn't save that");
      }
      setBookings(bs=>(bs||[]).map(b=>b.id===id?{...b,status}:b));
      toast("Noted — we'll leave it open");
    }catch(e){
      console.error("[checkout] could not record the reservation",e);
      toast(e.message);
    }
    setCapturing(null);
  };
  // message, and whether trying again could cost money.
  // `payment` is a Stripe reference the message is about: the error screen
  // then offers to email it, already written in.
  const fail=(message,{retry=false,payment=null}={})=>{setMsg(message);setRetryable(retry);setErrorRef(payment);setPhase("error");};
  const [payReady,setPayReady]=useState(false);
  const stripeRef=useRef(null); const elementsRef=useRef(null); const payRef=useRef(null);

  // To the cent. Rounded to whole dollars, "Pay $12 more" sat over an $11.90
  // charge and a price rise read differently here than in the server's own
  // sentence beside it. Whole amounts still read as "$40".
  const fmt=c=>{const n=Math.round(c||0);return "$"+(n/100).toLocaleString(undefined,n%100?{minimumFractionDigits:2,maximumFractionDigits:2}:{maximumFractionDigits:0});};
  const targetCents=funding?.targetCents||0;
  // The server owns the split. This used to divide by plan.participants.length
  // — a field the API never returns — so it fell back to 1 and every member
  // was asked to pay for the whole trip.
  const participants=funding?.memberCount||1;
  const myShareCents=funding?.myRemainingCents??(
    shareDueCents(funding)??Math.round((plan?.budget||0)*100)
  );
  const vIcon={flight:"\u2708\uFE0F",hotel:"\uD83C\uDFE8",activity:"\uD83C\uDFAF",event:"\uD83C\uDFDF\uFE0F",restaurant:"\uD83C\uDF7D\uFE0F"};

  const load=async()=>{
    try{
      // A change sent on the way here (a Skip, a Change) is answered first:
      // the share read below must already be the one after it.
      await UNDO.flush();
      // The itinerary becomes bookings here, on the way in. Until this
      // existed, checkout asked for the plan's bookings and got an empty
      // list — people paid their share against a target of nothing, and
      // approval had nothing to approve. Safe to call every time: a line
      // already booked is skipped, so re-opening adds only what is missing.
      //
      // The funding target is read AFTER it, so the amount people are asked
      // for is the sum of the rows they are about to see.
      let bridge=null, bridgeFailed=false;
      if(!isTempId(planId)){
        try{
          const br=await fetchWithin(`/api/plans/${planId}/bookable`,{method:"POST"},20000,"pricing your trip");
          bridge=br.ok?await br.json():null;
          if(!br.ok){ bridgeFailed=true; console.error("[checkout] could not add the itinerary to the booking list",br.status); }
        }catch(e){ bridgeFailed=true; console.error("[checkout] bridge failed",e); }
      }
      const [fRes,bRes]=await Promise.all([
        fetch(`/api/plans/${planId}/funding`),
        fetch(`/api/bookings?planId=${planId}`)
      ]);
      // Not waited on: a failed read means nobody is asked for anything.
      if(!isTempId(planId))fetch(`/api/plans/${planId}/readiness`).then(r=>r.ok?r.json():null)
        .then(d=>setCkReadiness(d)).catch(()=>{});
      if(bridge)BOOKABLE_SKIPS.set(planId,(bridge.skipped||[]).map(x=>x?.title).filter(Boolean));
      forgetNext(planId);
      const f=fRes.ok?await fRes.json():null;
      const bJson=bRes.ok?await bRes.json():null;
      setFunding(f);
      setBookings((bJson&&(bJson.bookings||bJson))||[]);
      // What could not be added. Never silent: these are things somebody
      // believes they are paying for.
      // The bridge itself not answering was silent, and the list below read
      // as the whole trip — with anything not yet priced, or priced for fewer
      // people than are going, missing from it or from the total.
      setUnbooked([...(bridge?.failures||[]).filter(f=>!f.stillPriced).map(f=>({title:f.title,why:f.error})),
                   ...(bridge?.skipped||[])]);
      // In the total, but not at a price anybody can pay yet: priced for a
      // different number of people and not priced again (the server refuses
      // payment until it is). Not "isn't in this total", which is untrue.
      setUnsettled([...(bridgeFailed?[{title:"Pricing",why:"we couldn't finish pricing this trip just now, so something may be missing from this list or not yet priced for everyone going. Nothing has been charged — reopen checkout to try again."}]:[]),
                    ...(bridge?.failures||[]).filter(f=>f.stillPriced).map(f=>({title:f.title,why:f.error}))]);
      setPhase("review");
    }catch(e){ console.error("[checkout] could not load the trip",{planId},e); fail("Couldn't load your trip \u2014 check your connection and try again.",{retry:true}); }
  };
  useEffect(()=>{ load(); },[]);

  // Back from a payment that left the page — a bank sign-in that redirects
  // (contributions are bank or card only; no pay-later, owner 2026-11-08) —
  // and sent the payer back here with what happened. Stripe's word in the
  // address is not trusted: the server asks Stripe before recording anything,
  // exactly as it does for a card.
  const handledReturn=useRef(false);
  useEffect(()=>{
    if(!returnedIntent||handledReturn.current||phase!=="review")return;
    handledReturn.current=true;
    if(redirectStatus==="failed"){
      toast("That payment didn't go through. Nothing was taken — you can try again.");
      return;
    }
    if(isTempId(planId)){
      // The payment is real and this id is not, so there is nothing to record
      // it against. Say so with the reference rather than dropping it.
      console.error("[checkout] payment returned against an unsaved plan",{planId,paymentIntentId:returnedIntent});
      fail(`Your payment went through, but this trip hadn't finished saving, so it isn't attached to the trip. Do not pay again. Email ${SUPPORT_EMAIL} with reference ${returnedIntent} — that is how the payment is found.`,{payment:returnedIntent});
      return;
    }
    (async()=>{
      setBusy(true);
      try{
        const cr=await fetchWithin(`/api/plans/${planId}/funding/confirm`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({paymentIntentId:returnedIntent})},15000,"recording your payment");
        if(cr.ok){ setBusy(false); await approveAll(false); return; }
        const err=await cr.json().catch(()=>({}));
        console.error("[checkout] returned payment not recorded",{planId,paymentIntentId:returnedIntent,redirectStatus,status:cr.status,err});
        setBusy(false);
        // Pay-later providers can take a while to settle. Stripe's webhook marks
        // the contribution paid when they do, so the honest message is to wait.
        fail(cr.status===409&&redirectStatus!=="succeeded"
          ?`Your payment is still being processed. It shows as paid here once it clears — do not pay again. Reference ${returnedIntent}.`
          :`Your payment went through, but we couldn't record it against this trip. Do not pay again. Email ${SUPPORT_EMAIL} with reference ${returnedIntent} — that is how the payment is found.`,{payment:returnedIntent});
      }catch(e){
        console.error("[checkout] could not check returned payment",{planId,paymentIntentId:returnedIntent},e);
        setBusy(false);
        fail(`We couldn't check that payment just now. Do not pay again. Reopen this trip in a minute to see it, or email ${SUPPORT_EMAIL} with reference ${returnedIntent}.`,{payment:returnedIntent});
      }
    })();
  },[phase,returnedIntent]);

  const startPayment=async()=>{
    if(busy)return;
    // Paying against a plan the server has never seen would take money with
    // nothing to attach it to.
    if(isTempId(planId)){ toast("This trip is still saving — try again in a moment"); return; }
    setBusy(true);
    try{
      // Never an intent for a share a waiting change is about to alter.
      await UNDO.flush();
      const r=await fetchWithin(`/api/plans/${planId}/funding`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({})},15000,"setting up your payment");
      const d=await r.json().catch(()=>({}));
      // Priced for a different number of people than are going. Nothing was
      // charged; this used to be a toast with nothing on screen to fix it.
      if(r.status===409&&d.code==="stale_quotes"&&Array.isArray(d.stale)){
        setRepriceIds(d.stale.map(x=>x.id)); setMsg(d.error||""); setRepriceStuck(false); setPhase("reprice"); setBusy(false); return;
      }
      if(!r.ok||!d.clientSecret)throw new Error(d.error||"Couldn't start the payment \u2014 try again.");
      setClientSecret(d.clientSecret); setPhase("pay");
    }catch(e){ toast(e.message); }
    setBusy(false);
  };

  useEffect(()=>{
    if(phase!=="pay"||!clientSecret)return;
    // The key comes from the server, not from process.env: a bare
    // STRIPE_PUBLISHABLE_KEY is never inlined into browser code, and the
    // NEXT_PUBLIC_ form is blanked at build time when the variable is marked
    // Sensitive in Vercel. /api/config/stripe reads it at runtime instead.
    let cancelled=false;
    const boot=(pk)=>{
      try{
        const stripe=window.Stripe(pk);
        const elements=stripe.elements({clientSecret,appearance:{theme:"night",variables:{colorPrimary:C.accent,borderRadius:"12px"}}});
        // Bank first, card one tap away (lib/contribution-method.ts, P1): the
        // member pays the same either way, and the trip keeps the difference
        // in fees. Methods the payment does not offer are simply not shown.
        const pe=elements.create("payment",{paymentMethodOrder:["us_bank_account","card"]});
        pe.on("ready",()=>setPayReady(true));
        pe.mount(payRef.current);
        stripeRef.current=stripe; elementsRef.current=elements;
      }catch(e){ console.error("[checkout] Stripe Elements failed to mount",e); fail("Payment form couldn't load \u2014 try again.",{retry:true}); }
    };
    const withStripeJs=(pk)=>{
      if(cancelled)return;
      if(window.Stripe){boot(pk);return;}
      const s=document.createElement("script"); s.src="https://js.stripe.com/v3";
      s.onload=()=>{ if(!cancelled)boot(pk); };
      s.onerror=()=>{ if(cancelled)return; fail("Payment form couldn't load \u2014 check your connection.",{retry:true}); };
      document.head.appendChild(s);
    };
    (async()=>{
      try{
        const r=await fetchWithin("/api/config/stripe",{},8000,"Stripe");
        const d=await r.json().catch(()=>({}));
        if(cancelled)return;
        if(!r.ok||!d.publishableKey){ fail("Payments aren't switched on yet.",{retry:true}); return; }
        withStripeJs(d.publishableKey);
      }catch(e){ console.error("[checkout] Stripe key fetch failed",e); if(!cancelled){ fail("Payment form couldn't load \u2014 check your connection.",{retry:true}); } }
    })();
    return ()=>{ cancelled=true; };
  },[phase,clientSecret]);

  const confirmPay=async()=>{
    if(busy||!stripeRef.current)return;
    haptic();
    // Guarded again here rather than relying on startPayment: this is the call
    // that follows the money leaving someone's account.
    if(isTempId(planId)){ toast("This trip is still saving — try again in a moment"); return; }
    setBusy(true);
    // Whether the money has left their account yet. Everything after Stripe
    // confirms is recording and booking, and a failure past this point must
    // never be worded as "payment didn't go through" — telling somebody that
    // about a card that was charged is how they pay twice.
    let taken=false;
    try{
      // Cards finish here without leaving the page. A bank sign-in can redirect
      // the payer to their bank and back, and without a return_url Stripe
      // refuses to start one — so the return_url stays. (No pay-later methods
      // are offered: contributions are bank or card only, owner 2026-11-08.)
      const back=`${window.location.origin}/home?paid=${encodeURIComponent(planId)}&group=${encodeURIComponent(groupId||"")}`;
      const {error,paymentIntent}=await stripeRef.current.confirmPayment({elements:elementsRef.current,redirect:"if_required",confirmParams:{return_url:back}});
      if(error)throw new Error(error.message||"Payment didn't go through.");
      taken=true;
      // Stripe has taken the money by this point. The response to this call
      // was never checked, so if recording the contribution failed the app
      // still walked on to "done" — card charged, nothing recorded, and the
      // person told they were finished. With live keys that is real money
      // going missing quietly.
      const cr=await fetchWithin(`/api/plans/${planId}/funding/confirm`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({paymentIntentId:paymentIntent.id})},15000,"recording your payment");
      if(!cr.ok){
        const err=await cr.json().catch(()=>({}));
        console.error("[checkout] payment taken but not recorded",{planId,paymentIntentId:paymentIntent.id,status:cr.status,err});
        setBusy(false);
        fail(`Your payment went through, but we couldn't record it against this trip. Do not pay again. Email ${SUPPORT_EMAIL} with reference ${paymentIntent.id} — that is how the payment is found.`,{payment:paymentIntent.id});
        return;
      }
      const cj=await cr.json().catch(()=>({}));
      setBusy(false);
      // A bank payment is on its way, not finished: it clears in a few
      // business days, and booking waits for it. Said as that, never as a
      // payment that went wrong — and nothing is approved on money that has
      // not arrived.
      if(cj.clearing||paymentIntent?.status==="processing"){
        await refresh();
        setPhase("clearing");
        return;
      }
      await approveAll(false);
    }catch(e){
      setBusy(false);
      // A call that never answered is not a payment that failed. Before
      // Stripe confirms, nothing has been charged and saying so is a relief;
      // after it, the money is gone and the only useful sentence names the
      // reference and says not to pay again.
      if(isTimeout(e)){
        console.error("[checkout] a step stalled",{planId,taken,what:e.what});
        fail(stalled(e.what,taken));
        return;
      }
      toast(e.message||(taken?"Your payment went through — we had trouble finishing up.":"Payment didn't go through."));
    }
  };

  // The bookings and the money, read again together. Every screen after an
  // approval or a refund is drawn from these, never from what this visit
  // believed before it pressed anything.
  const refresh=async(fallbackRows)=>{
    let rows=fallbackRows??bookings, f=funding;
    // Home and the group read the same plan: their answer is stale now too.
    forgetNext(planId);
    try{
      const [b,fr]=await Promise.all([
        fetchWithin(`/api/bookings?planId=${planId}`,{},12000,"reading your bookings"),
        fetchWithin(`/api/plans/${planId}/funding`,{},12000,"reading the payments"),
      ]);
      const bj=b.ok?await b.json().catch(()=>null):null;
      if(bj)rows=(bj.bookings||bj)||rows;
      if(fr.ok){ const fj=await fr.json().catch(()=>null); if(fj)f=fj; }
      else console.error("[checkout] could not re-read the payments",{planId,status:fr.status});
    }catch(e){ console.error("[checkout] could not re-read the trip",{planId},e); }
    setBookings(rows||[]); setFunding(f);
    return {rows:rows||[],funding:f};
  };

  // One run at a time, for the whole run. `busy` alone was not enough: it
  // was set false before approval started and approval never set it, so a
  // second tap on "Yes, book it" — or the pay-later return landing while a
  // card payment was approving — started a second loop over the same rows.
  // The server's claim stops a double booking; this stops the screen from
  // racing itself into "someone else is booking this" about its own press.
  const approvingRef=useRef(false);
  // `accept` is a yes to one rise the screen named — { bookingId, cents } —
  // and nothing else. It was a bare true, sent for every waiting row, and the
  // server took whatever rise each one held: a row this screen never named,
  // or a newer, higher price another device recorded after it loaded.
  const approveAll=async(accept)=>{
    if(approvingRef.current)return;
    approvingRef.current=true;
    setBusy(true); setNotice(""); setPhase("approving");
    try{
      let fresh=[];
      try{
        const r=await fetchWithin(`/api/bookings?planId=${planId}`,{},12000,"reading your bookings");
        const j=await r.json();
        fresh=(j&&(j.bookings||j))||[];
      }catch(e){
        // Falling back to what is already on screen is right; doing it silently
        // meant an approval run against a stale list left no trace at all.
        console.error("[checkout] could not refresh bookings, using cached",e);
        fresh=bookings;
      }
      // What checkout counts as Book it's to book (lib/checkout.ts): only what
      // Reach buys, and nothing mid-booking. A Ticketmaster seat or a flight
      // handed to the airline has its own "buy it there" on its row; sending
      // it here marked it handed over and called that booking.
      const waiting=checkoutState(fresh||[]).waiting;
      // Each refusal is kept with the booking it is about and the way on from
      // it (lib/booking/approve-outcome.ts), so the screen can put "Try
      // again", "See other hotels" or "Add your travel details" next to the
      // reason instead of one "Go back" under all of them.
      const found=[];
      for(const b of waiting){
        let o;
        try{
          // The one that actually books. A provider that hangs here leaves somebody
          // staring at "approving" with their money already collected, so it gets
          // the longest deadline and still gets one — longer than the server's
          // own 60 seconds, so a booking that went through is never read here
          // as one that failed.
          const r=await fetchWithin(`/api/bookings/${b.id}/approve`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(accept&&accept.bookingId===b.id?{acceptNewPrice:true,acceptedCents:accept.cents}:{})},70000,"the booking");
          o=approveOutcome(r.status,await r.json().catch(()=>({})));
        }catch(e){
          // No answer is not a refusal: the server may still be booking it.
          console.error("[checkout] approval did not answer",{bookingId:b.id},e);
          o={kind:"unknown",code:null,who:[],oldCents:null,newCents:null,
            message:"We didn't hear back in time, so this may still be going through. Don't book it again — check again in a minute."};
        }
        if(o.kind==="priceUp"){
          setPriceRise({bookingId:b.id,title:itemTitle(b,lineTitle(b)),oldCents:o.oldCents,newCents:o.newCents});
          await refresh(fresh); setPhase("priceUp"); return;
        }
        if(o.kind==="reprice"){ setRepriceIds([b.id]); setMsg(o.message||""); setRepriceStuck(false); await refresh(fresh); setPhase("reprice"); return; }
        if(o.kind==="notFunded"){
          // "Waiting on the others" only when there are others who owe. A
          // price rise approval wrote onto the row leaves this person with
          // more to pay, and that is theirs to pay now, not a wait.
          const now=await refresh(fresh);
          const next=checkoutState(now.rows,{ignoreBroken:skipBroken,funding:now.funding}).step;
          if(next==="waiting"){ setPhase("waiting"); return; }
          setNotice(o.message||"");
          setPhase("review"); return;
        }
        if(o.kind==="booked")continue;
        console.error("[checkout] approval refused",{bookingId:b.id,kind:o.kind,code:o.code,message:o.message});
        found.push({bookingId:b.id,row:b,kind:o.kind,code:o.code,who:o.who,
          message:o.kind==="busy"?`Somebody else is booking ${itemTitle(b,lineTitle(b))} right now. Nothing more was sent — check again in a moment.`:o.message,
          step:nextStepFor(o,b.vertical)});
      }
      // Dinner, through the same path: every table Reach can book — GET
      // …/reservations says how — goes to approval like the rest, and takes
      // no money. A held table's terms, another time or a refusal comes back
      // here and is answered on the next screen, press two included, with the
      // answer already on it. A table that is theirs to book is left to them.
      const tablesNow=await readTables(planId,true);
      for(const b of checkoutState(fresh||[]).tables){
        const t=tableFor(tablesNow,{bookingId:b.id});
        // A platform hold only: a call rings a business, and is pressed on
        // its own row, once the call route says Reach may ring.
        // The same rows the Dinner section stops offering their own Book it
        // for (bookItCovers): one with a night or time to pick is pressed on
        // its own row, where the inputs are.
        if(!bookItCovers(t,"book"))continue;
        let status=0,json=null;
        try{
          const r=await fetchWithin(`/api/bookings/${b.id}/approve`,{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"},70000,"the table");
          status=r.status;json=await r.json().catch(()=>({}));
        }catch(e){console.error("[checkout] the table did not answer",{bookingId:b.id},e);}
        const o=status?approveOutcome(status,json):{kind:"unknown",code:null,who:[],message:null};
        if(o.kind==="booked")continue;
        const seed=readTableAnswer(status,json,{asked:t.when?.time||null,path:t.path});
        found.push({bookingId:b.id,row:b,kind:o.kind,code:o.code,who:[],seed,
          message:seed.error||seed.title||o.message||"",step:nextStepFor(o,"restaurant")});
      }
      // The tables as they stand now: a table handed over or owing a card
      // must not be drawn on the next screen from the list read before.
      forgetTables(planId);
      await tables.reload();
      // The list fetched before approving says "Quoted" for everything, because
      // that is what it was. Read it again so the screen shows what happened.
      const now=await refresh(fresh);
      const left=stillProblems(found,now.rows);
      if(left.length){ setProblems(left); setPhase("problems"); return; }
      setProblems([]); setPhase("done");
    }finally{
      approvingRef.current=false;
      setBusy(false);
    }
  };

  // Give back what was not spent. The server works out how much and says
  // what happened in its own words; this only asks and shows the answer.
  const refundRef=useRef(false);
  const [refunding,setRefunding]=useState(false);
  const [refundNote,setRefundNote]=useState(null);
  const askRefund=async()=>{
    if(refundRef.current||isTempId(planId))return;
    refundRef.current=true; setRefunding(true); setRefundNote(null);
    try{
      // Longer than the route's own 60 seconds, so a refund that went
      // through is never reported here as one that did not.
      const r=await fetchWithin(`/api/plans/${planId}/funding/refund`,{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"},70000,"your refund");
      setRefundNote(refundWords(r.status,await r.json().catch(()=>({}))));
      await refresh();
    }catch(e){
      console.error("[checkout] refund did not answer",{planId},e);
      setRefundNote({ok:false,text:"We didn't hear back about the refund, so it may still be going through. Don't ask again yet — reopen this in a minute to see whether it did."});
    }finally{
      refundRef.current=false; setRefunding(false);
    }
  };

  // Reach can email now, so this sends rather than handing the person a
  // message to forward themselves.
  const nudge=async()=>{
    if(nudging)return;
    if(isTempId(planId)){toast("This trip is still saving — try again in a moment");return;}
    setNudging(true);
    try{
      const r=await fetch(`/api/plans/${planId}/notify`,{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({kind:"funding"}),
      });
      const d=await r.json().catch(()=>({}));
      // Said as the server answered: who it reached, who was nudged lately,
      // and a 429's own wait — hours, when it is hours.
      toast(nudgeOutcome(r.status,d).text);
      if(r.ok)setFacesRev(x=>x+1);
    }catch(e){
      console.error("[checkout] nudge failed",e);
      toast("Couldn't send that nudge — try again in a moment.");
    }
    setNudging(false);
  };

  // The references somebody writing in would be asked for: this person's
  // own payments on this plan, and the bookings in question.
  const myPayments=(funding?.contributions||[]).filter(c=>c.user_id===me&&c.stripe_payment_intent).map(c=>c.stripe_payment_intent);
  const writeIn=(what,extra={})=>supportMailto({planId,planName:plan?.name||plan?.destination,what,
    payments:[...myPayments,...(extra.payments||[])],bookings:extra.bookings||[]});

  const chip=(label,tone)=>(<span style={{fontSize:11,fontWeight:700,padding:"3px 10px",borderRadius:20,letterSpacing:.3,
    background:tone==="green"?"rgba(16,185,129,.15)":tone==="gold"?"rgba(212,175,55,.15)":tone==="red"?C.redDim:"rgba(255,255,255,.08)",
    color:tone==="green"?C.green:tone==="gold"?C.accentText:tone==="red"?C.red:C.t2}}>{label}</span>);

  // Whether anything was actually booked, as opposed to paid for or merely
  // quoted. The first end-to-end run put "You're all booked!" above two lines
  // both reading "Quoted", because this counted rows rather than reading
  // them: everything that had a row at all was treated as booked.
  // What this screen is allowed to claim, worked out from the rows in
  // lib/checkout.ts and tested there. `redirected` used to count as booked;
  // it means somebody was handed to Resy and went to get the table
  // themselves, which is the one thing on this screen we are still asking
  // them about.
  const claim=bookedClaim(bookings);
  const said=bookedWording(claim);

  // What may be shown, and whether anybody may pay. A production screenshot
  // had three rows all reading "restaurant" over a total of $0 with the
  // button live: `detail` is a string, so `detail.title` was undefined on
  // every row and each fell through to the enum. Naming them correctly comes
  // first — collapsing on what that screen displayed would have merged three
  // different dinners into one.
  // "Book the rest without these" is a decision, taken once, after reading
  // what failed. It is not remembered: reopening checkout asks again, because
  // the failure may have been fixed in between and skipping it a second time
  // should be as deliberate as the first.
  // The money goes in too: whether this person owes, whether the plan is
  // paid for in full, whether anything was paid at all. Without it a funded
  // plan offered "Looks good" — a second payment — and never "Book it".
  // How each table goes (GET …/reservations): read with the rows, and again
  // after anything moves one.
  const tables=useTables(planId,{on:!isTempId(planId)});
  const tablesChanged=async()=>{forgetTables(planId);await Promise.all([tables.reload(),refresh()]);};
  const checkout=checkoutState(bookings||[],{ignoreBroken:skipBroken,funding});
  // What now, from the rows and the money this screen holds — the same
  // answer as the plan's rail and the Home list (lib/next-action.ts). The
  // button at the foot of the review reads it. Every press below reads the
  // rows again (refresh), so the answer moves on where the person is.
  const na=phase==="review"?nextFor(plan,group,me,{bookings:bookings||[],funding,readiness:ckReadiness,reservations:tables.list}):null;
  useNextShown(na,{planId,groupId,screen:"checkout"});
  // Once it has all gone through: whether everything on the plan is now
  // booked, from the same answer, and the celebration if this is the first
  // time this person has seen it. Partly booked is the plain done screen.
  const doneNa=phase==="done"?nextFor(plan,group,me,{bookings:bookings||[],funding,readiness:ckReadiness,reservations:tables.list}):null;
  const [celebrating,endCelebration]=useCelebration(planId,
    celebrationDue(!!doneNa?.bookedForMe,plan?tripTiming({startDate:plan.startDate,endDate:plan.endDate},today()):null),{groupId,screen:"checkout"});
  const tapped=()=>trackEvent("checkout_cta_tapped",{state:na?.state||"none",cta:ctaId(na?.cta),screen:"checkout"},{planId,groupId});
  // What this person has paid in, net of refunds, and how much of that is
  // beyond their share of what is still being bought — the money a refund
  // could give back. The server works out the real figure; this only decides
  // whether to offer the button.
  const myPaid=funding?.myPaidCents||0;
  const spare=Math.max(0,myPaid-(funding?.myShareCents||0));

  // Money in and not all of it spent: the way to get it back, on the screen
  // that took it. Only for somebody who paid — the route refunds the
  // caller's own payments and nobody else's. The amount is the server's to
  // work out, and its answer is shown as it comes.
  //
  // The button only where the refund route can run (funding.refundsOpen):
  // before sql/wave1-refunds-2026-09-22.sql it answered 503 to every press.
  // Then the inbox is the way, said as that. `email:false` where the screen
  // already has the same link underneath, so it is never there twice.
  const canRefund=funding?.refundsOpen===true;
  const refundBox=(lead,{email=true}={})=>(
    <div style={{margin:"0 0 14px",padding:"12px 14px",background:C.s2,border:`1px solid ${C.border}`,borderRadius:14,textAlign:"left"}}>
      {lead&&<div style={{fontSize:13.5,color:C.t1,fontWeight:600,marginBottom:4,lineHeight:1.4}}>{lead}</div>}
      <div style={{fontSize:12,color:C.t2,lineHeight:1.5,marginBottom:(canRefund||email)?10:0}}>
        {canRefund
          ?"A refund gives back what you paid beyond your share of anything booked or still being booked, the same way you paid."
          :`Refunds can't be taken from the app yet. Write to ${SUPPORT_EMAIL} with this trip's name and your payment reference, and the money is refunded from Stripe.`}
      </div>
      {refundNote&&(
        <div style={{fontSize:12.5,color:refundNote.ok?C.green:C.t1,lineHeight:1.5,marginBottom:10}}>{refundNote.text}</div>
      )}
      {(canRefund||email)&&(
        <div style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"center"}}>
          {canRefund&&(
            <button disabled={refunding} onClick={askRefund}
              style={{background:"none",border:`1px solid ${C.border}`,color:C.accentText,fontSize:12.5,fontWeight:700,padding:"7px 12px",borderRadius:999,cursor:refunding?"progress":"pointer",opacity:refunding?.6:1}}>
              {refunding?"Asking Stripe…":"Refund what wasn't spent"}
            </button>
          )}
          {email&&(
            <a href={writeIn("Money paid for a trip")}
              style={{color:C.accentText,fontSize:12.5,fontWeight:600,textDecoration:"none"}}>Email {SUPPORT_EMAIL} →</a>
          )}
        </div>
      )}
    </div>
  );
  // The itinerary line a booking was made from, so a row the provider never
  // named is still called what it is for. The hotel booking that failed on
  // Puerto Vallarta has no detail and does have a line: it is "7 nights in
  // Puerto Vallarta", whatever came back.
  //
  // A row from the table names it itinerary_item_id; the same row through the
  // booking contract names it itineraryItemId. The checkout list is built from
  // the contract, so this matched nothing there and the line was never found.
  const lineOf=(b)=>{const id=b?.itinerary_item_id??b?.itineraryItemId;return id?(plan?.itinerary||[]).find(i=>i.id===id)||null:null;};
  const lineTitle=(b)=>lineOf(b)?.title||null;
  // Which night a table is for, and at what time — the line's own, read from
  // its words and the plan's dates (lib/line-when.ts). An evening nobody gave
  // a time for says so rather than showing seven o'clock.
  const tableWhen=(b)=>{
    if(b?.vertical!=="restaurant")return null;
    const ln=lineOf(b);
    return ln?whenSaid(lineWhen(ln.time,{startDate:plan?.startDate,endDate:plan?.endDate})):null;
  };

  // One list per question, not two lists of the same answer.
  //
  // The review screen showed booking rows at the top — several of them
  // carrying a "Yours to book" pill — and then a separate "things you book
  // yourself" section underneath, built from the itinerary. Two headings for
  // one idea on the screen where being confusing costs the most.
  //
  // A row Reach is not booking belongs with the other things somebody has to
  // book, whatever table it happens to be stored in.
  // A table Reach can say anything about has its own section, below; it is
  // neither one of Reach's paid rows nor a hand-off with nothing behind it.
  // A restaurant row is never one of Reach's paid rows either: Reach takes no
  // payment for a table. One the tables read has not placed, and that Reach
  // does not book itself (a request, a hand-off), sat in the paid list as "A
  // table" with no price — three of them read as three things Reach was
  // charging nothing for. A native one stays: approval books it.
  const isYours=(l)=>!l.table&&(l.mode==="redirect"||l.st==="redirected"||l.st==="pending"||(l.vertical==="restaurant"&&l.mode!=="native"));
  // The facts come from the contract; the icons and the wording stay here,
  // because they are presentation and they belong to the screen. The two
  // comments below are both post-mortems of a hand-written field list: a
  // redirect with nowhere to tap, and a table with no way to get it.
  const lines=(checkout.rows.length?bookingFactsFrom(checkout.rows).map(b=>({
    id:b.id, icon:vIcon[b.vertical]||"\u2728", l:itemTitle(b,lineTitle(b)),
    // The provider's own note when it left one. A seat being booked by hand
    // because automatic booking will not carry somebody's passport marker
    // deserves that sentence, not "we'll handle this one for you" — the
    // person it concerns is reading this screen.
    d:b.note||BOOKING_MODE[b.mode]||BOOKING_MODE[b.provider]||"",
    a:b.priceCents, st:b.status, vertical:b.vertical,
    // The row as stored, for what the contract does not carry: the public
    // price beside ours (lib/integrity/price-parity.ts).
    raw:checkout.rows.find(r=>r.id===b.id)||null,
    info:typeof b.detail==="string"?b.detail:null,
    // A redirected booking finishes somewhere else, and until now the screen
    // said so with nothing to tap: "Finish on their site" and no site. The
    // provider hands the address back on the booking; this is it.
    href:b.href, provider:b.provider, mode:b.mode,
    // A number somebody can ring. Most restaurants are not on Resy or
    // OpenTable, and for those the screen offered a status and nothing to
    // do — a table the app said it wanted and gave you no way to get. The
    // phone is the answer for those, and it is the one we have most often.
    phone:b.phone,
    when:tableWhen(b),
    table:b.vertical==="restaurant"?tableFor(tables.list,{bookingId:b.id}):null,
  })):[
    // Nothing is priced yet, so there is nothing to itemise. This used to list
    // flights, accommodation and activities at 34, 40 and 26 per cent of the
    // budget — invented figures on the screen where somebody decides to pay.
    {icon:"\uD83D\uDCB0",l:"Trip budget",d:"Nothing is priced yet. Bookings appear here as they're quoted.",a:null}
  ]);

  if(phase==="loading")return(<div className="sc"><div style={{padding:"60px 20px",textAlign:"center",color:C.t2}}>Pulling your trip together…</div></div>);

  if(phase==="error")return(<div className="sc"><div style={{padding:"60px 24px",textAlign:"center"}}>
    <div style={{fontSize:34,marginBottom:12}}>🙈</div>
    <div style={{color:C.t1,fontWeight:600,marginBottom:8,lineHeight:1.5}}>{msg}</div>
    {/* The inbox, opened with the plan and the payment already written in.
        This replaced "quote reference … and somebody will sort it": nothing in the
        app follows anything up, and an email with the reference in it is
        the one thing that actually reaches somebody. */}
    {errorRef&&(
      <a href={writeIn("A payment that isn't on my trip",{payments:[errorRef]})}
        style={{display:"inline-block",marginTop:6,color:C.accentText,fontSize:13,fontWeight:700,textDecoration:"none"}}>
        Email {SUPPORT_EMAIL} →
      </a>
    )}
    {/* Only offered where trying again cannot take money twice: a trip that
        would not load, a payment form that would not appear. Once a card has
        been charged the way back through this screen is the review screen,
        and "Looks good" there starts a whole new payment. */}
    {retryable
      ?(<>
        <button onClick={()=>{setPhase("loading");load();}} style={{marginTop:12,padding:"12px 24px",borderRadius:14,border:"none",background:C.accent,color:C.onAccent,fontWeight:700}}>Try again</button>
        <div {...pressable} onClick={onBack} style={{marginTop:14,color:C.t2,fontSize:13,cursor:"pointer"}}>Go back</div>
      </>)
      :(<button onClick={onBack} style={{marginTop:12,padding:"12px 24px",borderRadius:14,border:"none",background:C.accent,color:C.onAccent,fontWeight:700}}>Go back</button>)}
  </div></div>);

  // Only reached with the payments just read again (refresh), so the bar is
  // what has been collected, not what this visit guessed it would be.
  if(phase==="clearing")return(<div className="sc"><div style={{padding:"60px 24px",textAlign:"center"}}>
    <div style={{marginBottom:12}}><PinDrop size={36} label="On its way"/></div>
    <div style={{fontFamily:"var(--font-display)",fontSize:24,color:C.t1,marginBottom:8}}>Your bank payment is on its way</div>
    <div style={{color:C.t2,fontSize:14,lineHeight:1.5,marginBottom:20}}>
      Bank payments take a few business days to clear. There's nothing more to do, and please don't pay again. Once every share has cleared we'll email everyone, and anyone on the trip can press Book it.
    </div>
    <div {...pressable} onClick={onBack} style={{marginTop:14,color:C.t2,fontSize:13,cursor:"pointer"}}>Back to trip</div>
  </div></div>);

  if(phase==="waiting")return(<div className="sc"><div style={{padding:"60px 24px",textAlign:"center"}}>
    <div style={{marginBottom:12}}><PinDrop size={36} label="Paid"/></div>
    <div style={{fontFamily:"var(--font-display)",fontSize:24,color:C.t1,marginBottom:8}}>Your part is paid</div>
    <div style={{color:C.t2,fontSize:14,lineHeight:1.5,marginBottom:16}}>A few people still need to chip in. The moment the last share lands we'll email everyone, and anyone on the trip can open checkout and press Book it.</div>
    <div style={{margin:"0 auto 20px",maxWidth:260}}>{funding&&(()=>{const pct=Math.min(100,Math.round(((funding.collectedCents||0)/Math.max(funding.targetCents||0,1))*100));
      return(<div><div style={{height:8,background:"rgba(255,255,255,.08)",borderRadius:8,overflow:"hidden"}}><div style={{width:pct+"%",height:"100%",background:`linear-gradient(90deg,${C.accent},${C.green})`}}/></div>
      <div style={{fontSize:12,color:C.t2,marginTop:6}}>{pct}% of the trip funded</div></div>);})()}</div>
    {/* Who has paid, as faces — ✓ or grey, never an amount (owner decision
        13). A grey face nudges that one person; the button is everyone. */}
    <div style={{display:"flex",justifyContent:"center",marginBottom:16}}>
      <WaitFaces planId={planId} kind="funding" um={um} toast={toast} solo={participants<=1} rev={facesRev}/>
    </div>
    <button disabled={nudging} onClick={nudge} style={{padding:"12px 24px",borderRadius:14,border:"none",background:C.accent,color:C.onAccent,fontWeight:700,cursor:nudging?"progress":"pointer",opacity:nudging?.6:1}}>
      {nudging?"Sending…":"Give them a nudge"}
    </button>
    <div {...pressable} onClick={onBack} style={{marginTop:14,color:C.t2,fontSize:13,cursor:"pointer"}}>Back to trip</div>
  </div></div>);

  // Approval stopped on a price that rose past what it will pass without
  // asking. Named, with both prices: "one of your bookings costs a bit more"
  // was the whole message, over a rise that could be anything above 5%.
  if(phase==="priceUp")return(<div className="sc"><div style={{padding:"60px 24px",textAlign:"center"}}>
    <div style={{fontSize:40,marginBottom:12}}>📈</div>
    <div style={{fontFamily:"var(--font-display)",fontSize:24,color:C.t1,marginBottom:8}}>The price went up</div>
    <div style={{color:C.t2,fontSize:14,lineHeight:1.5,marginBottom:8}}>
      {priceRise?.oldCents&&priceRise?.newCents
        ?`${priceRise.title} was ${fmt(priceRise.oldCents)} when it was priced and is ${fmt(priceRise.newCents)} now.`
        :`${priceRise?.title||"One of your bookings"} costs more than when it was priced.`}
      {" "}It hasn't been booked.
    </div>
    <div style={{color:C.t3,fontSize:12.5,lineHeight:1.5,marginBottom:20}}>
      If you accept, it is booked at the new price when the trip's money covers it. If that means more to pay, checkout shows how much before anything is charged.
    </div>
    {/* A yes to this price on this booking. Without a figure there is
        nothing to say yes to, so only the other options are offered. */}
    {priceRise?.bookingId&&priceRise?.newCents?(
      <button disabled={busy} onClick={()=>approveAll({bookingId:priceRise.bookingId,cents:priceRise.newCents})} style={{padding:"12px 24px",borderRadius:14,border:"none",background:C.accent,color:C.onAccent,fontWeight:700,opacity:busy?.6:1}}>
        Accept {fmt(priceRise.newCents)} and book it
      </button>
    ):null}
    {/* Hotels and flights have other options priced beside them; the
        Book tab's panel is where those are chosen. */}
    <div {...pressable} onClick={()=>replace?replace("planDetail",{planId,groupId,initialTab:"bookings"}):onBack()} style={{marginTop:14,color:C.accentText,fontSize:13,fontWeight:600,cursor:"pointer"}}>See other options instead</div>
    <div {...pressable} onClick={onBack} style={{marginTop:10,color:C.t2,fontSize:13,cursor:"pointer"}}>Let me think</div>
  </div></div>);
  // Priced for a different number of people than are going now. Priced
  // again here, as the same hotel and the same flights, and then checkout
  // reloads with the new total — nothing is charged or booked until then.
  if(phase==="reprice")return(<div className="sc"><div style={{padding:"60px 24px",textAlign:"center"}}>
    <div style={{fontSize:40,marginBottom:12}}>🔁</div>
    <div style={{fontFamily:"var(--font-display)",fontSize:24,color:C.t1,marginBottom:8}}>This needs pricing again</div>
    <div style={{color:C.t2,fontSize:14,lineHeight:1.5,marginBottom:20}}>{msg||"Part of this trip was priced for a different number of people. Nothing has been charged or booked."}</div>
    <button disabled={busy} onClick={async()=>{
      if(busy)return;
      setBusy(true);
      const problems=[];
      for(const id of repriceIds){
        try{
          const r=await fetchWithin(`/api/bookings/${id}/options`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({reprice:true})},30000,"pricing it again");
          const d=await r.json().catch(()=>({}));
          if(!r.ok)problems.push({text:d.error||"Couldn't price that again.",code:d.code||null});
        }catch(e){ console.error("[checkout] reprice failed",{id},e); problems.push({text:e.message||"Couldn't price that again.",code:null}); }
      }
      setBusy(false);
      // Paid towards already, or nothing kept to price again as the same
      // one: pressing this again cannot help, so the way on is the options.
      const stuck=problems.find(p=>p.code==="paid"||p.code==="pick");
      if(stuck){ setMsg(stuck.text); setRepriceStuck(true); return; }
      if(problems.length){ toast(problems[0].text); return; }
      setRepriceIds([]); setPhase("loading"); load();
    }} style={{padding:"12px 24px",borderRadius:14,border:"none",background:C.accent,color:C.onAccent,fontWeight:700,opacity:busy?.6:1,display:repriceStuck?"none":undefined}}>{busy?"Pricing…":"Price it again"}</button>
    {repriceStuck&&(
      <button onClick={()=>replace?replace("planDetail",{planId,groupId,initialTab:"bookings"}):onBack()}
        style={{padding:"12px 24px",borderRadius:14,border:"none",background:C.accent,color:C.onAccent,fontWeight:700}}>See the options</button>
    )}
    <div {...pressable} onClick={onBack} style={{marginTop:14,color:C.t2,fontSize:13,cursor:"pointer"}}>Back to trip</div>
  </div></div>);

  if(phase==="approving")return(<div className="sc"><div style={{padding:"80px 24px",textAlign:"center"}}>
    <div style={{fontSize:40,marginBottom:14}}>✨</div>
    <div style={{color:C.t1,fontWeight:600}}>Locking it all in…</div>
    <div style={{color:C.t2,fontSize:13,marginTop:6}}>This takes a few seconds</div>
  </div></div>);

  // Approval refused some of it. Each refusal sits next to its own way on —
  // this used to be one sentence of joined-up server messages over a single
  // "Go back", with the money already taken.
  if(phase==="problems"){
    const rowOf=id=>(bookings||[]).find(b=>b.id===id);
    const btn={background:"none",border:`1px solid ${C.border}`,color:C.accentText,fontSize:12.5,fontWeight:700,padding:"7px 12px",borderRadius:999,cursor:"pointer"};
    return(<div className="sc" style={{paddingBottom:40}}>
      <div style={{padding:"18px 20px 6px"}}>
        <span style={{fontFamily:"var(--font-display)",fontSize:22,color:C.t1}}>Not everything was booked</span>
      </div>
      <div style={{padding:"6px 20px 0"}}>
        <div style={{fontSize:13,color:C.t2,lineHeight:1.5,marginBottom:14}}>
          {problems.length===1?"One booking isn't done yet.":`${problems.length} bookings aren't done yet.`}
          {" "}Each one says why and what you can do about it.
          {myPaid>0?` Your payment of ${fmt(myPaid)} is recorded.`:""}
        </div>
        {problems.map(p=>{
          const row=rowOf(p.bookingId)||p.row;
          const mine=namesMe(p.who,group?.members,me);
          // A table: its hold, its other time or its refusal, answered here
          // through the same approval — press two included.
          const table=p.seed?tableFor(tables.list,{bookingId:p.bookingId}):null;
          if(table)return(
            <div key={p.bookingId} style={{marginBottom:12,padding:"12px 14px",background:C.s2,border:`1px solid ${C.border}`,borderRadius:14}}>
              <div style={{fontSize:13.5,color:C.t1,fontWeight:600,marginBottom:2}}>{itemTitle(row,lineTitle(row))}</div>
              <TableReserve entry={table} planId={planId} solo={participants<=1} toast={toast} onChanged={tablesChanged} via="approve" seed={p.seed}/>
            </div>
          );
          return(
            <div key={p.bookingId} style={{marginBottom:12,padding:"12px 14px",background:C.s2,border:`1px solid ${C.border}`,borderRadius:14}}>
              <div style={{fontSize:13.5,color:C.t1,fontWeight:600,marginBottom:4}}>{itemTitle(row,lineTitle(row))}</div>
              <div style={{fontSize:12.5,color:C.t2,lineHeight:1.5,marginBottom:8}}>{p.message}</div>
              {p.step==="details"&&(
                <div>
                  {!mine&&(
                    <div style={{fontSize:12,color:C.t3,lineHeight:1.5,marginBottom:8}}>
                      {p.who.length===1?"They add theirs":"They each add theirs"} in their own Profile, under flying details. Then press Try again here.
                    </div>
                  )}
                  <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
                    {mine&&goToProfileSection&&(
                      <button onClick={()=>goToProfileSection("flying")} style={btn}>Add your travel details →</button>
                    )}
                    <button disabled={busy} onClick={()=>approveAll(false)} style={btn}>Try again</button>
                  </div>
                </div>
              )}
              {p.step==="retry"&&(
                <button disabled={busy} onClick={()=>approveAll(false)} style={btn}>Try again</button>
              )}
              {/* The provider refused it and it is marked failed: approval
                  passes a failed row by, so "Try again" did nothing. Pricing
                  the line again is the way on, with the page for whatever
                  detail the reason names. */}
              {p.step==="price_again"&&(()=>{
                const fix=fixFor(row?.error||p.message);
                return(
                  <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
                    {fix&&goToProfileSection&&(
                      <button onClick={()=>goToProfileSection(fix.section)} style={btn}>{fix.label}</button>
                    )}
                    <button onClick={()=>{setPhase("loading");load();}} style={btn}>Price it again</button>
                  </div>
                );
              })()}
              {p.step==="other_options"&&row&&(
                <ChoicePanel booking={row} vertical={row.vertical} toast={toast} onChanged={()=>{setPhase("loading");load();}}/>
              )}
              {p.step==="plan"&&(
                <button onClick={()=>replace?replace("planDetail",{planId,groupId,initialTab:"bookings"}):onBack()} style={btn}>
                  Change it on the plan →
                </button>
              )}
              {p.step==="recheck"&&(
                <button onClick={()=>{setPhase("loading");load();}} style={btn}>Check again</button>
              )}
            </div>
          );
        })}
        {spare>0&&refundBox(null,{email:false})}
        <a href={writeIn("A booking that didn't go through",{bookings:problems.map(p=>p.bookingId)})}
          style={{display:"block",textAlign:"center",margin:"4px 0 16px",color:C.accentText,fontSize:12.5,fontWeight:600,textDecoration:"none"}}>
          Email {SUPPORT_EMAIL} with the references →
        </a>
        <button onClick={()=>replace?replace("planDetail",{planId,groupId,initialTab:"itinerary"}):onBack()}
          style={{width:"100%",padding:"15px",borderRadius:14,border:"none",background:C.accent,color:C.onAccent,fontWeight:700,fontSize:15}}>See my itinerary</button>
      </div>
    </div>);
  }

  if(phase==="done"){
    // Green when something was booked; the party is only for everything
    // (owner, 25 September), and it is the full-screen celebration, once per
    // plan — not confetti here every time this screen is reached.
    const celebrate=claim==="all_booked"||claim==="partly_booked";
    const failedRows=checkout.rows.filter(r=>r.status==="failed");
    return(<div className="sc" style={{paddingBottom:40,position:"relative",overflow:"hidden"}}>
      {celebrating&&<Celebration {...celebrationFor(plan,group)} onDone={endCelebration}/>}
      <div style={{background:celebrate?`linear-gradient(145deg,#064E3B,${C.green})`:`linear-gradient(145deg,#3B2F0B,#7C5A12)`,padding:"48px 28px 36px",textAlign:"center"}}>
        <div style={{width:72,height:72,borderRadius:"50%",background:"rgba(255,255,255,.15)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:32,margin:"0 auto 16px",color:"white"}}>{celebrate?"✓":"!"}</div>
        {/* Nothing in the app books an itinerary yet, so when no booking rows
            exist this said "You're all booked!" over a line reading "Nothing is
            priced yet" \u2014 contradicting itself on the screen where a real card
            had just been charged. Money in is worth celebrating; it is simply
            not the same claim as a booking. */}
        <div style={{fontFamily:"var(--font-display)",fontSize:30,color:"white",marginBottom:6}}>
          {said.title}
        </div>
        <div style={{fontSize:14,color:"rgba(255,255,255,.75)"}}>
          {said.sub}
        </div>
      </div>
      <div style={{padding:"20px 20px 0"}}>
        {/* What this person has paid in, read after approving. This showed
            `myShareCents` — the amount they were about to pay when the screen
            opened — so pressing Book it on a plan somebody else had paid for
            read "Amount charged $0", and a top-up read as the whole trip. */}
        {myPaid>0&&(
          <div style={{background:C.s2,border:`1px solid ${C.border}`,borderRadius:16,overflow:"hidden",marginBottom:16}}>
            <div style={{padding:"12px 16px",borderBottom:`1px solid ${C.border}`,display:"flex",justifyContent:"space-between"}}>
              <span style={{fontSize:13,color:C.t2}}>Paid by you</span>
              <span style={{fontSize:13,color:C.t1,fontWeight:700}}>{fmt(myPaid)}</span></div>
            <div style={{padding:"12px 16px",display:"flex",justifyContent:"space-between"}}>
              <span style={{fontSize:13,color:C.t2}}>Security</span>
              <span style={{fontSize:12,color:C.green,fontWeight:600}}>🔒 Secured by Stripe</span></div>
          </div>
        )}
        {/* Every booking that failed, with a way on from it. "Couldn't book"
            as a chip and nothing else was the old ending: the provider's
            reason, then pricing the line again (which /bookable does for a
            failed line even after payment, since its money is already in),
            the page that takes a missing detail, and the money back. */}
        {failedRows.length>0&&(
          <div style={{marginBottom:16,padding:"12px 14px",background:C.amberDim,border:`1px solid ${C.border}`,borderRadius:14}}>
            {failedRows.map((b,i)=>{
              const fix=fixFor(b.error);
              return(
                <div key={b.id||i} style={{fontSize:12.5,color:C.t1,lineHeight:1.5,marginBottom:8}}>
                  <span style={{fontWeight:600}}>{itemTitle(b,lineTitle(b))}</span>
                  {b.error?<span style={{color:C.t2}}> — {b.error}</span>:null}
                  {fix&&goToProfileSection&&(
                    <div><button onClick={()=>goToProfileSection(fix.section)}
                      style={{marginTop:4,background:"none",border:`1px solid ${C.border}`,color:C.accentText,fontSize:12,fontWeight:700,padding:"6px 11px",borderRadius:999,cursor:"pointer"}}>{fix.label}</button></div>
                  )}
                </div>
              );
            })}
            <button onClick={()=>{setPhase("loading");load();}}
              style={{background:"none",border:`1px solid ${C.border}`,color:C.accentText,fontSize:12.5,fontWeight:700,padding:"7px 12px",borderRadius:999,cursor:"pointer"}}>
              Price {failedRows.length===1?"it":"them"} again
            </button>
          </div>
        )}
        {spare>0&&refundBox(null)}
        <div style={{marginBottom:16}}>
          <div className="sl" style={{marginBottom:10}}>Your bookings</div>
          {/* Lines of the itinerary that are not on this list. Said here, on
              the screen where somebody is about to pay, because the amount
              below covers what is listed and nothing else. */}
          {unsettled.length>0&&(
            <div style={{margin:"0 0 12px",padding:"11px 13px",background:C.amberDim,border:`1px solid ${C.border}`,borderRadius:14}}>
              <div style={{fontSize:12.5,color:C.t1,fontWeight:600,marginBottom:5}}>Not ready to pay yet</div>
              {unsettled.map((u,i)=>(<div key={i} style={{fontSize:12,color:C.t2,lineHeight:1.5}}>{u.title} — {u.why}</div>))}
            </div>
          )}
          {unbooked.length>0&&(
            <div style={{margin:"0 0 12px",padding:"11px 13px",background:C.amberDim,border:`1px solid ${C.border}`,borderRadius:14}}>
              <div style={{fontSize:12.5,color:C.t1,fontWeight:600,marginBottom:5}}>
                {unbooked.length===1?"One thing isn't in this total":`${unbooked.length} things aren't in this total`}
              </div>
              {/* All of them. This showed the first four, so a trip with
                  nine things Reach could not book told you about four and
                  left five for you to discover on the day. */}
              {unbooked.map((u,i)=>{
                const fix=fixFor(u.why);
                return(
                  <div key={i} style={{fontSize:12,color:C.t2,lineHeight:1.5,marginBottom:fix?6:0}}>
                    {u.title} — {u.why}
                    {/* The reason names a thing that is missing; this is where
                        that thing is entered. Without it the screen says what
                        is wrong and leaves finding the page to the person it
                        is telling. */}
                    {fix&&goToProfileSection&&(
                      <div><button onClick={()=>goToProfileSection(fix.section)}
                        style={{marginTop:4,background:"none",border:`1px solid ${C.border}`,
                          color:C.accentText,fontSize:12,fontWeight:700,padding:"6px 11px",
                          borderRadius:999,cursor:"pointer"}}>{fix.label}</button></div>
                    )}
                  </div>
                );
              })}
              <div style={{fontSize:11.5,color:C.t3,marginTop:6,lineHeight:1.45}}>
                You are paying for what is listed below.
              </div>
            </div>
          )}
          {/* Failed ones are listed once, above, with what to do about them. */}
          {lines.filter(it=>!isYours(it)&&it.st!=="failed").map((it,i)=>(<div key={i} style={{display:"flex",alignItems:"center",gap:12,padding:"10px 4px"}}>
            <span style={{fontSize:20}}>{it.icon}</span>
            <div style={{flex:1}}><div style={{fontSize:14,color:C.t1,fontWeight:600}}>{it.l}</div>
              {it.d?<div style={{fontSize:12,color:C.t2}}>{it.d}</div>:null}</div>
            {/* Every status that was not "confirmed" or "pending" used to fall
                through to "Booked \u2713" in green — so a booking that FAILED, or
                was cancelled, told somebody it was booked. On the screen after
                a real card payment, that is the worst thing the app could say.
                Each state now says what it is, and only one of them is green. */}
            {it.st?chip(BOOKING_STATE[it.st]?.label||"Not booked",BOOKING_STATE[it.st]?.tone||"plain"):null}
            {it.href?(
              <a href={it.href} target="_blank" rel="noopener noreferrer"
                style={{fontSize:12,fontWeight:700,color:C.accentText,textDecoration:"none",whiteSpace:"nowrap"}}>
                Finish on {PROVIDER_NAME[it.provider]||"their site"} →
              </a>
            ):null}
            {/* Finished there: said here, on the same row. A link with no way
                to say it worked left the trip waiting on it for good. */}
            {it.href&&it.id&&it.st!=="confirmed"?(
              <button disabled={capturing===it.id} onClick={()=>captureBooking(it.id,"confirmed")}
                style={{fontSize:12,fontWeight:700,color:C.green,background:"none",border:"none",padding:"4px 0",cursor:"pointer",whiteSpace:"nowrap"}}>
                {capturing===it.id?"…":BOOKED_IT}
              </button>
            ):null}
          </div>))}
        </div>
        {/* What is left, and how to do it — on the screen that just took the
            money, because this is the moment somebody is willing to finish
            the job. "Book everything" books everything Reach can book; a
            table it is not allowed to take and a ticket somebody else sells
            are the two it cannot, and both of those have a link or a number
            sitting on the row. Naming them without those was the old screen:
            a to-do list with nothing to press.
            The same ItemActions the plan screen and the budget tab use, and
            the same markGot, so ticking one off here ticks it off there. */}
        {stillOpen.length>0&&(
          <div style={{marginBottom:16}}>
            <div className="sl" style={{marginBottom:6}}>
              {plural(stillOpen.length,"thing","things")} left for you
            </div>
            <div style={{fontSize:12.5,color:C.t2,lineHeight:1.5,marginBottom:10}}>
              Reach booked what it could. These are the ones it can't book —
              here is the way in to each of them.
            </div>
            <div style={{background:C.s2,border:`1px solid ${C.border}`,borderRadius:16,padding:"4px 14px"}}>
              {stillOpen.map((item,i)=>(
                <div key={item.id||i} style={{padding:"11px 0",borderTop:i?`1px solid ${C.border}`:"none"}}>
                  <div style={{fontSize:13.5,color:C.t1,lineHeight:1.4}}>{item.title}</div>
                  {item.time&&<div style={{fontSize:11.5,color:C.t3,marginTop:1}}>{item.time}</div>}
                  {item.payment_note&&(
                    <div style={{display:"flex",gap:6,marginTop:4,fontSize:11.5,lineHeight:1.45,
                      color:/cash only/i.test(item.payment_note)?C.amber:C.t3}}>
                      <span style={{flexShrink:0}}>{/cash only/i.test(item.payment_note)?"💵":"💳"}</span>
                      <span>{item.payment_note}</span>
                    </div>
                  )}
                  <ItemActions item={item} markGot={markGot} tight city={plan?.destinationCity||plan?.destination}/>
                </div>
              ))}
            </div>
          </div>
        )}
        {/* Everything on this trip is arranged — said only when it is true,
            which is when nothing Reach cannot book is still outstanding. */}
        {stillOpen.length===0&&yoursToBook.length>0&&(
          <div style={{marginBottom:16,padding:"12px 14px",background:C.greenDim,
            border:`1px solid ${C.green}`,borderRadius:14,fontSize:12.5,color:C.t1,lineHeight:1.5}}>
            ✓ Every table and ticket on this trip is sorted, and Reach has the rest.
          </div>
        )}
        {/* This was onBack, which is not what it says. Back from here is
            wherever checkout was opened from — usually the plan's overview,
            sometimes the group — so the one button on the screen after a
            payment took people somewhere other than the thing they had just
            paid for. `replace` rather than `push`: going back from the
            itinerary must not land on a checkout screen whose "Looks good"
            would start a second payment. */}
        <button onClick={()=>replace
            ?replace("planDetail",{planId,groupId,initialTab:"itinerary"})
            :onBack()}
          style={{width:"100%",padding:"15px",borderRadius:14,border:"none",background:C.accent,color:C.onAccent,fontWeight:700,fontSize:15}}>See my itinerary</button>
      </div>
    </div>);
  }

  if(phase==="pay")return(<div className="sc" style={{paddingBottom:40}}>
    <div style={{padding:"18px 20px 6px",display:"flex",alignItems:"center",gap:10}}>
      <span onClick={()=>setPhase("review")} style={{cursor:"pointer",color:C.t2,fontSize:20}}>←</span>
      <span style={{fontFamily:"var(--font-display)",fontSize:22,color:C.t1}}>Your share · {fmt(myShareCents)}</span>
    </div>
    <div style={{padding:"8px 20px 0"}}>
      <div ref={payRef} style={{minHeight:220,background:C.s2,border:`1px solid ${C.border}`,borderRadius:16,padding:14}}/>
      {!payReady&&<div style={{textAlign:"center",color:C.t2,fontSize:13,marginTop:10}}>Loading secure payment…</div>}
      <button disabled={!payReady||busy} onClick={confirmPay}
        style={{width:"100%",marginTop:16,padding:"15px",borderRadius:14,border:"none",background:C.accent,color:C.onAccent,fontWeight:700,fontSize:15,opacity:(!payReady||busy)?.6:1}}>
        {busy?"Paying\u2026":`Pay ${fmt(myShareCents)}`}</button>
      <div style={{textAlign:"center",fontSize:12,color:C.t2,marginTop:10}}>🔒 Secured by Stripe · you only pay your share</div>
    </div>
  </div>);

  // phase === review
  return(<div className="sc" style={{paddingBottom:40}}>
    <div style={{padding:"18px 20px 6px",display:"flex",alignItems:"center",gap:10}}>
      <span onClick={onBack} style={{cursor:"pointer",color:C.t2,fontSize:20}}>←</span>
      <span style={{fontFamily:"var(--font-display)",fontSize:22,color:C.t1}}>{plan?.destination||plan?.name||"Your trip"}</span>
    </div>
    <div style={{padding:"6px 20px 0"}}>
      <div style={{background:C.s2,border:`1px solid ${C.border}`,borderRadius:16,padding:"6px 4px",marginBottom:14}}>
        {/* Only what Reach is booking and charging for. Anything the
            traveller books themselves has moved to the one section below
            that is about exactly that — it used to be in both, with "Yours
            to book" as a pill up here and "things you book yourself" as a
            heading down there. */}
        {lines.filter(it=>!isYours(it)&&!it.table).map((it,i)=>(<div key={i} style={{display:"flex",alignItems:"center",gap:12,padding:"10px 12px",borderBottom:i<lines.length-1?`1px solid ${C.border}`:"none"}}>
          <span style={{fontSize:20}}>{it.icon}</span>
          <div style={{flex:1}}><div style={{fontSize:14,color:C.t1,fontWeight:600}}>{it.l}</div>
            {it.when?<div style={{fontSize:12,color:C.t2}}>{it.when}</div>:null}
            {/* What it is — the flights, the room and the nights, and anything
                the hotel charges at the desk — and what it costs. Every row
                read only "We book this for you" over one total. */}
            {it.info&&it.info!==it.l?<div style={{fontSize:12,color:C.t2,lineHeight:1.4}}>{it.info}</div>:null}
            {it.a>0?<div style={{fontSize:12,color:C.t1,fontWeight:600}}>{`$${(it.a/100).toFixed(2)}`}</div>:null}
            {/* The public price, where a supplier gave one, and ours is
                dearer by more than the tolerance: said, with the way to book
                it directly (L3; lib/integrity/price-parity.ts). Never said
                when nothing was checked. */}
            {(()=>{
              const p=it.raw&&it.st!=="confirmed"?parityOf(it.raw):null;
              if(!p?.tellMember)return null;
              const href=directLink(it.raw);
              return(
                <div style={{fontSize:12,color:C.t2,lineHeight:1.45,marginTop:2}}>
                  {`Listed publicly for ${fmt(p.publicCents)}, taxes in — ${fmt(p.cheaperPubliclyByCents)} less than here.`}
                  {href?<> <a href={href} target="_blank" rel="noopener noreferrer" style={{color:C.accentText,fontWeight:700,textDecoration:"none"}}>{CHEAPER_DIRECTLY}</a></>:null}
                </div>
              );
            })()}
            {it.d?<div style={{fontSize:12,color:C.t2}}>{it.d}</div>:null}
            <HoldToggle bookingId={it.id} status={it.st} toast={toast} onChanged={load}/></div>
          {/* Same fall-through as the success screen had: anything that was
              not confirmed or awaiting_approval read "We're on it", so a
              booking that had already failed claimed somebody was working on
              it. One map, so the two screens cannot drift apart again. */}
          {it.st?chip(BOOKING_STATE[it.st]?.label||"Not booked",BOOKING_STATE[it.st]?.tone||"plain"):null}
          {it.href?(
            <a href={it.href} target="_blank" rel="noopener noreferrer"
              onClick={()=>setHandedOver(h=>({...h,[it.id]:true}))}
              style={{fontSize:12,fontWeight:700,color:C.accentText,textDecoration:"none",whiteSpace:"nowrap"}}>
              {it.provider==="resy"||it.provider==="opentable"||it.provider==="tock"
                ?`Reserve on ${PROVIDER_NAME[it.provider]} →`
                :`Finish on ${PROVIDER_NAME[it.provider]||"their site"} →`}
            </a>
          ):it.phone?(
            // No platform, but a telephone. Ringing is how most restaurants
            // take a table, and a tap dials it on the device this is on.
            <a href={`tel:${String(it.phone).replace(/[^0-9+]/g,"")}`}
              onClick={()=>setHandedOver(h=>({...h,[it.id]:true}))}
              style={{fontSize:12,fontWeight:700,color:C.accentText,textDecoration:"none",whiteSpace:"nowrap"}}>
              Call to reserve →
            </a>
          ):null}
        </div>))}
      </div>
      {/* Only the person who booked it knows whether there was a table, so
          the app asks them rather than guessing from a click. Shown once
          they have been handed over, and for anything already waiting. */}
      {lines.filter(it=>!it.table&&(handedOver[it.id]||((it.href||it.phone)&&it.st==="redirected"))&&it.st!=="confirmed").map(it=>(
        <div key={`cap-${it.id}`} style={{margin:"0 4px 12px",padding:"12px 14px",background:C.s2,
          border:`1px solid ${C.border}`,borderRadius:14}}>
          <div style={{fontSize:13,color:C.t1,fontWeight:600,marginBottom:2}}>{it.l}</div>
          {PLATFORM_PERK[it.provider]&&(
            <div style={{fontSize:11.5,color:C.t3,lineHeight:1.5,marginBottom:8}}>
              {PLATFORM_PERK[it.provider]}
            </div>
          )}
          <div style={{fontSize:12,color:C.t2,lineHeight:1.5,marginBottom:10}}>
            {it.when?`For ${it.when}. `:""}{confirmQuestion(it.vertical)}
          </div>
          <input className="inp" aria-label={`Confirmation number for ${it.l}`} placeholder="Confirmation number (optional)"
            value={capturedRef[it.id]||""} onChange={e=>{const v=e.target.value;setCapturedRef(m=>({...m,[it.id]:v}));}}
            style={{marginBottom:8}}/>
          <div style={{display:"flex",gap:8}}>
            <button className="bs" style={{flex:1,color:C.green,borderColor:C.green}}
              disabled={capturing===it.id} onClick={()=>captureBooking(it.id,"confirmed")}>
              {capturing===it.id?"…":BOOKED_IT}
            </button>
            <button className="bs" style={{flex:1}}
              disabled={capturing===it.id} onClick={()=>captureBooking(it.id,"failed")}>
              Couldn't book
            </button>
          </div>
        </div>
      ))}
      {/* Before the money, not only after it. The rows above are what Reach
          is booking; these are the lines of the same trip it is not allowed
          to — a table that has to go on the traveller's own card, a ticket
          somebody else sells — and the total below covers none of them.
          Saying so here is the difference between a total that looks like
          the trip and a total somebody understands.
          Anything that already has a booking row above is excluded, so no
          dinner appears twice under two headings. */}
      {/* Dinner: what Reach will do with each table, and doing it — Reach
          books it on the platform, calls, or hands it over with the next
          option on screen. No money: a table is never in the total below. */}
      {lines.some(it=>it.table)&&(
        <div style={{margin:"0 4px 16px",padding:"12px 14px",background:C.s2,border:`1px solid ${C.border}`,borderRadius:14}}>
          <div style={{fontSize:13,color:C.t1,fontWeight:600,marginBottom:2}}>{lines.filter(it=>it.table).length===1?"Dinner":"Tables"}</div>
          <div style={{fontSize:11.5,color:C.t3,lineHeight:1.5,marginBottom:4}}>Reach takes no payment for a table, and none is in the total below.</div>
          {lines.filter(it=>it.table).map((it,i)=>(
            <div key={it.id||`t${i}`} style={{padding:"9px 0",borderTop:i?`1px solid ${C.border}`:"none"}}>
              <div style={{fontSize:12.5,color:C.t1,fontWeight:600,lineHeight:1.4}}>{it.l}</div>
              {/* Book it, below, books these too: the row does not offer it again. */}
              <TableReserve entry={it.table} planId={planId} solo={participants<=1} toast={toast} onChanged={tablesChanged}
                noPrimary={bookItCovers(it.table,checkout.step)}/>
            </div>
          ))}
        </div>
      )}
      {(()=>{
        // The two halves of "yours", in one list. A booking row Reach is not
        // booking and an itinerary line that never got a row are the same
        // thing to the person reading this, whatever table they live in, and
        // there is no overlap: `yoursToBook` already drops anything that has
        // a booking row.
        const mine=lines.filter(isYours);
        // Lines marked done stay, showing that they are done. Dropping them
        // off the list the moment "I've sorted it" was pressed meant the one
        // screen before paying never confirmed the table was reserved — the
        // person had to trust that a line vanishing meant it had worked.
        const total=mine.length+yoursToBook.length;
        if(!total)return null;
        const open=mine.length+stillOpen.length;
        return(
        <div style={{margin:"0 4px 16px",padding:"12px 14px",background:C.s2,
          border:`1px solid ${C.border}`,borderRadius:14}}>
          <div style={{fontSize:13,color:C.t1,fontWeight:600,marginBottom:4}}>
            {open?`${plural(open,"thing","things")} you book yourself`:"Everything you book yourself is sorted ✓"}
          </div>
          <div style={{fontSize:11.5,color:C.t3,lineHeight:1.5,marginBottom:8}}>
            Not in the total below. You can do them now or after paying — a table
            goes on your own card so your card's dining benefits still count.
          </div>
          {mine.map((it,i)=>(
            <div key={it.id||`b${i}`} style={{padding:"9px 0",borderTop:i?`1px solid ${C.border}`:"none"}}>
              <div style={{fontSize:12.5,color:C.t1,lineHeight:1.4}}>{it.l}</div>
              {it.when?<div style={{fontSize:11,color:C.t2,marginTop:1}}>{it.when}</div>:null}
              {it.d?<div style={{fontSize:11,color:C.t3,marginTop:1}}>{it.d}</div>:null}
              <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:6}}>
                {it.href?(
                  <a href={it.href} target="_blank" rel="noopener noreferrer"
                    onClick={()=>setHandedOver(h=>({...h,[it.id]:true}))}
                    style={{display:"inline-flex",alignItems:"center",gap:6,border:`1px solid ${C.border}`,
                      color:C.accentText,fontSize:12.5,fontWeight:600,padding:"7px 12px",
                      borderRadius:999,textDecoration:"none"}}>
                    {it.provider==="resy"||it.provider==="opentable"||it.provider==="tock"
                      ?`Reserve on ${PROVIDER_NAME[it.provider]} →`
                      :`Finish on ${PROVIDER_NAME[it.provider]||"their site"} →`}
                  </a>
                ):null}
                {!it.href&&it.phone?(
                  <a href={`tel:${String(it.phone).replace(/[^0-9+]/g,"")}`}
                    onClick={()=>setHandedOver(h=>({...h,[it.id]:true}))}
                    style={{display:"inline-flex",alignItems:"center",gap:6,border:`1px solid ${C.border}`,
                      color:C.accentText,fontSize:12.5,fontWeight:600,padding:"7px 12px",
                      borderRadius:999,textDecoration:"none"}}>
                    📞 Call to reserve →
                  </a>
                ):null}
                {/* Back after finishing it elsewhere: "Booked it ✓" is here
                    too, not only straight after tapping the link this visit —
                    it opens the same question below, with the number. */}
                {it.id&&!isTempId(it.id)&&!handedOver[it.id]&&it.st!=="confirmed"&&it.st!=="redirected"?(
                  <button onClick={()=>setHandedOver(h=>({...h,[it.id]:true}))}
                    style={{display:"inline-flex",alignItems:"center",gap:6,border:`1px solid ${C.border}`,background:"none",
                      color:C.green,fontSize:12.5,fontWeight:600,padding:"7px 12px",borderRadius:999,cursor:"pointer"}}>
                    {BOOKED_IT}
                  </button>
                ):null}
              </div>
            </div>
          ))}
          {yoursToBook.map((item,i)=>(
            <div key={item.id||i} style={{padding:"9px 0",borderTop:(i||mine.length)?`1px solid ${C.border}`:"none"}}>
              <div style={{fontSize:12.5,color:C.t1,lineHeight:1.4}}>{item.title}</div>
              {/* The night the table is for, from the line itself — and,
                  when nobody gave a time, that no time is set. */}
              {item.type==="restaurant"?(
                <div style={{fontSize:11,color:C.t2,marginTop:2}}>
                  {whenSaid(lineWhen(item.time,{startDate:plan?.startDate,endDate:plan?.endDate}))}
                </div>
              ):null}
              {/* What one person spends there, as the generator estimated it —
                  its costs are per person by instruction. Labelled, because
                  nobody has read this place's menu for us. */}
              {item.cost_cents>0?(
                <div style={{fontSize:11,color:C.t3,marginTop:2}}>
                  About {fmt(item.cost_cents)} a person · estimate
                </div>
              ):null}
              <ItemActions item={item} markGot={markGot} tight city={plan?.destinationCity||plan?.destination}/>
            </div>
          ))}
        </div>
        );
      })()}
      {/* What the fare or the room allows, and what happens to its price,
          before anybody pays towards it or books it. The flight quote has
          stored Duffel's change and refund terms since it was written, and
          this screen dropped them: somebody paid their share of a
          non-refundable fare having been told nothing. Unknown terms are
          said as unknown — a blank reads as "no catch". */}
      {(checkout.step==="pay"||checkout.step==="top_up"||checkout.step==="book")&&(()=>{
        const terms=bookingFactsFrom(checkout.rows).map(f=>({f,t:termsFor(f)})).filter(x=>x.t);
        if(!terms.length)return null;
        return(
          <div style={{margin:"0 4px 14px",padding:"12px 14px",background:C.s2,border:`1px solid ${C.border}`,borderRadius:14}}>
            <div style={{fontSize:13,color:C.t1,fontWeight:600,marginBottom:4}}>
              {checkout.step==="book"?"Before it's booked":"Before you pay"}
            </div>
            {terms.map(({f,t},i)=>(
              <div key={f.id} style={{padding:"7px 0",borderTop:i?`1px solid ${C.border}`:"none"}}>
                <div style={{fontSize:12.5,color:C.t1,lineHeight:1.4}}>{itemTitle(f,lineTitle({itinerary_item_id:f.itineraryItemId}))}</div>
                <div style={{fontSize:12,color:C.t2,lineHeight:1.5,marginTop:2}}>{t.terms}</div>
                {t.kept&&<div style={{fontSize:11.5,color:C.t3,lineHeight:1.5,marginTop:2}}>{t.kept}</div>}
              </div>
            ))}
            {/* Once, for the whole block: what approval does to the price
                between now and the booking. It used to name a time the price was "held" to,
                over the offer's expiry, a hold nothing used. */}
            <div style={{fontSize:11.5,color:C.t3,lineHeight:1.5,marginTop:6,paddingTop:6,borderTop:`1px solid ${C.border}`}}>{PRICE_CHECK_WORDS}</div>
          </div>
        );
      })()}
      {/* The server's own sentence from the last approval, when it sent
          somebody back here: a price that rose by a small amount is money
          still to pay in, and this says how much and why. */}
      {notice?(
        <div style={{margin:"0 4px 12px",padding:"11px 13px",background:C.amberDim,border:`1px solid ${C.border}`,borderRadius:14,fontSize:12.5,color:C.t1,lineHeight:1.5}}>{notice}</div>
      ):null}
      {(()=>{
        const s=checkout.step;
        const paying=s==="pay"||s==="top_up";
        const share=participants<=1?"Your trip":`Your share of ${plural(participants,"person","people")}`;
        // A figure here while the button is disabled is the screen saying
        // "you owe $1,474" and "we're still pricing this" at once. The
        // server's funding target was zero and this still read $1,474,
        // because with nothing quoted the share falls back to the trip's
        // budget — an estimate, printed in the place a person reads as a
        // bill. Until there is something real to charge, no number. Once
        // somebody has paid, the number is what they paid.
        const label=s==="top_up"?"Still to pay":paying?share:myPaid>0?"Paid by you":share;
        const value=paying?(checkout.canPay?fmt(myShareCents):"—"):myPaid>0?fmt(myPaid):"—";
        return(
          <div style={{padding:"0 4px",marginBottom:16}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline"}}>
              <span style={{fontSize:14,color:C.t2}}>{label}</span>
              <span style={{fontFamily:"var(--font-display)",fontSize:28,color:C.t1}}>{value}</span>
            </div>
            {/* Why there is more to pay, from the server's figures. A share
                rises when a price rose and somebody accepted it, or when a
                line was priced after the first payment. */}
            {s==="top_up"&&(
              <div style={{fontSize:12,color:C.t2,lineHeight:1.5,marginTop:4}}>
                You've paid {fmt(myPaid)}. Your share is now {fmt(funding?.myShareCents)}, so {fmt(myShareCents)} is still to pay.
              </div>
            )}
            {/* Said before anybody pays, never found out after: the share is
                over the budget a head the plan was made with. The Charleston
                demo asked $969.24 of a $900 budget and said nothing. */}
            {(()=>{const over=overBudgetCents(funding?.myShareCents,plan?.budget);return paying&&checkout.canPay&&over>0?(
              <div role="note" style={{fontSize:12,color:C.t1,lineHeight:1.5,marginTop:6,padding:"8px 10px",borderRadius:10,background:C.s2,border:`1px solid ${C.border}`}}>
                {`That's ${fmt(over)} over the ${fmt(Math.round(plan.budget*100))}-a-head budget this trip was planned with.`} Swap the hotel or flight on the plan, or go ahead if that's fine.
              </div>):null;})()}
          </div>
        );
      })()}
      {/* Priced separately from the total above, which is this member's
          share: concierge rows are real things being arranged whose cost is
          settled on the phone, so they are named rather than counted as $0. */}
      {checkout.conciergeNote?(
        <div style={{fontSize:12,color:C.t2,marginBottom:10,padding:"0 4px"}}>{checkout.conciergeNote}</div>
      ):null}
      {(()=>{
        const s=checkout.step;
        const big={width:"100%",padding:"16px",borderRadius:14,border:"none",background:C.accent,color:C.onAccent,fontWeight:700,fontSize:16};
        // Paid, and nothing bought. This said "Nothing to pay" — true, and
        // the whole of what somebody who had just paid $1,474 for a trip
        // with no bookings was told. Now it says what happened and offers
        // the money back, beside the way to price it all again.
        if(s==="paid_nothing_booked"){
          const collected=funding?.collectedCents||0;
          return(
            <div>
              {myPaid>0
                ?refundBox(`You paid ${fmt(myPaid)}, and nothing was booked.`)
                :(<div style={{margin:"0 4px 14px",fontSize:13,color:C.t1,lineHeight:1.5}}>
                    {fmt(collected)} was paid towards this trip and nothing was booked. {canRefund
                      ?"Whoever paid can get it back from this screen."
                      :`Whoever paid can ask for it back at ${SUPPORT_EMAIL}.`}
                  </div>)}
              {/* The failed rows below carry their own "Try these again".
                  Offered here only when there are none, so the same action
                  is never on the screen twice. */}
              {checkout.broken.length===0&&(
                <button onClick={()=>{setPhase("loading");load();}} style={big}>Price the trip again</button>
              )}
            </div>
          );
        }
        // Nothing for Reach to charge, and nothing coming. A concert whose
        // ticket is bought from the seller, an evening of walk-ins. This
        // button sat disabled for ever under "we're still pricing this", so
        // a plan already as finished as it would ever get looked permanently
        // unfinished. There is nothing to pay, so say so and let them go.
        // Travel details before a flight is paid for or booked: the one
        // thing that would make the press below fail.
        if(na?.state==="needs_travel_details")return(
          <button onClick={()=>{tapped();goToProfileSection?goToProfileSection("flying"):toast("Add them in Profile, under flying details");}} style={big}>
            {na.cta.label}</button>
        );
        // Booked, or nothing left to book: the trip, not a second payment.
        if(na?.state==="booked")return(
          <div>
            {spare>0&&refundBox(null)}
            <button onClick={()=>{tapped();replace?replace("planDetail",{planId,groupId,initialTab:"bookings"}):onBack();}} style={big}>
              {na.cta.label}</button>
          </div>
        );
        if(s==="nothing")return(
          <button onClick={()=>replace?replace("planDetail",{planId,groupId}):onBack()} style={big}>
            Nothing to pay — take me to the plan</button>
        );
        // Paid for in full, and something waiting: the button that was
        // missing. Approval checks the plan's money, not the presser's, so
        // anyone on the trip may press it.
        if(s==="book")return(
          <button disabled={busy} onClick={()=>{tapped();approveAll(false);}} style={{...big,opacity:busy?.6:1}}>
            {busy?"One sec…":na?.state==="ready_to_book"?na.cta.label:"Book it"}</button>
        );
        if(s==="waiting")return(
          <div>
            {/* ✓ paid or grey, never an amount. A grey face nudges that
                one person; the button under them reminds everyone. */}
            <div style={{marginBottom:14}}>
              <WaitFaces planId={planId} kind="funding" um={um} toast={toast} solo={participants<=1} rev={facesRev}/>
            </div>
            <button disabled={nudging} onClick={()=>{tapped();nudge();}} style={{...big,opacity:nudging?.6:1}}>
              {nudging?"Sending…":na?.state==="waiting_on_payments"?na.cta.label:"Give them a nudge"}</button>
          </div>
        );
        if(s==="in_progress")return(
          <button onClick={()=>{setPhase("loading");load();}} style={big}>Check again</button>
        );
        // Sent to the provider and never answered, or stuck past any answer.
        // It may be bought, so there is no Book it — only who to ask, with
        // the references written in, and a fresh look.
        if(s==="in_doubt")return(
          <div>
            <div style={{margin:"0 4px 14px",padding:"12px 14px",background:C.amberDim,border:`1px solid ${C.border}`,borderRadius:14,textAlign:"left"}}>
              {checkout.inDoubt.map((b,i)=>(
                <div key={b.id||i} style={{fontSize:12.5,color:C.t1,fontWeight:600,lineHeight:1.5}}>{itemTitle(b,lineTitle(b))}</div>
              ))}
              <div style={{fontSize:12,color:C.t2,lineHeight:1.5,margin:"4px 0 10px"}}>
                {checkout.inDoubt.length===1?"This was":"These were"} sent to the provider and no answer came back, so {checkout.inDoubt.length===1?"it":"they"} may already be bought. Don't book {checkout.inDoubt.length===1?"it":"them"} again. {SUPPORT_EMAIL} can find out which, from the references.
              </div>
              <a href={writeIn("A booking that may have gone through",{bookings:checkout.inDoubt.map(b=>b.id).filter(Boolean)})}
                style={{color:C.accentText,fontSize:12.5,fontWeight:700,textDecoration:"none"}}>Email {SUPPORT_EMAIL} →</a>
            </div>
            <button onClick={()=>{setPhase("loading");load();}} style={big}>Check again</button>
          </div>
        );
        // Bought, and some of what was paid not spent — a booking failed
        // after the money came in. The refund sits beside the way out.
        if(s==="booked")return(
          <div>
            {spare>0&&refundBox(null)}
            <button onClick={()=>replace?replace("planDetail",{planId,groupId,initialTab:"itinerary"}):onBack()} style={big}>
              See my itinerary</button>
          </div>
        );
        // A button that cannot be pressed should not look like one that
        // can. This was the full gold with opacity .6, which on a dark
        // screen still reads as "tap me" — and the line under it said
        // "we're still pricing this". The screen was showing a live
        // button and telling you it was not ready in the same breath.
        const off=busy||!(s==="pay"||s==="top_up");
        return(
          <button disabled={off} onClick={()=>{tapped();startPayment();}}
            style={{width:"100%",padding:"16px",borderRadius:14,
              border:off?`1px solid ${C.border}`:"none",
              background:off?C.s2:C.accent,
              color:off?C.t3:C.onAccent,
              fontWeight:700,fontSize:16,
              cursor:off?"not-allowed":"pointer"}}>
            {busy?"One sec…":s==="top_up"?`Pay ${fmt(myShareCents)} more`:s==="pay"&&na?.state==="pay_share"&&na.checkoutStep==="pay"&&checkout.canPay?na.title:"Looks good"}</button>
        );
      })()}
      <div style={{textAlign:"center",fontSize:12,color:C.t2,marginTop:10}}>
        {/* The button used to be live over a total of $0. Whatever else is
            true, nobody should be invited to pay for a trip we have not
            managed to price. */}
        {/* What failed, why, and the two ways out of it. A booking that could
            not be made used to leave "Trip item (details coming) — Couldn't
            book" on the screen with nothing to do about it, and the pay
            button live above it. */}
        {/* The same journey booked twice. Puerto Vallarta holds two
            confirmed Duffel orders for one flight — RDU → PVR on the 2nd,
            $138.09 and $135.02 — and the funding target is the sum of both.
            Neither has an itinerary_item_id, so dedupe cannot tell they are
            one flight: it falls back to the name, and the airlines differ.
            Nothing is cancelled from here. Those are live orders at an
            airline, and which one goes is a person's decision — but the
            screen does not take money for two of something quietly. */}
        {checkout.clashes.map((group,i)=>(
          <div key={`clash${i}`} style={{margin:"0 0 10px",padding:"12px 14px",background:C.amberDim,
            border:`1px solid ${C.amber}`,borderRadius:14,textAlign:"left"}}>
            <div style={{fontSize:12.5,color:C.t1,fontWeight:600,marginBottom:5}}>
              {group.length} bookings for the same journey
            </div>
            {group.map((b,j)=>(
              <div key={b.id||j} style={{fontSize:12,color:C.t2,lineHeight:1.5}}>
                {itemTitle(b,lineTitle(b))}
                {typeof b.price_cents==="number"?` — ${fmt(b.price_cents)}`:""}
              </div>
            ))}
            <div style={{fontSize:11.5,color:C.t3,marginTop:6,lineHeight:1.45}}>
              Both are in the total below, because both are really booked. Cancel
              the one you do not want from the trip's bookings first.
            </div>
          </div>
        ))}
        {checkout.broken.length>0&&!skipBroken&&(
          <div style={{margin:"0 0 10px",padding:"12px 14px",background:C.amberDim,
            border:`1px solid ${C.border}`,borderRadius:14,textAlign:"left"}}>
            {checkout.broken.map((b,i)=>(
              <div key={b.id||i} style={{fontSize:12.5,color:C.t1,lineHeight:1.5,marginBottom:6}}>
                <span style={{fontWeight:600}}>{itemTitle(b,lineTitle(b))}</span>
                {b.error?<span style={{color:C.t2}}> — {b.error}</span>:null}
                {/* The page that takes whatever the reason says is missing. */}
                {fixFor(b.error)&&goToProfileSection&&(
                  <div><button onClick={()=>goToProfileSection(fixFor(b.error).section)}
                    style={{marginTop:4,background:"none",border:`1px solid ${C.border}`,color:C.accentText,
                      fontSize:12,fontWeight:700,padding:"6px 11px",borderRadius:999,cursor:"pointer"}}>{fixFor(b.error).label}</button></div>
                )}
              </div>
            ))}
            <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:8}}>
              <button onClick={()=>{setPhase("loading");load();}}
                style={{background:"none",border:`1px solid ${C.border}`,color:C.accentText,
                  fontSize:12.5,fontWeight:700,padding:"7px 12px",borderRadius:999,cursor:"pointer"}}>
                Try these again
              </button>
              {/* Never a trap. Moab's flight cannot be booked at any price —
                  the trip started — so without this the hotel could never be
                  paid for either. Only while a failure is what holds the
                  button shut: once everything is bought or paid for there is
                  nothing to carry on to. */}
              {checkout.step==="blocked"&&<button onClick={()=>setSkipBroken(true)}
                style={{background:"none",border:`1px solid ${C.border}`,color:C.t2,
                  fontSize:12.5,fontWeight:600,padding:"7px 12px",borderRadius:999,cursor:"pointer"}}>
                {/* "Book the rest without them" was the first wording and
                    check:promises refused it, rightly: this button books
                    nothing. It uncovers the pay button, and the booking
                    happens when that is pressed. */}
                Carry on without {checkout.broken.length===1?"it":"them"}
              </button>}
            </div>
          </div>
        )}
        {/* One line under the button, about the step the button is for. */}
        {checkout.step==="book"
          ?(participants<=1
            ?"Your payment covers it. Nothing is booked until you press Book it."
            :"The trip is paid for in full. Anyone on it can press Book it.")
          :checkout.step==="waiting"
            ?(participants>1?"Your part is paid. It can be booked once the others have paid theirs.":null)
          :checkout.step==="in_progress"
            ?"A booking is with the provider right now. Check again in a moment rather than booking anything twice."
          :checkout.step==="in_doubt"
            ?null
          :checkout.step==="booked"
            ?"Nothing is waiting to be booked. Each line above says where it stands."
          :checkout.step==="paid_nothing_booked"
            ?null
          :checkout.blockedCopy
            ?checkout.blockedCopy
          :checkout.step==="blocked"
            ?"Nothing here is yours to pay yet."
          :participants<=1
            ?"Pay when you're ready and we'll book it \uD83C\uDF0D"
            :"Nothing books until the whole group is in \uD83E\uDD1D"}
      </div>
    </div>
  </div>);
}
// ============ END CHECKOUT V2 ============
// ─── PROFILE ──────────────────────────────────────────────────────────────
// Every figure on this screen comes from /api/profile. It used to be literals
// — a passport expiring in 2029, a Visa ending 4242, three signed-in devices,
// "Face ID: Enabled" — with 19 controls and not one server call behind them.
//
// Sections with nothing behind them were removed rather than rebuilt: Reach
// has no PIN, no Face ID enrolment, no SMS second factor and no spending
// limits, so showing them as configured was the worst kind of placeholder.
// ─── Your map ─────────────────────────────────────────────────────────────
// Where you're going and where you've been, from GET /api/me/trips-map: a
// point for each plan whose place we found, upcoming in gold, past muted.
// "Past" there means over by its dates and with a confirmed booking — a trip
// we can say you went on, not one you looked at once. Tap a pin to open
// that plan. Profile only, not Home: it is a record of you, and Home is
// about what is next.
//
// Leaflet is an npm dependency, loaded only when this mounts (it reaches for
// `window` the moment it is imported). Carto's dark tiles, credited as
// their licence asks. The map is always dark whatever the app's theme, so
// the two pin colours are fixed rather than theme tokens: they are chosen
// against those tiles, which do not change.
const MAP_PIN={upcoming:"#E2C35E",past:"#8E99A4"};
//
// Carto's basemaps take a key on every tile now (carto.com/basemaps/apikey;
// free, no account). Without one every tile is a grey square reading "API
// KEY REQUIRED" — checked 2026-10-23, from any referrer. So the key comes
// from NEXT_PUBLIC_CARTO_KEY, and until it is set the map draws
// OpenStreetMap's own tiles, darkened in CSS to sit in the same place, with
// OpenStreetMap's credit. A light, per-person map of a few pins is the
// modest use the OSM tile policy allows.
const CARTO_KEY=process.env.NEXT_PUBLIC_CARTO_KEY||"";
const MAP_TILES=CARTO_KEY
  ?{url:`https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(CARTO_KEY)}`,subdomains:"abcd",dim:false,
    credit:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'}
  :{url:"https://tile.openstreetmap.org/{z}/{x}/{y}.png",subdomains:"",dim:true,
    credit:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'};

function TripMap({groups,push,toast}){
  const box=useRef(null);
  const [pins,setPins]=useState(null);
  const [failed,setFailed]=useState(false);
  const groupsRef=useRef(groups);groupsRef.current=groups;
  useEffect(()=>{
    let live=true;
    fetch("/api/me/trips-map")
      .then(r=>r.ok?r.json():Promise.reject(new Error(`trips-map ${r.status}`)))
      .then(d=>{if(d?.pending)console.warn("[map] the map has no points until this runs",{sql:d.pending});if(live)setPins({upcoming:Array.isArray(d?.upcoming)?d.upcoming:[],past:Array.isArray(d?.past)?d.past:[]});})
      .catch(e=>{console.error("[map] could not load your trips",e);if(live)setFailed(true);});
    return()=>{live=false;};
  },[]);
  const all=pins?[...pins.past.map(p=>({...p,when:"past"})),...pins.upcoming.map(p=>({...p,when:"upcoming"}))]:[];
  const empty=!!pins&&all.length===0;
  // An empty map is not the same as no trips. Before the map's SQL runs the
  // route says `pending`, and after it every older plan has no point until
  // the backfill — so "Your first trip goes here" is only for somebody whose
  // groups hold no plans at all, counted from what the app has loaded.
  const trips=(groups||[]).reduce((n,g)=>n+(g.plans||[]).filter(p=>!isTempId(p.id)).length,0);
  const emptyLine=empty?mapEmptyLine({pins:0,trips}):null;
  useEffect(()=>{
    if(!pins||!box.current)return;
    let map=null,gone=false;
    (async()=>{
      try{
        const [mod]=await Promise.all([import("leaflet"),import("leaflet/dist/leaflet.css")]);
        const L=mod.default||mod;
        if(gone||!box.current)return;
        map=L.map(box.current,{zoomControl:false,attributionControl:true,worldCopyJump:true,
          // Nothing to explore on an empty map; it is the background to one sentence.
          dragging:!empty,scrollWheelZoom:false,doubleClickZoom:!empty,touchZoom:!empty,keyboard:!empty});
        L.tileLayer(MAP_TILES.url,{attribution:MAP_TILES.credit,maxZoom:19,
          ...(MAP_TILES.subdomains?{subdomains:MAP_TILES.subdomains}:{}),
          ...(MAP_TILES.dim?{className:"trip-map-dim"}:{})}).addTo(map);
        if(empty){map.setView([25,0],1);return;}
        const open=pin=>{
          const g=(groupsRef.current||[]).find(gr=>(gr.plans||[]).some(p=>p.id===pin.planId));
          if(!g){toast("That plan isn't loaded yet — try again in a moment");return;}
          push("planDetail",{planId:pin.planId,groupId:g.id});
        };
        // The view first: Leaflet draws a marker's shape only on a map that
        // already has one.
        const placed=all.filter(p=>Number.isFinite(p.lat)&&Number.isFinite(p.lng));
        if(placed.length===1)map.setView([placed[0].lat,placed[0].lng],5);
        else if(placed.length>1)map.fitBounds(placed.map(p=>[p.lat,p.lng]),{padding:[28,28],maxZoom:6});
        else map.setView([25,0],1);
        // Past first, so where you're going sits on top where two overlap.
        for(const pin of placed){
          const upcoming=pin.when==="upcoming";
          const m=L.circleMarker([pin.lat,pin.lng],{radius:upcoming?9:7,weight:2,color:upcoming?"#FFF3C4":"#C9D1D9",
            fillColor:MAP_PIN[pin.when],fillOpacity:upcoming?1:.75,bubblingMouseEvents:false}).addTo(map);
          m.bindTooltip(String(pin.label||"Trip"),{direction:"top",offset:[0,-6]});
          m.on("click",()=>open(pin));
          // A finger is bigger than the dot: an unseen 44px target over it.
          L.circleMarker([pin.lat,pin.lng],{radius:22,stroke:false,fillOpacity:0,bubblingMouseEvents:false,className:"trip-pin-hit"})
            .addTo(map).on("click",()=>open(pin));
        }
      }catch(e){console.error("[map] could not draw the map",e);if(!gone)setFailed(true);}
    })();
    return()=>{gone=true;if(map)map.remove();};
  },[pins]);

  if(failed)return null;
  const count=(n,one,many)=>`${n} ${n===1?one:many}`;
  return(
    <div style={{padding:"0 20px 16px"}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:8}}>
        <span className="sl">Your map</span>
        {pins&&!empty&&(
          <span style={{fontSize:11.5,color:C.t3,display:"flex",gap:10}}>
            {pins.upcoming.length>0&&<span><span aria-hidden="true" style={{color:MAP_PIN.upcoming}}>●</span> {count(pins.upcoming.length,"upcoming","upcoming")}</span>}
            {pins.past.length>0&&<span><span aria-hidden="true" style={{color:MAP_PIN.past}}>●</span> {count(pins.past.length,"past","past")}</span>}
          </span>
        )}
      </div>
      {MAP_TILES.dim&&<style dangerouslySetInnerHTML={{__html:`.trip-map-dim{filter:invert(1) hue-rotate(180deg) brightness(.85) contrast(.9) saturate(.3);}`}}/>}
      <div style={{position:"relative",height:200,borderRadius:16,overflow:"hidden",border:`1px solid ${C.border}`,background:"#0E1116",isolation:"isolate"}}>
        <div ref={box} role="region" aria-label={empty?`Map: ${emptyLine}`:`Map of your trips: ${all.map(p=>p.label).join(", ")}`} style={{position:"absolute",inset:0}}/>
        {empty&&(
          <div style={{position:"absolute",inset:0,zIndex:500,display:"flex",alignItems:"center",justifyContent:"center",pointerEvents:"none",
            background:"rgba(14,17,22,.45)"}}>
            <div style={{color:"#F2F2F2",fontFamily:"var(--font-display)",fontSize:20,textAlign:"center",padding:"0 16px"}}>{emptyLine}</div>
          </div>
        )}
        {!pins&&<div style={{position:"absolute",inset:0,display:"flex",alignItems:"center",justifyContent:"center",fontSize:12.5,color:"#B8C0C8"}}>Loading your map…</div>}
      </div>
    </div>
  );
}

function ProfileScreen({toast,user,onSignOut,theme,themeChoice,chooseTheme,push,onIdentityChange,openSection,groups}){
  // Openable at a section, so something that needs a detail can send somebody
  // to the exact page that takes it rather than to a menu with seven rows on
  // it. Checkout uses this: "we need the name the room is under" is a real
  // answer, and on its own it is not a way to fix anything.
  const [section,setSection]=useState(openSection||null);
  useEffect(()=>{ if(openSection)setSection(openSection); },[openSection]);
  const [data,setData]=useState(null);
  const [loadErr,setLoadErr]=useState(false);
  const [busy,setBusy]=useState(null);
  // Opening Profile is when the camera-roll question makes sense.
  const profileQuiz=user?quizFromMe(user):null;
  const profileDrip=useDripChoice(["camera_roll"],"profile",user);

  const load=async()=>{
    try{
      const r=await fetch("/api/profile");
      if(!r.ok)throw new Error();
      setData(await r.json());setLoadErr(false);
    }catch(e){setLoadErr(true);}
  };
  useEffect(()=>{load();},[]);

  const money=cents=>`$${((cents||0)/100).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})}`;
  const day=iso=>iso?new Date(iso).toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"}):"";

  // ── Travel documents ───────────────────────────────────────────────────
  const [docDraft,setDocDraft]=useState({});
  // The field the server refused, and why. Anything typed clears it, and so
  // does moving to another page of the profile.
  const [bad,setBad]=useState({});
  const saveDoc=async(field,value)=>{
    if(busy)return;setBusy(field);
    try{
      const r=await fetch("/api/profile",{
        method:"PATCH",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({[field]:value||null}),
      });
      const d=await r.json().catch(()=>({}));
      if(!r.ok){setBad(d.fields||{});throw new Error(d.error||"Couldn't save that");}
      setDocDraft(x=>({...x,[field]:undefined}));
      toast(value?"Saved":"Removed");
      await load();
    }catch(e){toast(e.message);}
    finally{setBusy(null);}
  };

  // ── Loyalty programmes ─────────────────────────────────────────────────
  const [loyName,setLoyName]=useState("");
  const [loyTier,setLoyTier]=useState("");
  const [loyNum,setLoyNum]=useState("");
  useEffect(()=>{setBad({});},[section,docDraft,loyName,loyTier,loyNum]);
  const addLoyalty=async()=>{
    if(busy||!loyName.trim())return;setBusy("loyalty");
    try{
      const r=await fetch("/api/profile/loyalty",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({programName:loyName.trim(),tier:loyTier.trim()||undefined,number:loyNum.trim()||undefined}),
      });
      const d=await r.json().catch(()=>({}));
      if(!r.ok){setBad(d.fields||{});throw new Error(d.error||"Couldn't add that programme");}
      setLoyName("");setLoyTier("");setLoyNum("");
      toast("Added — we'll use it when we price things");await load();
    }catch(e){toast(e.message);}
    finally{setBusy(null);}
  };
  const removeLoyalty=async id=>{
    if(busy)return;setBusy(id);
    try{
      const r=await fetch("/api/profile/loyalty",{
        method:"DELETE",headers:{"Content-Type":"application/json"},body:JSON.stringify({id}),
      });
      if(!r.ok)throw new Error("Couldn't remove that programme");
      toast("Gone");await load();
    }catch(e){toast(e.message);}
    finally{setBusy(null);}
  };

  // ── Consent ────────────────────────────────────────────────────────────
  const setConsent=async(key,column,value)=>{
    setData(d=>d?{...d,consent:{...d.consent,[key]:value}}:d);
    try{
      const r=await fetch("/api/user/data",{
        method:"PATCH",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({[column]:value}),
      });
      if(!r.ok)throw new Error();
      toast("Noted");
    }catch(e){
      setData(d=>d?{...d,consent:{...d.consent,[key]:!value}}:d);
      toast("Couldn't save that — try again");
    }
  };

  // ── Account deletion ───────────────────────────────────────────────────
  const [deleteConfirm,setDeleteConfirm]=useState("");
  const requestDeletion=async()=>{
    if(busy||deleteConfirm!=="DELETE")return;setBusy("delete");
    try{
      const r=await fetch("/api/user/data",{
        method:"DELETE",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({confirm:"DELETE"}),
      });
      const d=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error(d.error||"Couldn't schedule that");
      toast("Deletion scheduled");setDeleteConfirm("");setSection(null);await load();
    }catch(e){toast(e.message);}
    finally{setBusy(null);}
  };

  const Row=({icon,title,sub,right,onClick})=>(
    <div className="ri" {...(onClick?pressable:{})} onClick={onClick} style={{cursor:onClick?"pointer":"default"}}>
      <div className="ri-ic" style={{background:C.accentDim,color:C.accentText}}>{icon}</div>
      <div className="ri-inf"><div className="ri-t">{title}</div>{sub&&<div className="ri-s">{sub}</div>}</div>
      {right}
    </div>
  );
  const Empty=({children})=>(
    <div style={{padding:"14px 20px",fontSize:13,color:C.t3,lineHeight:1.5}}>{children}</div>
  );

  // ═══ You: name and home airport ═══
  // Both exist because the app was guessing. The greeting said "Hey there"
  // when Clerk had no first name, and the departure airport was inferred from
  // browser geolocation against a fixed list of US cities — wrong or missing
  // for anyone outside it, or away from home when they planned.
  if(section==="you"){
    const home=data?.home;
    const ident=data?.identity;
    const firstDraft=docDraft.__first!==undefined?docDraft.__first:(ident?.firstName??"");
    const airDraft=docDraft.__air!==undefined?docDraft.__air:(home?.airport??"");
    const cityDraft=docDraft.__city!==undefined?docDraft.__city:(home?.city??"");
    const airValid=!airDraft||/^[A-Za-z]{3}$/.test(airDraft.trim());

    const saveYou=async()=>{
      if(busy)return;setBusy("you");
      try{
        const body={};
        if(docDraft.__first!==undefined)body.firstName=firstDraft.trim()||null;
        if(docDraft.__air!==undefined)body.homeAirport=airDraft.trim()||null;
        if(docDraft.__city!==undefined)body.homeCity=cityDraft.trim()||null;
        if(!Object.keys(body).length){setBusy(null);return;}
        const r=await fetch("/api/profile",{
          method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),
        });
        const d=await r.json().catch(()=>({}));
        if(!r.ok){setBad(d.fields||{});throw new Error(d.error||"Couldn't save that");}
        setDocDraft(x=>({...x,__first:undefined,__air:undefined,__city:undefined}));
        toast("Saved");await load();
        // The greeting reads the app's copy of the user, not this screen's,
        // so without this a new name only appeared after a reload.
        if(body.firstName!==undefined)onIdentityChange?.();
      }catch(e){toast(e.message);}
      finally{setBusy(null);}
    };

    return(
      <div className="sc">
        <ScreenHeader onBack={()=>setSection(null)} label="Profile" title="You"/>
        <div style={{padding:"0 20px 18px"}}>
          <div className="sl" style={{marginBottom:8}}>What should we call you?</div>
          <input aria-label="First name" className="inp" value={firstDraft} placeholder="First name"
            {...fieldProps("bad-first",bad.firstName)}
            onChange={e=>setDocDraft(x=>({...x,__first:e.target.value}))}/>
          <FieldNote id="bad-first" text={bad.firstName}/>
          <div style={{fontSize:11.5,color:C.t3,marginTop:8,lineHeight:1.5}}>
            Used on your home screen and wherever your group sees you.
          </div>
        </div>

        <div style={{padding:"0 20px 18px",borderTop:`1px solid ${C.border}`,paddingTop:18}}>
          <div className="sl" style={{marginBottom:8}}>Home airport</div>
          <div style={{display:"flex",gap:8}}>
            <input aria-label="Home airport" className="inp" value={airDraft} placeholder="SFO" maxLength={3}
              style={{width:96,textTransform:"uppercase",fontWeight:600,letterSpacing:".08em"}}
              onChange={e=>setDocDraft(x=>({...x,__air:e.target.value}))}/>
            <input aria-label="Home city" className="inp" value={cityDraft} placeholder="San Francisco, CA" style={{flex:1}}
              {...fieldProps("bad-home",bad.homeCity)}
              onChange={e=>setDocDraft(x=>({...x,__city:e.target.value}))}/>
          </div>
          <FieldNote id="bad-home" text={bad.homeAirport||bad.homeCity}/>
          {!airValid&&(
            <div style={{fontSize:12,color:C.red,marginTop:8}}>
              An airport code is three letters, like SFO or JFK.
            </div>
          )}
          {/* Two fields that describe one thing were let to disagree, and
              nothing noticed: a profile here read Pittsburgh and RDU at once
              — 350 miles apart — and the trip screen showed both for months.
              Said out loud rather than fixed silently, because living in one
              place and flying from another is ordinary and this is somebody
              else's business to settle. */}
          {(()=>{ const m=airValid&&airportMismatch(cityDraft,airDraft); return m?(
            <div style={{marginTop:10,padding:"10px 12px",background:C.amberDim,
              border:`1px solid ${C.amber}`,borderRadius:12,fontSize:12,color:C.t1,lineHeight:1.5}}>
              {m.city}'s airport is {m.expected}, and you have {m.saved} set. If you fly from
              {" "}{m.saved} that's fine — otherwise:
              <button className="bs" style={{marginTop:8,width:"100%"}}
                onClick={()=>setDocDraft(x=>({...x,__air:m.expected}))}>
                Use {m.expected} instead
              </button>
            </div>
          ):null; })()}
          {/* Nothing chosen: say what it will use, so it is not a surprise
              on the trip screen later. */}
          {airValid&&!airDraft.trim()&&airportForCity(cityDraft)&&(
            <div style={{fontSize:11.5,color:C.t2,marginTop:8,lineHeight:1.5}}>
              Leave this empty and we'll use {airportForCity(cityDraft)} from your home city.
            </div>
          )}
          <div style={{fontSize:11.5,color:C.t3,marginTop:8,lineHeight:1.5}}>
            Every flight estimate departs from here. Without it the app guesses from your
            browser's location, which is wrong whenever you plan a trip from somewhere
            that isn't home.
          </div>
          {home&&home.available===false&&(
            <div style={{marginTop:10,padding:"10px 12px",background:C.amberDim,border:`1px solid ${C.amber}`,borderRadius:12,fontSize:12,color:C.t1,lineHeight:1.5}}>
              Saving this needs a database migration that hasn't been run yet:
              sql/home-airport-2026-09-12.sql
            </div>
          )}
        </div>

        <div style={{padding:"0 20px 30px"}}>
          <button className="bp" disabled={busy==="you"||!airValid} onClick={saveYou}>
            {busy==="you"?"Saving…":"Save"}
          </button>
        </div>
      </div>
    );
  }

  // ═══ Flying details ═══
  // Three fields an airline checks against the document you travel on. They
  // are asked for here, once, rather than in a booking form under time
  // pressure — and they stay yours: the group sees "Ready" or "Incomplete"
  // and never a value.
  if(section==="flying"){
    const e=data?.essentials||{};
    const lastDraft=docDraft.__last!==undefined?docDraft.__last:(e.lastName??"");
    const firstDraft=docDraft.__fFirst!==undefined?docDraft.__fFirst:(e.firstName??"");
    const dobDraft=docDraft.__dob!==undefined?docDraft.__dob:(e.dateOfBirth??"");
    const genDraft=docDraft.__gender!==undefined?docDraft.__gender:(e.gender??"");
    const phoneDraft=docDraft.__phone!==undefined?docDraft.__phone:(e.phone??"");
    const dobValid=!dobDraft||/^\d{4}-\d{2}-\d{2}$/.test(dobDraft);
    const GENDERS=[
      {v:"female",label:"Female"},
      {v:"male",label:"Male"},
      {v:"x",label:"X"},
      {v:"unspecified",label:"Rather not say"},
    ];

    const saveFlying=async()=>{
      if(busy)return;setBusy("flying");
      try{
        const body={};
        if(docDraft.__fFirst!==undefined)body.firstName=firstDraft.trim()||null;
        if(docDraft.__last!==undefined)body.lastName=lastDraft.trim()||null;
        if(docDraft.__dob!==undefined)body.dateOfBirth=dobDraft.trim()||null;
        if(docDraft.__gender!==undefined)body.gender=genDraft||null;
        if(docDraft.__phone!==undefined)body.phone=phoneDraft.trim()||null;
        if(!Object.keys(body).length){setBusy(null);return;}
        const r=await fetch("/api/profile",{
          method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),
        });
        const d=await r.json().catch(()=>({}));
        if(!r.ok){setBad(d.fields||{});throw new Error(d.error||"Couldn't save that");}
        setDocDraft(x=>({...x,__fFirst:undefined,__last:undefined,__dob:undefined,__gender:undefined,__phone:undefined}));
        toast("Saved");await load();
        if(body.firstName!==undefined)onIdentityChange?.();
      }catch(err){toast(err.message);}
      finally{setBusy(null);}
    };

    return(
      <div className="sc">
        <ScreenHeader onBack={()=>setSection(null)} label="Profile" title="Flying details"/>
        <Empty>
          No airline will issue a ticket without these three, and each one is checked
          against the ID you travel on. Your group sees only whether you're ready —
          never the answers.
        </Empty>

        <div style={{padding:"0 20px 18px"}}>
          <div className="sl" style={{marginBottom:8}}>Name, as printed on your ID</div>
          <div style={{display:"flex",gap:8}}>
            <input aria-label="Legal first name" className="inp" value={firstDraft} placeholder="First"
              style={{flex:1}} {...fieldProps("bad-legal",bad.firstName)} onChange={ev=>setDocDraft(x=>({...x,__fFirst:ev.target.value}))}/>
            <input aria-label="Legal last name" className="inp" value={lastDraft} placeholder="Last"
              style={{flex:1}} {...fieldProps("bad-legal",bad.lastName)} onChange={ev=>setDocDraft(x=>({...x,__last:ev.target.value}))}/>
          </div>
          <FieldNote id="bad-legal" text={bad.firstName||bad.lastName}/>
          <div style={{fontSize:11.5,color:C.t3,marginTop:8,lineHeight:1.5}}>
            This is the same name your group already sees. A ticket that doesn't match
            your ID is refused at the gate, so a nickname here costs a flight.
          </div>
        </div>

        <div style={{padding:"0 20px 18px",borderTop:`1px solid ${C.border}`,paddingTop:18}}>
          <div className="sl" style={{marginBottom:8}}>Date of birth</div>
          <input aria-label="Date of birth" className="inp" type="date" value={dobDraft}
            max={today()}
            {...fieldProps("bad-dob",bad.dateOfBirth)}
            onChange={ev=>setDocDraft(x=>({...x,__dob:ev.target.value}))}/>
          <FieldNote id="bad-dob" text={bad.dateOfBirth}/>
          {!dobValid&&(
            <div style={{fontSize:12,color:C.red,marginTop:8}}>
              A date of birth looks like 1991-04-02.
            </div>
          )}
        </div>

        <div style={{padding:"0 20px 18px",borderTop:`1px solid ${C.border}`,paddingTop:18}}>
          <div className="sl" style={{marginBottom:8}}>Phone number</div>
          <input aria-label="Phone number" className="inp" type="tel" value={phoneDraft}
            placeholder="+1 555 123 4567"
            {...fieldProps("bad-phone",bad.phone)}
            onChange={ev=>setDocDraft(x=>({...x,__phone:ev.target.value}))}/>
          <FieldNote id="bad-phone" text={bad.phone}/>
          <div style={{fontSize:11.5,color:C.t3,marginTop:8,lineHeight:1.5}}>
            The airline's requirement, not ours — it is how they reach you when a
            flight moves. No ticket is issued without one.
          </div>
        </div>

        <div style={{padding:"0 20px 18px",borderTop:`1px solid ${C.border}`,paddingTop:18}}>
          <div className="sl" style={{marginBottom:8}}>Gender on your ID</div>
          <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
            {GENDERS.map(g=>(
              <button key={g.v} className="bs"
                aria-pressed={genDraft===g.v}
                style={genDraft===g.v?{color:C.accentText,borderColor:C.accentText,fontWeight:600}:undefined}
                onClick={()=>setDocDraft(x=>({...x,__gender:g.v}))}>{g.label}</button>
            ))}
          </div>
          <div style={{fontSize:11.5,color:C.t3,marginTop:8,lineHeight:1.5}}>
            Airlines carry the marker printed on your passport or licence, which is
            not always how you'd describe yourself. Automatic booking only carries
            male or female, and we won't put the wrong one on your ticket — so if
            yours is X, or you'd rather not say, Reach won't buy flights for your
            trips. They're booked on the airline's own site instead, and left out
            of what anyone pays through Reach.
          </div>
          {e.gender===undefined&&(
            <div style={{marginTop:10,padding:"10px 12px",background:C.amberDim,border:`1px solid ${C.amber}`,borderRadius:12,fontSize:12,color:C.t1,lineHeight:1.5}}>
              Saving this needs a database migration that hasn't been run yet:
              sql/travel-essentials-2026-09-18.sql
            </div>
          )}
        </div>

        {e.missing?.length>0&&(
          <div style={{padding:"0 20px 18px"}}>
            <div style={{fontSize:13,color:C.t2,lineHeight:1.5}}>
              Still needed before you can be booked on a flight: {e.missing.join(", ")}.
            </div>
          </div>
        )}

        <div style={{padding:"0 20px 30px"}}>
          <button className="bp" disabled={busy==="flying"||!dobValid} onClick={saveFlying}>
            {busy==="flying"?"Saving…":"Save"}
          </button>
        </div>
      </div>
    );
  }

  // ═══ Travel documents ═══
  if(section==="documents"){
    const docs=[
      {key:"passport",icon:"🛂",label:"Passport number"},
      {key:"tsaPrecheck",icon:"🪪",label:"TSA PreCheck (KTN)"},
      {key:"globalEntry",icon:"✈️",label:"Global Entry number"},
    ];
    return(
      <div className="sc">
        <ScreenHeader onBack={()=>setSection(null)} label="Profile" title="Travel documents"/>
        <Empty>
          Stored encrypted with AES-256. Only the last four characters are ever sent back
          to this screen, and they are never shared with a group.
        </Empty>
        {docs.map(d=>{
          const cur=data?.documents?.[d.key];
          const draft=docDraft[d.key];
          const editing=draft!==undefined;
          return(
            <div key={d.key} style={{padding:"12px 20px",borderTop:`1px solid ${C.border}`}}>
              <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:8}}>
                <span style={{fontSize:18}}>{d.icon}</span>
                <span style={{fontSize:14,fontWeight:600,color:C.t1,flex:1}}>{d.label}</span>
                {cur?.present&&!editing&&(
                  <span style={{fontSize:12,color:C.t2}}>
                    {cur.last4?`•••• ${cur.last4}`:"Saved"}
                  </span>
                )}
              </div>
              {editing?(
                <>
                  <input className="inp" value={draft} autoFocus aria-label={d.label}
                    {...fieldProps(`bad-${d.key}`,bad[d.key])}
                    onChange={e=>setDocDraft(x=>({...x,[d.key]:e.target.value}))}
                    placeholder={d.label}/>
                  <FieldNote id={`bad-${d.key}`} text={bad[d.key]}/>
                  {draft.trim().length>0&&draft.trim().length<4&&(
                    <div style={{fontSize:12,color:C.t2,marginTop:6}}>At least 4 characters.</div>
                  )}
                  <div style={{display:"flex",gap:8,marginTop:8}}>
                    <button className="bs" style={{flex:1}} disabled={busy===d.key}
                      onClick={()=>setDocDraft(x=>({...x,[d.key]:undefined}))}>Cancel</button>
                    <button className="bs" style={{flex:1,color:C.accentText,borderColor:C.accentText}}
                      disabled={busy===d.key||draft.trim().length<4}
                      onClick={()=>saveDoc(d.key,draft.trim())}>
                      {busy===d.key?"Saving…":"Save"}
                    </button>
                  </div>
                </>
              ):(
                <div style={{display:"flex",gap:8}}>
                  <button className="bs" style={{flex:1}}
                    onClick={()=>setDocDraft(x=>({...x,[d.key]:""}))}>
                    {cur?.present?"Replace":"Add"}
                  </button>
                  {cur?.present&&(
                    <button className="bs" style={{flex:1,color:C.red,borderColor:C.redDim}}
                      disabled={busy===d.key} onClick={()=>saveDoc(d.key,null)}>
                      {busy===d.key?"Removing…":"Remove"}
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  // ═══ Loyalty programmes ═══
  if(section==="loyalty"){
    const rows=data?.loyalty||[];
    return(
      <div className="sc">
        <ScreenHeader onBack={()=>setSection(null)} label="Profile" title="Loyalty programmes"/>
        {rows.length===0&&<Empty>No programmes yet. Add the ones you actually hold — Reach uses them when it prices a trip.</Empty>}
        {rows.map(p=>(
          <Row key={p.id} icon="🎫" title={p.program_name}
            sub={[p.tier,p.points!=null?`${p.points.toLocaleString()} pts`:null].filter(Boolean).join(" · ")||"No tier recorded"}
            right={<button className="bsm bsm-r" disabled={busy===p.id} onClick={()=>removeLoyalty(p.id)}>
              {busy===p.id?"…":"Remove"}</button>}/>
        ))}
        <div style={{padding:"16px 20px 30px",borderTop:`1px solid ${C.border}`,marginTop:8}}>
          <div className="sl" style={{marginBottom:10}}>Add a programme</div>
          <input aria-label="Loyalty programme" className="inp" value={loyName} onChange={e=>setLoyName(e.target.value)}
            placeholder="Programme, e.g. United MileagePlus" style={{marginBottom:8}} {...fieldProps("bad-programme",bad.programName)}/>
          <FieldNote id="bad-programme" text={bad.programName}/>
          <input aria-label="Tier" className="inp" value={loyTier} onChange={e=>setLoyTier(e.target.value)}
            placeholder="Tier (optional)" style={{marginBottom:8}} {...fieldProps("bad-tier",bad.tier)}/>
          <FieldNote id="bad-tier" text={bad.tier}/>
          <input aria-label="Membership number" className="inp" value={loyNum} onChange={e=>setLoyNum(e.target.value)}
            placeholder="Membership number (optional, encrypted)" style={{marginBottom:12}} {...fieldProps("bad-number",bad.number)}/>
          <FieldNote id="bad-number" text={bad.number}/>
          <button className="bp" disabled={busy==="loyalty"||!loyName.trim()} onClick={addLoyalty}>
            {busy==="loyalty"?"Adding…":"Add programme"}
          </button>
        </div>
      </div>
    );
  }

  // ═══ Payment ═══
  if(section==="payment"){
    const cards=data?.cards||[];
    const pays=data?.payments||[];
    return(
      <div className="sc">
        <ScreenHeader onBack={()=>setSection(null)} label="Profile" title="Payment"/>
        <div style={{padding:"0 20px 6px"}}><span className="sl">Saved cards</span></div>
        {cards.length===0
          ?<Empty>No card saved yet. A card is stored by Stripe the first time you pay into a plan — Reach never sees the number.</Empty>
          :cards.map(c=>(
            <Row key={c.id} icon="💳"
              title={`${c.brand[0].toUpperCase()}${c.brand.slice(1)} ···· ${c.last4}`}
              sub={c.expMonth?`Expires ${String(c.expMonth).padStart(2,"0")}/${String(c.expYear).slice(-2)} · held by Stripe`:"Held by Stripe"}/>
          ))}
        <div style={{padding:"16px 20px 6px"}}><span className="sl">Recent payments</span></div>
        {pays.length===0
          ?<Empty>Nothing yet. Payments appear here once you contribute to a plan.</Empty>
          :pays.map(p=>(
            <Row key={p.id} icon={p.refund_amount_cents>0?"↩️":"💵"}
              title={money(p.amount_cents)}
              sub={`${day(p.created_at)} · ${p.status}${p.refund_amount_cents>0?` · ${money(p.refund_amount_cents)} refunded`:""}`}
              right={<span className={`pill ${p.status==="succeeded"?"pill-g":p.status==="failed"?"pill-r":"pill-a"}`}>{p.status}</span>}/>
          ))}
      </div>
    );
  }

  // ═══ Privacy ═══
  if(section==="privacy"){
    const c=data?.consent||{};
    const toggles=[
      {k:"personalized",col:"consent_personalized",l:"Personalised recommendations",d:"Uses your trips and votes to suggest experiences."},
      {k:"analytics",col:"consent_analytics",l:"Usage analytics",d:"Anonymous counts of which screens get used."},
      {k:"findable",col:"findable_by_name",l:"Let people find you by name",d:"Anyone on Reach can find your name and photo and invite you to a group. You only join if you say yes."},
      {k:"marketing",col:"consent_marketing",l:"Product emails",d:"Occasional updates about new features."},
      {k:"thirdParty",col:"consent_third_party",l:"Share with booking partners",d:"Only what a partner needs to hold a reservation."},
    ];
    return(
      <div className="sc">
        <ScreenHeader onBack={()=>setSection(null)} label="Profile" title="Privacy"/>
        <div style={{padding:"0 20px 6px"}}><span className="sl">What Reach may do with your data</span></div>
        {toggles.filter(t=>c[t.k]!==null).map(t=>(
          <div key={t.k} className="ri" style={{cursor:"pointer"}} {...pressable} onClick={()=>setConsent(t.k,t.col,!c[t.k])}>
            <div className="ri-inf"><div className="ri-t">{t.l}</div><div className="ri-s">{t.d}</div></div>
            <div style={{width:44,height:26,borderRadius:20,flexShrink:0,position:"relative",transition:"background .15s",
              background:c[t.k]?C.accentText:C.s3,border:`1px solid ${c[t.k]?C.accentText:C.border}`}}>
              <div style={{width:20,height:20,borderRadius:"50%",background:C.s1,position:"absolute",top:2,
                left:c[t.k]?21:2,transition:"left .15s"}}/>
            </div>
          </div>
        ))}
        <div style={{padding:"16px 20px 6px"}}><span className="sl">Your data rights</span></div>
        <Row icon="⬇️" title="Download everything Reach holds"
          sub="A JSON export, as required by GDPR Article 20"
          right={<span style={{fontSize:12,color:C.accentText,fontWeight:600}}>Export</span>}
          onClick={()=>{window.location.href="/api/user/data";toast("Bundling everything up…");}}/>
        <Row icon="🗑️" title="Delete your account" sub="Scheduled 30 days out, and reversible until then"
          right={<Ic.ChevR/>} onClick={()=>setSection("delete")}/>
      </div>
    );
  }

  // ═══ Delete ═══
  if(section==="delete"){
    const pending=data?.deletion;
    return(
      <div className="sc">
        <ScreenHeader onBack={()=>setSection("privacy")} label="Privacy" title="Delete account"/>
        {pending?(
          <div style={{margin:"10px 20px",background:C.redDim,border:`1px solid ${C.red}`,borderRadius:16,padding:18}}>
            <div style={{fontSize:14,fontWeight:600,color:C.t1,marginBottom:6}}>Deletion already scheduled</div>
            <div style={{fontSize:13,color:C.t2,lineHeight:1.5}}>
              Requested {day(pending.requestedAt)}. Your account and everything in it is removed on {day(pending.scheduledFor)}.
              Contact support before then to stop it.
            </div>
          </div>
        ):(
          <div style={{padding:"6px 20px 30px"}}>
            <div style={{fontSize:14,color:C.t2,lineHeight:1.6,marginBottom:16}}>
              Your groups, plans, votes and saved documents are deleted permanently after 30 days.
              Payments already taken are kept, because tax law requires it. Your Stripe customer
              record is removed immediately.
            </div>
            <div style={{fontSize:13,color:C.t2,marginBottom:8}}>
              Type <strong style={{color:C.t1}}>DELETE</strong> to confirm.
            </div>
            <input aria-label="Type to confirm deleting your account" className="inp" value={deleteConfirm} onChange={e=>setDeleteConfirm(e.target.value)}
              placeholder="DELETE" style={{marginBottom:12}}/>
            <button className="bs" disabled={busy==="delete"||deleteConfirm!=="DELETE"}
              style={{color:deleteConfirm==="DELETE"?C.onAccent:C.t3,
                background:deleteConfirm==="DELETE"?C.red:C.s2,
                borderColor:deleteConfirm==="DELETE"?C.red:C.border}}
              onClick={requestDeletion}>
              {busy==="delete"?"Scheduling…":"Schedule deletion"}
            </button>
          </div>
        )}
      </div>
    );
  }

  // ═══ Root ═══
  const stats=data?.stats;
  const docCount=data?.documents?Object.values(data.documents).filter(d=>d.present).length:0;
  // Travel essentials. The server works out what is missing, because the same
  // function decides whether a group is told this person is holding up a
  // flight — two opinions about that would show one thing and book another.
  const ess=data?.essentials;
  // The profile takes about a second to arrive — it asks Stripe for the
  // cards — and for that second every row below was stating something as
  // fact from data it did not have: "Not set yet" over a name that is set,
  // "No card saved yet" over a card that exists, and worst of all "Ready to
  // be ticketed" to somebody who has not filled anything in. An empty
  // optional chain is falsy, so absence read as a confident negative.
  //
  // Until the answer is here, these say nothing at all.
  const settled=!!data||loadErr;
  const until=(value)=>settled?value:"…";
  const connected=(data?.connected||[]).filter(a=>a.status==="connected");
  return(
    <div style={{padding:"12px 0 0"}}>
      <div style={{padding:"10px 20px 18px",textAlign:"center"}}>
        <div style={{width:80,height:80,borderRadius:"50%",background:`linear-gradient(135deg,${C.accent},${C.accentDeep})`,margin:"0 auto 12px",display:"flex",alignItems:"center",justifyContent:"center",fontFamily:"var(--font-display)",fontSize:32,color:C.onAccent,border:`3px solid ${C.border}`,overflow:"hidden"}}>
          {ownPhoto(user?.avatar)?<img src={user.avatar} style={{width:80,height:80,borderRadius:"50%",objectFit:"cover"}} alt=""/>:(user?.name||"?")[0]}
        </div>
        <div style={{fontFamily:"var(--font-display)",fontSize:26,color:C.t1}}>{user?.name||user?.email||"You"}</div>
        <div style={{fontSize:13,color:C.t2,marginTop:2}}>
          {user?.email}
          {data?.provider&&data.provider!=="email"&&<span style={{marginLeft:6,fontSize:11,background:C.accentDim,color:C.accentText,padding:"2px 8px",borderRadius:20,fontWeight:600}}>{data.provider==="apple"?"🍎 Apple":"🌐 Google"}</span>}
        </div>
        <div style={{display:"flex",gap:0,background:C.s2,borderRadius:16,marginTop:14,border:`1px solid ${C.border}`,overflow:"hidden"}}>
          {[{v:stats?.groups,l:"Groups"},{v:stats?.plans,l:"Plans"},{v:stats?.friends,l:"Travel with"}].map((s,i)=>(
            <div key={i} style={{flex:1,padding:"13px 0",textAlign:"center",borderLeft:i?`1px solid ${C.border}`:"none"}}>
              <div style={{fontFamily:"var(--font-display)",fontSize:24,color:C.accentText}}>{s.v??"—"}</div>
              <div style={{fontSize:10,color:C.t3,textTransform:"uppercase",letterSpacing:".06em",marginTop:2}}>{s.l}</div>
            </div>
          ))}
        </div>
      </div>

      <TripMap groups={groups} push={push} toast={toast}/>

      {loadErr&&(
        <div style={{margin:"0 20px 14px",background:C.redDim,border:`1px solid ${C.red}`,borderRadius:14,padding:"12px 14px",fontSize:13,color:C.t1}}>
          Couldn't load your profile.{" "}
          <button onClick={load} style={{background:"none",border:"none",color:C.accentText,fontWeight:600,cursor:"pointer",padding:0,textDecoration:"underline"}}>Try again</button>
        </div>
      )}

      <div style={{padding:"0 20px 6px"}}><span className="sl">You</span></div>
      <Row icon="🙋" title="Name and home airport"
        sub={until([data?.identity?.firstName||null,data?.home?.airport||null].filter(Boolean).join(" · ")||"Not set yet")}
        right={<Ic.ChevR/>} onClick={()=>setSection("you")}/>
      {/* The answers behind every suggestion. Somewhere to revise them, not
          just a one-off at sign-up — what you are into in March is not what
          you were into in November. */}
      {profileDrip&&<DripCard id={profileDrip} userId={user?.id} toast={toast} onChange={onIdentityChange}/>}
      <Row icon={profileQuiz?.profile?.primary?RESULT_COPY[profileQuiz.profile.primary].emoji:"✨"} title="What kind of traveller you are"
        sub={profileQuiz?.profile
          ?headline(profileQuiz.profile)
          :user?.quizComplete
            ?`${QUIZ_COUNT_WORD} taps to see your result and what it means near you`
            :"Not answered yet — this is what makes suggestions yours"}
        right={<Ic.ChevR/>} onClick={()=>push&&push("taste")}/>
      {/* The rest of what the old quiz asked, still editable in one place. */}
      <Row icon="🍽️" title="Everything else you've told us"
        sub="Food, music, budget, and the rest of what you're into"
        right={<Ic.ChevR/>} onClick={()=>push&&push("tasteAll")}/>

      <div style={{padding:"16px 20px 6px"}}><span className="sl">Travel</span></div>
      {/* The three things no airline will sell a seat without. Shown before
          travel documents because a passport number is optional and these
          are not. */}
      <Row icon="🎟️" title="Flying details"
        sub={until(ess?.missing?.length
          ?`Still needed: ${ess.missing.join(", ")}`
          :"Ready to be ticketed")}
        right={<>
          {settled&&(
            <span style={{fontSize:12,fontWeight:600,marginRight:8,
              color:ess?.missing?.length?C.amber:C.green}}>
              {ess?.missing?.length?"Incomplete":"Ready"}
            </span>
          )}
          <Ic.ChevR/>
        </>} onClick={()=>setSection("flying")}/>
      <Row icon="🛂" title="Travel documents"
        sub={until(docCount?`${docCount} saved · encrypted`:"Passport, PreCheck, Global Entry")}
        right={<Ic.ChevR/>} onClick={()=>setSection("documents")}/>
      <Row icon="🎫" title="Loyalty programmes"
        sub={until(data?.loyalty?.length?`${data.loyalty.length} saved`:"None yet")}
        right={<Ic.ChevR/>} onClick={()=>setSection("loyalty")}/>
      {connected.length>0&&(
        <Row icon="🔗" title="Connected accounts"
          sub={connected.map(a=>a.label||a.provider).join(", ")}/>
      )}

      <div style={{padding:"16px 20px 6px"}}><span className="sl">Money</span></div>
      <Row icon="💳" title="Payment"
        sub={until(data?.cards?.length?`${data.cards.length} card${data.cards.length===1?"":"s"} on file`:"No card saved yet")}
        right={<Ic.ChevR/>} onClick={()=>setSection("payment")}/>

      <div style={{padding:"16px 20px 6px"}}><span className="sl">Appearance</span></div>
      {/* One control, three choices. The wording is an open question for the
          owner (REACH-DESIGN-REFRESH-2026-12-31); until answered: Match
          device, Light, Dark. */}
      <div style={{margin:"0 20px 16px"}}>
        <div role="radiogroup" aria-label="Theme" className="seg3">
          {THEME_OPTIONS.map(o=>{
            const on=themeChoice===o.v;
            return(
              <button key={o.v} type="button" role="radio" aria-checked={on}
                className={`seg3-b${on?" on":""}`} onClick={()=>chooseTheme&&chooseTheme(o.v)}>
                {o.label}
              </button>
            );
          })}
        </div>
        <div style={{fontSize:13,color:C.t2,marginTop:8,lineHeight:1.5}}>
          {themeChoice==="system"?"Follows your device's light or dark setting.":"Saved on this device."}
        </div>
      </div>

      <div style={{padding:"0 20px 6px"}}><span className="sl">Account</span></div>
      <Row icon="🛡️" title="Privacy and your data"
        sub={data?.deletion?"Deletion scheduled":"Consent, export, deletion"}
        right={<Ic.ChevR/>} onClick={()=>setSection("privacy")}/>

      <div style={{padding:"18px 20px 34px"}}>
        <button className="bs" style={{borderColor:C.red,color:C.red}} onClick={onSignOut}>Sign out</button>
      </div>
    </div>
  );
}
// ─── APP SHELL ────────────────────────────────────────────────────────────────
export default function ReachApp({realUser,onSignOut}={}){
  // Auth flow stages: splash → auth → permissions → biometric → privacy → app
  const [user,setUser]=useState(realUser??null);
  // The freshest user, for callbacks that outlive the render that made them.
  //
  // getLocation() runs once on mount, and the deadline it sets fires nine
  // seconds later — by which time syncUser() has long since returned. But
  // the fallback it calls closed over `user` at mount, when it was still
  // null, so it read no home city and returned silently. The chain that is
  // meant to go "where you are, then where you live, then ask" stopped
  // dead at the second step, every single time, on every fresh load.
  const userRef=useRef(user);
  useEffect(()=>{ userRef.current=user; },[user]);
  const [tab,setTab]=useState("home");

  // ── Theme ────────────────────────────────────────────────
  // Light is the default. The shell has already stamped a stored choice onto
  // <html> before first paint, so what is on screen is correct from the start;
  // this only catches React's own copy up to it.
  // Three choices (REACH-DESIGN-REFRESH-2026-12-31): Match device, Light,
  // Dark. `themeChoice` is what the person picked; `theme` is what is showing.
  // Nothing stored means the device decides, and follows it if it changes.
  const [themeChoice,setThemeChoice]=useState(DEFAULT_THEME);
  const [deviceDark,setDeviceDark]=useState(()=>typeof document!=="undefined"&&document.documentElement.getAttribute("data-theme")==="dark");
  useEffect(()=>{
    try{
      const saved=localStorage.getItem(THEME_KEY);
      if(THEME_CHOICES.includes(saved))setThemeChoice(saved);
    }catch(e){}
    if(typeof window==="undefined"||!window.matchMedia)return;
    const mq=window.matchMedia("(prefers-color-scheme: dark)");
    setDeviceDark(mq.matches);
    const on=e=>setDeviceDark(e.matches);
    mq.addEventListener?.("change",on);
    return()=>mq.removeEventListener?.("change",on);
  },[]);
  const theme=themeChoice==="system"?(deviceDark?"dark":"light"):themeChoice;
  useEffect(()=>{
    if(typeof document!=="undefined")document.documentElement.setAttribute("data-theme",theme);
  },[theme]);
  // Persist only on a deliberate choice, so the default can never overwrite a
  // stored preference during the first render. "system" is stored too, so a
  // person who picked it keeps it on a device whose default later changes.
  const chooseTheme=t=>{
    if(!THEME_CHOICES.includes(t))return;
    setThemeChoice(t);
    try{localStorage.setItem(THEME_KEY,t);}catch(e){}
  };
  // The browser chrome is tinted --bg of whatever is showing. The meta tag is
  // the only way to say it, and it has to be kept in step with the choice.
  useEffect(()=>{
    if(typeof document==="undefined")return;
    const colour=theme==="dark"?SURFACE.dark:SURFACE.light;
    let tag=document.querySelector('meta[name="theme-color"]:not([media])');
    if(!tag){
      tag=document.createElement("meta");
      tag.setAttribute("name","theme-color");
      document.head.appendChild(tag);
    }
    tag.setAttribute("content",colour);
  },[theme]);
  const [groups,setGroups]=useState([]);
  const [groupsLoading,setGroupsLoading]=useState(true);
  // The load failed, which is not the same as "you have none" (UX F19-03).
  // A 500 used to fall through to the empty state, so somebody with three
  // trips was told "Nothing planned yet" and invited to make a fourth.
  const [groupsError,setGroupsError]=useState(null); // null | "server" | "offline"
  // Offline (UX F19-02): the worker keeps each trip wallet it sees, and
  // public/offline.html lists them on a cold open with no signal. Nothing
  // asked for a wallet before, so nothing was ever kept. Once the trips are
  // in, register the worker and fetch the wallets of the trips about to
  // happen, quietly — the answer is for the worker, not the screen.
  const walletsAsked=useRef("");
  useEffect(()=>{
    if(groupsLoading||groupsError||typeof window==="undefined")return;
    const ids=walletsToKeep(groups,today());
    const key=ids.join(",");
    if(walletsAsked.current===key)return;
    walletsAsked.current=key;
    (async()=>{
      if(!(await registerServiceWorker()))return;
      try{await navigator.serviceWorker.ready;}catch(e){console.warn("[offline] worker never became ready",e);return;}
      // Ready is not the same as in charge of this page. On a first visit
      // the worker activates after the page loaded, and a wallet fetched
      // before it takes over goes past it and is never kept — seen on
      // production: 200, and nothing saved. Wait for it to claim the page.
      if(!navigator.serviceWorker.controller){
        await new Promise(res=>{
          const t=setTimeout(res,5000);
          navigator.serviceWorker.addEventListener("controllerchange",()=>{clearTimeout(t);res();},{once:true});
        });
        if(!navigator.serviceWorker.controller){console.warn("[offline] the worker has not taken this page; wallets are kept from the next visit");return;}
      }
      for(const id of ids){
        // Offline now, or the read failed: the copy already kept stands.
        try{await fetch(`/api/plans/${encodeURIComponent(id)}/wallet`);}catch(e){console.warn("[offline] could not refresh a kept wallet",id,e);}
      }
    })();
  },[groups,groupsLoading,groupsError]);
  // /api/me has answered, so the onboarding gate below is deciding on facts
  // rather than on an empty user object.
  const [identityLoaded,setIdentityLoaded]=useState(false);
  const [toastMsg,setToastMsg]=useState(null);
  // The table watch a notification opened (/home?watch=<id>), or one a
  // "Book the held table" button asked for (openWatch).
  const [watchOpen,setWatchOpen]=useState(null);
  useEffect(()=>{
    const on=e=>{if(typeof e?.detail==="string")setWatchOpen(e.detail);};
    window.addEventListener("reach:watch",on);
    return()=>window.removeEventListener("reach:watch",on);
  },[]);
  const [undoMsg,setUndoMsg]=useState(null);
  const [stack,setStack]=useState([]);
  // Which page of Profile to land on, when something sent somebody there to
  // fix a specific thing. Cleared when the tab changes so it does not reopen
  // on the next visit.
  const [profileSection,setProfileSection]=useState(null);

  // User map: demo contacts plus every real member seen from the API.
  const [knownUsers,setKnownUsers]=useState({});
  const um={...Object.fromEntries(ALL_CONTACTS.map(u=>[u.id,u])),...knownUsers};
  // Real user lookup helper — returns a placeholder if user not in map
  const getUser=(id)=>um[id]||{id,name:"Member",handle:"@member",color:C.accentText,initials:"??"};
  const rememberUsers=rows=>{
    const seen={};
    for(const row of rows||[]){
      const c=toContact(row);
      if(c)seen[c.id]=c;
    }
    if(Object.keys(seen).length)setKnownUsers(m=>({...m,...seen}));
  };

  // ── Location state ───────────────────────────────────────
  const [userLocation,setUserLocation]=useState(null); // {lat,lng,city,airport}

  // What the person set in Profile wins over the browser's guess. The guess
  // comes from a fixed table of ~50 US cities and is null for everywhere else,
  // and it describes where they are right now rather than where they fly from.
  // The airport follows the home city unless somebody has chosen otherwise.
  // It used to be a second independent field, which is how a profile ended up
  // reading Pittsburgh and RDU at once and the trip screen showed both.
  const departure=departureFrom(user?.homeCity,user?.homeAirport,userLocation);

  /**
   * Change where you fly from, from wherever you happen to be standing.
   *
   * This lived only in Profile, and the trip quiz is exactly where somebody
   * notices it is wrong — they are looking at "Departing from Pittsburgh"
   * while planning. Sending them to Profile to fix it threw away everything
   * they had filled in, so in practice nobody fixed it.
   */
  const saveDeparture=async({city,airport})=>{
    try{
      const r=await fetch("/api/profile",{
        method:"PATCH",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({homeCity:city?.trim()||null,homeAirport:airport?.trim()||null}),
      });
      const d=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error(d.error||"Couldn't save that");
      await syncUser();
      showToast("Departing from "+(city?.trim()||"wherever you are"));
      return true;
    }catch(e){
      console.error("[departure] could not save",e);
      showToast(e.message||"Couldn't save that");
      return false;
    }
  };

  // ── Load real data from Supabase via API ──────────────────
  // The route guard means this component only ever renders for a signed-in
  // user, so there is no stage to wait for: load on mount.
  useEffect(()=>{
    syncUser();
    loadGroups();
    getLocation();
    // Somebody who arrived from a shared quiz result and signed up. Counted
    // once, here, because this is the first screen that knows they joined.
    try{
      if(localStorage.getItem(FROM_SHARE)){
        localStorage.removeItem(FROM_SHARE);
        trackEvent("quiz_share_joined");
      }
    }catch(e){}
    // Signing up hands over here with ?start=taste, so the quiz is part of
    // creating an account rather than something to find later. The parameter
    // is cleared straight away: a refresh should not reopen it, and neither
    // should a link somebody pastes to a friend.
    if(typeof window!=="undefined"){
      const params=new URLSearchParams(window.location.search);
      if(params.get("start")==="taste"){
        params.delete("start");
        const rest=params.toString();
        window.history.replaceState({},"",window.location.pathname+(rest?"?"+rest:""));
        push("taste");
      }
      // From the email asking what somebody wants from a group trip: straight
      // to that trip's questions. Cleared for the same reasons as above; the
      // screen finds the group once the groups have loaded.
      // If sign-in came in between and dropped the address, the middleware
      // kept the trip in a short-lived cookie; it is read once and cleared.
      let fromCookie=null;
      try{
        const m=document.cookie.match(/(?:^|;\s*)reach_answer=([0-9a-f-]{36})/i);
        if(m){fromCookie=m[1];document.cookie="reach_answer=; Path=/; Max-Age=0; SameSite=Lax; Secure";}
      }catch(e){console.error("[answer link] could not read the trip kept through sign-in",e);}
      if(params.get("answer")||fromCookie){
        const planId=params.get("answer")||fromCookie;
        params.delete("answer");
        const rest=params.toString();
        window.history.replaceState({},"",window.location.pathname+(rest?"?"+rest:""));
        if(/^[0-9a-f-]{36}$/i.test(planId))push("planPrefs",{planId});
      }
      // From "Everyone's in": straight to the trip's wait screen, where
      // "Find our trips" is now unlocked.
      if(params.get("waiting")){
        const planId=params.get("waiting"), groupId=params.get("group");
        params.delete("waiting");params.delete("group");
        const rest=params.toString();
        window.history.replaceState({},"",window.location.pathname+(rest?"?"+rest:""));
        if(/^[0-9a-f-]{36}$/i.test(planId)&&/^[0-9a-f-]{36}$/i.test(groupId||""))push("groupTrip",{groupId,planId});
      }
      // From "Your trip ideas are ready — vote", "Everyone has voted" and
      // "<place> it is": the trip, on its Vote tab (which gives way to the
      // overview once the pick is made).
      if(params.get("vote")){
        const planId=params.get("vote"), groupId=params.get("group");
        params.delete("vote");params.delete("group");
        const rest=params.toString();
        window.history.replaceState({},"",window.location.pathname+(rest?"?"+rest:""));
        if(/^[0-9a-f-]{36}$/i.test(planId)&&/^[0-9a-f-]{36}$/i.test(groupId||""))push("planDetail",{planId,groupId,initialTab:"vote"});
      }
      // Back from a payment provider's own page. Stripe appends payment_intent
      // and redirect_status to the address checkout gave it. Reopen that
      // checkout to record it, and clear the address first so a refresh or a
      // pasted link cannot replay it.
      if(params.get("paid")&&params.get("payment_intent")){
        const planId=params.get("paid");
        const groupId=params.get("group")||null;
        const returnedIntent=params.get("payment_intent");
        const redirectStatus=params.get("redirect_status");
        for(const k of ["paid","group","payment_intent","payment_intent_client_secret","redirect_status"])params.delete(k);
        const rest=params.toString();
        window.history.replaceState({},"",window.location.pathname+(rest?"?"+rest:""));
        push("checkout",{planId,groupId,returnedIntent,redirectStatus});
      }
      // From a table watch's notification (lib/watch/tables.ts): the held
      // table's terms and button, or where the watch stands. Cleared so a
      // refresh does not reopen it.
      if(params.get("watch")){
        const watchId=params.get("watch");
        params.delete("watch");
        const rest=params.toString();
        window.history.replaceState({},"",window.location.pathname+(rest?"?"+rest:""));
        if(/^[0-9a-f-]{36}$/i.test(watchId))setWatchOpen(watchId);
      }
      // From the funding nudge ("Your share is still to pay"): straight to
      // that trip's checkout, where paying is.
      if(params.get("pay")){
        const planId=params.get("pay"), groupId=params.get("group");
        params.delete("pay");params.delete("group");
        const rest=params.toString();
        window.history.replaceState({},"",window.location.pathname+(rest?"?"+rest:""));
        if(/^[0-9a-f-]{36}$/i.test(planId)&&/^[0-9a-f-]{36}$/i.test(groupId||""))push("checkout",{planId,groupId});
      }
      // From the settle-up reminder (lib/pings.ts settleUrl): straight to
      // Settle up, which reads the ledger itself — the close card that also
      // leads there is not shown on every trip the reminder is sent for.
      if(params.get("settle")){
        const planId=params.get("settle"), groupId=params.get("group");
        params.delete("settle");params.delete("group");
        const rest=params.toString();
        window.history.replaceState({},"",window.location.pathname+(rest?"?"+rest:""));
        if(/^[0-9a-f-]{36}$/i.test(planId)&&/^[0-9a-f-]{36}$/i.test(groupId||""))push("settleUp",{planId,groupId});
      }
      // From "<organiser> called off <plan>": the group, where the next one
      // is started. Only when nothing above has already used the group.
      // With `plan` beside it (the countdown and settle-up pings, lib/
      // pings.ts planUrl), the plan itself, which is what the ping is about.
      if(params.get("group")){
        const groupId=params.get("group"), planId=params.get("plan");
        // From the invite page, the moment somebody joins (app/invite).
        const justJoined=params.get("joined")==="1";
        // From the weather ping (lib/pings.ts): the line the forecast is
        // about, whose Change sheet the ping is asking somebody to open. It
        // was carried in the link and never read, so the ping just opened
        // the plan.
        const changeLineId=params.get("change");
        params.delete("group");params.delete("plan");params.delete("joined");params.delete("change");
        const rest=params.toString();
        window.history.replaceState({},"",window.location.pathname+(rest?"?"+rest:""));
        if(/^[0-9a-f-]{36}$/i.test(groupId)){
          if(/^[0-9a-f-]{36}$/i.test(planId||""))push("planDetail",{planId,groupId,
            ...(changeLineId&&/^[\w-]{1,80}$/.test(changeLineId)?{changeLineId,initialTab:"bookings"}:{})});
          else push("groupDetail",{groupId,justJoined});
        }
      }
    }
  },[]);

  const syncUser=async()=>{
    try{
      const res=await fetch("/api/me");
      if(res.ok){
        const data=await res.json();
        setUser(u=>u?({...u,...data,id:data.id}):data);
        rememberUsers([{id:data.id,name:data.name,email:data.email,avatar_url:data.avatar}]);
        setIdentityLoaded(true);
      }
    }catch(e){console.log("User sync failed",e);}
  };

  // ── Onboarding comes first ────────────────────────────────────────────
  // Sign-up sends people to /onboarding, but that is one route in among
  // several: a saved link, an invite, a password manager opening /home, or a
  // sign-up whose redirect was overridden by the Clerk instance's own
  // settings. An account nobody has told us anything about — no name, no
  // preferences, no groups — has not been through it, whichever door it came
  // in by, so it goes there first.
  //
  // Only ever once per device: the onboarding screen records that it has been
  // shown, and somebody who skips every step must not be sent round again.
  useEffect(()=>{
    if(!identityLoaded||groupsLoading)return;
    // A failed load says nothing about whether they have groups.
    if(groupsError)return;
    if(typeof window==="undefined")return;
    const untouched=user&&!user.quizComplete&&!user.firstName&&groups.length===0;
    if(!untouched)return;
    try{ if(localStorage.getItem("reach_onboarding_seen"))return; }catch(e){ return; }
    window.location.href="/onboarding";
  },[identityLoaded,groupsLoading,groupsError,user,groups.length]);

  // The quiz is not optional on a first run. Every recommendation, every
  // moment and every trip the app generates reads these answers, so an
  // account without them gets a Discover tab of nothing in particular and a
  // trip planner guessing. Onboarding can be tapped past — this cannot.
  //
  // Only ever a first run: an account with a group has been using Reach, and
  // whatever it has or has not answered is its own business. Skipping the
  // quiz from Profile later stays possible for the same reason.
  // Read once, so a completed run releases the gate immediately rather than
  // waiting for the server's derived flag to agree.
  const [quizDone,setQuizDone]=useState(true);
  useEffect(()=>{
    try{ setQuizDone(!!localStorage.getItem(QUIZ_DONE)); }catch(e){ setQuizDone(true); }
  },[]);
  const quizRequired = identityLoaded && !groupsLoading && !!user && !quizDone
    && user.quizComplete === false && groups.length === 0;

  // ── Push notifications ─────────────────────────────────
  const requestNotifications=async()=>{
    if(typeof Notification==="undefined")return;
    if(Notification.permission==="granted")return;
    if(Notification.permission!=="denied"){
      await Notification.requestPermission();
    }
  };

  const sendNotification=(title,body,onClick)=>{
    if(typeof Notification==="undefined")return;
    if(Notification.permission!=="granted")return;
    try{
      const n=new Notification(title,{
        body,
        icon:"/icon-192.png",
        badge:"/icon-192.png",
        tag:"reach-"+Date.now(),
      });
      if(onClick)n.onclick=onClick;
    }catch(e){}
  };

  // Notify group members when a plan changes
  const notifyGroupUpdate=(groupName,message)=>{
    sendNotification(
      "Reach — "+groupName,
      message,
      ()=>window.focus()
    );
  };

  // Request notification permission on first load
  useEffect(()=>{
    const t=setTimeout(requestNotifications,2000);
    return ()=>clearTimeout(t);
  },[]);

  // Coming back to the app after travelling should not still show last
  // week's city. Re-checked when the tab is focused, and acted on only when
  // the device says you have actually moved — roughly 25km, far enough that
  // it is a different place and not GPS drift on a sofa. A place you chose
  // yourself is never overridden by this.
  useEffect(()=>{
    if(typeof window==="undefined")return;
    const milesBetween=(a,b,c,d)=>{
      const R=3958.8,r=x=>x*Math.PI/180;
      const dLat=r(c-a),dLng=r(d-b);
      const h=Math.sin(dLat/2)**2+Math.cos(r(a))*Math.cos(r(c))*Math.sin(dLng/2)**2;
      return 2*R*Math.asin(Math.min(1,Math.sqrt(h)));
    };
    const onFocus=()=>{
      if(readOverride())return;                       // their choice stands
      if(!navigator?.geolocation)return;
      navigator.geolocation.getCurrentPosition(pos=>{
        const {latitude:lat,longitude:lng}=pos.coords;
        setUserLocation(prev=>{
          if(!prev)return prev;                        // the first load handles this
          const moved=milesBetween(prev.lat,prev.lng,lat,lng);
          if(moved<15)return prev;                     // ~25km
          // Somewhere else. Resolve it properly rather than patching the
          // coordinates and leaving the old city name on screen.
          getLocation();
          return prev;
        });
      },()=>{},{timeout:8000,maximumAge:0});
    };
    window.addEventListener("focus",onFocus);
    return ()=>window.removeEventListener("focus",onFocus);
  },[]);

  // ── Where we think you are ────────────────────────────────────────────
  // In order: what you told us, then what the device says, then the city on
  // your profile, then we ask. Never a hardcoded city — a trip planned from
  // Aberdeen came back with nights out in Pittsburgh, and before that San
  // Francisco, because something downstream had a default.
  //
  // What you told us wins outright and keeps winning. Somebody who sets this
  // is correcting us, and a correction that GPS quietly overrides on the next
  // load is not a correction.
  const PLACE_OVERRIDE="reach_place_override";

  const readOverride=()=>{
    try{
      const raw=localStorage.getItem(PLACE_OVERRIDE);
      if(!raw)return null;
      const v=JSON.parse(raw);
      return Number.isFinite(v?.lat)&&Number.isFinite(v?.lng)?v:null;
    }catch(e){ return null; }
  };

  const setPlaceOverride=(place)=>{
    try{
      if(place)localStorage.setItem(PLACE_OVERRIDE,JSON.stringify(place));
      else localStorage.removeItem(PLACE_OVERRIDE);
    }catch(e){ /* a private window still gets the rest of the session */ }
    if(place)setUserLocation({...place,source:"override"});
    else{ setUserLocation(null); getLocation(); }
  };

  const getLocation=()=>{
    // A place you chose beats anything we can detect, every time.
    const chosen=readOverride();
    if(chosen){ setUserLocation({...chosen,source:"override"}); return; }
    if(typeof navigator==="undefined"||!navigator.geolocation){ useHomeCity(); return; }

    // A deadline of our own, because the browser's is not dependable.
    //
    // Measured on production with permission already granted:
    // getCurrentPosition called back neither way — not success, not error —
    // for forty-five seconds and counting, and the `timeout` option below
    // did not fire either. So clearing a saved place left the app with no
    // location at all and a line reading "Curated for you", indefinitely.
    // Nothing was broken and nothing said so; it simply never finished.
    //
    // Whichever answers first wins, and the other is ignored. The chain has
    // to terminate somewhere: where you are, then where you live, then ask.
    let settled=false;
    const answer=(fn)=>(...args)=>{ if(settled)return; settled=true; fn(...args); };
    const giveUp=setTimeout(answer(()=>{
      console.error("[location] the device never answered — falling back to your home city");
      useHomeCity();
    }),9000);
    const done=(fn)=>answer((...args)=>{ clearTimeout(giveUp); fn(...args); });

    navigator.geolocation.getCurrentPosition(
      done(async function(pos){
        try{
          const lat=pos.coords.latitude;
          const lng=pos.coords.longitude;
          // Reverse geocode to get city name
          const res=await fetch("/api/geo?lat="+lat+"&lng="+lng);
          if(res.ok){
            const geo=(await res.json()).hits?.[0]||{};
            // No town found is no town: a placeholder here was shown as one,
            // "A night out in Your location" on Home's own card.
            const city=geo.city||null;
            const state=geo.state||"";
            // Find nearest major airport (simplified - use city)
            const airport=getNearestAirport(city,state);
            setUserLocation({lat,lng,city,state,airport,formatted:city?city+(state?", "+state:""):null,source:"device"});
          }else{
            setUserLocation({lat,lng,city:null,airport:null,source:"device"});
          }
        }catch(e){setUserLocation({lat:pos.coords.latitude,lng:pos.coords.longitude,city:null,airport:null,source:"device"});}
      }),
      // Denied, or the device simply cannot say. Somebody who has told us
      // where they live should not then be asked where they are: the order
      // is where you are, then where you live, then ask. What never happens
      // is a silent default — that is how a trip planned from Aberdeen came
      // back with things to do in San Francisco.
      done(function(err){ console.log("Location denied:",err.message); useHomeCity(); }),
      {timeout:10000,enableHighAccuracy:false,maximumAge:600000}
    );
  };

  /**
   * The city on their profile, turned into a point. Marked as `home` so the
   * screen can say which it is using — "near you" and "near where you live"
   * are different claims, and on a trip they are different places.
   */
  const useHomeCity=async()=>{
    // Read through the ref, never the captured value — see userRef above.
    const who=userRef.current;
    const city=who?.homeCity;
    if(!city)return;                       // nothing to fall back to: ask.
    try{
      const res=await fetch("/api/geo?limit=1&q="+encodeURIComponent(city));
      if(!res.ok){console.error("[location] home city lookup returned",res.status);return;}
      const hit=(await res.json()).hits?.[0];
      if(!hit)return;                      // an unrecognised city is not a point.
      const lat=Number(hit.lat), lng=Number(hit.lng);
      if(!Number.isFinite(lat)||!Number.isFinite(lng))return;
      setUserLocation({lat,lng,city,airport:who?.homeAirport||null,formatted:city,source:"home"});
    }catch(e){
      // No location rather than a wrong one. The screen asks, which is the
      // honest end of the chain.
      console.error("[location] home city lookup failed",e);
    }
  };

  const getNearestAirport=(city,state)=>{
    // Major airport lookup by city
    const airports={
      "New York":"JFK","Los Angeles":"LAX","Chicago":"ORD","Houston":"IAH",
      "Phoenix":"PHX","Philadelphia":"PHL","San Antonio":"SAT","San Diego":"SAN",
      "Dallas":"DFW","San Jose":"SJC","Austin":"AUS","Jacksonville":"JAX",
      "Fort Worth":"DFW","Columbus":"CMH","Charlotte":"CLT","Indianapolis":"IND",
      "San Francisco":"SFO","Seattle":"SEA","Denver":"DEN","Nashville":"BNA",
      "Boston":"BOS","Las Vegas":"LAS","Portland":"PDX","Miami":"MIA",
      "Atlanta":"ATL","Minneapolis":"MSP","New Orleans":"MSY","Detroit":"DTW",
      "Memphis":"MEM","Baltimore":"BWI","Louisville":"SDF","Milwaukee":"MKE",
      "Albuquerque":"ABQ","Tucson":"TUS","Fresno":"FAT","Sacramento":"SMF",
      "Kansas City":"MCI","Mesa":"PHX","Omaha":"OMA","Raleigh":"RDU",
      "Colorado Springs":"COS","Long Beach":"LGB","Virginia Beach":"ORF",
      "Oakland":"OAK","Minneapolis":"MSP","Tulsa":"TUL","Tampa":"TPA",
      "Arlington":"DFW","New Orleans":"MSY","Wichita":"ICT","Cleveland":"CLE",
      "Tampa":"TPA","Bakersfield":"BFL","Aurora":"DEN","Anaheim":"SNA",
      "Orlando":"MCO","Pittsburgh":"PIT","Salt Lake City":"SLC","Birmingham":"BHM",
    };
    return airports[city]||null;
  };

  const loadGroups=async()=>{
    try{
      setGroupsLoading(true);
      const res=await fetch("/api/groups");
      if(!res.ok){setGroupsError("server");setGroupsLoading(false);return;}
      const {groups:data}=await res.json();
      setGroupsError(null);
      if(!data||data.length===0){setGroupsLoading(false);return;}

      // Every member row carries its user, so the avatar map can be filled in
      // from the same response instead of staying empty.
      rememberUsers(data.flatMap(g=>(g.group_members||[]).map(m=>m.users).filter(Boolean)));

      // Groups, members and plans all arrive in this one response.
      setGroups(data.map(g=>{
        const memberIds=(g.group_members||[]).map(m=>m.user_id);
        const plans=(g.plans||[]).map(p=>convertPlan(p,memberIds));
        return{
          id:g.id,
          name:g.name,
          emoji:g.emoji||"✈️",
          // "admin" or "member" — decides who is offered Delete and who is
          // offered Leave.
          role:g.role||"member",
          memberIds,
          members:(g.group_members||[]).map(m=>m.users||{id:m.user_id}),
          wallet:Math.round((g.wallet_balance_cents||0)/100),
          tags:[],
          plans,
        };
      }));
      // Only safe to prune once the real list is in hand — a failed load must
      // never look like "you have no groups" and wipe a valid draft.
      purgeStaleDraft(data.map(g=>g.id));
    }catch(e){console.log("API unavailable, using local state",e);setGroupsError(navigator.onLine===false?"offline":"server");}
    finally{setGroupsLoading(false);}
  };

  // A saved plan draft outlives the session, so it can end up pointing at a
  // group that never reached the server (a g_local_ id) or one that has since
  // been deleted. Either way "Resume your draft" becomes a dead end. Drop just
  // the dead reference and keep every answer already given.
  const purgeStaleDraft=(validIds)=>{
    if(typeof window==="undefined")return;
    try{
      const raw=window.localStorage.getItem("reach_plan_draft");
      if(!raw)return;
      const draft=JSON.parse(raw);
      const gid=draft?.gid;
      if(!gid)return;
      // isTempId, not a second spelling of it. This read `startsWith("g_local_")`
      // and missed the `p1758...` form entirely, so a draft could come back
      // from storage pointing at an id the server has never heard of and the
      // guards elsewhere would keep saying "still saving" for ever.
      if(isTempId(gid)||!validIds.includes(gid)){
        delete draft.gid;
        window.localStorage.setItem("reach_plan_draft",JSON.stringify(draft));
      }
    }catch(e){}
  };

  // Convert API plan format to app format. `fallbackMembers` covers plan rows
  // that came back without participants attached.
  const convertPlan=(p,fallbackMembers)=>({
    id:p.id,
    title:p.title,
    type:p.type||"trip",
    status:p.status||"planning",
    dates:formatDates(p.start_date,p.end_date),
    startDate:p.start_date||null,
    endDate:p.end_date||null,
    destinationCity:p.destination_city||null,
    // The picture of the place and whose it is. Read together, because the
    // credit travels with the photograph or the photograph is not shown.
    imageUrl:p.image_url||null,
    imageCredit:p.image_credit||null,
    destinationCountry:p.destination_country||null,
    budget:Math.round((p.budget_cents||0)/100),
    participants:p.participants||fallbackMembers||[],
    // One shape, from lib/contracts/itinerary-item.ts. This was a
    // hand-written field list, and the comments it replaces record three
    // separate occasions when somebody added a column and forgot it here —
    // the practicals, then the trip reasons, then the ticket URL. Each
    // showed once after generating and vanished on the next load.
    itinerary:itemsFromRows(p.itinerary,{startDate:p.start_date,endDate:p.end_date}),
    votes:p.votes||{},
    options:p.vote_options||[],
    accommodation:p.accommodation,
    vibe:p.vibe,
    destStyle:p.destination_style,
    // Whether a group trip's ideas are saved on it for everyone to vote on
    // (plans.trip_options). The ideas themselves are read by the vote.
    hasIdeas:Array.isArray(p.trip_options?.options)&&p.trip_options.options.length>0,
    // Who set it up — one half of who organises it; the server decides.
    createdBy:p.created_by||null,
    // When. Read by "the newest trip" and by which waiting plan came first,
    // both of which saw null for every plan because this was never carried.
    createdAt:p.created_at||null,
    // Why this trip, as the group was shown when they chose it. Without
    // reading it back, the reasons survived until the first reload.
    aiData:p.why_chosen?.length?{used_suggestions:p.why_chosen}:null,
    dealbreakers:p.dealbreakers||[],
  });

  // Refresh a single group's data from server
  const refreshGroup=async(groupId)=>{
    if(isTempId(groupId))return;
    try{
      const r=await fetch(`/api/groups/${groupId}`);
      if(!r.ok)return;
      const detail=await r.json();
      const memberIds=(detail.members||[]).map(m=>m.user_id||m.users?.id).filter(Boolean);
      const plans=(detail.plans||[]).map(p=>convertPlan(p,memberIds));
      rememberUsers((detail.members||[]).map(m=>m.users).filter(Boolean));
      setGroups(gs=>gs.map(g=>g.id===groupId?{...g,plans,memberIds,role:detail.myRole||g.role||"member"}:g));
      // Handed back too, for a caller that has to act on what the server
      // says now — its own `groups` is the render before this one.
      return plans;
    }catch(e){console.log("Refresh failed",e);}
    return null;
  };

  // ── Group membership actions ─────────────────────────────
  // Each hits the server first and only touches local state once it succeeds.
  // The members tab used to filter a member out of local state and never call
  // the API at all, so whoever you removed reappeared on the next refresh.
  const removeGroupMember=async(groupId,userId)=>{
    if(isTempId(groupId))throw new Error("That group is still saving — try again in a moment");
    const r=await fetch(`/api/groups/${groupId}/members`,{
      method:"DELETE",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({userId}),
    });
    const d=await r.json().catch(()=>({}));
    // The server refuses to strand a group with no admin, and says so.
    if(!r.ok)throw new Error(d.error||"Couldn't remove them from the group");
    setGroups(gs=>gs.map(g=>g.id===groupId
      ?{...g,memberIds:(g.memberIds||[]).filter(id=>id!==userId)}:g));
  };

  // Leaving is the same call aimed at yourself, but the group then has to
  // disappear from this device rather than just lose a member.
  // Gone from this device at once, with Undo for five seconds; the one
  // request goes when the toast runs out (lib/undo.ts). A refusal — the last
  // admin cannot leave — brings the group back and says why.
  const leaveGroup=(groupId)=>{
    if(!user?.id){showToast("Still signing you in — try again in a moment");return;}
    if(isTempId(groupId)){showToast("That group is still saving — try again in a moment");return;}
    const kept=groups.find(g=>g.id===groupId);
    const name=kept?.name||"the group";
    undoable(showToast,{
      msg:`You left ${name}`,
      what:`your place in ${name}`,
      apply:()=>{setGroups(gs=>gs.filter(g=>g.id!==groupId));setStack([]);setTab("groups");},
      revert:()=>{if(kept)setGroups(gs=>gs.some(g=>g.id===groupId)?gs:[...gs,kept]);},
      commit:async key=>{
        await sendOnce(`/api/groups/${groupId}/members`,{method:"DELETE",body:{userId:user.id},key});
        setGroups(gs=>{purgeStaleDraft(gs.map(g=>g.id));return gs;});
      },
    });
  };

  // Admin only, and the database cascades: the group's plans, members and
  // pending invites go with it. The confirmation for this lives in the UI.
  const deleteGroup=async(groupId)=>{
    if(isTempId(groupId))throw new Error("That group is still saving — try again in a moment");
    const r=await fetch(`/api/groups/${groupId}`,{method:"DELETE"});
    const d=await r.json().catch(()=>({}));
    if(!r.ok)throw new Error(d.error||"Couldn't delete that group");
    setGroups(gs=>{
      const left=gs.filter(g=>g.id!==groupId);
      purgeStaleDraft(left.map(g=>g.id));
      return left;
    });
    setStack([]);setTab("groups");
  };

  /**
   * The swipe row's version: the same delete, answering yes or no instead of
   * throwing, so a refusal puts the row back rather than leaving a card
   * mid-gesture. The server's own words are shown — it refuses when a trip
   * is holding a live booking, and that reason is worth reading.
   */
  const deleteGroupFromList=async(groupId)=>{
    try{ await deleteGroup(groupId); showToast("Group deleted"); return true; }
    catch(e){
      console.error("[groups] delete refused",e);
      showToast(e?.message||"Couldn't delete that group — try again in a moment");
      return false;
    }
  };

  const saveGroupToServer=async(group)=>{
    try{
      const isNew=!group.id||group.id.startsWith("g_local_");
      if(isNew){
        const res=await fetch("/api/groups",{
          method:"POST",
          headers:{"Content-Type":"application/json"},
          body:JSON.stringify({name:group.name,emoji:group.emoji,memberIds:group.memberIds||[],inviteEmails:group.inviteEmails||[]}),
        });
        const payload=await res.json().catch(()=>null);
        const savedId=payload&&payload.group&&payload.group.id;
        if(res.ok&&savedId){
          // Swap the temp g_local_ id for the server's real one.
          // Somebody asked to join is not in the group until they say yes.
          const out=payload.notYetIn||[];
          setGroups(gs=>gs.map(g=>g.id===group.id?{...g,id:savedId,memberIds:(g.memberIds||[]).filter(id=>!out.includes(id))}:g));
          if(payload.askFailed)showToast("Some invitations didn't send — add them again from Edit group");
          return savedId;
        }
        // The group only ever existed on this device — drop it rather than
        // leave a ghost that every later write will 404 against.
        console.error("[saveGroupToServer]",res.status,payload);
        setGroups(gs=>gs.filter(g=>g.id!==group.id));
        showToast(res.status===400&&payload?.error?payload.error:"Couldn't create that group — please try again");
        return null;
      }else{
        const res=await fetch(`/api/groups/${group.id}`,{
          method:"PATCH",
          headers:{"Content-Type":"application/json"},
          body:JSON.stringify({name:group.name,emoji:group.emoji}),
        });
        // The caller says "Group updated" as soon as this returns. A rejected
        // rename — not an admin, say — looked identical to a successful one,
        // and the old name came back on the next refresh with no explanation.
        if(!res.ok){
          const err=await res.json().catch(()=>({}));
          console.error("[saveGroupToServer] update rejected",res.status,err);
          showToast(err.error||"Couldn't save that change");
          // Null, not the id. Callers could not tell a rejected rename from a
          // saved one, because both came back with the same truthy value — so
          // the screen said "Saved — looking good" over the failure it had
          // just shown. Whoever needs the real id is on the create branch.
          return null;
        }
      }
    }catch(e){
      console.error("[saveGroupToServer] failed, data kept locally",e);
      return null;
    }
    return group.id;
  };


  // `quiet`: the caller says what failed itself. A group trip that could not
  // be saved is taken back off the screen, so "it's only on this device"
  // would be describing a plan that is not there.
  // `onOneActive`: the group already has a plan of this kind being planned,
  // and the server refused a second (409 one_active). The caller opens that
  // one; without a caller that can, it is opened from here.
  const savePlanToServer=async(groupId,plan,{quiet=false,onAlreadyWaiting=null,onOneActive=null}={})=>{
    try{
      // Structured only. Every screen that creates a plan sets startDate and
      // endDate, so splitting the display label apart again — which broke the
      // moment the label became human-readable — is gone.
      const startDate=toDateOrNull(plan.startDate);
      const endDate=toDateOrNull(plan.endDate);

      const res=await fetch("/api/plans",{
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({
          group_id:groupId,
          title:plan.title,
          type:plan.type||"trip",
          start_date:startDate||null,
          end_date:endDate||null,
          destination_city:plan.destinationCity||null,
          destination_country:plan.destinationCountry||null,
          budget_cents:(plan.budget||0)*100,
          accommodation:plan.accommodation||null,
          vibe:plan.vibe||null,
          destination_style:plan.destStyle||null,
          dealbreakers:plan.dealbreakers||[],
          vote_options:plan.options||[],
          enable_voting:plan.status==="voting",
          // What they wrote when asked what this trip is about, carried from
          // the quiz. The server records it against the plan, which is what
          // makes readiness about this trip rather than a quiz done once.
          goal_blurb:plan.goalBlurb||null,
          trip_answers:plan.tripAnswers||null,
          why_chosen:plan.aiData?.used_suggestions||null,
          solo_mode:plan.soloMode===true,
          // The server answers `one_active` only to a caller that says it
          // opens the plan named (lib/one-active.ts refusalFor). Said where
          // the caller does — CreatePlanFlow and GroupTripScreen — so the
          // rule holds across two phones whose group lists are both stale.
          ...(onOneActive?{accepts_one_active:true}:{}),
          // Started from a finished trip's "Plan the next one?": the server
          // counts it once this plan exists (next_trip_started_from_close),
          // never stored on the plan.
          ...(plan.fromClose?{from_close:plan.fromClose}:{}),
        }),
      });
      if(res.ok){
        const {plan:saved}=await res.json();
        // Update local plan with real server ID
        // The server's id, and who it says made the plan: the organiser's own
        // wait screen told them "whoever set it up can call it off", with no
        // button, because the new plan never knew who that was.
        setGroups(gs=>gs.map(g=>g.id===groupId?{...g,plans:g.plans.map(p=>p.id===plan.id?{...p,id:saved.id,createdBy:saved.created_by||p.createdBy||null}:p)}:g));
        return saved.id;
      }
      const err=await res.json().catch(()=>null);
      // The group already has a trip waiting on everyone. Not a failure: the
      // caller opens that one, and the copy made on this device goes.
      if(res.status===409&&err?.code==="already_waiting"&&err.planId&&onAlreadyWaiting){
        setGroups(gs=>gs.map(g=>g.id===groupId?{...g,plans:g.plans.filter(p=>p.id!==plan.id)}:g));
        onAlreadyWaiting(err.planId);
        return null;
      }
      // One trip and one night out at a time (the owner's rule, 25
      // September), and this group already has one of this kind on the go.
      // Not a failure, and never "it's only on this device": the copy made
      // here is taken off, and the plan that does exist is opened.
      if(res.status===409&&err?.code==="one_active"&&err.planId){
        setGroups(gs=>gs.map(g=>g.id===groupId?{...g,plans:g.plans.filter(p=>p.id!==plan.id)}:g));
        const plans=await refreshGroup(groupId);
        const there=(plans||[]).find(p=>p.id===err.planId)||groups.find(g=>g.id===groupId)?.plans?.find(p=>p.id===err.planId)||null;
        const gName=groups.find(g=>g.id===groupId)?.name||null;
        // The server's kind is lib/one-active.ts PlanKind: 'night' or 'trip'.
        const kind=(err.kind?err.kind==="night":planKind(there?.type||plan.type)==="night")?"night out":"trip";
        showToast(there?.title
          ?`You're already planning ${there.title}${gName?` with ${gName}`:""} — here it is`
          :`There's already a ${kind} being planned${gName?` with ${gName}`:""} — here it is`);
        if(onOneActive){onOneActive(err.planId,err.kind||null);return null;}
        // After the caller's own navigation, which was to the copy just taken off.
        setTimeout(()=>replace("planDetail",{planId:err.planId,groupId}),0);
        return null;
      }
      console.error("[savePlanToServer]",res.status,err);
      if(!quiet)showToast("Couldn't save that plan — it's only on this device");
    }catch(e){
      console.error("[savePlanToServer]",e);
      if(!quiet)showToast("Couldn't save that plan — it's only on this device");
    }
    return plan.id;
  };

  // Update a plan's status on the server
  const updatePlanOnServer=async(planId,updates)=>{
    if(isTempId(planId)){console.error("[plan] update skipped, plan not saved yet",planId);return false;}
    try{
      const res=await fetch(`/api/plans/${planId}`,{
        method:"PATCH",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify(updates),
      });
      // A status change is the thing the whole group is waiting on — approving
      // a plan, marking it booked. Announcing one the server rejected tells
      // everybody something that is not true.
      if(!res.ok){
        const err=await res.json().catch(()=>({}));
        // 409 with consequences is not a rejection. It is the server saying
        // what moving these dates would disturb — a table somebody booked on
        // their own account, a hotel held for the old nights — and waiting to
        // be told to go ahead. Handed back so the screen can ask.
        if(res.status===409&&err.needsConfirmation){
          return {needsConfirmation:true,...err};
        }
        console.error("[plan] update rejected",res.status,err);
        showToast(err.error||"That change didn't save — try again");
        return false;
      }
      // What's next for it has changed: Home and the group must not answer from the cached reads.
      forgetNext(planId);
      const plan=groups.flatMap(g=>g.plans.map(p=>({...p,groupName:g.name}))).find(p=>p.id===planId);
      if(plan&&updates.status){
        const msgs={
          voting:plan.title+" is now open for voting!",
          approved:plan.title+" has been approved!",
          booked:plan.title+" is fully booked! 🎉",
        };
        if(msgs[updates.status])notifyGroupUpdate(plan.groupName,msgs[updates.status]);
      }
      // Callers read this. Returning nothing on success made every one of them
      // treat a saved change as a failed one and put the screen back.
      return true;
    }catch(e){
      console.error("[plan] update failed",e);
      showToast("That change didn't save — check your connection");
      return false;
    }
  };

  // Cast a vote on the server
  // The response was never checked, so a rejected vote looked exactly like a
  // counted one: the tally moved on screen and the server had no record. In a
  // product where nothing books until the group is in, a phantom vote is worse
  // than a failed one.
  const castVoteOnServer=async(planId,option)=>{
    if(isTempId(planId)){showToast("Give that a second — the plan is still saving");return false;}
    try{
      const res=await fetch(`/api/plans/${planId}/vote`,{
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({option}),
      });
      if(!res.ok){
        const err=await res.json().catch(()=>({}));
        console.error("[vote] rejected",res.status,err);
        showToast(err.error||"Your vote didn't save — try again");
        return false;
      }
      // What's next for it has changed: Home and the group must not answer from the cached reads.
      forgetNext(planId);
      const plan=groups.flatMap(g=>g.plans.map(p=>({...p,groupName:g.name}))).find(p=>p.id===planId);
      if(plan)notifyGroupUpdate(plan.groupName,`${firstNameOf(user,"Someone")} voted for ${option}`);
      return true;
    }catch(e){
      console.error("[vote] failed",e);
      showToast("Your vote didn't save — check your connection");
      return false;
    }
  };

  // Save itinerary items to server
  const saveItineraryToServer=async(planId,items)=>{
    if(isTempId(planId)){console.error("[itinerary] save skipped, plan not saved yet",planId);return false;}
    try{
      const res=await fetch(`/api/plans/${planId}/itinerary`,{
        method:"PUT",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({items}),
      });
      if(!res.ok){
        const err=await res.json().catch(()=>({}));
        console.error("[itinerary] save rejected",res.status,err);
        showToast("Couldn't save those days — they're only on this device");
        return false;
      }
      const plan=groups.flatMap(g=>g.plans.map(p=>({...p,groupName:g.name}))).find(p=>p.id===planId);
      if(plan)notifyGroupUpdate(plan.groupName,`${firstNameOf(user,"Someone")} updated the itinerary for ${plan.title}`);
      // New lines have not been put to /bookable yet, so what it skipped last
      // time no longer says anything about them.
      BOOKABLE_SKIPS.delete(planId);forgetNext(planId);
      return true;
    }catch(e){
      console.error("[itinerary] save failed",e);
      showToast("Couldn't save those days — check your connection");
      return false;
    }
  };
  // An undoable toast goes to its own slot, which nothing else replaces.
  const showToast=msg=>{if(msg&&typeof msg==="object"&&msg.undoId)setUndoMsg(msg);else setToastMsg(msg);};
  // Going on to another screen sends the change waiting on its Undo first:
  // the next screen may read what it changes (checkout reads your share,
  // which a Skip seconds ago has just made smaller).
  const push=(screen,props={})=>{UNDO.flush();setStack(s=>[...s,{screen,props}]);};
  const pop=()=>setStack(s=>s.slice(0,-1));
  // Swaps the current screen for another. Pushing instead would leave the
  // screen you just finished with sitting underneath, so Back would walk you
  // into the form you had already completed.
  const replace=(screen,props={})=>{UNDO.flush();setStack(s=>[...s.slice(0,-1),{screen,props}]);};
  // Applies the change to whatever state is current, not to whatever `groups`
  // happened to hold when this closure was made.
  //
  // The old version read `groups` from the enclosing render, computed the new
  // group from that, and wrote it back wholesale — so any two updates in the
  // same tick lost the first. Selecting a trip did exactly that: it added the
  // plan, the server swapped in the real id, and then the itinerary update
  // overwrote the group with a copy that predated both. The plan vanished
  // from local state and the plan screen rendered nothing at all — a black
  // screen after "confirmed".
  const updateGroup=(gid,fn,{sync=false}={})=>{
    setGroups(gs=>gs.map(g=>g.id===gid?fn(g):g));
    // The sync path still needs a concrete value to send. `fn` is a pure
    // updater in every caller, so applying it again here is safe.
    if(sync){
      const current=groups.find(g=>g.id===gid);
      if(current)saveGroupToServer(fn(current));
    }
  };

  // Ends the Clerk session and lets the route guard redirect. Clearing local
  // state alone left the session cookie in place, so this only looked like a
  // sign-out — and it dropped you into the in-app auth screens, which the
  // route guard means nobody can ever legitimately reach.
  // The wrapper (components/ReachApp.tsx) forgets this device — its push
  // subscription and the offline wallet — before ending the session; with no
  // wrapper it is done here, so no way out leaves either behind.
  const signingOut=useRef(false);
  const handleSignOut=async()=>{
    if(signingOut.current)return;
    signingOut.current=true;
    setStack([]);setTab("home");
    // A sign-out that fails says so and can be tapped again: the guard was
    // set and never cleared, so one rejected signOut left the button dead
    // until a reload.
    if(onSignOut){
      showToast("Signing you out…");
      try{await onSignOut();}
      catch(e){
        console.error("[sign-out] the session did not end",e);
        signingOut.current=false;
        showToast("Couldn't sign you out — try again in a moment.");
      }
      return;
    }
    // No Clerk in the tree (tests, storybook): fall back to a hard reload so
    // the guard re-evaluates rather than pretending.
    await Promise.race([forgetThisDevice(),new Promise(r=>setTimeout(r,4000))]);
    if(typeof window!=="undefined")window.location.href="/sign-in";
  };

  const cur=stack[stack.length-1];
  // Somewhere to send a person who has been told what is missing. A pushed
  // screen sits above the tabs, so it cannot reach one on its own — and every
  // "add your home airport in Profile" in this app was a sentence with
  // nowhere to press until now.
  const goToProfileSection=(sec)=>{ setStack([]); setProfileSection(sec); setTab("profile"); };
  const cp={onBack:pop,replace,groups,setGroups,updateGroup,um,push,toast:showToast,goToProfileSection,refreshGroup,updatePlanOnServer,castVoteOnServer,saveItineraryToServer,savePlanToServer,saveGroupToServer,userLocation,departure,setPlaceOverride,saveDeparture,notifyGroupUpdate,removeGroupMember,leaveGroup,deleteGroup,me:user?.id};

  const renderSub=()=>{
    if(!cur)return null;
    const {screen,props}=cur;
    if(screen==="groupDetail")return <GroupDetailScreen {...cp} {...props}/>;
    if(screen==="planDetail")return <PlanDetailScreen {...cp} {...props}/>;
    // Re-reading /api/me is what makes quizComplete true, which is what
    // takes the prompt off the home screen. Without it the card stays up
    // telling somebody to do the thing they have just done.
    if(screen==="taste")return <TravelerQuizScreen {...cp} {...props} user={user} onSaved={syncUser} required={quizRequired&&stack.length<=1}/>;
    if(screen==="tasteAll")return <TasteQuizScreen {...cp} {...props} onSaved={syncUser}/>;
    if(screen==="planPrefs")return <PlanPreferencesScreen {...cp} {...props} user={user} groupsLoading={groupsLoading}/>;
    if(screen==="createGroup")return <CreateGroupScreen {...cp} {...props}/>;
    if(screen==="groupTrip")return <GroupTripScreen {...cp} {...props} user={user}/>;
    if(screen==="createPlan")return <CreatePlanFlow {...cp} {...props} user={user} departure={departure}/>;
    if(screen==="editGroup")return <EditGroupScreen {...cp} {...props} onBack={pop}/>;
    if(screen==="checkout")return <CheckoutScreenV2 {...cp} {...props}/>;
    if(screen==="settleUp")return <SettleUpScreen {...cp} {...props}/>;
    if(screen==="editItinerary")return <EditItineraryScreen {...cp} {...props}/>;
    if(screen==="expDetail")return <ExpDetailScreen {...cp} {...props} updateGroup={updateGroup} savePlanToServer={savePlanToServer} user={user} onQuizChange={syncUser}/>;
    return null;
  };

  const tabs=[
    {id:"home",label:"Home",Icon:Ic.Home},
    {id:"discover",label:"Discover",Icon:Ic.Compass},
    {id:"groups",label:"Groups",Icon:Ic.Users},
    {id:"profile",label:"Profile",Icon:Ic.User},
  ];

  return(
    <>
      {/* dangerouslySetInnerHTML, not a child string. The stylesheet contains
          :root[data-theme="dark"], and the server escapes those quotes inside
          style text while the browser writes them raw. React saw the text
          differ, failed hydration, and replaced the document — which threw
          away the data-theme attribute the pre-paint script had just set. The
          whole app lost its theme on every load, and the console filled with
          #418/#423/#425. Same fault as the auth screens had; this is the rest
          of it. */}
      <style dangerouslySetInnerHTML={{__html:CSS}}/>
      <div className="aw">
        {/* The header REF6 draws: the mark in its white circle, the wordmark
            in gold serif, and the two things you might want from any screen —
            the theme, and the way out. The fake "9:41 / 5G" chrome belonged to
            the desktop mockup and said nothing on a real phone. */}
        <div className="sb">
          <div className="sb-left">
            <span className="sb-mark"><img src="/logo-mark.png" alt="" aria-hidden="true"/></span>
            <span className="sb-logo">Reach</span>
          </div>
          <div className="sb-right">
            <button className="sb-act" onClick={()=>chooseTheme(theme==="dark"?"light":"dark")}
              aria-label={theme==="dark"?"Switch to the light theme":"Switch to the dark theme"}>
              {theme==="dark"?<Ic.Sun/>:<Ic.Moon/>}
            </button>
            <button className="sb-act" onClick={handleSignOut} aria-label="Sign out"><Ic.SignOut/></button>
          </div>
        </div>
        <div className="ma">
          <>
              {/* A first run answers the quiz before it gets the app. The tabs
                  and the nav are not rendered at all — not disabled, not
                  hidden behind a card — because every one of them reads the
                  answers this screen collects. */}
              {quizRequired&&!cur?(
                <div className="sc">
                  {/* The gate stays up through the reveal: releasing it on save
                      would swap the result for the home screen mid-sentence.
                      Leaving the reveal, by either door, is what releases it. */}
                  <TravelerQuizScreen required toast={showToast} user={user} groups={groups} userLocation={userLocation}
                    push={(...a)=>{ setQuizDone(true); syncUser(); push(...a); }}
                    onBack={()=>{ setQuizDone(true); syncUser(); setTab("discover"); }}/>
                </div>
              ):cur?(
                <div className="sc" style={{paddingBottom:20}}>{renderSub()}</div>
              ):(
                <div className="sc">
                  {tab==="home"&&<HomeScreen groups={groups} um={um} push={push} toast={showToast} loading={groupsLoading} loadFailed={groupsError} onRetry={loadGroups} user={user} setTab={setTab} userLocation={userLocation} goToProfileSection={goToProfileSection}/>}
                  {tab==="discover"&&<DiscoverScreen push={push} groups={groups} toast={showToast} user={user} userLocation={userLocation} departure={departure} setPlaceOverride={setPlaceOverride} onQuizChange={syncUser}/>}
                  {tab==="groups"&&<GroupsScreen groups={groups} um={um} push={push} loading={groupsLoading} loadFailed={groupsError} onRetry={loadGroups} onDeleteGroup={deleteGroupFromList}/>}
                  {tab==="profile"&&<ProfileScreen toast={showToast} user={user} onIdentityChange={syncUser} onSignOut={handleSignOut} theme={theme} themeChoice={themeChoice} chooseTheme={chooseTheme} push={push} openSection={profileSection} groups={groups}/>}
                </div>
              )}
              {!cur&&!quizRequired&&(
                <nav className="nb">
                  {tabs.map(({id,label,Icon})=>(
                    <button key={id} className={`nb-btn ${tab===id?"active":""}`} onClick={()=>setTab(id)}
                      aria-label={label} aria-current={tab===id?"page":undefined}>
                      <Icon/><span>{label}</span><div className="nb-dot"/>
                    </button>
                  ))}
                </nav>
              )}
          </>
        </div>
        {watchOpen&&<WatchLanding key={watchOpen} id={watchOpen} toast={showToast} push={push} onClose={()=>setWatchOpen(null)}/>}
        {undoMsg&&<UndoToast key={undoMsg.undoId} id={undoMsg.undoId} msg={undoMsg.msg} onGone={()=>setUndoMsg(u=>u&&u.undoId===undoMsg.undoId?null:u)}/>}
        {toastMsg&&<Toast key={typeof toastMsg==="object"?toastMsg.msg:toastMsg} msg={toastMsg} below={!!undoMsg} onDone={()=>setToastMsg(null)}/>}
      </div>
    </>
  );
}

// ─── AUTH & COMPLIANCE SCREENS ────────────────────────────────────────────────

// Apple SSO Icon
function AppleIcon(){return(
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
    <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.8-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z"/>
  </svg>
);}

function GoogleIcon(){return(
  <svg width="20" height="20" viewBox="0 0 24 24">
    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
  </svg>
);}