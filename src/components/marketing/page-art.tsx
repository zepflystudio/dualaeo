import type { ContentType } from '@/generated/prisma/enums';

/**
 * The illustration beside a page's headline.
 *
 * Drawn inline, so it costs no request, cannot shift the layout and follows
 * the brand colour through `currentColor`. Each scene is a finished picture of
 * what the page is about — a window with real chrome, content inside it, a card
 * floating in front and a little depth behind — not a few bars standing in for
 * one.
 */
export function PageArt({ type, className = '' }: { type: ContentType | string; className?: string }) {
  const scene = SCENES[pick(type)];

  return (
    <svg
      viewBox="0 0 460 360"
      role="img"
      aria-label={scene.label}
      className={`h-auto w-full ${className}`}
    >
      <defs>
        <linearGradient id="art-wash" x1="0.1" y1="0" x2="0.9" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.18" />
          <stop offset="55%" stopColor="currentColor" stopOpacity="0.07" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0.02" />
        </linearGradient>
        <linearGradient id="art-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.3" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
        <pattern id="art-dots" width="16" height="16" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1.4" fill="currentColor" opacity="0.18" />
        </pattern>
      </defs>

      {/* backdrop: a wash, a dotted field and two rings for depth */}
      <rect x="0" y="0" width="460" height="360" rx="30" fill="url(#art-wash)" />
      <rect x="26" y="232" width="150" height="96" fill="url(#art-dots)" />
      <circle cx="404" cy="62" r="46" fill="none" stroke="currentColor" strokeOpacity="0.16" strokeWidth="2" />
      <circle cx="404" cy="62" r="28" fill="currentColor" opacity="0.07" />
      <circle cx="44" cy="52" r="12" fill="currentColor" opacity="0.16" />

      {scene.body}
    </svg>
  );
}

function pick(type: string): keyof typeof SCENES {
  if (type === 'TOOL') return 'TOOL';
  if (type === 'SERVICE') return 'SERVICE';
  if (type === 'GUIDE' || type === 'BLOG' || type === 'HUB' || type === 'LEGAL') return 'LEARN';
  if (type === 'INDUSTRY' || type === 'CITY' || type === 'COUNTRY' || type === 'INDUSTRY_CITY') return 'ANSWER';
  return 'SCORE';
}

/* ------------------------------------------------------------------ pieces */

/** A browser window: the frame every scene is drawn inside. */
function Window({
  x,
  y,
  w,
  h,
  title,
  children,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  title?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <g>
      <rect x={x + 4} y={y + 8} width={w} height={h} rx="18" fill="currentColor" opacity="0.1" />
      <rect x={x} y={y} width={w} height={h} rx="18" fill="var(--color-background)" />
      <rect x={x} y={y} width={w} height={h} rx="18" fill="none" stroke="currentColor" strokeOpacity="0.16" strokeWidth="1.5" />
      {/* chrome */}
      <path
        d={`M${x} ${y + 18} a18 18 0 0 1 18 -18 h${w - 36} a18 18 0 0 1 18 18 v20 h-${w} z`}
        fill="currentColor"
        opacity="0.06"
      />
      <line x1={x} y1={y + 38} x2={x + w} y2={y + 38} stroke="currentColor" strokeOpacity="0.14" />
      <circle cx={x + 18} cy={y + 19} r="4" fill="currentColor" opacity="0.26" />
      <circle cx={x + 32} cy={y + 19} r="4" fill="currentColor" opacity="0.18" />
      <circle cx={x + 46} cy={y + 19} r="4" fill="currentColor" opacity="0.12" />
      {title ?? <rect x={x + 62} y={y + 13} width={w - 92} height="12" rx="6" fill="currentColor" opacity="0.1" />}
      {children}
    </g>
  );
}

/** A card that floats in front of the window. */
function FloatCard({
  x,
  y,
  w,
  h,
  children,
  delay = 0,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  children: React.ReactNode;
  delay?: number;
}) {
  return (
    <g className="art-float" style={{ animationDelay: `${delay}ms` }}>
      <rect x={x + 3} y={y + 7} width={w} height={h} rx="14" fill="currentColor" opacity="0.12" />
      <rect x={x} y={y} width={w} height={h} rx="14" fill="var(--color-background)" />
      <rect x={x} y={y} width={w} height={h} rx="14" fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="1.5" />
      {children}
    </g>
  );
}

