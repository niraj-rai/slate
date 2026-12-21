import type { Store } from '../store/store';
import type { TKey } from '../i18n';
import { isLinear } from '../lib/element';

/**
 * What the canvas context menu shows. Every entry is a command from the actions registry
 * (src/actions/registry.ts), so the menu runs exactly what the shortcuts and the palette run.
 */
export type MenuEntry =
  | { kind: 'action'; id: string; checked?: boolean }
  | { kind: 'separator' }
  | { kind: 'submenu'; label: TKey; items: MenuEntry[] };

export type MenuTarget = 'selection' | 'canvas';

const act = (id: string, checked?: boolean): MenuEntry => (checked === undefined ? { kind: 'action', id } : { kind: 'action', id, checked });
const sep: MenuEntry = { kind: 'separator' };
const LAYOUT: MenuEntry[] = [act('layout.auto'), act('layout.vertical'), act('layout.horizontal')];

export function buildContextMenu(target: MenuTarget, s: Pick<Store, 'elements' | 'selectedIds' | 'grid' | 'snap' | 'viewOnly'>): MenuEntry[] {
  if (target === 'canvas' || !s.selectedIds.length) {
    const entries: MenuEntry[] = [];
    if (!s.viewOnly) entries.push(act('paste'));
    entries.push(act('selectAll'));
    if (!s.viewOnly && s.elements.length) entries.push({ kind: 'submenu', label: 'canvas.autoLayout', items: LAYOUT });
    if (s.elements.length) entries.push(act('convertToCode'));
    if (!s.viewOnly) entries.push({ kind: 'submenu', label: 'canvas.menuInsert', items: [act('insertTableShape'), act('insertLegend'), act('insertImage')] });
    entries.push(sep, act('grid', s.grid), act('snap', s.snap), sep, act('zoomIn'), act('zoomOut'), act('zoomReset'), act('zoomFit'));
    return entries;
  }
  const selected = s.elements.filter((e) => s.selectedIds.includes(e.id));
  const n = selected.length;
  const allLocked = n > 0 && selected.every((e) => e.locked);
  const grouped = selected.some((e) => e.groupIds.length > 0);
  if (s.viewOnly) return [act('copy'), sep, act('zoomSelection')];

  const entries: MenuEntry[] = [act('cut'), act('copy'), act('paste'), act('duplicate'), act('delete'), sep];
  if (n === 1 && selected[0].type !== 'legend') entries.push(act('editText'), sep);
  // arrows and lines only: point them the other way
  if (!allLocked && selected.every(isLinear)) entries.push(act('flipDirection'), sep);
  // lists and tables for one note or text box, rows and columns for one table
  const one = n === 1 && !allLocked ? selected[0] : null;
  if (one && (one.type === 'sticky' || one.type === 'text')) entries.push(act('text.bulletList'), act('text.numberedList'), act('text.insertTable'), sep);
  if (one?.type === 'legend') entries.push(act('legend.edit'), act('legend.generate'), sep);
  if (one?.type === 'table') entries.push({ kind: 'submenu', label: 'canvas.menuTable', items: [act('table.header'), act('table.rowBelow'), act('table.colRight'), act('table.deleteRow'), act('table.deleteCol')] }, sep);
  entries.push(act('bringForward'), act('bringToFront'), act('sendBackward'), act('sendToBack'), sep);
  if (n > 1) entries.push(act('group'));
  if (grouped) entries.push(act('ungroup'));
  entries.push(act('lock', allLocked));
  if (n > 1) {
    const align: MenuEntry[] = ['left', 'hcenter', 'right', 'top', 'vcenter', 'bottom'].map((m) => act(`align.${m}`));
    if (n > 2) align.push(sep, act('distribute.h'), act('distribute.v'));
    entries.push({ kind: 'submenu', label: 'canvas.menuAlign', items: align });
  }
  // several shapes, or a diagram from code
  if (n > 1 || selected.some((e) => e.meta?.source === 'code')) entries.push({ kind: 'submenu', label: 'canvas.autoLayout', items: LAYOUT });
  entries.push(act('convertToCode'));
  entries.push(sep, act('zoomSelection'));
  return entries;
}
