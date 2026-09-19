'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';

export function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  return (
    <Button
      size="sm"
      variant="outline"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          toast.success('Copied.');
          setTimeout(() => setCopied(false), 2000);
        } catch {
          toast.error('Your browser blocked the clipboard — select and copy manually.');
        }
      }}
    >
      {copied ? 'Copied' : 'Copy'}
    </Button>
  );
}
