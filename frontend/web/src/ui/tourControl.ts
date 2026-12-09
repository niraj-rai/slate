import { useStore } from '../store/store';
import type { TKey, TVars } from '../i18n';

interface Step {
  /** CSS selector of the element to spotlight; omitted = centred card. */
  target?: string;
  title: TKey;
  body: TKey;
  /** Keys shown inside the body text, kept out of the translations. */
  bodyVars?: TVars;
  keys?: string;
  /** Runs when the step opens (e.g. show a panel) and when it closes. */
  enter?: () => void;
  leave?: () => void;
}

const set = (p: Parameters<ReturnType<typeof useStore.getState>['set']>[0]) => useStore.getState().set(p);

export const TOUR_STEPS: Step[] = [
  {
    title: 'app.tourWelcomeTitle',
    body: 'app.tourWelcomeBody',
    bodyVars: { next: '→', prev: '←' },
  },
  {
    target: '[data-tour="toolbar"]',
    title: 'app.tourToolsTitle',
    body: 'app.tourToolsBody',
    keys: 'V · R · A · T · S',
  },
  {
    target: '[data-tour="tool-arrow"]',
    title: 'app.tourConnectTitle',
    body: 'app.tourConnectBody',
    keys: 'A · ⌥→',
  },
  {
    target: '.style-panel',
    title: 'app.tourStyleTitle',
    body: 'app.tourStyleBody',
    enter: () => set({ tool: 'rectangle', selectedIds: [] }),
    leave: () => set({ tool: 'selection' }),
  },
  {
    target: '[data-tour="ai"]',
    title: 'app.tourAiTitle',
    body: 'app.tourAiBody',
    keys: '⌘J',
  },
  {
    target: '[data-tour="code"]',
    title: 'app.tourCodeTitle',
    body: 'app.tourCodeBody',
    keys: '⌘K',
  },
  {
    target: '[data-tour="library"]',
    title: 'app.tourLibraryTitle',
    body: 'app.tourLibraryBody',
  },
  {
    target: '[data-tour="menu"]',
    title: 'app.tourMenuTitle',
    body: 'app.tourMenuBody',
  },
  {
    target: '[data-tour="present"]',
    title: 'app.tourPresentTitle',
    body: 'app.tourPresentBody',
    keys: '⌥⇧P',
  },
  {
    target: '[data-tour="share"]',
    title: 'app.tourShareTitle',
    body: 'app.tourShareBody',
  },
  {
    target: '[data-tour="profile"]',
    title: 'app.tourProfileTitle',
    body: 'app.tourProfileBody',
  },
  {
    target: '[data-tour="bottom-bar"]',
    title: 'app.tourViewTitle',
    body: 'app.tourViewBody',
    keys: '⇧1 · G · M',
  },
  {
    target: '[data-tour="help"]',
    title: 'app.tourHelpTitle',
    body: 'app.tourHelpBody',
    bodyVars: { key: '?' },
    keys: '?',
  },
  {
    title: 'app.tourDoneTitle',
    body: 'app.tourDoneBody',
    bodyVars: { key: '⌘J' },
  },
];

const DONE_KEY = 'slate:tour-done';

export function tourSeen(): boolean {
  try {
    return localStorage.getItem(DONE_KEY) === '1';
  } catch {
    return true;
  }
}

export function startTour() {
  set({ tourStep: 0, helpOpen: false, templatesOpen: false, themesOpen: false, shareOpen: false, exportOpen: false, boardsOpen: false, mermaidOpen: false, editingId: null });
}

export function endTour() {
  const step = useStore.getState().tourStep;
  if (step !== null) TOUR_STEPS[step]?.leave?.();
  set({ tourStep: null });
  try {
    localStorage.setItem(DONE_KEY, '1');
  } catch {
    /* storage unavailable */
  }
}

export function goTo(next: number) {
  const step = useStore.getState().tourStep;
  if (step !== null) TOUR_STEPS[step]?.leave?.();
  if (next >= TOUR_STEPS.length) return endTour();
  set({ tourStep: Math.max(0, next) });
}
