import { beforeEach, describe, expect, it } from 'vitest';
import { isNewer, keepUnsaved, takeUnsaved, type Unsaved } from './unsavedBackup';
import type { BoardMeta } from '../types';

const meta = (updatedAt: number): BoardMeta => ({ id: 'b1', name: 'Board', createdAt: 1, updatedAt, elementCount: 0 });
const unsaved = (updatedAt: number): Unsaved => ({ meta: meta(updatedAt), data: { id: 'b1', elements: [], viewport: { x: 0, y: 0, zoom: 1 }, code: '' } });

describe('unsaved backup', () => {
  beforeEach(() => localStorage.clear());

  it('keeps the changes and gives them back once', () => {
    keepUnsaved(unsaved(50));
    expect(takeUnsaved()).toEqual(unsaved(50));
    expect(takeUnsaved()).toBeNull();
  });

  it('ignores what it can’t read', () => {
    localStorage.setItem('slate:unsaved', '{not json');
    expect(takeUnsaved()).toBeNull();
    localStorage.setItem('slate:unsaved', JSON.stringify({ meta: {} }));
    expect(takeUnsaved()).toBeNull();
  });

  it('replaces only an older stored board', () => {
    expect(isNewer(unsaved(50), undefined)).toBe(true);
    expect(isNewer(unsaved(50), meta(40))).toBe(true);
    expect(isNewer(unsaved(50), meta(50))).toBe(false);
    expect(isNewer(unsaved(50), meta(60))).toBe(false);
  });
});
