import type { TKey, TVars } from '../../i18n';
import type { CopilotOp } from '../tools/ops';

type T = (key: TKey, vars?: TVars) => string;

/** What a card calls the things an operation names: their labels when the board has them, else how many. */
export function things(ids: string[], t: T, label: (id: string) => string | null): string {
  const named = ids.map(label);
  if (ids.length <= 3 && named.every(Boolean)) return named.map((n) => t('copilot.quoted', { text: n! })).join(', ');
  return t('copilot.elements', { count: ids.length });
}

/**
 * One line saying what an operation will do, in the person's language: what the changes card
 * lists before they apply it. `label` names an element by its id (or a ref an earlier operation
 * gave), `name` a template, shape, icon or board by its id.
 */
export function describeOp(op: CopilotOp, t: T, label: (id: string) => string | null, name: (kind: string, id: string) => string | null = () => null): string {
  const them = (ids: string[]) => things(ids, t, label);
  const clip = (s: string) => (s.length > 60 ? `${s.slice(0, 57)}…` : s);
  switch (op.op) {
    case 'add': {
      const shape = t(`copilot.shape.${op.shape}` as TKey);
      return op.text ? t('copilot.op.add', { shape, text: clip(op.text) }) : t('copilot.op.addBlank', { shape });
    }
    case 'connect':
      return t('copilot.op.connect', { from: label(op.from) ?? op.from, to: label(op.to) ?? op.to });
    case 'update':
      if (op.text !== undefined) return t('copilot.op.rename', { things: them(op.ids), text: clip(op.text) });
      if (op.width !== undefined || op.height !== undefined) return t('copilot.op.resize', { things: them(op.ids) });
      return t('copilot.op.move', { things: them(op.ids) });
    case 'style':
      return t('copilot.op.restyle', { things: them(op.ids) });
    case 'delete':
      return t('copilot.op.delete', { things: them(op.ids) });
    case 'select':
      return t('copilot.op.select', { things: them(op.ids) });
    case 'group':
      return t('copilot.op.onThings', { action: t('action.group'), things: them(op.ids) });
    case 'ungroup':
      return t('copilot.op.onThings', { action: t('action.ungroup'), things: them(op.ids) });
    case 'align':
      return t('copilot.op.onThings', { action: t(`action.align.${op.to}` as TKey), things: them(op.ids) });
    case 'distribute':
      return t('copilot.op.onThings', { action: t(`action.distribute.${op.axis}` as TKey), things: them(op.ids) });
    case 'layout':
      return op.ids ? t('copilot.op.layout', { things: them(op.ids) }) : t('copilot.op.layoutBoard');
    case 'diagram':
      return op.mode === 'replace' ? t('copilot.op.diagramReplace') : op.mode === 'board' ? t('copilot.op.diagramBoard') : t('copilot.op.diagramInsert');
    case 'template':
      return t('copilot.op.template', { name: name('template', op.id) ?? op.id });
    case 'shape':
      return t('copilot.op.shape', { name: name('shape', op.id) ?? op.id });
    case 'icon':
      return t('copilot.op.icon', { name: name('icon', op.id) ?? op.id });
    case 'board.new':
      return op.name ? t('copilot.op.newBoardNamed', { name: clip(op.name) }) : t('copilot.op.newBoard');
    case 'board.open':
      return t('copilot.op.openBoard', { name: name('board', op.id) ?? op.id });
    case 'board.rename':
      return t('copilot.op.renameBoard', { name: clip(op.name) });
    case 'present':
      return t('action.present');
    case 'export':
      return t('copilot.op.export', { format: op.format.toUpperCase() });
    case 'zoom':
      return t(op.to === 'fit' ? 'action.zoomFit' : 'action.zoomSelection');
    case 'action':
      return t(`action.${op.id}` as TKey);
  }
}
