import { test, expect } from './fixtures';

/**
 * The diagram engine service (workers/diagram-engine) must draw a diagram as the app does
 * (docs/platform-plan.md, decision 6). Each built-in sample is drawn twice, by the app in this
 * browser and by the service, and the two results are compared element by element.
 *
 * Runs only when DIAGRAM_ENGINE_URL points at a running service (the "Diagram engine service"
 * CI job starts one); otherwise it is skipped.
 */
const ENGINE = process.env.DIAGRAM_ENGINE_URL;

/** How far apart a position or size may be, in px: text is measured by Chrome here and by Skia there. */
const TOLERANCE = 3;

interface El {
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  text?: string;
  fontFamily?: string;
  roughness?: number;
  icon?: { id: string } | null;
}

test.skip(!ENGINE, 'set DIAGRAM_ENGINE_URL to a running diagram engine service');
test.describe.configure({ mode: 'serial' });

test('draws every built-in sample as the app does', async ({ app, request }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'one browser is enough');
  test.setTimeout(120_000);

  const samples = await app.evaluate(async () => {
    // app modules, served by Vite in the page (paths in variables: they don't exist for Node's type-checker)
    const load = (path: string) => import(path);
    const { SAMPLE_CODE } = await load('/src/dsl/samples.ts');
    return SAMPLE_CODE as Record<string, string>;
  });
  expect(Object.keys(samples).length).toBeGreaterThan(5);

  for (const [name, code] of Object.entries(samples)) {
    for (const look of ['clean', 'sketch'] as const) {
      const inApp = await app.evaluate(
        async ({ code, sketch }) => {
          // the app's fonts, loaded as they are before anyone draws
          await Promise.all(['16px Kalam', '14px Kalam', '28px Kalam', '16px Inter', '14px Inter', '28px Inter', "14px 'JetBrains Mono'"].map((f) => document.fonts.load(f)));
          const load = (path: string) => import(path);
          const { generateFromCode } = await load('/src/dsl/generate.ts');
          const { DEFAULT_THEME } = await load('/src/themes/themes.ts');
          const r = await generateFromCode(code, sketch, DEFAULT_THEME);
          return { kind: r.kind as string, errors: r.errors.length as number, elements: r.elements as unknown[] };
        },
        { code, sketch: look === 'sketch' },
      );

      const res = await request.post(`${ENGINE}/v1/render`, { data: { code, look } });
      expect(res.ok(), `${name} (${look}): ${res.status()}`).toBe(true);
      const fromService = await res.json();

      const label = `${name} (${look})`;
      expect(fromService.kind, label).toBe(inApp.kind);
      expect(fromService.errors.length, label).toBe(inApp.errors);
      const a = inApp.elements as El[];
      const b = fromService.elements as El[];
      expect(b.map((e) => e.type), label).toEqual(a.map((e) => e.type));
      b.forEach((e, i) => {
        const at = `${label}, element ${i} (${a[i].type} "${a[i].text ?? ''}")`;
        expect(e.text ?? '', at).toBe(a[i].text ?? '');
        expect(e.fontFamily, at).toBe(a[i].fontFamily);
        expect(e.roughness, at).toBe(a[i].roughness);
        expect(e.icon?.id ?? null, at).toBe(a[i].icon?.id ?? null);
        // Mermaid images are drawn by Mermaid itself; jsdom has no SVG layout, so their size may differ
        if (e.type === 'image') return;
        for (const k of ['x', 'y', 'width', 'height'] as const) expect(Math.abs(e[k] - a[i][k]), `${at}: ${k} ${e[k]} vs ${a[i][k]}`).toBeLessThanOrEqual(TOLERANCE);
      });
    }
  }
});
