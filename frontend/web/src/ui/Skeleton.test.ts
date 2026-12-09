import { act, createElement, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LoadingRegion, Skeleton, SkeletonCard, SkeletonGrid, SkeletonLine, SkeletonLines } from './Skeleton';
import { SKELETON_DELAY, useDelayed, useLoading } from './skeleton/useLoading';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
const render = (node: ReactNode) => act(() => root.render(node));
const announcer = () => document.getElementById('a11y-announcer')?.textContent?.trim() ?? '';
/** Advances fake time inside act, so React sees the state the timers set. */
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

beforeEach(() => {
  vi.useFakeTimers();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  document.getElementById('a11y-announcer')?.replaceChildren();
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe('skeleton shapes', () => {
  it('are hidden from assistive technology and take the size and rounding they are given', async () => {
    await render(createElement(Skeleton, { width: 40, height: '2em', radius: 8, className: 'x' }));
    const el = host.querySelector<HTMLElement>('.skeleton')!;
    expect(el.getAttribute('aria-hidden')).toBe('true');
    expect(el.className).toBe('skeleton x');
    expect(el.style.width).toBe('40px');
    expect(el.style.height).toBe('2em');
    expect(el.style.borderRadius).toBe('8px');
  });

  it('build lines, paragraphs, cards and grids out of hidden shapes', async () => {
    await render(
      createElement('div', null, [
        createElement(SkeletonLine, { key: 1, width: '50%' }),
        createElement(SkeletonLines, { key: 2, widths: ['90%', '40%'] }),
        createElement(SkeletonCard, { key: 3, mediaHeight: 120 }),
        createElement(SkeletonGrid, { key: 4, count: 6, className: 'icon-grid', cellClassName: 'icon-cell' }),
      ]),
    );
    expect(host.querySelector<HTMLElement>('.skeleton-line')!.style.width).toBe('50%');
    expect(host.querySelectorAll('.skeleton-lines .skeleton-line')).toHaveLength(2);
    expect(host.querySelector<HTMLElement>('.skeleton-card .skeleton-block')!.style.height).toBe('120px');
    const grid = host.querySelector('.skeleton-grid.icon-grid')!;
    expect(grid.querySelectorAll('.skeleton.icon-cell')).toHaveLength(6);
    // every shape is either hidden itself or inside a hidden wrapper
    for (const el of host.querySelectorAll('.skeleton')) expect(el.closest('[aria-hidden="true"]')).not.toBeNull();
  });
});

describe('useDelayed', () => {
  function Probe({ active, delay }: { active: boolean; delay?: number }) {
    return createElement('span', null, String(useDelayed(active, delay)));
  }

  it('turns on only after the delay, and off at once', async () => {
    await render(createElement(Probe, { active: true }));
    expect(host.textContent).toBe('false');
    await wait(SKELETON_DELAY - 1);
    expect(host.textContent).toBe('false');
    await wait(1);
    expect(host.textContent).toBe('true');
    await render(createElement(Probe, { active: false }));
    expect(host.textContent).toBe('false');
  });

  it('never turns on for a load shorter than the delay', async () => {
    await render(createElement(Probe, { active: true }));
    await wait(100);
    await render(createElement(Probe, { active: false }));
    await wait(500);
    expect(host.textContent).toBe('false');
  });

  it('defaults to 150ms', () => {
    expect(SKELETON_DELAY).toBe(150);
  });
});

describe('LoadingRegion', () => {
  it('is aria-busy while loading and announces its label once, after the delay', async () => {
    await render(createElement(LoadingRegion, { label: 'Loading templates', busy: true, className: 'tpl-grid' }, createElement(Skeleton)));
    const region = host.querySelector('.tpl-grid')!;
    expect(region.getAttribute('aria-busy')).toBe('true');
    await wait(SKELETON_DELAY - 1);
    await wait(0);
    expect(announcer()).toBe('');
    await wait(1);
    // the live region merges messages for 120ms before it speaks
    await wait(120);
    expect(announcer()).toBe('Loading templates');

    // still loading: no second announcement
    document.getElementById('a11y-announcer')!.textContent = '';
    await wait(2000);
    expect(announcer()).toBe('');

    await render(createElement(LoadingRegion, { label: 'Loading templates', busy: false, className: 'tpl-grid' }, 'done'));
    expect(region.hasAttribute('aria-busy')).toBe(false);
  });

  it('says nothing when the load is fast', async () => {
    await render(createElement(LoadingRegion, { label: 'Loading icons', busy: true }));
    await wait(50);
    await render(createElement(LoadingRegion, { label: 'Loading icons', busy: false }));
    await wait(1000);
    expect(announcer()).toBe('');
  });

  it('is busy while any loader inside it is loading', async () => {
    function Thumb({ loading }: { loading: boolean }) {
      useLoading(loading);
      return null;
    }
    const tree = (a: boolean, b: boolean) =>
      createElement(LoadingRegion, { label: 'Loading board previews', as: 'section' }, [createElement(Thumb, { key: 'a', loading: a }), createElement(Thumb, { key: 'b', loading: b })]);

    await render(tree(false, false));
    const region = host.querySelector('section')!;
    expect(region.hasAttribute('aria-busy')).toBe(false);
    await render(tree(true, true));
    expect(region.getAttribute('aria-busy')).toBe('true');
    await render(tree(false, true));
    expect(region.getAttribute('aria-busy')).toBe('true');
    await wait(SKELETON_DELAY);
    await wait(120);
    expect(announcer()).toBe('Loading board previews');
    await render(tree(false, false));
    expect(region.hasAttribute('aria-busy')).toBe(false);
  });
});
