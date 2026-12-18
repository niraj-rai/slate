import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BetweenHorizontalEnd, BetweenVerticalEnd, Bold, Columns3, Italic, List, ListOrdered, PanelTop, Rows3, Strikethrough, Table as TableIcon, Underline } from "lucide-react";
import { canHoldRich } from "../lib/richText";
import type { XElement } from "../types";
import {
  FONT_SIZES,
  TEXT_FLAGS,
  flagOn,
  textColorOf,
  type TextFlag,
} from "../lib/textFormat";
import { insertTableIn, listKindOf, setFontSize, setTextColor, tableAction, toggleListOn, toggleTableHeader, toggleTextFlag } from "../lib/textActions";
import { useT, type TKey } from "../i18n";
import { useFitInViewport } from "./fitInViewport";
import { formatSelected, selectionHas } from "../canvas/richFormat";
import { useEditCaret } from "../canvas/richEditing";

const FLAG_ICON: Record<TextFlag, React.ElementType> = {
  bold: Bold,
  italic: Italic,
  underline: Underline,
  strikethrough: Strikethrough,
};
const FLAG_LABEL: Record<TextFlag, TKey> = {
  bold: "style.bold",
  italic: "style.italic",
  underline: "style.underline",
  strikethrough: "style.strikethrough",
};
const FLAG_KEYS: Record<TextFlag, string> = {
  bold: "⌘B",
  italic: "⌘I",
  underline: "⌘U",
  strikethrough: "⌘⇧X",
};
const ARIA_KEYS: Record<TextFlag, string> = {
  bold: "Meta+B Control+B",
  italic: "Meta+I Control+I",
  underline: "Meta+U Control+U",
  strikethrough: "Meta+Shift+X Control+Shift+X",
};

/** Bold, italic, underline and strikethrough toggles. */
export function FormatToggles({
  els,
  size = 15,
}: {
  els: XElement[];
  size?: number;
}) {
  const t = useT();
  // while text is being edited, the toggles show and change the selected part of it
  useEditCaret((s) => s.caret);
  return (
    <>
      {TEXT_FLAGS.map((flag) => {
        const Icon = FLAG_ICON[flag];
        const on = selectionHas(flag) ?? flagOn(els, flag);
        return (
          <button
            key={flag}
            type="button"
            className={on ? "active" : ""}
            aria-pressed={on}
            aria-label={t(FLAG_LABEL[flag])}
            title={`${t(FLAG_LABEL[flag])} (${FLAG_KEYS[flag]})`}
            aria-keyshortcuts={ARIA_KEYS[flag]}
            data-format={flag}
            // pressing doesn't take the focus from text being edited, so its selection stays
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => {
              if (!formatSelected({ flag })) toggleTextFlag(flag, els);
            }}
          >
            <Icon size={size} strokeWidth={flag === "bold" ? 2.75 : 2} />
          </button>
        );
      })}
    </>
  );
}

/** Font size as a short list of sizes; a size set some other way is listed too, so the box always shows it. */
export function FontSizeSelect({
  els,
  className,
}: {
  els: XElement[];
  className?: string;
}) {
  const t = useT();
  const sizes = new Set(els.map((e) => e.fontSize));
  const value = sizes.size === 1 ? [...sizes][0] : "";
  const options = [
    ...new Set([...FONT_SIZES, ...(typeof value === "number" ? [value] : [])]),
  ].sort((a, b) => a - b);
  return (
    <select
      className={className}
      aria-label={t("style.fontSize")}
      title={t("style.fontSize")}
      value={value}
      onChange={(e) => setFontSize(Number(e.target.value), els)}
      data-testid="font-size"
    >
      {value === "" && <option value="">{t("style.mixed")}</option>}
      {options.map((n) => (
        <option key={n} value={n}>
          {n}
        </option>
      ))}
    </select>
  );
}

