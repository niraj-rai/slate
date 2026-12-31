import { test, expect } from './fixtures';

/**
 * The code font comes with the app, so boards are the same size on every machine, and nothing is
 * measured before it has loaded.
 */
const FIELD = 'a_long_field_name_to_go_past_the_minimum_width';
const CODE = `erd\nusers {\n  ${FIELD} uuid pk\n}`;
/** Every JetBrains Mono character is 0.6 of the font size wide; a table adds 4 for its text and 28 around it. */
const WIDTH = Math.ceil((FIELD.length + '  uuid  PK'.length) * 14 * 0.6) + 4 + 28;

test('a diagram drawn before the code font has loaded still gets the right size', async ({ page }) => {
  // the font is held back until the diagram has begun
  let release = () => {};
  const held = new Promise<void>((r) => (release = r));
  // (the file itself, not the dev server's `…woff2?import&url` module, which the app needs to start)
  await page.route(/jetbrains-mono-latin-400-normal[^?]*\.woff2$/, async (route) => {
    await held;
    await route.continue();
  });
  await page.exposeFunction('releaseFont', () => release());
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const drawn = await page.evaluate(async (code) => {
    const load = (path: string) => import(path);
    const { generateFromCode } = await load('/src/dsl/generate.ts');
    const { loadIcons } = await load('/src/icons/registry.ts');
    await loadIcons(); // so only the font is left to wait for
    // (not document.fonts.check: WebKit says yes to a font that is still loading)
    const loaded = () => [...document.fonts].some((f) => f.family.includes('JetBrains Mono') && f.status === 'loaded');
    const before = loaded();
    const drawing = generateFromCode(code);
    setTimeout(() => (window as unknown as { releaseFont(): void }).releaseFont(), 300);
    const { elements } = await drawing;
    const after = loaded();
    return { before, after, width: elements.find((e: { fontFamily: string }) => e.fontFamily === 'mono').width as number };
  }, CODE);
  expect(drawn).toEqual({ before: false, after: true, width: WIDTH });
});

test('an export carries the code font only when the board uses it', async ({ app }) => {
  const [withCode, without] = await app.evaluate(async (code) => {
    const load = (path: string) => import(path);
    const { generateFromCode } = await load('/src/dsl/generate.ts');
    const { exportSvg } = await load('/src/lib/export.ts');
    const svg = async (c: string) => (await exportSvg((await generateFromCode(c)).elements, { background: true, dark: false })).svg as string;
    return [await svg(code), await svg('A > B')];
  }, CODE);
  const face = /@font-face\{font-family:'JetBrains Mono';font-weight:400;src:url\(data:font\/woff2;base64,[\w+/=]{1000,}\)/;
  expect(withCode).toMatch(face);
  expect(without).not.toMatch(face);
});
