import { useEffect, useRef } from 'react';

// open dialogs, newest last: Esc closes only the one on top
const stack: { current: () => void }[] = [];

function onKey(e: KeyboardEvent) {
  if (e.key !== 'Escape' || e.isComposing || !stack.length) return;
  // fields that use Esc themselves (e.g. renaming a board) opt out with data-own-escape
  if ((e.target as Element | null)?.closest?.('[data-own-escape]')) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  stack[stack.length - 1].current();
}

/** Closes the dialog on Esc, wherever focus is. Runs before the canvas shortcuts see the key. */
export function useEscape(onClose: () => void) {
  const ref = useRef(onClose);
  useEffect(() => {
    ref.current = onClose;
  });
  useEffect(() => {
    const entry = { current: () => ref.current() };
    stack.push(entry);
    if (stack.length === 1) window.addEventListener('keydown', onKey, true);
    return () => {
      stack.splice(stack.indexOf(entry), 1);
      if (!stack.length) window.removeEventListener('keydown', onKey, true);
    };
  }, []);
}