/** Text colour: a button showing the colour, opening a small palette of swatches below it. */
export function TextColorButton({
  els,
  colors,
}: {
  els: XElement[];
  colors: string[];
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  useFitInViewport(pop, open && !!pos, [pos?.left, pos?.top]);
  const id = useId();
  const current = els.length ? textColorOf(els[0]) : colors[0];
  const same = els.every((e) => textColorOf(e) === current);

  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) btn.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    pop.current
      ?.querySelector<HTMLElement>('button[aria-pressed="true"], button')
      ?.focus();
    const away = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!pop.current?.contains(target) && !btn.current?.contains(target))
        close(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      close(true);
    };
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener("pointerdown", away, true);
      window.removeEventListener("keydown", key, true);
    };
  }, [open]);

  const toggle = () => {
    if (open) return close(false);
    // the palette is placed by the window, outside the toolbar, which scrolls sideways on phones and would clip it
    const r = btn.current!.getBoundingClientRect();
    setPos({
      left: Math.max(8, Math.min(r.left, window.innerWidth - 220)),
      top: r.bottom + 6,
    });
    setOpen(true);
  };

  return (
    <>
      <button
        ref={btn}
        type="button"
        className="qt-text-color"
        aria-label={t("canvas.textColor")}
        title={t("canvas.textColor")}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        data-testid="text-color"
        onClick={toggle}
      >
        <span aria-hidden="true">A</span>
        <span
          className="qt-color-bar"
          aria-hidden="true"
          style={{
            background: same
              ? current
              : "linear-gradient(90deg, #e03131, #2f9e44, #1971c2)",
          }}
        />
      </button>
      {open &&
        pos &&
        createPortal(
          <div
            ref={pop}
            id={id}
            role="group"
            aria-label={t("canvas.textColor")}
            className="qt-color-pop island"
            style={{ left: pos.left, top: pos.top }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            {colors.map((c) => (
              <button
                key={c}
                type="button"
                className={`swatch ${same && current === c ? "active" : ""}`}
                style={{ background: c }}
                aria-label={t("canvas.textColorValue", { color: c })}
                title={c}
                aria-pressed={same && current === c}
                onClick={() => {
                  setTextColor(c, els);
                  close(true);
                }}
              />
            ))}
            <label className="swatch custom" title={t("style.customColor")}>
              <input
                type="color"
                aria-label={t("style.customColor")}
                value={
                  current.startsWith("#") && current.length === 7
                    ? current
                    : "#000000"
                }
                onChange={(e) => setTextColor(e.target.value, els)}
              />
            </label>
          </div>,
          document.body,
        )}
    </>
  );
}

/** Bulleted and numbered list toggles, and a table for a single note or text box. */
export function ListControls({ els, size = 15 }: { els: XElement[]; size?: number }) {
  const t = useT();
  const rich = els.filter(canHoldRich);
  if (!rich.length) return null;
  const kind = listKindOf(rich);
  return (
    <>
      <button type="button" className={kind === "bullet" ? "active" : ""} aria-pressed={kind === "bullet"} aria-label={t("rich.bulletList")} title={`${t("rich.bulletList")} (⌘⇧8)`} data-format="bullet" onClick={() => toggleListOn("bullet", rich)}>
        <List size={size} />
      </button>
      <button type="button" className={kind === "ordered" ? "active" : ""} aria-pressed={kind === "ordered"} aria-label={t("rich.numberedList")} title={`${t("rich.numberedList")} (⌘⇧7)`} data-format="numbered" onClick={() => toggleListOn("ordered", rich)}>
        <ListOrdered size={size} />
      </button>
      {rich.length === 1 && (
        <button type="button" aria-label={t("rich.insertTable")} title={t("rich.insertTable")} data-format="table" onClick={() => insertTableIn(3, 3, rich[0])}>
          <TableIcon size={size} />
        </button>
      )}
    </>
  );
}

/** Header row, and rows and columns added or removed at the end, for a selected table. */
export function TableControls({ el, size = 14 }: { el: XElement; size?: number }) {
  const t = useT();
  const items: { id: string; label: TKey; icon: React.ElementType; run: () => void; pressed?: boolean }[] = [
    { id: "header", label: "rich.headerRow", icon: PanelTop, run: () => toggleTableHeader(), pressed: !!el.table?.header },
    { id: "rowBelow", label: "rich.rowBelow", icon: BetweenHorizontalEnd, run: () => tableAction("rowBelow") },
    { id: "colRight", label: "rich.colRight", icon: BetweenVerticalEnd, run: () => tableAction("colRight") },
    { id: "deleteRow", label: "rich.deleteRow", icon: Rows3, run: () => tableAction("deleteRow") },
    { id: "deleteCol", label: "rich.deleteCol", icon: Columns3, run: () => tableAction("deleteCol") },
  ];
  return (
    <>
      {items.map(({ id, label, icon: Icon, run, pressed }) => (
        <button key={id} type="button" className={pressed ? "active" : ""} aria-pressed={pressed} aria-label={t(label)} title={t(label)} data-table={id} onClick={run}>
          <Icon size={size} />
        </button>
      ))}
    </>
  );
}
