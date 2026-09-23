'use client';

import { useEffect } from 'react';

/**
 * Fade-up on scroll, done once for the whole page: one IntersectionObserver
 * over every [data-reveal] element. No animation library, and it degrades to
 * "everything visible" when JavaScript is off or motion is reduced.
 */
export function Reveal() {
  useEffect(() => {
    const nodes = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
    if (nodes.length === 0) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || typeof IntersectionObserver === 'undefined') {
      for (const node of nodes) node.dataset.reveal = 'shown';
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const node = entry.target as HTMLElement;
          // Stagger siblings a little so a row of cards does not pop at once.
          node.style.animationDelay = `${Math.min(Number(node.dataset.revealDelay ?? 0), 400)}ms`;
          node.dataset.reveal = 'shown';
          observer.unobserve(node);
        }
      },
      { rootMargin: '0px 0px -10% 0px', threshold: 0.1 },
    );

    for (const node of nodes) observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return null;
}
