import DOMPurify from "dompurify";
import type { IconData } from "../types";

/**
 * Boards arrive from share links, files, the clipboard, cloud drives and other apps' formats,
 * so anything that reaches the page as markup or a URL is checked here, at the point of use.
 */

/** Links on shapes open only as web or mail links, never `javascript:` and the like. */
export function safeLink(url: string | undefined | null): string | null {
  const u = url?.trim();
  return u && /^(https?:|mailto:)/i.test(u) ? u : null;
}

/** Images come from pasted or imported files (data/blob) or, for draw.io pictures, the web. */
export function safeImageHref(href: string | undefined | null): string | null {
  return href && /^(data:image\/|blob:|https:)/i.test(href) ? href : null;
}

// a private instance, so the hook below applies only to icons
const purify = DOMPurify(window);
// cloud icons reuse their own shapes with <use href="#id">; anything pointing outside the icon goes
purify.addHook("uponSanitizeAttribute", (node, data) => {
  if (
    node.nodeName.toLowerCase() === "use" &&
    /^(xlink:)?href$/.test(data.attrName) &&
    !data.attrValue.startsWith("#")
  )
    data.keepAttr = false;
});

// a <style> inside an icon applies to the whole page, so one in a shared board could hide or cover
// the app. Cloud icons colour their own shapes with it, through classes named after the icon
// (`.AI-Hub_svg__cls-1{fill:#4285f4}`): only rules of that form are kept
const ICON_SELECTOR = /^\.[\w-]+_svg__[\w-]+$/;
const ICON_DECLARATION =
  /^(?:(?:fill|stroke|stop-color)\s*:\s*(?:#[0-9a-f]{3,8}|[a-z]+)|(?:fill|clip)-rule\s*:\s*[a-z]+|(?:(?:fill|stroke|stop)-)?opacity\s*:\s*[\d.]+|(?:fill|stroke|clip-path|mask|filter)\s*:\s*url\(#[\w-]+\))$/i;
function cleanIconCss(css: string): string {
  let out = "";
  for (const [, selectors, body] of css.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
    const names = selectors.split(",").map((s) => s.trim());
    if (!names.every((s) => ICON_SELECTOR.test(s))) continue;
    const kept = body
      .split(";")
      .map((d) => d.trim())
      .filter((d) => ICON_DECLARATION.test(d));
    if (kept.length) out += `${names.join(",")}{${kept.join(";")}}`;
  }
  return out;
}
purify.addHook("uponSanitizeElement", (node, data) => {
  if (data.tagName === "style")
    node.textContent = cleanIconCss(node.textContent ?? "");
});

const svgCache = new Map<string, string>();

/** Full-colour icon markup with scripts, event handlers, and foreign content removed. */
export function cleanIconSvg(svg: string | undefined): string {
  if (!svg) return "";
  let clean = svgCache.get(svg);
  if (clean === undefined) {
    clean = purify
      .sanitize(`<svg xmlns="http://www.w3.org/2000/svg">${svg}</svg>`, {
        USE_PROFILES: { svg: true, svgFilters: true },
        ADD_TAGS: ["use"],
        FORBID_TAGS: ["foreignObject"],
      })
      .replace(/^<svg[^>]*>/, "")
      .replace(/<\/svg>$/, "");
    if (svgCache.size > 2000) svgCache.clear();
    svgCache.set(svg, clean);
  }
  return clean;
}

const SHAPE_TAGS = new Set([
  "path",
  "circle",
  "ellipse",
  "line",
  "polygon",
  "polyline",
  "rect",
  "g",
]);
const SHAPE_ATTRS = new Set([
  "d",
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
  "x",
  "y",
  "x1",
  "y1",
  "x2",
  "y2",
  "width",
  "height",
  "points",
  "transform",
  "fill",
  "fill-rule",
  "fillRule",
  "clip-rule",
  "clipRule",
  "opacity",
  "fill-opacity",
  "fillOpacity",
  "stroke",
  "stroke-width",
  "strokeWidth",
  "stroke-linecap",
  "strokeLinecap",
  "stroke-linejoin",
  "strokeLinejoin",
  "stroke-opacity",
  "strokeOpacity",
]);

/** Single-colour icon shapes: only drawing tags and plain-text geometry attributes. */
export function cleanIconNodes(
  nodes: IconData["nodes"] | undefined,
): IconData["nodes"] {
  if (!Array.isArray(nodes)) return [];
  const out: IconData["nodes"] = [];
  for (const node of nodes) {
    if (!Array.isArray(node) || !SHAPE_TAGS.has(node[0])) continue;
    const attrs: Record<string, string> = {};
    for (const [k, v] of Object.entries(node[1] ?? {}))
      if (
        SHAPE_ATTRS.has(k) &&
        (typeof v === "string" || typeof v === "number")
      )
        attrs[k] = String(v);
    out.push([node[0], attrs]);
  }
  return out;
}
