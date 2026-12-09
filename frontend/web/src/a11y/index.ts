import { ensureAnnouncer } from './announce';
import { setupDialogs } from './dialogs';
import { watchSelection } from './canvasA11y';

/** Starts the app-wide accessibility helpers: live region, dialog focus handling, selection announcements. */
export function setupA11y() {
  ensureAnnouncer();
  setupDialogs();
  watchSelection();
}
