import type { ContentType } from '@/generated/prisma/enums';

/**
 * A real illustration for the top of a page, drawn inline so it costs no
 * request, never shifts the layout and follows the brand colour. Each one
 * shows the thing the page is about rather than an abstract shape.
 */
export function PageArt({ type, className = '' }: { type: ContentType | string; className?: string }) {
  const scene = SCENES[pick(type)];
  return (
    <svg viewBox="0 0 440 340" role="img" aria-label={scene.label} className={`h-auto w-full ${className}`}>
      <defs>
        <linearGradient id="art-sky" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.16" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0.05" />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="440" height="340" rx="28" fill="url(#art-sky)" />
      {scene.body}
    </svg>
  );
}

function pick(type: string): keyof typeof SCENES {
  if (type === 'TOOL') return 'TOOL';
  if (type === 'SERVICE') return 'SERVICE';
  if (type === 'INDUSTRY' || type === 'CITY' || type === 'COUNTRY' || type === 'INDUSTRY_CITY') return 'ANSWER';
  return 'SCORE';
}

/** A white card with a soft edge — the base every scene is drawn on. */
function Card({ x, y, w, h, r = 16, opacity = 1 }: { x: number; y: number; w: number; h: number; r?: number; opacity?: number }) {
  return (
    <g opacity={opacity}>
      <rect x={x} y={y + 3} width={w} height={h} rx={r} fill="currentColor" opacity="0.1" />
      <rect x={x} y={y} width={w} height={h} rx={r} fill="var(--color-background)" />
      <rect x={x} y={y} width={w} height={h} rx={r} fill="none" stroke="currentColor" strokeOpacity="0.14" />
    </g>
  );
}

function Line({ x, y, w, h = 9, o = 0.22 }: { x: number; y: number; w: number; h?: number; o?: number }) {
  return <rect x={x} y={y} width={w} height={h} rx={h / 2} fill="currentColor" opacity={o} />;
}

function Tick({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r="11" fill="currentColor" opacity="0.14" />
      <path
        d={`M${x - 5} ${y} l3.5 3.8 L${x + 5.5} ${y - 4.5}`}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );
}

function Cross({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r="11" fill="var(--color-destructive)" opacity="0.14" />
      <path
        d={`M${x - 4} ${y - 4} l8 8 M${x + 4} ${y - 4} l-8 8`}
        stroke="var(--color-destructive)"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </g>
  );
}

