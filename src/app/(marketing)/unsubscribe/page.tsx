import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Section } from '@/components/marketing/site-chrome';
import { prisma } from '@/lib/db';
import { verifyUnsubscribeToken } from '@/lib/email';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Unsubscribe',
  robots: { index: false, follow: false },
};

export default async function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; token?: string }>;
}) {
  const { email, token } = await searchParams;

  const valid = Boolean(email && token && verifyUnsubscribeToken(email, token));
  if (valid && email) {
    await prisma.user.updateMany({
      where: { email: email.toLowerCase().trim(), unsubscribedAt: null },
      data: { unsubscribedAt: new Date() },
    });
  }

  return (
    <Section>
      <div className="mx-auto max-w-lg">
        <Card>
          <CardHeader>
            <CardTitle>{valid ? 'Unsubscribed' : 'That link did not work'}</CardTitle>
            <CardDescription>
              {valid
                ? `We have stopped sending updates to ${email}.`
                : 'The link may have been altered or truncated by your email client.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="text-muted-foreground space-y-4 text-sm">
            {valid ? (
              <>
                <p>
                  You will still get the emails your account depends on — sign-in links, receipts
                  and anything waiting for your approval. Those are not marketing.
                </p>
                <p>
                  Changed your mind? Email us and we will turn the weekly brief back on.
                </p>
              </>
            ) : (
              <p>
                Try the link again from the original email, or{' '}
                <Link href="/contact" className="text-primary underline">
                  tell us the address to remove
                </Link>{' '}
                and we will do it by hand.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </Section>
  );
}
