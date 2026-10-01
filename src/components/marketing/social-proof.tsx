import { Star } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { prisma } from '@/lib/db';
import { Section } from './site-chrome';

/**
 * Reviews and partner logos, both owned by Super Admin. Each section renders
 * nothing at all until a real entry is published — we never invent a customer.
 */
export async function Reviews() {
  const reviews = await prisma.testimonial
    .findMany({ where: { published: true }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }], take: 3 })
    .catch(() => []);
  if (reviews.length === 0) return null;

  return (
    <Section className="!py-12">
      <div className="grid gap-6 md:grid-cols-3">
        {reviews.map((review, index) => (
        <Card
          key={review.id}
          data-reveal
          data-reveal-delay={index * 70}
          className="h-full shadow-sm shadow-black/5"
        >
          <CardContent className="flex h-full flex-col gap-4 pt-6">
            {review.rating ? (
              <span className="text-primary flex gap-0.5" aria-label={`${review.rating} out of 5`}>
                {Array.from({ length: review.rating }).map((_, star) => (
                  <Star key={star} className="size-4 fill-current" aria-hidden />
                ))}
              </span>
            ) : null}
            <p className="flex-1 text-sm leading-relaxed">“{review.quote}”</p>
            <p className="text-muted-foreground text-xs">
              <span className="text-foreground font-medium">{review.authorName}</span>
              {review.authorRole ? `, ${review.authorRole}` : ''}
              {review.company ? ` · ${review.company}` : ''}
            </p>
          </CardContent>
        </Card>
        ))}
      </div>
    </Section>
  );
}

export async function Partners() {
  const partners = await prisma.partner
    .findMany({ where: { published: true }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }], take: 8 })
    .catch(() => []);
  if (partners.length === 0) return null;

  return (
    <Section className="!py-8">
      <p className="text-muted-foreground text-center text-xs font-medium tracking-wide uppercase">
        Works with
      </p>
      <ul className="mt-5 flex flex-wrap items-center justify-center gap-x-10 gap-y-6">
        {partners.map((partner) => (
          <li key={partner.id}>
            {partner.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={partner.logoUrl} alt={partner.name} className="h-7 w-auto opacity-70" />
            ) : (
              <span className="text-muted-foreground text-sm font-medium">{partner.name}</span>
            )}
          </li>
        ))}
      </ul>
    </Section>
  );
}