function Line({ x, y, w, h = 8, o = 0.2 }: { x: number; y: number; w: number; h?: number; o?: number }) {
  return <rect x={x} y={y} width={w} height={h} rx={h / 2} fill="currentColor" opacity={o} />;
}

function Tick({ x, y, r = 10 }: { x: number; y: number; r?: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill="currentColor" opacity="0.16" />
      <path
        d={`M${x - r * 0.42} ${y} l${r * 0.3} ${r * 0.34} L${x + r * 0.46} ${y - r * 0.38}`}
        fill="none"
        stroke="currentColor"
        strokeWidth={r * 0.24}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );
}

function Cross({ x, y, r = 10 }: { x: number; y: number; r?: number }) {
  return (
    <g opacity="0.5">
      <circle cx={x} cy={y} r={r} fill="currentColor" opacity="0.12" />
      <path
        d={`M${x - r * 0.34} ${y - r * 0.34} l${r * 0.68} ${r * 0.68} M${x + r * 0.34} ${y - r * 0.34} l-${r * 0.68} ${r * 0.68}`}
        stroke="currentColor"
        strokeWidth={r * 0.22}
        strokeLinecap="round"
      />
    </g>
  );
}

function Sparkle({ x, y, s = 8, o = 0.5 }: { x: number; y: number; s?: number; o?: number }) {
  return (
    <path
      d={`M${x} ${y - s} Q${x + s * 0.18} ${y - s * 0.18} ${x + s} ${y} Q${x + s * 0.18} ${y + s * 0.18} ${x} ${y + s} Q${x - s * 0.18} ${y + s * 0.18} ${x - s} ${y} Q${x - s * 0.18} ${y - s * 0.18} ${x} ${y - s} Z`}
      fill="currentColor"
      opacity={o}
    />
  );
}

function Avatar({ x, y, r = 11, o = 0.22 }: { x: number; y: number; r?: number; o?: number }) {
  return (
    <g opacity={o}>
      <circle cx={x} cy={y} r={r} fill="currentColor" />
      <circle cx={x} cy={y - r * 0.28} r={r * 0.34} fill="var(--color-background)" />
      <path d={`M${x - r * 0.52} ${y + r * 0.66} a${r * 0.52} ${r * 0.46} 0 0 1 ${r * 1.04} 0 z`} fill="var(--color-background)" />
    </g>
  );
}

/* ------------------------------------------------------------------ scenes */

