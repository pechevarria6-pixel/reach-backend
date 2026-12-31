// ─── Brand constants ─────────────────────────────────────────────────────
// Shared by everything that renders outside the main app component: the HTML
// shell, the loading state, the invite page and the email templates.
//
// These drifted badly. The shell painted a cool #050508 while the app inside
// was warm #0A0805, the loading spinner and every email button were still the
// indigo #6C63FF from a palette the app stopped using, and the theme colour
// was a third value again. One import now, so a change lands everywhere.

export const BRAND = {
  // Midnight (REACH-DESIGN-REFRESH-2026-12-31; the values in styles/theme.css).
  // For what renders where the stylesheet cannot reach: emails and the
  // loading state.
  /** The surround outside the app frame. */
  page: '#0F1B36',
  /** The app's own surface. */
  bg: '#0F1B36',
  /** Gold. */
  accent: '#E3B755',
  /** Gradient foot for raised buttons (now flat: the same gold). */
  accentDeep: '#E3B755',
  /** Text on gold: 9.1:1. */
  onAccent: '#0F1B36',
  /** Raised surfaces. */
  s1: '#1A2A4F',
  s2: '#1A2A4F',
  border: '#2B3F70',
  /** Primary and muted text on the ground. Both clear 4.5:1. */
  t1: '#FBF3DC',
  t2: '#B3BEDA',
  t3: '#B3BEDA',
} as const;

/** The surround outside the app frame, one value per theme.
 *  The HTML shell paints this before React mounts, so it cannot reach the
 *  app's own CSS variables — these two have to live somewhere the server can
 *  read. Everything inside the frame themes itself from the token block in
 *  reach-app.jsx. */
export const SHELL = { light: '#FBF5E6', dark: '#0F1B36' } as const;

/** The app surface behind the frame, per theme. Used for the browser chrome. */
export const SURFACE = { light: '#FBF5E6', dark: '#0F1B36' } as const;

/** The key the app stores the viewer's theme choice under. Shared so the
 *  no-flash script in the shell and the toggle in the app cannot drift. */
export const THEME_KEY = 'reach-theme';

/**
 * The theme with nothing stored: follow the device (prefers-color-scheme),
 * per REACH-DESIGN-REFRESH-2026-12-31. A stored 'light' or 'dark' is the
 * person's own choice in Profile and wins over the device.
 */
export type ThemeChoice = 'system' | 'light' | 'dark';
export const THEME_CHOICES: readonly ThemeChoice[] = ['system', 'light', 'dark'];
export const DEFAULT_THEME: ThemeChoice = 'system';

/** The pre-paint script: stamps data-theme before the first frame, so there
 *  is no flash. Kept here, as a string, so a unit test can run it. */
export const THEME_SCRIPT =
  `(function(){var t='light';try{var s=localStorage.getItem('${THEME_KEY}');` +
  `if(s==='dark'||s==='light')t=s;` +
  `else if(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches)t='dark';` +
  `}catch(e){}document.documentElement.setAttribute('data-theme',t);})();`;

/** Inline button style for HTML emails, where classes are unreliable. */
export const emailButtonStyle =
  `background:${BRAND.accent};color:${BRAND.onAccent};padding:12px 24px;` +
  `border-radius:8px;text-decoration:none;display:inline-block;` +
  `margin:16px 0;font-weight:600;`;
