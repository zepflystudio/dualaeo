import { notFound } from 'next/navigation';
import { VerticalPage } from '@/components/marketing/vertical-page';
import { VERTICALS } from '@/content/marketing';

const vertical = VERTICALS.find((item) => item.slug === 'aeo-for-plumbers');

export const metadata = {
  title: vertical ? `AEO for ${vertical.tradePlural}` : 'AEO',
  description: vertical?.intro,
};

export default function Page() {
  if (!vertical) notFound();
  return <VerticalPage vertical={vertical} />;
}
