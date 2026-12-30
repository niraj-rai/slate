import { describe, expect, it } from "vitest";
import { cleanIconNodes, cleanIconSvg, safeImageHref, safeLink } from "./safe";
import { getIcon, loadIcons, type IconEntry } from "../icons/registry";

describe("safeLink", () => {
  it("keeps web and mail links", () => {
    expect(safeLink(" https://example.com/a?b ")).toBe(
      "https://example.com/a?b",
    );
    expect(safeLink("http://x.test")).toBe("http://x.test");
    expect(safeLink("mailto:a@b.test")).toBe("mailto:a@b.test");
  });
  it("drops script and other schemes", () => {
    for (const bad of [
      "javascript:alert(1)",
      " JavaScript:alert(1)",
      "data:text/html,<script>",
      "vbscript:x",
      "file:///etc/passwd",
      "",
      undefined,
    ])
      expect(safeLink(bad)).toBeNull();
  });
});

describe("safeImageHref", () => {
  it("allows pictures only", () => {
    expect(safeImageHref("data:image/png;base64,AAAA")).not.toBeNull();
    expect(safeImageHref("https://example.com/a.png")).not.toBeNull();
    expect(safeImageHref("javascript:alert(1)")).toBeNull();
    expect(safeImageHref("data:text/html;base64,AAAA")).toBeNull();
  });
});

describe("cleanIconSvg", () => {
  it("removes scripts, event handlers and foreign content", () => {
    const out = cleanIconSvg(
      `<path d="M0 0h1"/><image href="x" onerror="alert(1)"/><script>alert(2)</script><foreignObject><iframe srcdoc="<script>alert(3)</script>"></iframe></foreignObject><a href="javascript:alert(4)"><rect width="1" height="1"/></a><use href="#p"/><use href="https://evil.test/x.svg#a"/>`,
    );
    expect(out).toContain('<path d="M0 0h1"');
    expect(out).not.toMatch(
      /onerror|<script|foreignObject|iframe|javascript:|evil/i,
    );
    expect(out).toContain('<use href="#p"');
  });

  it("keeps an icon's own colour rules and nothing that could restyle the page", () => {
    const style = (css: string) =>
      /<style>(.*?)<\/style>/.exec(
        cleanIconSvg(`<defs><style>${css}</style></defs><path d="M0 0h1"/>`),
      )?.[1] ?? "";
    expect(style(".A_svg__a,.A_svg__b{fill:#4285f4;fill-rule:evenodd}")).toBe(
      ".A_svg__a,.A_svg__b{fill:#4285f4;fill-rule:evenodd}",
    );
    for (const bad of [
      "body{display:none}",
      ".app{fill:none}",
      ".A_svg__a,.app{fill:none}",
      ".A_svg__a .app{fill:none}",
      "@import url(https://evil.test/a.css);",
      "@media all{.app{display:none}}",
      ".A_svg__a{position:fixed;background:url(https://evil.test/x)}",
      ".A_svg__a{fill:url(https://evil.test/x)}",
    ])
      expect(style(bad), bad).toBe("");
  });

  it("leaves every built-in icon drawing the same", async () => {
    let entries: IconEntry[] = [];
    await loadIcons().then((e) => (entries = e));
    const parse = (s: string) =>
      new DOMParser().parseFromString(
        `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">${s}</svg>`,
        "image/svg+xml",
      ).documentElement;
    const shape = (el: Element): string =>
      `${el.localName}(${[...el.attributes]
        .map((a) => a.name)
        .filter((n) => n !== "baseProfile")
        .sort()
        .join(",")})${el.localName === "style" ? el.textContent!.replace(/;(?=})|\s/g, "") : ""}[${[...el.children].map(shape).join("")}]`;
    let checked = 0;
    for (const entry of entries) {
      const icon = getIcon(entry.id);
      if (icon?.mode !== "svg" || !icon.svg) continue;
      expect(shape(parse(cleanIconSvg(icon.svg))), entry.id).toBe(
        shape(parse(icon.svg)),
      );
      checked++;
    }
    expect(checked).toBeGreaterThan(1000);
  }, 120_000);
});

describe("cleanIconNodes", () => {
  it("keeps drawing tags and geometry, drops anything else", () => {
    const nodes = [
      ["path", { d: "M0 0", onload: "alert(1)" }],
      ["iframe", { srcdoc: "<script>alert(1)</script>" }],
      [
        "circle",
        {
          cx: "1",
          cy: 2,
          r: "3",
          dangerouslySetInnerHTML: { __html: "<img onerror=alert(1)>" },
        },
      ],
    ] as unknown as [string, Record<string, string>][];
    expect(cleanIconNodes(nodes)).toEqual([
      ["path", { d: "M0 0" }],
      ["circle", { cx: "1", cy: "2", r: "3" }],
    ]);
  });
});
