import type { SportId } from '../core/types';

/**
 * The court of a sport seen from above, drawn in its real markings: the header of a place that has
 * no photo yet. White lines on the sport's own
 * surface (grass, hardwood, clay, water), 360 × 130, cropped to fit.
 */
const pitch = (
  <>
    <rect x="12" y="8" width="336" height="114" />
    <path d="M180 8v114" />
    <circle cx="180" cy="65" r="24" />
    <path d="M12 31h46v68H12M12 48h18v34H12M348 31h-46v68h46M348 48h-18v34h18" />
    <path d="M58 53a16 16 0 0 1 0 24M302 53a16 16 0 0 0 0 24" />
    <circle cx="180" cy="65" r="1.5" className="dot" />
  </>
);
const ring = (
  <>
    <rect x="112" y="-3" width="136" height="136" rx="3" />
    <rect x="122" y="7" width="116" height="116" rx="2" />
    <rect x="129" y="14" width="102" height="102" rx="2" />
    <rect x="136" y="21" width="88" height="88" rx="2" />
    <path d="M112-3l24 24M248-3l-24 24M112 133l24-24M248 133l-24-24" />
  </>
);
/** A judo/karate/taekwondo mat: contest square, safety border, tatami seams. */
const mat = (
  <>
    <rect x="105" y="-10" width="150" height="150" />
    <rect x="128" y="13" width="104" height="104" />
    <path className="thin" d="M154 13v104M180 13v104M206 13v104M128 39h104M128 65h104M128 91h104" />
    <path d="M168 58v14M192 58v14" />
  </>
);

