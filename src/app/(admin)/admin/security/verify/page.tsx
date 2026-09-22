import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { requireRole } from '@/lib/session';
import { verifyTotpAction } from '../../settings/settings-actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Verify' };

export default async function TotpVerifyPage() {
  await requireRole(['SUPER_ADMIN', 'TEAM']);

  async function verify(formData: FormData) {
    'use server';
    const result = await verifyTotpAction({ code: String(formData.get('code') ?? '') });
    if (result.ok) redirect('/admin/today');
  }

  return (
    <>
      <PageHeader title="Verify it's you" description="Enter the current code from your authenticator app." />
      <Card className="max-w-sm">
        <CardContent className="py-6">
          <form action={verify} className="space-y-3">
            <div>
              <Label htmlFor="code">Six-digit code</Label>
              <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" required className="w-40 font-mono" />
            </div>
            <Button type="submit" size="sm">
              Verify
            </Button>
          </form>
        </CardContent>
      </Card>
    </>
  );
}
