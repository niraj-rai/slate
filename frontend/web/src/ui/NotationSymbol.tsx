import type { SymbolKind } from '../help/guide';

/**
 * The small picture beside a notation in the diagram guide: drawn here, in the text colour, so it
 * reads the same in light and dark themes.
 */
export function NotationSymbol({ kind }: { kind: SymbolKind }) {
  return (
    <svg className="notation-symbol" viewBox="0 0 64 32" width={64} height={32} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
      {SYMBOLS[kind]}
    </svg>
  );
}

const filledHead = (x: number, y: number) => <path d={`M${x - 8} ${y - 5} L${x} ${y} L${x - 8} ${y + 5} Z`} fill="currentColor" />;
const openHead = (x: number, y: number) => <path d={`M${x - 8} ${y - 5} L${x} ${y} L${x - 8} ${y + 5}`} />;
const hollowTri = (x: number, y: number) => <path d={`M${x - 10} ${y - 6} L${x} ${y} L${x - 10} ${y + 6} Z`} fill="var(--island)" />;
const diamondAt = (x: number, y: number, fill: string) => <path d={`M${x} ${y} L${x - 7} ${y - 5} L${x - 14} ${y} L${x - 7} ${y + 5} Z`} fill={fill} />;
const hline = (dashed = false, x1 = 6, x2 = 58) => <line x1={x1} y1={16} x2={x2} y2={16} strokeDasharray={dashed ? '4 3' : undefined} />;
const crow = (x: number) => <path d={`M${x - 10} 16 L${x} 9 M${x - 10} 16 L${x} 16 M${x - 10} 16 L${x} 23`} />;

