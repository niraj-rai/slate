import { useStore } from '../store/store';

/** Closes Help and opens the code panel with this code as a new diagram, which it then draws. */
export function tryCode(code: string) {
  useStore.getState().set({ helpOpen: false, panel: 'code', codeSeed: code });
}
