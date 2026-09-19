import { Card, CardContent } from '@/components/ui/card';
import { Section } from '@/components/marketing/site-chrome';
import { ContactForm } from './contact-form';

export const metadata = {
  title: 'Contact',
  description: 'Talk to us about AI visibility for your home-service business.',
};

export default function ContactPage() {
  return (
    <Section>
      <div className="grid gap-12 lg:grid-cols-2">
        <div>
          <h1 className="balance text-4xl font-semibold tracking-tight">Talk to us</h1>
          <p className="text-muted-foreground mt-4 text-lg leading-relaxed">
            Questions about the free check, a multi-location business, or whether any of this
            applies to your trade — ask. We answer within one business day.
          </p>
          <div className="text-muted-foreground mt-8 space-y-3 text-sm">
            <p>
              <strong className="text-foreground">Want the fastest answer?</strong> Run the free
              check first and send us the link. Then we are talking about your numbers instead of
              general advice.
            </p>
            <p>
              <strong className="text-foreground">Already a client?</strong> Open a support task
              from your dashboard — it reaches the person who knows your account.
            </p>
          </div>
        </div>
        <Card>
          <CardContent className="pt-6">
            <ContactForm />
          </CardContent>
        </Card>
      </div>
    </Section>
  );
}
