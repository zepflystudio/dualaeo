import { ImageResponse } from 'next/og';

export const alt = 'AEO Platform — get recommended by ChatGPT, Gemini and Perplexity';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

/** Sitewide OG card. Inline styles are required by next/og — Tailwind cannot reach it. */
export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)',
          padding: 72,
          color: 'white',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', fontSize: 30, opacity: 0.8, letterSpacing: 2 }}>
          AEO PLATFORM
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          <div style={{ fontSize: 68, fontWeight: 700, lineHeight: 1.1, maxWidth: 940 }}>
            When a homeowner asks AI who to call, does it say your name?
          </div>
          <div style={{ fontSize: 30, opacity: 0.85, maxWidth: 900 }}>
            Free AI visibility check for roofing, HVAC and plumbing companies.
          </div>
        </div>
        <div style={{ display: 'flex', fontSize: 26, opacity: 0.7 }}>
          ChatGPT · Claude · Gemini · Perplexity · Google AI Overviews
        </div>
      </div>
    ),
    size,
  );
}