const SYMBOLS: Record<SymbolKind, React.ReactNode> = {
  terminal: <rect x={10} y={7} width={44} height={18} rx={9} />,
  rect: <rect x={12} y={7} width={40} height={18} />,
  rounded: <rect x={12} y={7} width={40} height={18} rx={5} />,
  diamond: <path d="M32 4 L48 16 L32 28 L16 16 Z" />,
  'diamond-x': (
    <>
      <path d="M32 4 L48 16 L32 28 L16 16 Z" />
      <path d="M28 12 L36 20 M36 12 L28 20" />
    </>
  ),
  'diamond-plus': (
    <>
      <path d="M32 4 L48 16 L32 28 L16 16 Z" />
      <path d="M32 10 L32 22 M26 16 L38 16" />
    </>
  ),
  parallelogram: <path d="M18 7 L54 7 L46 25 L10 25 Z" />,
  cylinder: (
    <>
      <ellipse cx={32} cy={8} rx={14} ry={4} />
      <path d="M18 8 L18 24 A14 4 0 0 0 46 24 L46 8" />
    </>
  ),
  arrow: (
    <>
      {hline(false, 6, 56)}
      {filledHead(58, 16)}
    </>
  ),
  'arrow-dashed': (
    <>
      {hline(true, 6, 56)}
      {openHead(58, 16)}
    </>
  ),
  'arrow-open': (
    <>
      {hline(false, 6, 57)}
      {openHead(58, 16)}
    </>
  ),
  'arrow-both': (
    <>
      {hline(false, 8, 56)}
      {filledHead(58, 16)}
      <path d="M14 11 L6 16 L14 21 Z" fill="currentColor" />
    </>
  ),
  line: hline(),
  'line-dotted': hline(true),
  participant: (
    <>
      <rect x={18} y={3} width={28} height={12} />
      <line x1={32} y1={15} x2={32} y2={30} strokeDasharray="3 3" />
    </>
  ),
  lifeline: <line x1={32} y1={2} x2={32} y2={30} strokeDasharray="3 3" />,
  activation: (
    <>
      <line x1={32} y1={2} x2={32} y2={30} strokeDasharray="3 3" />
      <rect x={28} y={8} width={8} height={16} fill="var(--island)" />
    </>
  ),
  self: (
    <>
      <line x1={18} y1={2} x2={18} y2={30} strokeDasharray="3 3" />
      <path d="M18 9 L40 9 L40 22 L22 22" />
      {openHead(19, 22)}
    </>
  ),
  fragment: (
    <>
      <rect x={6} y={4} width={52} height={24} />
      <path d="M6 12 L20 12 L23 9 L23 4" />
    </>
  ),
  class: (
    <>
      <rect x={16} y={2} width={32} height={28} />
      <line x1={16} y1={11} x2={48} y2={11} />
      <line x1={16} y1={20} x2={48} y2={20} />
    </>
  ),
  inherit: (
    <>
      {hline(false, 6, 48)}
      {hollowTri(58, 16)}
    </>
  ),
  realize: (
    <>
      {hline(true, 6, 48)}
      {hollowTri(58, 16)}
    </>
  ),
  compose: (
    <>
      {hline(false, 6, 44)}
      {diamondAt(58, 16, 'currentColor')}
    </>
  ),
  aggregate: (
    <>
      {hline(false, 6, 44)}
      {diamondAt(58, 16, 'var(--island)')}
    </>
  ),
  dot: <circle cx={32} cy={16} r={7} fill="currentColor" />,
  bullseye: (
    <>
      <circle cx={32} cy={16} r={9} />
      <circle cx={32} cy={16} r={5} fill="currentColor" />
    </>
  ),
  'circle-thin': <circle cx={32} cy={16} r={10} strokeWidth={1.2} />,
  'circle-thick': <circle cx={32} cy={16} r={10} strokeWidth={3.5} />,
  bar: <rect x={10} y={13} width={44} height={6} fill="currentColor" />,
  actor: (
    <>
      <circle cx={32} cy={6} r={4} />
      <path d="M32 10 L32 20 M24 14 L40 14 M32 20 L26 29 M32 20 L38 29" />
    </>
  ),
  oval: <ellipse cx={32} cy={16} rx={22} ry={10} />,
  boundary: (
    <>
      <rect x={14} y={2} width={46} height={28} />
      <ellipse cx={37} cy={16} rx={14} ry={7} />
    </>
  ),
  component: (
    <>
      <rect x={14} y={6} width={40} height={20} />
      <rect x={10} y={10} width={8} height={4} fill="var(--island)" />
      <rect x={10} y={18} width={8} height={4} fill="var(--island)" />
    </>
  ),
  lollipop: (
    <>
      <line x1={8} y1={16} x2={40} y2={16} />
      <circle cx={47} cy={16} r={7} />
    </>
  ),
  socket: (
    <>
      <line x1={8} y1={16} x2={40} y2={16} />
      <path d="M50 8 A8 8 0 0 0 50 24" />
    </>
  ),
  group: <rect x={6} y={4} width={52} height={24} rx={4} strokeDasharray="5 3" />,
  lane: (
    <>
      <rect x={4} y={6} width={56} height={20} />
      <line x1={16} y1={6} x2={16} y2={26} />
    </>
  ),
  phase: (
    <>
      <rect x={4} y={4} width={56} height={24} />
      <line x1={4} y1={11} x2={60} y2={11} />
      <line x1={32} y1={4} x2={32} y2={28} strokeDasharray="3 3" />
    </>
  ),
  table: (
    <>
      <rect x={14} y={2} width={36} height={28} />
      <rect x={14} y={2} width={36} height={8} fill="currentColor" />
      <line x1={18} y1={16} x2={44} y2={16} />
      <line x1={18} y1={23} x2={40} y2={23} />
    </>
  ),
  'er-one': (
    <>
      {hline()}
      <line x1={50} y1={9} x2={50} y2={23} />
    </>
  ),
  'er-many': (
    <>
      {hline()}
      {crow(58)}
    </>
  ),
  'er-zero-one': (
    <>
      {hline(false, 6, 40)}
      <circle cx={44} cy={16} r={4} />
      <line x1={48} y1={16} x2={58} y2={16} />
      <line x1={53} y1={9} x2={53} y2={23} />
    </>
  ),
  'er-zero-many': (
    <>
      {hline(false, 6, 38)}
      <circle cx={42} cy={16} r={4} />
      <line x1={46} y1={16} x2={48} y2={16} />
      {crow(58)}
    </>
  ),
  'icon-box': (
    <>
      <rect x={14} y={2} width={36} height={28} rx={4} />
      <rect x={26} y={7} width={12} height={10} rx={2} />
      <line x1={22} y1={23} x2={42} y2={23} />
    </>
  ),
  centre: <ellipse cx={32} cy={16} rx={18} ry={10} fill="currentColor" fillOpacity={0.15} />,
  branch: (
    <>
      <circle cx={12} cy={16} r={5} fill="currentColor" fillOpacity={0.15} />
      <path d="M17 16 C30 16 30 8 44 8 M17 16 C30 16 30 24 44 24" />
      <rect x={44} y={4} width={16} height={8} rx={3} />
      <rect x={44} y={20} width={16} height={8} rx={3} />
    </>
  ),
  node: (
    <>
      <rect x={14} y={10} width={32} height={20} />
      <path d="M14 10 L20 4 L52 4 L46 10 M46 30 L52 24 L52 4" />
    </>
  ),
  artifact: (
    <>
      <path d="M18 3 L40 3 L48 11 L48 29 L18 29 Z" />
      <path d="M40 3 L40 11 L48 11" />
    </>
  ),
  object: (
    <>
      <rect x={10} y={6} width={44} height={20} />
      <line x1={18} y1={20} x2={46} y2={20} />
    </>
  ),
  package: (
    <>
      <rect x={10} y={4} width={18} height={7} />
      <rect x={10} y={11} width={44} height={18} />
    </>
  ),
  timing: <path d="M4 24 L18 24 L18 8 L38 8 L38 24 L48 24 L48 16 L60 16" />,
  port: (
    <>
      <rect x={14} y={4} width={36} height={24} />
      <rect x={45} y={11} width={10} height={10} fill="var(--island)" />
    </>
  ),
  'frame-ref': (
    <>
      <rect x={6} y={4} width={52} height={24} />
      <path d="M6 12 L18 12 L22 8 L22 4" />
      <line x1={26} y1={20} x2={46} y2={20} />
    </>
  ),
  extension: (
    <>
      {hline(false, 6, 48)}
      <path d="M48 10 L58 16 L48 22 Z" fill="currentColor" />
    </>
  ),
  neuron: (
    <>
      <circle cx={14} cy={16} r={7} />
      <circle cx={50} cy={16} r={7} />
      <line x1={21} y1={16} x2={43} y2={16} />
    </>
  ),
  layer: (
    <>
      <circle cx={20} cy={6} r={4} />
      <circle cx={20} cy={16} r={4} />
      <circle cx={20} cy={26} r={4} />
      <circle cx={44} cy={11} r={4} />
      <circle cx={44} cy={21} r={4} />
      <path d="M24 6 L40 11 M24 6 L40 21 M24 16 L40 11 M24 16 L40 21 M24 26 L40 11 M24 26 L40 21" strokeWidth={1} />
    </>
  ),
  sticky: (
    <>
      <path d="M20 5 L44 5 L44 21 L36 27 L20 27 Z" fill="currentColor" fillOpacity={0.15} />
      <path d="M44 21 L36 21 L36 27" />
    </>
  ),
  card: (
    <>
      <rect x={14} y={6} width={36} height={20} rx={3} />
      <line x1={19} y1={13} x2={40} y2={13} />
      <line x1={19} y1={19} x2={32} y2={19} />
    </>
  ),
  column: (
    <>
      <rect x={20} y={2} width={24} height={28} rx={3} />
      <line x1={20} y1={9} x2={44} y2={9} />
      <rect x={24} y={12} width={16} height={6} rx={1.5} />
      <rect x={24} y={21} width={16} height={6} rx={1.5} />
    </>
  ),
  milestone: (
    <>
      {hline()}
      <path d="M32 9 L39 16 L32 23 L25 16 Z" fill="currentColor" />
    </>
  ),
  timebar: (
    <>
      <line x1={6} y1={26} x2={58} y2={26} strokeDasharray="2 3" />
      <rect x={14} y={9} width={34} height={10} rx={3} fill="currentColor" fillOpacity={0.25} />
    </>
  ),
  quadrant: (
    <>
      <rect x={16} y={2} width={32} height={28} rx={2} />
      <line x1={32} y1={2} x2={32} y2={30} />
      <line x1={16} y1={16} x2={48} y2={16} />
    </>
  ),
  grid: (
    <>
      <rect x={10} y={4} width={44} height={24} />
      <line x1={10} y1={12} x2={54} y2={12} />
      <line x1={10} y1={20} x2={54} y2={20} />
      <line x1={25} y1={4} x2={25} y2={28} />
      <line x1={39} y1={4} x2={39} y2={28} />
    </>
  ),
  spine: (
    <>
      <line x1={6} y1={16} x2={50} y2={16} />
      {filledHead(58, 16)}
      <path d="M14 6 L22 16 M28 6 L36 16 M14 26 L22 16 M28 26 L36 16" />
    </>
  ),
  funnel: <path d="M12 5 L52 5 L40 17 L40 27 L24 27 L24 17 Z" />,
  pyramid: (
    <>
      <path d="M32 3 L52 29 L12 29 Z" />
      <line x1={22} y1={16} x2={42} y2={16} />
    </>
  ),
  venn: (
    <>
      <circle cx={25} cy={16} r={11} />
      <circle cx={39} cy={16} r={11} />
    </>
  ),
  cycle: (
    <>
      <path d="M44 9 A13 11 0 1 0 45 21" />
      {openHead(46, 10)}
    </>
  ),
  device: (
    <>
      <rect x={24} y={2} width={16} height={28} rx={3} />
      <line x1={29} y1={26} x2={35} y2={26} />
    </>
  ),
  router: (
    <>
      <rect x={14} y={12} width={36} height={12} rx={3} />
      <path d="M22 12 L22 6 M42 12 L42 6" />
      <circle cx={21} cy={18} r={1.2} fill="currentColor" />
      <circle cx={27} cy={18} r={1.2} fill="currentColor" />
    </>
  ),
  genes: (
    <>
      <rect x={6} y={10} width={13} height={13} />
      <rect x={19} y={10} width={13} height={13} />
      <rect x={32} y={10} width={13} height={13} fill="currentColor" fillOpacity={0.35} />
      <rect x={45} y={10} width={13} height={13} />
    </>
  ),
  person: (
    <>
      <circle cx={32} cy={8} r={5} />
      <rect x={20} y={14} width={24} height={15} rx={5} />
    </>
  ),
  datastore: (
    <>
      <path d="M58 6 L8 6 L8 26 L58 26" />
      <line x1={20} y1={6} x2={20} y2={26} />
    </>
  ),
  'and-gate': <path d="M22 29 L22 15 A10 10 0 0 1 42 15 L42 29 Z" />,
  'or-gate': <path d="M22 29 Q22 13 32 3 Q42 13 42 29 Q32 23 22 29 Z" />,
  'link-plus': (
    <>
      {hline(false, 6, 56)}
      {filledHead(58, 16)}
      <path d="M28 7 L36 7 M32 3 L32 11" />
    </>
  ),
  'link-minus': (
    <>
      {hline(false, 6, 56)}
      {filledHead(58, 16)}
      <path d="M28 7 L36 7" />
    </>
  ),
  delay: (
    <>
      {hline(false, 6, 56)}
      {filledHead(58, 16)}
      <path d="M27 24 L31 8 M33 24 L37 8" />
    </>
  ),
};
