/**
 * The assistants we actually query, drawn as simple flat marks in each
 * product's own colour. This is a statement of what we check — not a
 * "trusted by" or partnership claim.
 *
 * The colours are the products' own, so they are written literally: a theme
 * token cannot say "OpenAI green".
 */
const MARKS = [
  {
    name: 'ChatGPT',
    color: '#10A37F',
    svg: (
      <path
        d="M12 2.6a4 4 0 0 1 3.5 2.05 4 4 0 0 1 3.36 5.9 4 4 0 0 1-3.36 5.9A4 4 0 0 1 12 18.5a4 4 0 0 1-3.5-2.05 4 4 0 0 1-3.36-5.9A4 4 0 0 1 8.5 4.65 4 4 0 0 1 12 2.6Zm0 3.3-3.1 1.8v3.6l3.1 1.8 3.1-1.8V7.7L12 5.9Z"
        fill="currentColor"
      />
    ),
  },
  {
    name: 'Perplexity',
    color: '#20808D',
    svg: (
      <path
        d="M12 3 4.5 8.1v7.8L12 21l7.5-5.1V8.1L12 3Zm0 2.4 5.1 3.5-5.1 3.4-5.1-3.4L12 5.4ZM6.6 10.6l4.4 3v4.3l-4.4-3v-4.3Zm10.8 0v4.3l-4.4 3v-4.3l4.4-3Z"
        fill="currentColor"
      />
    ),
  },
  {
    name: 'Google AI Overviews',
    color: '#4285F4',
    svg: (
      <path
        d="M12 3a9 9 0 1 0 8.84 10.7h-8.3v-3.1h11.2c.06.45.09.92.09 1.4 0 6.2-4.4 10.6-11.83 10.6A12 12 0 1 1 12 .6a11.5 11.5 0 0 1 8 3.13l-2.55 2.46A7.9 7.9 0 0 0 12 3Z"
        fill="currentColor"
      />
    ),
  },
  {
    name: 'Gemini',
    color: '#8E6FE8',
    svg: (
      <path
        d="M12 2c.5 5.1 4.9 9.5 10 10-5.1.5-9.5 4.9-10 10-.5-5.1-4.9-9.5-10-10 5.1-.5 9.5-4.9 10-10Z"
        fill="currentColor"
      />
    ),
  },
  {
    name: 'Claude',
    color: '#D97757',
    svg: (
      <path
        d="m8.1 4 3.9 9.4L15.9 4h3.4l-6.1 14h-2.4L4.7 4h3.4Zm9.6 10.7 1.6 3.3h-3.2l1.6-3.3Z"
        fill="currentColor"
      />
    ),
  },
];

export function EngineMarks({
  className = '',
  align = 'start',
}: {
  className?: string;
  align?: 'start' | 'center';
}) {
  const centered = align === 'center';
  return (
    <div className={`${centered ? 'text-center' : ''} ${className}`}>
      <p className="text-muted-foreground text-xs font-semibold tracking-[0.18em] uppercase">
        We read the answers of
      </p>
      <ul className={`mt-4 flex flex-wrap items-center gap-2.5 ${centered ? 'justify-center' : ''}`}>
        {MARKS.map((mark) => (
          <li
            key={mark.name}
            className="bg-card text-foreground/85 flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium shadow-sm shadow-black/5"
          >
            <svg viewBox="0 0 24 24" aria-hidden className="size-5 shrink-0" style={{ color: mark.color }}>
              {mark.svg}
            </svg>
            {mark.name}
          </li>
        ))}
      </ul>
    </div>
  );
}
