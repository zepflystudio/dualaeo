import { ToolPage, toolMetadata } from '@/components/tools/tool-page';

export const dynamic = 'force-dynamic';

type Props = { searchParams: Promise<Record<string, string | undefined>> };

export async function generateMetadata({ searchParams }: Props) {
  return toolMetadata('crawler', await searchParams);
}

export default async function Page({ searchParams }: Props) {
  return <ToolPage tool="crawler" params={await searchParams} />;
}
