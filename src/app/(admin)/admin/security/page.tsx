import Link from 'next/link';
import { PageHeader } from '@/components/layout/app-shell';
import { TabIntro } from '@/components/layout/admin-nav';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { prisma } from '@/lib/db';
import { getSetting } from '@/lib/settings';
import { rotationStatus, currentKeyFingerprint } from '@/lib/security/rotate';
import { requireRole } from '@/lib/session';
import { disableTotpAction, revokeSessionAction, rotateKeyAction, saveSecuritySettingsAction } from '../settings/settings-actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Security' };

export default async function SecurityPage() {
  const admin = await requireRole(['SUPER_ADMIN']);
  const [security, staff, sessions, logins, rotation] = await Promise.all([
    getSetting<{ enforce2fa?: boolean; ipAllowList?: string[] }>('security', {}),
    prisma.user.findMany({
      where: { role: { in: ['SUPER_ADMIN', 'TEAM'] } },
      select: { id: true, name: true, email: true, role: true, totpEnabledAt: true, lastLoginAt: true },
    }),
    prisma.session.findMany({
      where: { user: { role: { in: ['SUPER_ADMIN', 'TEAM'] } }, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
      take: 20,
      include: { user: { select: { email: true } } },
    }),
    prisma.loginEvent.findMany({ orderBy: { createdAt: 'desc' }, take: 20 }),
    rotationStatus(),
  ]);

  const me = staff.find((user) => user.id === admin.id);

  async function saveSecurity(formData: FormData) {
    'use server';
    await saveSecuritySettingsAction({
      enforce2fa: formData.get('enforce2fa') === 'on',
      ipAllowList: String(formData.get('ipAllowList') ?? ''),
    });
  }
  async function revoke(formData: FormData) {
    'use server';
    await revokeSessionAction({ sessionId: String(formData.get('sessionId')) });
  }
  async function disable2fa() {
    'use server';
    await disableTotpAction();
  }
  async function rotate(formData: FormData) {
    'use server';
    await rotateKeyAction({ newKey: String(formData.get('newKey') ?? '') });
  }

  return (
    <>
      <PageHeader title="Security" description="Two-factor authentication, sessions, login history and key rotation." />
      <TabIntro>Turn on enforcement once every admin has enrolled, or you will lock someone out.</TabIntro>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Two-factor authentication</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm">
              Your account: {me?.totpEnabledAt ? <Badge>enabled</Badge> : <Badge variant="destructive">not enrolled</Badge>}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" render={<Link href="/admin/security/setup" />}>
                {me?.totpEnabledAt ? 'Re-enrol' : 'Set up 2FA'}
              </Button>
              {me?.totpEnabledAt ? (
                <form action={disable2fa}>
                  <Button type="submit" size="sm" variant="ghost">
                    Disable for me
                  </Button>
                </form>
              ) : null}
            </div>

            <form action={saveSecurity} className="space-y-3 border-t pt-4">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="enforce2fa" defaultChecked={security.enforce2fa ?? false} /> Require 2FA for admin and team
              </label>
              <div>
                <Label htmlFor="ipAllowList">Admin IP allow-list (optional, one per line)</Label>
                <Textarea id="ipAllowList" name="ipAllowList" rows={3} defaultValue={(security.ipAllowList ?? []).join('\n')} className="font-mono text-xs" />
              </div>
              <Button type="submit" size="sm">
                Save
              </Button>
            </form>

            <div className="border-t pt-4">
              <p className="mb-2 text-sm font-medium">Enrolment</p>
              <ul className="space-y-1 text-sm">
                {staff.map((user) => (
                  <li key={user.id} className="flex justify-between">
                    <span>
                      {user.name || user.email} <span className="text-muted-foreground text-xs">({user.role})</span>
                    </span>
                    <span className="text-muted-foreground text-xs">{user.totpEnabledAt ? 'enrolled' : 'not enrolled'}</span>
                  </li>
                ))}
              </ul>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Active sessions</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>User</TableHead>
                    <TableHead>IP</TableHead>
                    <TableHead>Started</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sessions.map((session) => (
                    <TableRow key={session.id}>
                      <TableCell className="text-xs">{session.user.email}</TableCell>
                      <TableCell className="text-muted-foreground text-xs">{session.ipAddress ?? '—'}</TableCell>
                      <TableCell className="text-muted-foreground text-xs">{session.createdAt.toISOString().slice(0, 16).replace('T', ' ')}</TableCell>
                      <TableCell className="text-right">
                        <form action={revoke}>
                          <input type="hidden" name="sessionId" value={session.id} />
                          <Button type="submit" size="xs" variant="ghost">
                            Revoke
                          </Button>
                        </form>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Login history</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-1 text-xs">
                {logins.map((event) => (
                  <li key={event.id} className="flex justify-between">
                    <span>
                      {event.email || event.userId} · {event.method}
                    </span>
                    <span className="text-muted-foreground">
                      {event.ip} · {event.createdAt.toISOString().slice(0, 16).replace('T', ' ')}
                    </span>
                  </li>
                ))}
                {logins.length === 0 ? <li className="text-muted-foreground">No sign-ins recorded yet.</li> : null}
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Rotate the encryption key</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-muted-foreground text-xs">
                Current key fingerprint: <span className="font-mono">{currentKeyFingerprint()}</span>
                {rotation.pending ? ` · ${rotation.pending} credentials staged for ${rotation.fingerprint}` : ''}
              </p>
              <form action={rotate} className="space-y-2">
                <Label htmlFor="newKey" className="text-xs">
                  New key (base64, 32 bytes). Leave empty to generate one.
                </Label>
                <Input id="newKey" name="newKey" className="font-mono text-xs" />
                <Button type="submit" size="sm" variant="outline">
                  Stage rotation
                </Button>
              </form>
              <p className="text-muted-foreground text-xs">
                Staging re-encrypts every provider credential under the new key without touching the live copy. Set ENCRYPTION_KEY to the new
                key and redeploy; the staged copies are promoted on the first read.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