const SCENES = {
  /** A robots.txt being read: three crawlers allowed, one blocked. */
  TOOL: {
    label: 'A robots.txt file with three AI crawlers allowed and one blocked',
    body: (
      <>
        <Card x={36} y={40} w={300} h={260} />
        <rect x={36} y={40} width={300} height={44} rx={16} fill="currentColor" opacity="0.08" />
        <circle cx={58} cy={62} r="5" fill="currentColor" opacity="0.3" />
        <circle cx={74} cy={62} r="5" fill="currentColor" opacity="0.2" />
        <circle cx={90} cy={62} r="5" fill="currentColor" opacity="0.2" />
        <Line x={110} y={57} w={92} h={10} o={0.32} />

        {[
          { y: 112, w: 126, ok: true },
          { y: 158, w: 150, ok: true },
          { y: 204, w: 112, ok: true },
          { y: 250, w: 138, ok: false },
        ].map((row) => (
          <g key={row.y}>
            {row.ok ? <Tick x={68} y={row.y} /> : <Cross x={68} y={row.y} />}
            <Line x={92} y={row.y - 5} w={row.w} o={row.ok ? 0.24 : 0.16} />
          </g>
        ))}

        {/* The magnifier doing the reading. */}
        <circle cx={352} cy={132} r="46" fill="var(--color-background)" stroke="currentColor" strokeWidth="7" strokeOpacity="0.85" />
        <path d="M386 168 l26 26" stroke="currentColor" strokeWidth="12" strokeLinecap="round" opacity="0.85" />
        <path d="M334 132 l12 13 24-27" fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" opacity="0.7" />
      </>
    ),
  },

  /** An assistant answering, with you named first. */
  ANSWER: {
    label: 'An AI assistant naming three businesses, with yours first',
    body: (
      <>
        <Card x={34} y={34} w={372} h={56} />
        <circle cx={62} cy={62} r="13" fill="currentColor" opacity="0.8" />
        <Line x={86} y={51} w={196} h={11} o={0.3} />
        <Line x={86} y={70} w={120} h={8} o={0.16} />

        {[
          { y: 110, w: 190, you: true },
          { y: 178, w: 150, you: false },
          { y: 246, w: 168, you: false },
        ].map((row, index) => (
          <g key={row.y}>
            <Card x={34} y={row.y} w={372} h={56} opacity={row.you ? 1 : 0.75} />
            {row.you ? (
              <rect x={34} y={row.y} width={5} height={56} rx={2.5} fill="currentColor" />
            ) : null}
            <circle cx={70} cy={row.y + 28} r="14" fill="currentColor" opacity={row.you ? 0.85 : 0.16} />
            <text
              x={70}
              y={row.y + 33}
              textAnchor="middle"
              fontSize="14"
              fontWeight="600"
              fill={row.you ? 'var(--color-background)' : 'currentColor'}
              opacity={row.you ? 1 : 0.55}
            >
              {index + 1}
            </text>
            <Line x={96} y={row.y + 17} w={row.w} h={10} o={row.you ? 0.38 : 0.2} />
            <Line x={96} y={row.y + 34} w={row.w - 60} h={7} o={0.14} />
            {row.you ? (
              <g>
                <rect x={330} y={row.y + 17} width={56} height={22} rx={11} fill="currentColor" opacity="0.16" />
                <text x={358} y={row.y + 32} textAnchor="middle" fontSize="11" fontWeight="600" fill="currentColor">
                  You
                </text>
              </g>
            ) : null}
          </g>
        ))}
      </>
    ),
  },

  /** Work moving draft → approved → published. */
  SERVICE: {
    label: 'Work moving from draft to approved to published',
    body: (
      <>
        {['Draft', 'Approved', 'Live'].map((label, column) => {
          const x = 30 + column * 132;
          const cards = 3 - column;
          return (
            <g key={label}>
              <Card x={x} y={40} w={116} h={260} opacity={1 - column * 0.08} />
              <Line x={x + 18} y={62} w={62} h={10} o={0.3} />
              <text x={x + 18} y={96} fontSize="12" fontWeight="600" fill="currentColor" opacity="0.5">
                {label}
              </text>
              {Array.from({ length: cards }).map((_, index) => (
                <g key={index}>
                  <rect
                    x={x + 16}
                    y={116 + index * 54}
                    width={84}
                    height={42}
                    rx={10}
                    fill="currentColor"
                    opacity={column === 2 ? 0.75 : 0.16}
                  />
                  <rect
                    x={x + 26}
                    y={128 + index * 54}
                    width={52}
                    height={7}
                    rx={3.5}
                    fill={column === 2 ? 'var(--color-background)' : 'currentColor'}
                    opacity={column === 2 ? 0.9 : 0.3}
                  />
                  <rect
                    x={x + 26}
                    y={142 + index * 54}
                    width={34}
                    height={6}
                    rx={3}
                    fill={column === 2 ? 'var(--color-background)' : 'currentColor'}
                    opacity={column === 2 ? 0.6 : 0.18}
                  />
                </g>
              ))}
            </g>
          );
        })}
        {[146, 278].map((x) => (
          <path
            key={x}
            d={`M${x} 170 h16 m-6 -6 l6 6 -6 6`}
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.5"
          />
        ))}
      </>
    ),
  },

  /** A visibility score with the engines behind it. */
  SCORE: {
    label: 'An AI visibility score with a breakdown by assistant',
    body: (
      <>
        <Card x={30} y={56} w={176} h={228} />
        <circle cx={118} cy={150} r="54" fill="none" stroke="currentColor" strokeWidth="14" strokeOpacity="0.14" />
        <path
          d="M118 96a54 54 0 0 1 40 90"
          fill="none"
          stroke="currentColor"
          strokeWidth="14"
          strokeLinecap="round"
          opacity="0.9"
        />
        <text x={118} y={160} textAnchor="middle" fontSize="38" fontWeight="700" fill="currentColor" opacity="0.85">
          72
        </text>
        <Line x={62} y={224} w={112} h={9} o={0.2} />
        <Line x={80} y={244} w={76} h={7} o={0.13} />

        <Card x={228} y={56} w={182} h={228} />
        {[96, 138, 180, 222].map((y, index) => (
          <g key={y}>
            <circle cx={252} cy={y} r="9" fill="currentColor" opacity={0.8 - index * 0.15} />
            <rect x={270} y={y - 6} width={118} height={12} rx={6} fill="currentColor" opacity="0.1" />
            <rect
              x={270}
              y={y - 6}
              width={[104, 84, 62, 44][index]}
              height={12}
              rx={6}
              fill="currentColor"
              opacity={0.75 - index * 0.14}
            />
          </g>
        ))}
        <Line x={252} y={252} w={96} h={8} o={0.14} />
      </>
    ),
  },
} as const;
