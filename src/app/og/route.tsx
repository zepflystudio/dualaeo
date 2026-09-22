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
          background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)',
          padding: 72,
          color: 'white',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', fontSize: 30, opacity: 0.85, letterSpacing: 1 }}>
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
