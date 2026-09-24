import type { ContentType } from '@/generated/prisma/enums';

/**
 * A flat, brand-coloured illustration for the top of a page, chosen by page
 * type. Inline SVG: no image request, no layout shift, and it inherits the
 * palette so a brand change carries through.
 */
export function PageArt({ type, className = '' }: { type: ContentType | string; className?: string }) {
  const art = ART[type as keyof typeof ART] ?? ART.DEFAULT;
  return (
    <svg
      viewBox="0 0 400 300"
      role="img"
      aria-label={art.label}
      className={`h-auto w-full ${className}`}
    >
      <defs>
        <linearGradient id="page-art-fade" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.14" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0.04" />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="400" height="300" rx="24" fill="url(#page-art-fade)" />
      {art.body}
    </svg>
  );
}

const bar = (x: number, y: number, w: number, h = 10, opacity = 0.18) => (
  <rect key={`${x}-${y}`} x={x} y={y} width={w} height={h} rx={h / 2} fill="currentColor" opacity={opacity} />
);

const ART = {
  /** A robots.txt / crawler check: a document with allow and block rows. */
  TOOL: {
    label: 'A crawler check listing what is allowed and what is blocked',
    body: (
      <>
        <rect x="40" y="40" width="240" height="220" rx="16" fill="var(--color-background)" opacity="0.9" />
        {bar(64, 68, 120, 12, 0.3)}
        {[110, 146, 182, 218].map((y, index) => (
          <g key={y}>
            <circle cx="76" cy={y + 5} r="7" fill="currentColor" opacity={index % 3 === 2 ? 0.25 : 0.75} />
            {bar(96, y, index % 3 === 2 ? 90 : 140, 10, 0.2)}
          </g>
        ))}
        <rect x="248" y="96" width="112" height="112" rx="20" fill="currentColor" opacity="0.12" />
        <path
          d="M276 152l16 16 34-36"
          fill="none"
          stroke="currentColor"
          strokeWidth="10"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.75"
        />
      </>
    ),
  },
  /** An industry or city page: an assistant naming businesses, one of them you. */
  INDUSTRY: {
    label: 'An assistant naming three businesses',
    body: (
      <>
        <rect x="36" y="44" width="200" height="40" rx="14" fill="var(--color-background)" opacity="0.9" />
        {bar(56, 58, 150, 12, 0.28)}
        {[112, 164, 216].map((y, index) => (
          <g key={y}>
            <rect x="36" y={y} width="328" height="40" rx="14" fill="var(--color-background)" opacity={index === 0 ? 0.95 : 0.6} />
            <circle cx="60" cy={y + 20} r="9" fill="currentColor" opacity={index === 0 ? 0.85 : 0.2} />
            {bar(82, y + 14, index === 0 ? 170 : 120, 12, index === 0 ? 0.4 : 0.18)}
          </g>
        ))}
      </>
    ),
  },
  /** A service page: work moving from draft to approved to published. */
  SERVICE: {
    label: 'Work moving from draft to approved to published',
    body: (
      <>
        {[0, 1, 2].map((column) => (
          <g key={column}>
            <rect
              x={36 + column * 112}
              y="60"
              width="96"
              height="180"
              rx="16"
              fill="var(--color-background)"
              opacity={0.9 - column * 0.15}
            />
            {bar(52 + column * 112, 80, 64, 10, 0.25)}
            {[110, 142, 174].slice(0, 3 - column).map((y) => (
              <rect
                key={y}
                x={52 + column * 112}
                y={y}
                width="64"
                height="22"
                rx="8"
                fill="currentColor"
                opacity="0.16"
              />
            ))}
          </g>
        ))}
        <path d="M140 150h18m94 0h18" stroke="currentColor" strokeWidth="6" strokeLinecap="round" opacity="0.4" />
      </>
    ),
  },
  DEFAULT: {
    label: 'A visibility score and the questions behind it',
    body: (
      <>
        <circle cx="130" cy="150" r="66" fill="none" stroke="currentColor" strokeWidth="16" opacity="0.14" />
        <path
          d="M130 84a66 66 0 0 1 52 106"
          fill="none"
          stroke="currentColor"
          strokeWidth="16"
          strokeLinecap="round"
          opacity="0.7"
        />
        {[110, 150, 190].map((y) => (
          <g key={y}>
            <rect x="232" y={y - 12} width="132" height="26" rx="10" fill="var(--color-background)" opacity="0.85" />
            {bar(244, y - 5, 84, 10, 0.22)}
          </g>
        ))}
      </>
    ),
  },
} as const;
