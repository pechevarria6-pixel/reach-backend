'use client';
// ─── When the whole app breaks ───────────────────────────────────────────
// Shown when the root layout itself throws, so it brings its own <html> and
// cannot rely on the theme's stylesheet. Plain words, one next step, reported.
import { useEffect } from 'react';
import { sendReport } from '@/components/error-reporter';

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { sendReport('boundary', error); }, [error]);
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: 'system-ui, sans-serif', background: '#0F1B36', color: '#FBF5E6' }}>
        <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}>
          <div style={{ maxWidth: 360, textAlign: 'center' }}>
            <h1 style={{ fontSize: 20, margin: '0 0 8px' }}>Reach stopped working</h1>
            <p style={{ fontSize: 14, lineHeight: 1.5, margin: '0 0 18px', opacity: 0.8 }}>
              Something went wrong on this screen.
            </p>
            <button onClick={() => reset()}
              style={{ background: '#E9A320', color: '#0F1B36', border: 'none', borderRadius: 999, padding: '12px 22px', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>
              Try again
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
