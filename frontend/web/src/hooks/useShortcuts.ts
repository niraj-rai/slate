import { useEffect } from 'react';
import { useStore } from '../store/store';
import type { ToolType } from '../types';
import { insertImageFile } from '../lib/insert';
import { pasteText } from '../lib/paste';
import { copyToEvent, deleteSelection, openFind } from '../lib/boardActions';
import { runAction } from '../actions/registry';
import { formatKey } from '../lib/textFormat';
import { textTargets } from '../lib/textActions';
import { addConnected, canQuickConnect } from '../lib/quick';
import { announceSelection, onGlobalCanvasKey } from '../a11y/canvasA11y';
import { allowCharacterShortcut } from '../a11y/prefs';
import { clearLaser, hasLaserTrail } from '../canvas/laserTrail';

const TOOL_KEYS: Record<string, ToolType> = {
  v: 'selection',
  '1': 'selection',
  h: 'hand',
  r: 'rectangle',
  '2': 'rectangle',
  d: 'diamond',
  '3': 'diamond',
  o: 'ellipse',
  '4': 'ellipse',
  c: 'cylinder',
  a: 'arrow',
  '5': 'arrow',
  l: 'line',
  '6': 'line',
  p: 'freedraw',
  '7': 'freedraw',
  t: 'text',
  '8': 'text',
  s: 'sticky',
  b: 'table',
  y: 'legend',
  f: 'frame',
  e: 'eraser',
  '0': 'eraser',
  k: 'laser',
};

/** Registry action for a ⌘/Ctrl shortcut, or undefined when the key isn't one of ours. */
function modAction(key: string, shift: boolean, alt: boolean): string | undefined {
  switch (key) {
    case 'z':
      return shift ? 'redo' : 'undo';
    case 'y':
      return 'redo';
    case 'a':
      return 'selectAll';
    case 'd':
      return 'duplicate';
    case 'g':
      return shift ? 'ungroup' : 'group';
    case 'l':
      return shift ? 'lock' : undefined;
    case 's':
      return 'save';
    case 'e':
      return shift ? 'export' : undefined;
    case '=':
    case '+':
      return 'zoomIn';
    case '-':
      return 'zoomOut';
    case '0':
      return 'zoomReset';
    case ']':
      return alt || shift ? 'bringToFront' : 'bringForward';
    case '[':
      return alt || shift ? 'sendToBack' : 'sendBackward';
    case '8':
    case '*':
      return shift ? 'text.bulletList' : undefined;
    case '7':
    case '&':
      return shift ? 'text.numberedList' : undefined;
    case 'k':
      return 'panel.code';
    case 'j':
      return 'panel.ai';
  }
}

/** Focus is on the board (not in a panel, dialog or field), so the board may take over ⌘F. */
function canvasFocused() {
  const el = document.activeElement;
  if (!el || el === document.body || el === document.documentElement) return true;
  return !el.closest('input, textarea, select, [contenteditable="true"], .side-panel, .modal, [role="dialog"], .find-bar');
}

