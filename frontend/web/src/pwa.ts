import { create } from 'zustand';
import { useStore } from './store/store';
import { t } from './i18n';

/**
 * Installable app: service worker registration, the install prompt, updates and online status.
 * The service worker (generated at build time, see `vite.config.ts`) keeps the app working offline.
 */

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface PwaState {
  /** the browser offered to install (Chrome, Edge) */
  canInstall: boolean;
  /** running as an installed app */
  installed: boolean;
  /** a new version is downloaded and waiting */
  updateReady: boolean;
  online: boolean;
}

const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

export const usePwa = create<PwaState>(() => ({
  canInstall: false,
  installed: typeof window !== 'undefined' && standalone(),
  updateReady: false,
  online: typeof navigator === 'undefined' ? true : navigator.onLine,
}));

let deferred: InstallPromptEvent | null = null;
let waiting: ServiceWorker | null = null;

/** iPhone and iPad Safari have no install prompt: people add the app from the Share menu. */
export const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export async function installApp() {
  if (deferred) {
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    deferred = null;
    usePwa.setState({ canInstall: false });
    if (outcome === 'accepted') useStore.getState().toast(t('app.installing'));
    return;
  }
  if (isIOS()) useStore.getState().toast(t('app.installIOS'));
}

/** Switches to the downloaded version and reloads. */
export function applyUpdate() {
  if (!waiting) return location.reload();
  navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
  waiting.postMessage('skip-waiting');
}

function watch(reg: ServiceWorkerRegistration) {
  const offer = (sw: ServiceWorker | null) => {
    // only an update when a previous version is in control; the very first install is silent
    if (!sw || !navigator.serviceWorker.controller) return;
    waiting = sw;
    usePwa.setState({ updateReady: true });
  };
  if (reg.waiting) offer(reg.waiting);
  reg.addEventListener('updatefound', () => {
    const sw = reg.installing;
    sw?.addEventListener('statechange', () => sw.state === 'installed' && offer(sw));
  });
  // look for a new version now and then while the app stays open
  setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
}

export function setupPwa() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // we offer it from the menu instead of the browser's mini bar
    deferred = e as InstallPromptEvent;
    usePwa.setState({ canInstall: true });
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    usePwa.setState({ canInstall: false, installed: true });
    useStore.getState().toast(t('app.installed'));
  });
  window.addEventListener('offline', () => {
    usePwa.setState({ online: false });
    useStore.getState().toast(t('app.offlineToast'));
  });
  window.addEventListener('online', () => usePwa.setState({ online: true }));

  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL })
        .then(watch)
        .catch(() => {}); // the app works without it, just not offline
    });
  }
}
