import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * A plain `<select>`, styled to match the design system. Used where a dropdown
 * sits above the fold: it needs no JavaScript, costs nothing to hydrate, and
 * gets the native picker on mobile.
 */
export function NativeSelect({
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <select
        className={cn(
          'border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-11 w-full appearance-none rounded-lg border px-3 py-1 pr-9 text-sm shadow-xs transition-colors outline-none focus-visible:ring-3 disabled:cursor-not-allowed disabled:opacity-50',
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown className="text-muted-foreground pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2" />
    </div>
  );
}
