import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { Geist } from 'next/font/google';
import { Analytics } from '@/components/analytics';
import { Toaster } from '@/components/ui/sonner';
import { cn } from '@/lib/utils';
import './globals.css';

const geist = Geist({ subsets: ['latin'], variable: '--font-sans' });

export const metadata: Metadata = {
  title: {
    default: 'AEO Platform — get recommended by ChatGPT, Gemini and Perplexity',
    template: '%s · AEO Platform',
  },
  description:
    'See whether AI assistants recommend your home-service business, who wins instead, and exactly what to fix.',
};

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
