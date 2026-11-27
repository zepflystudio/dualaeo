import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { prisma } from '@/lib/db';
import { decryptSecret, otpauthUrl } from '@/lib/security/totp';
import { requireRole } from '@/lib/session';
import { confirmTotpAction, startTotpAction } from '../../settings/settings-actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Set up 2FA' };

export default async function TotpSetupPage({ searchParams }: { searchParams: Promise<{ started?: string }> }) {
  const admin = await requireRole(['SUPER_ADMIN', 'TEAM']);
  const { started } = await searchParams;

  const [user, site] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: admin.id }, select: { totpSecret: true, totpEnabledAt: true } }),
    prisma.siteSetting.findUnique({ where: { id: 'default' } }),
  ]);

  const secret = started && user.totpSecret ? decryptSecret(user.totpSecret) : null;

  async function start() {
    'use server';
    await startTotpAction();
    redirect('/admin/security/setup?started=1');
  }
  async function confirm(formData: FormData) {
    'use server';
    const result = await confirmTotpAction({ code: String(formData.get('code') ?? '') });
    if (result.ok) redirect('/admin/security');
  }

  return (
    <>
      <PageHeader title="Two-factor authentication" description="Use any authenticator app: 1Password, Authy, Google Authenticator." />

      <Card className="max-w-xl">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{user.totpEnabledAt ? 'Re-enrol' : 'Set up'}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {!secret ? (
            <form action={start}>
              <p className="text-muted-foreground mb-3 text-sm">
                We generate a secret, you add it to your app, then confirm one code. The secret is encrypted with a key derived from
                AUTH_SECRET.
              </p>
              <Button type="submit" size="sm">
                Generate secret
              </Button>
            </form>
          ) : (
            <>
              <div>
                <p className="text-sm font-medium">1. Add this to your authenticator app</p>
                <p className="text-muted-foreground mt-1 font-mono text-xs break-all">{secret}</p>
                <p className="text-muted-foreground mt-2 font-mono text-[11px] break-all">
                  {otpauthUrl({ secret, email: admin.email, issuer: site?.brandName ?? 'BrandStudio360' })}
                </p>
              </div>
              <form action={confirm} className="space-y-3">
                <div>
                  <Label htmlFor="code">2. Enter the six-digit code</Label>
                  <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" required className="w-40 font-mono" />
                </div>
                <Button type="submit" size="sm">
                  Confirm
                </Button>
              </form>
            </>
          )}
        </CardContent>
      </Card>
    </>
  );
}