const ART: Record<SportId, React.ReactNode> = {
  football: pitch,
  basketball: (
    <>
      <rect x="12" y="8" width="336" height="114" />
      <path d="M180 8v114" />
      <circle cx="180" cy="65" r="20" />
      <path d="M12 45h62v40H12M348 45h-62v40h62" />
      <path d="M74 45a20 20 0 0 1 0 40M286 45a20 20 0 0 0 0 40" />
      <path d="M12 18h24a50 50 0 0 1 0 94H12M348 18h-24a50 50 0 0 0 0 94h24" />
      <circle cx="26" cy="65" r="4" />
      <circle cx="334" cy="65" r="4" />
    </>
  ),
  volleyball: (
    <>
      <rect x="66" y="14" width="228" height="102" />
      <path d="M142 14v102M218 14v102" />
      <path className="bold" d="M180 4v122" />
    </>
  ),
  tennis: (
    <>
      <rect x="40" y="10" width="280" height="110" />
      <path d="M40 24h280M40 106h280M105 24v82M255 24v82M105 65h150M40 65h7M320 65h-7" />
      <path className="bold" d="M180 2v126" />
    </>
  ),
  table_tennis: (
    <>
      <rect x="62" y="18" width="236" height="94" />
      <path className="thin" d="M62 65h236" />
      <path className="bold" d="M180 8v114" />
    </>
  ),
  handball: (
    <>
      <rect x="12" y="8" width="336" height="114" />
      <path d="M180 8v114M12 53h-6v24h6M348 53h6v24h-6" />
      <path d="M12 14c40 0 58 22 58 51s-18 51-58 51M348 14c-40 0-58 22-58 51s18 51 58 51" />
      <path className="dash" d="M30 8c42 6 62 28 62 57s-20 51-62 57M330 8c-42 6-62 28-62 57s20 51 62 57" />
    </>
  ),
  boxing: ring,
  kickboxing: ring,
  mma: (
    <>
      <path d="M150-8h60l43 43v60l-43 43h-60l-43-43V35z" />
      <path d="M154 2h52l37 37v52l-37 37h-52l-37-37V39z" />
      <circle cx="180" cy="65" r="17" />
      <path d="M172 58v14M188 58v14" />
    </>
  ),
  wrestling: (
    <>
      <rect x="105" y="-10" width="150" height="150" />
      <circle cx="180" cy="65" r="64" />
      <circle cx="180" cy="65" r="50" />
      <circle cx="180" cy="65" r="9" />
      <path d="M174 65h12" />
    </>
  ),
  judo: mat,
  sambo: mat,
  taekwondo: mat,
  karate: mat,
  martial_arts: mat,
  gym: (
    <>
      <path className="bold" d="M30 65h300" />
      <rect x="66" y="20" width="16" height="90" rx="5" />
      <rect x="88" y="28" width="12" height="74" rx="4" />
      <rect x="106" y="40" width="10" height="50" rx="4" />
      <rect x="278" y="20" width="16" height="90" rx="5" />
      <rect x="260" y="28" width="12" height="74" rx="4" />
      <rect x="244" y="40" width="10" height="50" rx="4" />
      <path className="thin" d="M150 60v10M155 60v10M160 60v10M200 60v10M205 60v10M210 60v10" />
    </>
  ),
  swimming: (
    <>
      <rect x="20" y="6" width="320" height="118" />
      <path className="dash" d="M20 25.6h320M20 45.3h320M20 65h320M20 84.6h320M20 104.3h320" />
      <path d="M20 15.8h8M20 35.4h8M20 55h8M20 74.8h8M20 94.4h8M20 114h8M340 15.8h-8M340 35.4h-8M340 55h-8M340 74.8h-8M340 94.4h-8M340 114h-8" />
    </>
  ),
  athletics: (
    <>
      <rect x="14" y="2" width="332" height="126" rx="63" />
      <rect x="24" y="12" width="312" height="106" rx="53" />
      <rect x="34" y="22" width="292" height="86" rx="43" />
      <rect x="44" y="32" width="272" height="66" rx="33" />
      <path d="M120 2v30" />
    </>
  ),
  gymnastics: (
    <>
      <rect x="105" y="-10" width="150" height="150" />
      <rect x="118" y="3" width="124" height="124" />
      <path className="dash" d="M118 3l124 124M242 3L118 127" />
    </>
  ),
  chess: (
    <>
      <rect x="116" y="1" width="128" height="128" />
      <path className="fill" d={Array.from({ length: 32 }, (_, i) => `M${116 + ((i % 4) * 2 + (Math.floor(i / 4) % 2)) * 16} ${1 + Math.floor(i / 4) * 16}h16v16h-16z`).join('')} />
    </>
  ),
  // A shared school-yard ground: several games painted over each other.
  other: (
    <>
      <rect x="12" y="8" width="336" height="114" />
      <path d="M180 8v114" />
      <circle cx="180" cy="65" r="22" />
      <path className="thin" d="M66 22h228v86H66zM142 22v86M218 22v86" />
      <path d="M12 45h48v40H12M348 45h-48v40h48M60 47a18 18 0 0 1 0 36M300 47a18 18 0 0 0 0 36" />
    </>
  ),
};

const HARDWOOD = '#b9692f';
const CANVAS = '#a3283f';
const SURFACE: Record<SportId, string> = {
  football: '#437d4f',
  basketball: HARDWOOD,
  volleyball: HARDWOOD,
  handball: HARDWOOD,
  tennis: '#b9552d',
  athletics: '#b04a34',
  table_tennis: '#28619e',
  boxing: CANVAS,
  kickboxing: CANVAS,
  mma: CANVAS,
  wrestling: CANVAS,
  judo: CANVAS,
  sambo: CANVAS,
  taekwondo: CANVAS,
  karate: CANVAS,
  martial_arts: CANVAS,
  gym: '#443b94',
  gymnastics: '#443b94',
  swimming: '#0f7ab5',
  chess: '#4c5463',
  other: '#5d6573',
};

export function CourtArt({ sport, className = '' }: { sport: SportId; className?: string }) {
  return (
    <svg className={`court ${className}`} viewBox="0 0 360 130" preserveAspectRatio="xMidYMid slice" style={{ background: SURFACE[sport] ?? SURFACE.other }} aria-hidden="true" focusable="false">
      {ART[sport] ?? ART.other}
    </svg>
  );
}
