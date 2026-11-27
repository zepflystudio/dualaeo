import { ImageResponse } from 'next/og';
import { getSiteSettings, SITE_DEFAULTS } from '@/lib/site-settings';

/** Per-page OG card (spec 11.6): /og?title=…&label=…. Inline styles are required by next/og. */
export async function GET(request: Request): Promise<ImageResponse> {
  const url = new URL(request.url);
  const title = (url.searchParams.get('title') ?? '').slice(0, 110) || 'Are AI assistants recommending your business?';
  const label = (url.searchParams.get('label') ?? '').slice(0, 40);
  const settings = await getSiteSettings().catch(() => SITE_DEFAULTS);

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
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 30, opacity: 0.9, letterSpacing: 1 }}>
          <div style={{ display: 'flex', width: 20, height: 20, borderRadius: 999, border: '5px solid #FF6B2C' }} />
          {settings.brandName}
          {label ? ` · ${label}` : ''}
        </div>
        <div style={{ display: 'flex', fontSize: 64, fontWeight: 700, lineHeight: 1.1, maxWidth: 1000 }}>{title}</div>
        <div style={{ display: 'flex', fontSize: 26, opacity: 0.8 }}>{settings.primaryDomain}</div>
      </div>
    ),
    { width: 1200, height: 630, headers: { 'cache-control': 'public, max-age=86400, immutable' } },
  );
}