export function useShortcuts() {
  useEffect(() => {
    const isTyping = (t: EventTarget | null) => !!(t as HTMLElement)?.closest?.('input, textarea, [contenteditable="true"]');

    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return;
      const s = useStore.getState();
      if (s.presenting !== null || s.tourStep !== null) return; // presentation and tour handle their own keys
      // single-character shortcuts can be switched off outside the canvas (WCAG 2.1.4)
      if (!allowCharacterShortcut(e)) return;
      // ⌘/Ctrl+arrows resize and Alt+Shift+arrows connect (keyboard alternatives to dragging)
      if (onGlobalCanvasKey(e)) return;
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();

      if (mod) {
        // ⌘F finds on the canvas; inside panels and dialogs the browser (or the code editor) keeps it
        if (key === 'f' && !e.shiftKey && !e.altKey) {
          if (!canvasFocused()) return;
          e.preventDefault();
          return openFind();
        }
        if ((key === 'p' && e.shiftKey) || (key === '/' && !e.shiftKey)) {
          e.preventDefault();
          return s.set({ paletteOpen: !s.paletteOpen, findOpen: false });
        }
        // ⌘B, ⌘I, ⌘U and ⌘⇧X format selected text; with no text selected the browser keeps them
        const flag = formatKey(e);
        if (flag && textTargets(s).length) {
          e.preventDefault();
          runAction(`text.${flag}`);
          return;
        }
        const id = modAction(key, e.shiftKey, e.altKey);
        if (!id) return;
        e.preventDefault();
        runAction(id);
        return;
      }

      // match physical keys: with Shift, e.key is the symbol on that key ("!" and "@" on US layouts)
      if (e.shiftKey && !e.altKey && e.code === 'Digit1') return void runAction('zoomFit');
      if (e.shiftKey && !e.altKey && e.code === 'Digit2') return void runAction('zoomSelection');
      // match physical keys: on macOS Alt+Shift+letter produces a symbol in e.key
      if (e.altKey && e.shiftKey && e.code === 'KeyD') return void runAction('darkMode');
      if (e.altKey && e.shiftKey && e.code === 'KeyP') return void runAction('present');
      // pause or play moving elements (WCAG 2.2.2)
      if (e.altKey && e.shiftKey && e.code === 'KeyA') return void runAction('animations');
      // "Animate board": set every arrow and line moving, or stop what it started
      if (e.altKey && e.shiftKey && e.code === 'KeyM') return void runAction('autoAnimate');
      // the elements list: a non-visual way to browse and pick what's on the board
      if (e.altKey && e.shiftKey && e.code === 'KeyE') return s.set({ panel: s.panel === 'elements' ? null : 'elements' });
      // auto-layout the selection (or the board) in the way it flows / top to bottom / left to right
      if (e.altKey && e.shiftKey && (e.code === 'KeyL' || e.code === 'KeyV' || e.code === 'KeyH')) {
        e.preventDefault();
        return void runAction(e.code === 'KeyL' ? 'layout.auto' : e.code === 'KeyV' ? 'layout.vertical' : 'layout.horizontal');
      }

      if (key === 'delete' || key === 'backspace') {
        e.preventDefault();
        return deleteSelection();
      }
      if (key === 'escape') {
        if (s.helpOpen || s.exportOpen || s.boardsOpen || s.mermaidOpen || s.importOpen || s.templatesOpen || s.themesOpen || s.shareOpen)
          return s.set({ helpOpen: false, exportOpen: false, boardsOpen: false, mermaidOpen: false, importOpen: null, templatesOpen: false, themesOpen: false, shareOpen: false });
        // laser strokes that stay are cleared first
        if (s.laser.duration !== 'short' && hasLaserTrail()) return clearLaser();
        return s.set({ selectedIds: [], tool: 'selection' });
      }
      // Enter on a button or link in a panel presses it; it doesn't start editing the selection
      if (key === 'enter' && s.selectedIds.length === 1 && !(e.target as HTMLElement)?.closest?.('button, a[href], select, summary, [role="button"]')) {
        e.preventDefault();
        return s.set({ editingId: s.selectedIds[0] });
      }
      if (key === '?' || (e.shiftKey && key === '/')) return s.set({ helpOpen: !s.helpOpen, helpTab: 'shortcuts' });
      // Shift+F points the selected arrows and lines the other way; with anything else selected, F is the frame tool
      if (e.shiftKey && !e.altKey && e.code === 'KeyF' && runAction('flipDirection')) return void e.preventDefault();
      if (key === 'q') return void runAction('tool.lock');
      if (key === 'g' && !e.shiftKey) return void runAction('grid');
      if (key === 'm' && !e.shiftKey) return void runAction('minimap');

      // Alt+Arrow: add a connected shape in that direction (draw.io / Miro style)
      if (e.altKey && key.startsWith('arrow') && s.selectedIds.length === 1) {
        const el = s.elements.find((x) => x.id === s.selectedIds[0]);
        if (canQuickConnect(el)) {
          e.preventDefault();
          const dir = ({ arrowright: 'right', arrowleft: 'left', arrowup: 'up', arrowdown: 'down' } as const)[key as 'arrowright'];
          return addConnected(el.id, dir);
        }
      }
      if (key.startsWith('arrow') && s.selectedIds.length) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = key === 'arrowleft' ? -step : key === 'arrowright' ? step : 0;
        const dy = key === 'arrowup' ? -step : key === 'arrowdown' ? step : 0;
        s.record();
        s.updateElements(s.selectedIds, (el) => ({ x: el.x + dx, y: el.y + dy }));
        return announceSelection('move');
      }
      if (!e.altKey && TOOL_KEYS[key]) runAction(`tool.${TOOL_KEYS[key]}`);
    };

    // ⌘C and ⌘X, through the events the browser sends for them
    const onCopy = (e: ClipboardEvent) => {
      if (isTyping(e.target)) return;
      const s = useStore.getState();
      if (s.presenting !== null || s.tourStep !== null) return;
      copyToEvent(e);
    };

    const onPaste = async (e: ClipboardEvent) => {
      if (isTyping(e.target)) return;
      const s = useStore.getState();
      if (s.presenting !== null) return;
      const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
      if (file) {
        e.preventDefault();
        return insertImageFile(file);
      }
      e.preventDefault();
      await pasteText(e.clipboardData?.getData('text/plain') ?? '');
    };

    window.addEventListener('keydown', onKey);
    window.addEventListener('copy', onCopy);
    window.addEventListener('cut', onCopy);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('copy', onCopy);
      window.removeEventListener('cut', onCopy);
      window.removeEventListener('paste', onPaste);
    };
  }, []);
}
