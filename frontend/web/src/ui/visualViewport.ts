/**
 * The part of the page the person can see, as CSS variables on the root: --vv-height and --vv-top.
 * When the on-screen keyboard opens, iOS (and Android without interactive-widget support) shrinks
 * only the visual viewport, so `100%` and `100dvh` still reach down behind the keyboard. Dialogs size
 * themselves with these instead, so a dialog with a text field stays above the keyboard.
 */
export function trackVisualViewport(): () => void {
  const vv = window.visualViewport;
  if (!vv) return () => {};
  const root = document.documentElement;
  let frame = 0;
  const update = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      // pinch-zoomed in, the visual viewport is small but the dialog scales with the page: leave it
      const zoomed = vv.scale > 1.01;
      root.style.setProperty('--vv-height', zoomed ? '100%' : `${Math.round(vv.height)}px`);
      root.style.setProperty('--vv-top', zoomed ? '0px' : `${Math.max(0, Math.round(vv.offsetTop))}px`);
    });
  };
  update();
  vv.addEventListener('resize', update);
  vv.addEventListener('scroll', update);
  return () => {
    cancelAnimationFrame(frame);
    vv.removeEventListener('resize', update);
    vv.removeEventListener('scroll', update);
  };
}
