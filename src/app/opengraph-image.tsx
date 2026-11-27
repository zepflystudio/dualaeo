import { ImageResponse } from 'next/og';

export const alt = 'BrandStudio360: get your brand named in ChatGPT, Gemini and Perplexity answers';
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
          backgroundColor: '#121A33',
          backgroundImage: 'radial-gradient(60% 80% at 0% 0%, rgba(31,86,214,0.55), transparent 70%), radial-gradient(50% 70% at 100% 100%, rgba(255,107,44,0.38), transparent 70%)',
          padding: 72,
          color: 'white',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: 32, fontWeight: 700 }}>
          <div style={{ display: 'flex', width: 22, height: 22, borderRadius: 999, border: '5px solid #FF6B2C' }} />
          BrandStudio360
          <div style={{ display: 'flex', fontSize: 22, fontWeight: 400, opacity: 0.7, marginLeft: 12, letterSpacing: 3 }}>AEO · GEO</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          <div style={{ fontSize: 68, fontWeight: 700, lineHeight: 1.1, maxWidth: 940 }}>
            When buyers ask AI who to choose, does it name your brand?
          </div>
          <div style={{ fontSize: 30, opacity: 0.85, maxWidth: 900 }}>
            Free AI visibility check: see what AI assistants say about you and what to fix.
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
