import { describe, expect, it } from 'vitest';
import { fitBox } from './fitInViewport';

const phone = { left: 0, top: 0, right: 375, bottom: 812 };
const box = (left: number, top: number, width: number, height: number) => ({ left, top, right: left + width, bottom: top + height });

describe('fitBox', () => {
  it('leaves a popover that fits alone', () => {
    expect(fitBox(box(20, 60, 260, 300), phone)).toEqual({ dx: 0, dy: 0, maxHeight: null });
  });

  it('pulls a menu that runs off the end edge back inside, with a margin', () => {
    // the help menu: opens from a button near the end of the bottom bar
    const { dx, dy } = fitBox(box(246, 516, 240, 238), phone);
    expect(246 + dx + 240).toBe(375 - 8);
    expect(dy).toBe(0);
  });

  it('pulls a menu that runs off the start edge back inside', () => {
    expect(fitBox(box(-111, 516, 240, 238), phone).dx).toBe(119);
  });

  it('keeps clear of the safe areas it is given', () => {
    const notch = { left: 47, top: 0, right: 812 - 47, bottom: 375 - 21 };
    const { dx, dy } = fitBox(box(700, 250, 200, 120), notch);
    expect(700 + dx + 200).toBe(812 - 47 - 8);
    expect(250 + dy + 120).toBe(375 - 21 - 8);
  });

  it('caps a dropdown that is too long for the room below it, so it scrolls', () => {
    const r = fitBox(box(16, 60, 260, 1000), phone);
    expect(r.dy).toBe(0);
    expect(r.maxHeight).toBe(812 - 8 - 60);
  });

  it('moves a short popover up rather than squeezing it into a sliver', () => {
    const r = fitBox(box(100, 760, 200, 180), phone);
    expect(r.maxHeight).toBeNull();
    expect(760 + r.dy + 180).toBe(812 - 8);
  });

  it('trims an upward menu from the top, keeping its foot by its button', () => {
    const r = fitBox(box(16, -200, 240, 900), phone);
    expect(r.maxHeight).toBe(700 - 8);
    expect(r.dy).toBe(0);
  });

  it('caps a popover taller than the whole screen to the screen', () => {
    const short = { left: 0, top: 0, right: 812, bottom: 375 };
    const r = fitBox(box(100, 300, 200, 600), short);
    expect(r.maxHeight).toBe(375 - 16);
    expect(300 + r.dy).toBe(8);
  });

  it('starts a too-wide popover at the start edge, which is the right in right-to-left', () => {
    expect(fitBox(box(0, 10, 400, 100), { left: 0, top: 0, right: 320, bottom: 568 }).dx).toBe(8);
    const rtl = fitBox(box(0, 10, 400, 100), { left: 0, top: 0, right: 320, bottom: 568 }, 8, true);
    expect(0 + rtl.dx + 400).toBe(312);
  });
});
