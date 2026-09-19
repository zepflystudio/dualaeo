import { LegalPage } from '@/components/marketing/legal-page';
import { PRIVACY, PRIVACY_UPDATED } from '@/content/legal';

export const metadata = {
  title: 'Privacy policy',
  description: 'What we collect, what we do with it, and how to get it deleted.',
};

export default function PrivacyPage() {
  return <LegalPage title="Privacy policy" updated={PRIVACY_UPDATED} sections={PRIVACY} />;
}
