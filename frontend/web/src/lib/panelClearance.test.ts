import { describe, expect, it } from 'vitest';
import { panelClearance, type ScreenRect } from './panelClearance';

const rect = (left: number, top: number, w: number, h: number): ScreenRect => ({ left, top, right: left + w, bottom: top + h });

// a 1280×800 window with the top bar's foot at 72 and the bottom bar's top at 744
const screen: ScreenRect = { left: 0, top: 72, right: 1280, bottom: 744 };
// the desktop side panel: 264 wide at the left edge, from below the bar almost to the bottom
const side = rect(16, 72, 264, 660);

describe('panelClearance', () => {
  it('leaves a selection that is clear of the panel alone', () => {
    expect(panelClearance(rect(400, 200, 100, 100), side, screen)).toBeNull();
    // touching the panel's edge is not under it
    expect(panelClearance(rect(280, 200, 100, 100), side, screen)).toBeNull();
  });

  it('moves a selection under the side panel just past its edge, with the margin', () => {
    expect(panelClearance(rect(100, 300, 200, 200), side, screen)).toEqual({ dx: 280 + 16 - 100, dy: 0 });
    // only partly under it: a smaller nudge
    expect(panelClearance(rect(250, 300, 100, 100), side, screen)).toEqual({ dx: 46, dy: 0 });
  });

  it('brings in a selection that is partly off the left edge too', () => {
    expect(panelClearance(rect(-80, 300, 200, 100), side, screen)).toEqual({ dx: 376, dy: 0 });
  });

  it('honours a custom margin', () => {
    expect(panelClearance(rect(100, 300, 50, 50), side, screen, 40)).toEqual({ dx: 220, dy: 0 });
  });

  it("goes below a short panel when that's the shorter way", () => {
    const short = rect(16, 72, 264, 200);
    expect(panelClearance(rect(40, 250, 100, 60), short, screen)).toEqual({ dx: 0, dy: 272 + 16 - 250 });
  });

  it('pulls a selection out from under the top bar on the way past the panel (short screens)', () => {
    const shortScreen: ScreenRect = { left: 0, top: 72, right: 1280, bottom: 500 };
    const tall = rect(16, 72, 264, 420);
    // its top is hidden under the bar: it moves right and down into view
    expect(panelClearance(rect(100, 40, 120, 100), tall, shortScreen)).toEqual({ dx: 196, dy: 72 + 16 - 40 });
  });

  it("doesn't move a selection too wide to show beside the panel", () => {
    expect(panelClearance(rect(100, 300, 1100, 100), side, screen)).toBeNull();
  });

  it('mirrors for a panel on the right (right-to-left layouts)', () => {
    const rtl = rect(1000, 72, 264, 660);
    expect(panelClearance(rect(1100, 300, 100, 100), rtl, screen)).toEqual({ dx: 1000 - 16 - 1200, dy: 0 });
  });

  describe('bottom sheet (phones and tablets)', () => {
    // a 390×844 phone: bar foot at 72, bottom bar at 780; the sheet spans the width above it
    const phone: ScreenRect = { left: 0, top: 72, right: 390, bottom: 780 };
    const sheet = rect(12, 400, 366, 372);

    it('moves the selection up above the sheet', () => {
      expect(panelClearance(rect(100, 500, 120, 80), sheet, phone)).toEqual({ dx: 0, dy: 400 - 16 - 580 });
    });

    it('leaves a selection above the sheet alone', () => {
      expect(panelClearance(rect(100, 200, 120, 80), sheet, phone)).toBeNull();
    });

    it("doesn't move a selection too tall for the space above the sheet", () => {
      expect(panelClearance(rect(100, 150, 120, 400), sheet, phone)).toBeNull();
    });

    it('can step sideways off a narrow centred sheet on a tablet', () => {
      const tablet: ScreenRect = { left: 0, top: 72, right: 1024, bottom: 700 };
      const centred = rect(232, 300, 560, 380);
      // a selection just past the sheet's left edge: sideways is shorter than up
      expect(panelClearance(rect(200, 500, 60, 60), centred, tablet)).toEqual({ dx: 232 - 16 - 260, dy: 0 });
    });
  });
});
