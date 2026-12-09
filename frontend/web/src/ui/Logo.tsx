import { useStore } from '../store/store';

/**
 * Slate's mark: a dark slate with a small diagram chalked on it, a box joined to a node by one
 * stroke. On its own (light or dark page) the slate is the tile; `tile` is the same, for icons.
 */
const VERSIONS = {
  light: { slate: '#1E293B', chalk: '#F8FAFC', node: '#38BDF8' },
  dark: { slate: '#334155', chalk: '#F8FAFC', node: '#7DD3FC' },
  tile: { slate: '#1E293B', chalk: '#F8FAFC', node: '#38BDF8' },
} as const;

/** The mark. Follows light/dark mode unless a version is given. */
export function SlateMark({ size = 24, version, title = 'Slate' }: { size?: number; version?: 'light' | 'dark' | 'tile'; title?: string }) {
  const theme = useStore((s) => s.theme);
  const px = Math.max(16, size);
  const v = VERSIONS[version ?? (theme === 'dark' ? 'dark' : 'light')];
  return (
    <svg width={px} height={px} viewBox="0 0 100 100" role="img" aria-label={title} className="slate-mark">
      <rect width="100" height="100" rx="24" fill={v.slate} />
      <path d="M30 66 C 30 44, 70 56, 70 34" fill="none" stroke={v.chalk} strokeWidth="7" strokeLinecap="round" />
      <rect x="19" y="58" width="22" height="22" rx="6" fill={v.chalk} />
      <circle cx="70" cy="31" r="11" fill={v.node} />
    </svg>
  );
}
