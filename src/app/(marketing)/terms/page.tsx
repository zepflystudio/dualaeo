import { LegalPage } from '@/components/marketing/legal-page';
import { TERMS, TERMS_UPDATED } from '@/content/legal';

export const metadata = {
  title: 'Terms of service',
  description: 'What we provide, what we do not promise, and how billing works.',
};

export default function TermsPage() {
  return <LegalPage title="Terms of service" updated={TERMS_UPDATED} sections={TERMS} />;
}
