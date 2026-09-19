import { Button } from '@/components/ui/button';

/**
 * Download links must be real anchors — `next/link` would client-navigate and
 * never trigger the browser's download. The target is an API route, not a page,
 * so the next/link lint rule does not apply here.
 */
export function ExportLink({ href, label = 'CSV' }: { href: string; label?: string }) {
  return (
    <Button
      size="sm"
      variant="outline"
      render={<a href={href} download />}
    >
      {label}
    </Button>
  );
}