/** The dashboard: a score, its trend and the engines behind it. */
const SCORE = (
  <>
    <Window x={44} y={54} w={300} h={236}>
      {/* score ring */}
      <g transform="translate(104, 148)">
        <circle r="44" fill="none" stroke="currentColor" strokeOpacity="0.14" strokeWidth="13" />
        <circle
          r="44"
          fill="none"
          stroke="currentColor"
          strokeWidth="13"
          strokeLinecap="round"
          strokeDasharray="276"
          strokeDashoffset="77"
          transform="rotate(-90)"
        />
        <text
          x="0"
          y="6"
          textAnchor="middle"
          fill="currentColor"
          fontSize="30"
          fontWeight="600"
          fontFamily="inherit"
        >
          72
        </text>
      </g>
      <Line x={76} y={210} w={56} o={0.16} />

      {/* engine bars */}
      <g>
        <Line x={176} y={76} w={52} h={7} o={0.3} />
        <rect x={176} y={90} width={132} height="9" rx="4.5" fill="currentColor" opacity="0.12" />
        <rect x={176} y={90} width={104} height="9" rx="4.5" fill="currentColor" opacity="0.65" />
        <rect x={176} y={110} width={132} height="9" rx="4.5" fill="currentColor" opacity="0.12" />
        <rect x={176} y={110} width={72} height="9" rx="4.5" fill="currentColor" opacity="0.5" />
        <rect x={176} y={130} width={132} height="9" rx="4.5" fill="currentColor" opacity="0.12" />
        <rect x={176} y={130} width={46} height="9" rx="4.5" fill="currentColor" opacity="0.35" />
      </g>

      {/* trend */}
      <path
        d="M176 206 L204 196 L232 200 L258 178 L284 168 L310 150"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M176 206 L204 196 L232 200 L258 178 L284 168 L310 150 L310 228 L176 228 Z" fill="url(#art-fill)" opacity="0.5" />
      <circle cx="310" cy="150" r="5" fill="var(--color-background)" stroke="currentColor" strokeWidth="3" />
      <line x1={176} y1={228} x2={310} y2={228} stroke="currentColor" strokeOpacity="0.14" />
    </Window>

    <FloatCard x={268} y={238} w={148} h={74}>
      <Line x={286} y={256} w={64} h={7} o={0.25} />
      <text x="286" y="292" fill="currentColor" fontSize="24" fontWeight="600" fontFamily="inherit">
        +12
      </text>
      <path d="M352 290 l10 -12 l10 12 z" fill="currentColor" opacity="0.65" />
      <Line x={346} y={296} w={28} h={6} o={0.18} />
    </FloatCard>

    <Sparkle x={366} y={118} s={10} o={0.45} />
    <Sparkle x={388} y={146} s={6} o={0.3} />
  </>
);

/** The assistant answering a buyer, with one name highlighted. */
const ANSWER = (
  <>
    <Window x={54} y={44} w={302} h={250}>
      {/* the buyer asks */}
      <g>
        <rect x={150} y={56} width={186} height="34" rx="12" fill="currentColor" opacity="0.14" />
        <Line x={166} y={66} w={120} h={7} o={0.3} />
        <Line x={166} y={78} w={84} h={6} o={0.2} />
      </g>

      {/* the assistant answers */}
      <circle cx={86} cy={116} r="14" fill="currentColor" opacity="0.18" />
      <Sparkle x={86} y={116} s={7} o={0.7} />
      <rect x={108} y={102} width={228} height="28" rx="12" fill="currentColor" opacity="0.07" />
      <Line x={122} y={112} w={160} h={7} o={0.22} />

      {/* three named businesses, the middle one is you */}
      <g>
        <rect x={108} y={140} width={228} height="36" rx="12" fill="currentColor" opacity="0.05" />
        <circle cx={126} cy={158} r="8" fill="currentColor" opacity="0.2" />
        <Line x={142} y={154} w={96} h={8} o={0.2} />
      </g>
      <g>
        <rect x={108} y={182} width={228} height="36" rx="12" fill="currentColor" opacity="0.14" />
        <rect x={108} y={182} width={228} height="36" rx="12" fill="none" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.5" />
        <circle cx={126} cy={200} r="8" fill="currentColor" opacity="0.7" />
        <Line x={142} y={196} w={112} h={8} o={0.45} />
        <rect x={276} y={191} width={46} height="18" rx="9" fill="currentColor" opacity="0.75" />
        <text x="299" y="204" textAnchor="middle" fill="var(--color-background)" fontSize="11" fontWeight="600" fontFamily="inherit">
          You
        </text>
      </g>
      <g>
        <rect x={108} y={224} width={228} height="36" rx="12" fill="currentColor" opacity="0.05" />
        <circle cx={126} cy={242} r="8" fill="currentColor" opacity="0.2" />
        <Line x={142} y={238} w={78} h={8} o={0.2} />
      </g>

      <Line x={108} y={272} w={140} h={6} o={0.12} />
    </Window>

    {/* where the question was asked */}
    <FloatCard x={28} y={222} w={128} h={96} delay={420}>
      <path
        d="M92 246 a18 18 0 0 1 36 0 c0 14 -18 30 -18 30 s-18 -16 -18 -30 z"
        fill="currentColor"
        opacity="0.6"
        transform="translate(-48, 0)"
      />
      <circle cx={62} cy={246} r="6" fill="var(--color-background)" />
      <Line x={44} y={292} w={70} h={7} o={0.22} />
      <Line x={44} y={304} w={44} h={6} o={0.14} />
    </FloatCard>

    <Sparkle x={398} y={300} s={9} o={0.35} />
  </>
);

/** The crawler's view of a site: robots.txt under a magnifier. */
const TOOL = (
  <>
    <Window
      x={40}
      y={56}
      w={296}
      h={232}
      title={
        <>
          <rect x={102} y={69} width={196} height="14" rx="7" fill="currentColor" opacity="0.08" />
          <Line x={112} y={73} w={96} h={6} o={0.22} />
        </>
      }
    >
      {/* file lines, three passing and one blocked */}
      <g>
        <Line x={64} y={116} w={54} h={7} o={0.3} />
        <Line x={128} y={116} w={120} h={7} o={0.14} />
        <Tick x={302} y={119} r={9} />
      </g>
      <g>
        <Line x={64} y={146} w={70} h={7} o={0.3} />
        <Line x={144} y={146} w={96} h={7} o={0.14} />
        <Tick x={302} y={149} r={9} />
      </g>
      <g>
        <rect x={56} y={166} width={256} height="34" rx="10" fill="currentColor" opacity="0.1" />
        <Line x={64} y={180} w={62} h={7} o={0.45} />
        <Line x={136} y={180} w={108} h={7} o={0.25} />
        <Cross x={302} y={183} r={9} />
      </g>
      <g>
        <Line x={64} y={216} w={46} h={7} o={0.3} />
        <Line x={120} y={216} w={134} h={7} o={0.14} />
        <Tick x={302} y={219} r={9} />
      </g>
      <Line x={64} y={248} w={88} h={6} o={0.12} />
    </Window>

    {/* the magnifier over the blocked line */}
    <g className="art-float">
      <circle cx={296} cy={186} r="42" fill="var(--color-background)" opacity="0.35" />
      <circle cx={296} cy={186} r="42" fill="none" stroke="currentColor" strokeOpacity="0.65" strokeWidth="6" />
      <line x1={326} y1={216} x2={356} y2={248} stroke="currentColor" strokeOpacity="0.65" strokeWidth="10" strokeLinecap="round" />
    </g>

    <FloatCard x={262} y={262} w={160} h={70} delay={320}>
      <Tick x={290} y={297} r={14} />
      <Line x={312} y={284} w={86} h={7} o={0.25} />
      <Line x={312} y={300} w={58} h={6} o={0.14} />
    </FloatCard>
  </>
);

/** The done-for-you board: drafted, approved by you, published. */
const SERVICE = (
  <>
    <Window x={34} y={50} w={318} h={244}>
      {['Draft', 'Approved', 'Live'].map((label, column) => (
        <g key={label} transform={`translate(${50 + column * 100}, 0)`}>
          <Line x={0} y={58} w={44} h={7} o={column === 2 ? 0.45 : 0.25} />
          <rect x={-4} y={74} width={84} height={198} rx="14" fill="currentColor" opacity="0.05" />
        </g>
      ))}

      {/* cards moving left to right */}
      <g>
        <rect x={48} y={86} width={80} height="54" rx="12" fill="var(--color-background)" />
        <rect x={48} y={86} width={80} height="54" rx="12" fill="none" stroke="currentColor" strokeOpacity="0.18" />
        <Line x={58} y={98} w={54} h={6} o={0.22} />
        <Line x={58} y={110} w={38} h={6} o={0.14} />
        <circle cx={62} cy={128} r="5" fill="currentColor" opacity="0.2" />
      </g>
      <g>
        <rect x={48} y={150} width={80} height="54" rx="12" fill="var(--color-background)" />
        <rect x={48} y={150} width={80} height="54" rx="12" fill="none" stroke="currentColor" strokeOpacity="0.18" />
        <Line x={58} y={162} w={46} h={6} o={0.22} />
        <Line x={58} y={174} w={56} h={6} o={0.14} />
      </g>

      <g className="art-float">
        <rect x={148} y={110} width={80} height="54" rx="12" fill="var(--color-background)" />
        <rect x={148} y={110} width={80} height="54" rx="12" fill="none" stroke="currentColor" strokeOpacity="0.4" strokeWidth="1.5" />
        <Line x={158} y={122} w={52} h={6} o={0.3} />
        <Tick x={166} y={146} r={9} />
        <Avatar x={208} y={146} r={9} o={0.3} />
      </g>

      <g>
        <rect x={248} y={92} width={80} height="54" rx="12" fill="currentColor" opacity="0.14" />
        <Line x={258} y={104} w={50} h={6} o={0.4} />
        <Line x={258} y={116} w={34} h={6} o={0.25} />
        <Tick x={262} y={134} r={8} />
      </g>
      <g>
        <rect x={248} y={158} width={80} height="54" rx="12" fill="currentColor" opacity="0.1" />
        <Line x={258} y={170} w={44} h={6} o={0.32} />
        <Tick x={262} y={196} r={8} />
      </g>

      {/* the hand-off arrows */}
      <path d="M134 138 h10 m-4 -4 l4 4 l-4 4" stroke="currentColor" strokeOpacity="0.45" strokeWidth="2" fill="none" strokeLinecap="round" />
      <path d="M234 138 h10 m-4 -4 l4 4 l-4 4" stroke="currentColor" strokeOpacity="0.45" strokeWidth="2" fill="none" strokeLinecap="round" />
    </Window>

    <FloatCard x={254} y={252} w={166} h={78} delay={260}>
      <Avatar x={286} y={291} r={15} o={0.28} />
      <Line x={310} y={276} w={92} h={7} o={0.25} />
      <Line x={310} y={292} w={64} h={6} o={0.14} />
      <Tick x={398} y={291} r={10} />
    </FloatCard>
  </>
);

/** A guide: the page, its contents and what you take away. */
const LEARN = (
  <>
    <Window x={56} y={48} w={290} h={246}>
      <Line x={82} y={64} w={150} h={12} o={0.3} />
      <Line x={82} y={84} w={96} h={8} o={0.16} />

      <g>
        <Line x={82} y={116} w={238} h={7} o={0.14} />
        <Line x={82} y={132} w={214} h={7} o={0.14} />
        <Line x={82} y={148} w={228} h={7} o={0.14} />
      </g>

      <rect x={82} y={172} width={238} height="40" rx="12" fill="currentColor" opacity="0.08" />
      <Sparkle x={102} y={192} s={8} o={0.6} />
      <Line x={120} y={182} w={176} h={7} o={0.25} />
      <Line x={120} y={196} w={120} h={6} o={0.15} />

      <g>
        <Tick x={92} y={234} r={9} />
        <Line x={110} y={230} w={150} h={7} o={0.18} />
      </g>
      <g>
        <Tick x={92} y={262} r={9} />
        <Line x={110} y={258} w={120} h={7} o={0.18} />
      </g>
    </Window>

    {/* bookmark */}
    <path d="M330 48 h34 v70 l-17 -14 l-17 14 z" fill="currentColor" opacity="0.7" />

    <FloatCard x={36} y={248} w={150} h={80} delay={380}>
      <Line x={56} y={268} w={68} h={7} o={0.25} />
      <g>
        <rect x={56} y={288} width={100} height="9" rx="4.5" fill="currentColor" opacity="0.12" />
        <rect x={56} y={288} width={72} height="9" rx="4.5" fill="currentColor" opacity="0.6" />
      </g>
      <Line x={56} y={306} w={46} h={6} o={0.14} />
    </FloatCard>
  </>
);

const SCENES = {
  SCORE: { label: 'A dashboard showing an AI visibility score, the engines behind it and the trend', body: SCORE },
  ANSWER: { label: 'An AI assistant answering a buyer and naming your business', body: ANSWER },
  TOOL: { label: 'A site file being checked line by line, with one rule blocking AI crawlers', body: TOOL },
  SERVICE: { label: 'Work moving from draft to your approval to published', body: SERVICE },
  LEARN: { label: 'A guide with its key takeaway and a checklist', body: LEARN },
} as const;
