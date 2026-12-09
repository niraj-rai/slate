/**
 * Screen-reader announcements through one polite live region (WCAG 4.1.3). The region is created
 * once, empty, at start-up: screen readers only read changes to a region that already exists.
 */
let region: HTMLElement | null = null;
let timer: number | undefined;

export function ensureAnnouncer(): HTMLElement {
  if (region?.isConnected) return region;
  region = document.getElementById('a11y-announcer') ?? document.createElement('div');
  region.id = 'a11y-announcer';
  region.className = 'sr-only';
  region.setAttribute('role', 'status');
  region.setAttribute('aria-live', 'polite');
  region.setAttribute('aria-atomic', 'true');
  if (!region.isConnected) document.body.appendChild(region);
  return region;
}

/**
 * Reads `message` out. Repeated calls within `delay` ms are merged, so holding an arrow key
 * announces where the shape ended up rather than every step.
 */
export function announce(message: string, delay = 120) {
  const el = ensureAnnouncer();
  window.clearTimeout(timer);
  timer = window.setTimeout(() => {
    // the same text twice in a row isn't re-read unless the content actually changes
    el.textContent = el.textContent === message ? `${message} ` : message;
  }, delay);
}
