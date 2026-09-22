import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { Geist } from 'next/font/google';
import { Analytics } from '@/components/analytics';
import { Toaster } from '@/components/ui/sonner';
import { cn } from '@/lib/utils';
import './globals.css';

const geist = Geist({ subsets: ['latin'], variable: '--font-sans' });

/** Brand and domain come from SiteSetting, so a rename needs no deploy. */
export async function generateMetadata(): Promise<Metadata> {
  const { siteInfo } = await import('@/lib/seo/site');
  const site = await siteInfo();
  return {
    metadataBase: new URL(site.origin),
    title: {
      default: `${site.brandName}: see if AI assistants recommend your business`,
      template: `%s | ${site.brandName}`,
    },
    description:
      'Check whether ChatGPT, Perplexity, Gemini and Google AI Overviews recommend your business, who they name instead, and what to fix.',
  };
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // The nonce middleware generated for this request, so Next's own scripts
  // satisfy the CSP without falling back to 'unsafe-inline'.
  const nonce = (await headers()).get('x-nonce') ?? undefined;

  return (
    <html lang="en" suppressHydrationWarning className={cn('font-sans', geist.variable)}>
      <body className="bg-background text-foreground antialiased">
        {children}
        <Toaster richColors closeButton />
        <Analytics nonce={nonce} />
      </body>
    </html>
  );
}
