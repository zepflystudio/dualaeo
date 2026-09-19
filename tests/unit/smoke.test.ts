import { describe, expect, it } from 'vitest';
import { cn } from '@/lib/utils';

describe('scaffold', () => {
  it('merges tailwind classes', () => {
    expect(cn('px-2', 'px-4')).toBe('px-4');
    expect(cn('text-sm', false && 'hidden', 'font-bold')).toBe('text-sm font-bold');
  });

  it('runs with AI_MOCK enabled', () => {
    expect(process.env.AI_MOCK).toBe('1');
  });
});
