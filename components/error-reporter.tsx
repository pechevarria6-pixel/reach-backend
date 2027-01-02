'use client';
// ─── Faults in the browser, reported ────────────────────────────────────
// Catches what no screen caught — a script error, a promise nobody awaited —
// and sends it to /api/report with the plan and step it happened on. At most
// five a page load, so one broken loop cannot flood the reporter.
import { useEffect } from 'react';
import { whereAmI } from '@/lib/observe/where-am-i';

const MAX_PER_PAGE = 5;
let sent = 0;

export function sendReport(where: 'browser' | 'boundary', err: unknown): void {
  if (typeof window === 'undefined' || sent >= MAX_PER_PAGE) return;
  sent += 1;
  const e = err instanceof Error ? err : new Error(typeof err === 'string' ? err : 'unknown error');
  const body = JSON.stringify({
    where, name: e.name, message: e.message, stack: e.stack ?? '',
    path: `/${window.location.pathname.split('/')[1] || ''}`, ...whereAmI(window.location),
  });
  try {
    if (navigator.sendBeacon?.('/api/report', new Blob([body], { type: 'application/json' }))) return;
    void fetch('/api/report', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {});
  } catch (sendErr) {
    console.error('[report] could not send a browser error', sendErr);
  }
}

export default function ErrorReporter() {
  useEffect(() => {
    const onError = (ev: ErrorEvent) => sendReport('browser', ev.error ?? ev.message);
    const onRejection = (ev: PromiseRejectionEvent) => sendReport('browser', ev.reason);
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, []);
  return null;
}
