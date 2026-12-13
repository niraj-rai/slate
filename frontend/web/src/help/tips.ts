/**
 * Help's Tips & tricks: short tips grouped by topic, each with the keys that do it and, for some, a
 * button that opens the thing it talks about.
 */
import type { TKey, TVars } from '../i18n';

export type TipTopic = 'draw' | 'code' | 'layout' | 'style' | 'share';
export type TipAction = 'code' | 'copilot' | 'themes';

export interface Tip {
  title: TKey;
  desc: TKey;
  /** Values for the description's placeholders. */
  vars?: TVars;
  topic: TipTopic;
  /** Shortcut chips, as Kbd takes them (`⌘K · ⌘J`). */
  keys?: string;
  action?: TipAction;
}

export const TIP_TOPICS: { id: TipTopic; label: TKey }[] = [
  { id: 'draw', label: 'help.tipTopicDraw' },
  { id: 'code', label: 'help.tipTopicCode' },
  { id: 'layout', label: 'help.tipTopicLayout' },
  { id: 'style', label: 'help.tipTopicStyle' },
  { id: 'share', label: 'help.tipTopicShare' },
];

export const TIPS: Tip[] = [
  { topic: 'draw', title: 'help.tipConnect', desc: 'help.tipConnectDesc', keys: 'A' },
  { topic: 'draw', title: 'help.tipQuick', desc: 'help.tipQuickDesc', keys: '⌥← · ⌥↑ · ⌥→ · ⌥↓' },
  { topic: 'draw', title: 'help.tipLabel', desc: 'help.tipLabelDesc', keys: 'Enter' },
  { topic: 'draw', title: 'help.tipShapes', desc: 'help.tipShapesDesc', keys: 'P' },
  { topic: 'draw', title: 'help.tipDuplicate', desc: 'help.tipDuplicateDesc', keys: '⌘D' },
  { topic: 'code', title: 'help.tipText', desc: 'help.tipTextDesc', vars: { key: '⌘K', example: 'User > API > Database' }, keys: '⌘K', action: 'code' },
  { topic: 'code', title: 'help.tipAi', desc: 'help.tipAiDesc', vars: { key: '⌘J' }, keys: '⌘J', action: 'copilot' },
  { topic: 'code', title: 'help.tipIcons', desc: 'help.tipIconsDesc', vars: { a: 'icon: aws-lambda', b: 'icon: llm', c: 'icon: postgresql' } },
  { topic: 'code', title: 'anim.tipAnimate', desc: 'anim.tipAnimateDesc', vars: { flow: 'A > B: [animate: flow]', pulse: 'Node [animate: pulse]' }, keys: '⌥⇧M' },
  { topic: 'layout', title: 'help.tipLayout', desc: 'help.tipLayoutDesc', keys: '⌥⇧L' },
  { topic: 'layout', title: 'help.tipPalette', desc: 'help.tipPaletteDesc', keys: '⌘⇧P' },
  { topic: 'layout', title: 'help.tipFind', desc: 'help.tipFindDesc', keys: '⌘F' },
  { topic: 'style', title: 'help.tipStyle', desc: 'help.tipStyleDesc' },
  { topic: 'style', title: 'help.tipThemes', desc: 'help.tipThemesDesc', keys: '⌥⇧D', action: 'themes' },
  { topic: 'share', title: 'help.tipPresent', desc: 'help.tipPresentDesc', vars: { key: 'F' }, keys: '⌥⇧P' },
  { topic: 'share', title: 'help.tipShare', desc: 'help.tipShareDesc' },
  { topic: 'share', title: 'help.tipReuse', desc: 'help.tipReuseDesc' },
];

/** Today's tip: a different one each day, the same all day. */
export function tipOfTheDay(now = new Date()): number {
  const day = Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(now.getFullYear(), 0, 0)) / 86_400_000);
  return day % TIPS.length;
}
