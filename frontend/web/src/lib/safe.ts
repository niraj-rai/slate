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
