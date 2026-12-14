/** Fuzzy matching for the command palette: query letters in order, preferring word starts and runs. */

export interface FuzzyMatch {
  score: number;
  /** Positions in the text of the matched letters, for highlighting. */
  indices: number[];
}

const WORD_START = 8;
const RUN = 6;
const FIRST_LETTER = 6;
const GAP = 0.15;

const isWordStart = (text: string, i: number) => i === 0 || /[\s\-_/.:(&]/.test(text[i - 1]) || (/[a-z]/.test(text[i - 1]) && /[A-Z]/.test(text[i]));

/**
 * Scores `text` against `query` (case-insensitive). Every query letter must appear in order;
 * spaces in the query are ignored. Returns null when it doesn't match. Picks the best placement
 * of the letters, so "zi" finds the "Z" of "Zoom" and the "i" of "in" in "Zoom in".
 */
export function fuzzyMatch(query: string, text: string): FuzzyMatch | null {
  const q = query.toLowerCase().replace(/\s+/g, '');
  if (!q) return { score: 0, indices: [] };
  const lower = text.toLowerCase();
  const n = text.length;
  const m = q.length;
  if (m > n) return null;

  // best[i][j]: best score with query letter i placed at text position j
  const best: number[][] = [];
  const from: number[][] = [];
  for (let i = 0; i < m; i++) {
    best.push(new Array<number>(n).fill(-Infinity));
    from.push(new Array<number>(n).fill(-1));
    for (let j = i; j < n; j++) {
      if (lower[j] !== q[i]) continue;
      const own = 1 + (isWordStart(text, j) ? WORD_START : 0) + (j === 0 ? FIRST_LETTER : 0);
      if (i === 0) {
        best[i][j] = own - j * GAP;
        continue;
      }
      for (let k = i - 1; k < j; k++) {
        const prev = best[i - 1][k];
        if (prev === -Infinity) continue;
        const s = prev + own + (k === j - 1 ? RUN : -(j - k - 1) * GAP);
        if (s > best[i][j]) {
          best[i][j] = s;
          from[i][j] = k;
        }
      }
    }
  }

  let end = -1;
  for (let j = 0; j < n; j++) if (best[m - 1][j] > (end < 0 ? -Infinity : best[m - 1][end])) end = j;
  if (end < 0 || best[m - 1][end] === -Infinity) return null;

  const indices: number[] = [];
  for (let i = m - 1, j = end; i >= 0; j = from[i][j], i--) indices.unshift(j);
  // a whole-word or whole-label match beats letters scattered across words
  let score = best[m - 1][end];
  const contiguous = lower.indexOf(query.toLowerCase().trim());
  if (contiguous >= 0) score += 10 + (contiguous === 0 ? 10 : 0);
  if (lower === query.toLowerCase().trim()) score += 20;
  return { score, indices };
}

export interface Rankable {
  id: string;
  label: string;
  keywords?: string;
}

export interface Ranked<T> {
  item: T;
  score: number;
  indices: number[];
}

/**
 * Ranks items for a query. With no query, recently used items come first (most recent first),
 * then the rest in their original order. With a query, the best matches come first; labels
 * count more than keywords and recent use breaks near-ties.
 */
export function rankItems<T extends Rankable>(items: T[], query: string, recent: string[] = []): Ranked<T>[] {
  const recency = new Map(recent.map((id, i) => [id, recent.length - i]));
  if (!query.trim()) {
    const order = new Map(items.map((x, i) => [x.id, i]));
    return [...items]
      .sort((a, b) => (recency.get(b.id) ?? 0) - (recency.get(a.id) ?? 0) || order.get(a.id)! - order.get(b.id)!)
      .map((item) => ({ item, score: 0, indices: [] }));
  }
  // When some items contain the typed text as a whole, letters scattered across other items'
  // words are noise: "duplicate" shouldn't also find d-u-p-l-i-c-a-t-e spread through five tags.
  const whole = query.toLowerCase().trim();
  const hasWhole = (x: T) => x.label.toLowerCase().includes(whole) || !!x.keywords?.toLowerCase().includes(whole);
  const wholeOnly = whole.length >= 3 && items.some(hasWhole);
  const out: (Ranked<T> & { order: number })[] = [];
  items.forEach((item, order) => {
    if (wholeOnly && !hasWhole(item)) return;
    const label = fuzzyMatch(query, item.label);
    const kw = item.keywords ? fuzzyMatch(query, item.keywords) : null;
    const labelScore = label ? label.score : -Infinity;
    const kwScore = kw ? kw.score * 0.6 : -Infinity;
    const score = Math.max(labelScore, kwScore);
    if (score === -Infinity) return;
    out.push({ item, score: score + (recency.get(item.id) ?? 0) * 1.5, indices: labelScore >= kwScore && label ? label.indices : [], order });
  });
  return out.sort((a, b) => b.score - a.score || a.order - b.order).map(({ item, score, indices }) => ({ item, score, indices }));
}
