import { PageHeader } from '@/components/layout/app-shell';
import { TabIntro } from '@/components/layout/admin-nav';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/session';
import {
  deletePartnerAction,
  deleteTestimonialAction,
  savePartnerAction,
  saveTestimonialAction,
} from '../social-actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Reviews and partners' };

export default async function SocialProofPage() {
  await requireRole(['SUPER_ADMIN']);
  const [testimonials, partners] = await Promise.all([
    prisma.testimonial.findMany({ orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }] }),
    prisma.partner.findMany({ orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }] }),
  ]);

  async function saveTestimonial(formData: FormData) {
    'use server';
    await saveTestimonialAction({
      ...Object.fromEntries(formData),
      published: formData.get('published') === 'on',
      rating: formData.get('rating') || undefined,
      id: String(formData.get('id') ?? '') || undefined,
    });
  }
  async function removeTestimonial(formData: FormData) {
    'use server';
    await deleteTestimonialAction(String(formData.get('id')));
  }
  async function savePartner(formData: FormData) {
    'use server';
    await savePartnerAction({
      ...Object.fromEntries(formData),
      published: formData.get('published') === 'on',
      id: String(formData.get('id') ?? '') || undefined,
    });
  }
  async function removePartner(formData: FormData) {
    'use server';
    await deletePartnerAction(String(formData.get('id')));
  }

  return (
    <>
      <PageHeader
        title="Reviews and partners"
        description="What the home page shows as social proof."
      />
      <TabIntro>
        Only real, attributable reviews belong here. Nothing is seeded and nothing shows on the site
        until you tick Published — an empty list simply hides the section.
      </TabIntro>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Reviews ({testimonials.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <form action={saveTestimonial} className="grid gap-3">
              <input type="hidden" name="id" value="" />
              <div>
                <Label htmlFor="quote">Review</Label>
                <Textarea id="quote" name="quote" rows={3} required placeholder="What they actually said." />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="authorName">Name</Label>
                  <Input id="authorName" name="authorName" required />
                </div>
                <div>
                  <Label htmlFor="authorRole">Role</Label>
                  <Input id="authorRole" name="authorRole" placeholder="Owner" />
                </div>
                <div>
                  <Label htmlFor="company">Company</Label>
                  <Input id="company" name="company" />
                </div>
                <div>
                  <Label htmlFor="rating">Rating (1–5)</Label>
                  <Input id="rating" name="rating" type="number" min={1} max={5} />
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor="sourceUrl">Link to the review (optional)</Label>
                  <Input id="sourceUrl" name="sourceUrl" placeholder="https://" />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="published" className="size-4" />
                Published
              </label>
              <Button type="submit" size="sm" className="w-fit">
                Add review
              </Button>
            </form>

            <ul className="space-y-3">
              {testimonials.map((item) => (
                <li key={item.id} className="rounded-xl border p-3 text-sm">
                  <p className="italic">“{item.quote}”</p>
                  <p className="text-muted-foreground mt-2 text-xs">
                    {item.authorName}
                    {item.authorRole ? `, ${item.authorRole}` : ''}
                    {item.company ? ` · ${item.company}` : ''}
                    {item.rating ? ` · ${item.rating}/5` : ''}
                    {item.published ? ' · published' : ' · hidden'}
                  </p>
                  <form action={removeTestimonial} className="mt-2">
                    <input type="hidden" name="id" value={item.id} />
                    <Button type="submit" size="sm" variant="ghost">
                      Delete
                    </Button>
                  </form>
                </li>
              ))}
              {testimonials.length === 0 ? (
                <li className="text-muted-foreground text-sm">
                  No reviews yet, so the home page shows none.
                </li>
              ) : null}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Partners and logos ({partners.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <form action={savePartner} className="grid gap-3">
              <input type="hidden" name="id" value="" />
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="name">Company</Label>
                  <Input id="name" name="name" required />
                </div>
                <div>
                  <Label htmlFor="kind">Kind</Label>
                  <NativeSelect id="kind" name="kind" defaultValue="partner">
                    <option value="partner">Partner</option>
                    <option value="integration">Integration</option>
                    <option value="press">Press</option>
                  </NativeSelect>
                </div>
                <div>
                  <Label htmlFor="logoUrl">Logo URL</Label>
                  <Input id="logoUrl" name="logoUrl" placeholder="/images/logo.svg" />
                </div>
                <div>
                  <Label htmlFor="url">Link</Label>
                  <Input id="url" name="url" placeholder="https://" />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="published" className="size-4" />
                Published
              </label>
              <Button type="submit" size="sm" className="w-fit">
                Add company
              </Button>
            </form>

            <ul className="space-y-2">
              {partners.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 rounded-xl border p-3 text-sm">
                  <span>
                    {item.name}
                    <span className="text-muted-foreground block text-xs">
                      {item.kind}
                      {item.published ? ' · published' : ' · hidden'}
                    </span>
                  </span>
                  <form action={removePartner}>
                    <input type="hidden" name="id" value={item.id} />
                    <Button type="submit" size="sm" variant="ghost">
                      Delete
                    </Button>
                  </form>
                </li>
              ))}
              {partners.length === 0 ? (
                <li className="text-muted-foreground text-sm">
                  No companies yet. We never show a logo you have not added.
                </li>
              ) : null}
            </ul>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
