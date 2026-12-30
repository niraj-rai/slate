import { Fragment, type ReactNode } from 'react';
import { ASSISTANT, ASSISTANT_SHORT, BRAND } from '../brand';
import { template, type TKey, type TVars } from './index';

/**
 * Translates a key whose placeholders are elements rather than text, so translators can move
 * them around the sentence:
 *
 *   'help.openCode': 'Press {key} to open the code panel'
 *   rich('help.openCode', { key: <kbd>⌘K</kbd> })
 *
 * Plain string or number values work too. Call it from a component that uses `useT()`.
 */
export function rich(key: TKey, parts: Record<string, ReactNode>, vars?: TVars): ReactNode {
  const text = template(key, vars);
  const all: Record<string, ReactNode> = {
    product: BRAND.name,
    assistant: ASSISTANT,
    assistantShort: ASSISTANT_SHORT,
    ...vars,
    ...parts,
  };
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(/\{(\w+)\}/g)) {
    if (!(m[1] in all)) continue;
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(<Fragment key={out.length}>{all[m[1]]}</Fragment>);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
