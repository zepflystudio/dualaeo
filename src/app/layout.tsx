import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { Plus_Jakarta_Sans, Space_Grotesk } from 'next/font/google';
import { Analytics } from '@/components/analytics';
import { ToastHost } from '@/components/ui/toast-host';
import { cn } from '@/lib/utils';
import './globals.css';

/** Body copy in Plus Jakarta Sans, headings in Space Grotesk (the --font-heading token). */
const body = Plus_Jakarta_Sans({ subsets: ['latin'], variable: '--font-sans', display: 'swap' });
const display = Space_Grotesk({ subsets: ['latin'], variable: '--font-display', weight: ['500', '600', '700'], display: 'swap' });

/** Brand and domain come from SiteSetting, so a rename needs no deploy. */
export async function generateMetadata(): Promise<Metadata> {
  const { siteInfo } = await import('@/lib/seo/site');
  const site = await siteInfo();
  return {
    metadataBase: new URL(site.origin),
    title: {
      default: `${site.brandName}: get your brand named in AI answers`,
      template: `%s | ${site.brandName}`,
    },
    description:
      'See what ChatGPT, Gemini, Perplexity, Claude and Google AI Overviews say about your brand, who they name instead, and what to fix. AEO and GEO in one place.',
  };
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // The nonce middleware generated for this request, so Next's own scripts
  // satisfy the CSP without falling back to 'unsafe-inline'.
  const nonce = (await headers()).get('x-nonce') ?? undefined;

  return (
    <html lang="en" suppressHydrationWarning className={cn('font-sans', body.variable, display.variable)}>
      <body className="bg-background text-foreground antialiased">
        {children}
        <ToastHost />
        <Analytics nonce={nonce} />
      </body>
    </html>
  );
}
