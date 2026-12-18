import { useStore } from '../store/store';

/** Asked for by the "Edit legend" action, double-clicking a legend or Enter on one: which item's name to focus. */
export const LEGEND_EDIT_EVENT = 'legend-editor:focus';

/**
 * Opens the legend editor in the style panel (on phones and tablets, the style sheet) and puts the
 * focus in an item's name: `itemId`'s, or the first one's.
 */
export function openLegendEditor(itemId?: string) {
  const s = useStore.getState();
  s.set({ styleSheet: true, editingId: null });
  // after the panel has rendered
  requestAnimationFrame(() => window.dispatchEvent(new CustomEvent(LEGEND_EDIT_EVENT, { detail: { itemId } })));
}
