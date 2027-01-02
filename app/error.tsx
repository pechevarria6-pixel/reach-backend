'use client';
// ─── When a screen breaks ────────────────────────────────────────────────
// Next.js shows this in place of any page below the root layout that throws
// while rendering. Plain words, one next step, and the fault is reported
// (components/error-reporter.tsx) with the plan and step it happened on.
import { useEffect } from 'react';
import { sendReport } from '@/components/error-reporter';

export default function ScreenError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { sendReport('boundary', error); }, [error]);
  return (
    <main style={{ minHeight: '60vh', display: 'grid', placeItems: 'center', padding: 24, background: 'var(--bg)', color: 'var(--ink)' }}>
      <div style={{ maxWidth: 360, textAlign: 'center' }}>
        <h1 style={{ fontSize: 20, margin: '0 0 8px' }}>This screen stopped working</h1>
        <p style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--ink-muted)', margin: '0 0 18px' }}>
          Something went wrong on this screen.
        </p>
        <button onClick={() => reset()}
          style={{ background: 'var(--accent)', color: '#14213D', border: 'none', borderRadius: 999, padding: '12px 22px', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>
          Try again
        </button>
      </div>
    </main>
  );
}
