/** The fonts boards are drawn with, at the weight text is measured at (FONT_STACKS in lib/constants.ts). */
const BOARD_FONTS = ['16px Kalam', '16px Inter', "16px 'JetBrains Mono'"];

/**
 * Resolves once the board fonts can be measured. Browsers fetch a web font only when something uses
 * it, and until then a canvas measures with a fallback, so boxes would come out the wrong size.
 * It never fails, and gives up after `timeout` ms: a board in a fallback font beats no board.
 * Outside a browser (the diagram engine, unit tests) there is nothing to wait for.
 */
export async function loadFonts(timeout = 3000): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    Promise.allSettled(BOARD_FONTS.map((f) => document.fonts.load(f))),
    new Promise((done) => (timer = setTimeout(done, timeout))),
  ]);
  clearTimeout(timer);
}
