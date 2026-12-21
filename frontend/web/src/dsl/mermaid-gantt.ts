import type { StyleDefaults, XElement } from '../types';
import { mk, TINT } from '../templates/kit';
import { t, useI18n } from '../i18n';

/**
 * Mermaid Gantt charts as editable shapes: a row per task under its section, a bar from its start
 * to its end, a diamond for a milestone, an arrow for each `after` (and `until`), and a dashed line
 * for today. Mermaid's parser has already worked out every date, so this only places them.
 */

export interface GanttTask {
  id: string;
  task: string;
  section: string;
  start: Date;
  end: Date;
  milestone?: boolean;
  /** `vert`: a vertical marker line across the chart, not a row */
  vert?: boolean;
  crit?: boolean;
  done?: boolean;
  active?: boolean;
  /** tasks this one starts after (`after a b`) */
  after: string[];
  /** a task this one runs until (`until c`) */
  until?: string;
}

export interface GanttChart {
  title?: string;
  sections: string[];
  tasks: GanttTask[];
  /** Mermaid's `axisFormat`, a d3 time format such as `%b %d` */
  axisFormat?: string;
  /** `todayMarker off` hides the line for today */
  todayMarker?: string;
}

const INK = '#1e1e1e';
const MUTED = '#868e96';
const GRID = '#dee2e6';
const CRITICAL = '#e03131';
const SECTION = [TINT.blue, TINT.green, TINT.orange, TINT.purple, TINT.teal, TINT.yellow, TINT.red];

const DAY = 86_400_000;
const HOUR = 3_600_000;

/** Mermaid's task fields (`db.getTasks()`), as the converter reads them. */
interface MermaidTask {
  id: string;
  task: string;
  section?: string;
  startTime: Date;
  endTime: Date;
  milestone?: boolean;
  vert?: boolean;
  crit?: boolean;
  done?: boolean;
  active?: boolean;
  raw?: { startTime?: { startData?: string }; endTime?: { data?: string } };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function ganttFromDb(db: any, clean: (s: unknown) => string): GanttChart {
  const tasks = ((db.getTasks?.() ?? []) as MermaidTask[]).map((m): GanttTask => {
    const after = m.raw?.startTime?.startData?.match(/^after\s+(.+)$/)?.[1].trim().split(/\s+/) ?? [];
    const until = m.raw?.endTime?.data?.match(/^until\s+(\S+)/)?.[1];
    return {
      id: m.id,
      task: clean(m.task),
      section: clean(m.section ?? ''),
      start: new Date(m.startTime),
      end: new Date(m.endTime),
      milestone: !!m.milestone,
      vert: !!m.vert,
      crit: !!m.crit,
      done: !!m.done,
      active: !!m.active,
      after,
      until,
    };
  });
  const title = db.getDiagramTitle?.() as string | undefined;
  return {
    title: title ? clean(title) : undefined,
    sections: ((db.getSections?.() ?? []) as string[]).map(clean),
    tasks,
    axisFormat: (db.getAxisFormat?.() as string) || undefined,
    todayMarker: (db.getTodayMarker?.() as string) || undefined,
  };
}

/* ---------- the time axis ---------- */

const pad2 = (n: number) => String(n).padStart(2, '0');

/** A date in a d3 time format (the codes Gantt charts use; others are left as they are). */
export function formatDate(d: Date, format: string, locale?: string): string {
  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, o).format(d);
  return format.replace(/%([a-zA-Z%])/g, (all, c: string) => {
    switch (c) {
      case 'Y': return String(d.getFullYear());
      case 'y': return pad2(d.getFullYear() % 100);
      case 'm': return pad2(d.getMonth() + 1);
      case 'd': return pad2(d.getDate());
      case 'e': return String(d.getDate());
      case 'H': return pad2(d.getHours());
      case 'I': return pad2(d.getHours() % 12 || 12);
      case 'M': return pad2(d.getMinutes());
      case 'S': return pad2(d.getSeconds());
      case 'p': return d.getHours() < 12 ? 'AM' : 'PM';
      case 'b': return fmt({ month: 'short' });
      case 'B': return fmt({ month: 'long' });
      case 'a': return fmt({ weekday: 'short' });
      case 'A': return fmt({ weekday: 'long' });
      case 'j': return String(Math.floor((d.getTime() - new Date(d.getFullYear(), 0, 1).getTime()) / DAY) + 1);
      case '%': return '%';
      default: return all;
    }
  });
}

interface Tick {
  at: Date;
  label: string;
}

/** Ticks for the axis: no more than about a dozen, on round dates (hours, days, weeks, months, years). */
export function ganttTicks(from: Date, to: Date, axisFormat?: string, locale?: string): Tick[] {
  const span = to.getTime() - from.getTime();
  const fmt = (d: Date, o: Intl.DateTimeFormatOptions, f: string) => (axisFormat ? formatDate(d, axisFormat, locale) : new Intl.DateTimeFormat(locale, o).format(d)) || formatDate(d, f);
  const out: Tick[] = [];
  const push = (at: Date, o: Intl.DateTimeFormatOptions, f: string) => out.push({ at, label: fmt(at, o, f) });
  const hours = span <= 2 * DAY && [1, 2, 3, 6, 12].find((h) => span / (h * HOUR) <= 12);
  if (hours) {
    const d = new Date(from);
    d.setMinutes(0, 0, 0);
    if (d < from) d.setHours(d.getHours() + 1);
    for (; d <= to; d.setHours(d.getHours() + hours)) push(new Date(d), { hour: '2-digit', minute: '2-digit' }, '%H:%M');
    return out;
  }
  const days = [1, 2, 7, 14].find((n) => span / (n * DAY) <= 14);
  if (days) {
    const d = new Date(from.getFullYear(), from.getMonth(), from.getDate());
    if (d < from) d.setDate(d.getDate() + 1);
    // weeks start on a Monday, as Mermaid's axis does
    if (days >= 7) while (d.getDay() !== 1) d.setDate(d.getDate() + 1);
    for (; d <= to; d.setDate(d.getDate() + days)) push(new Date(d), { month: 'short', day: 'numeric' }, '%b %e');
    return out;
  }
  const months = [1, 3, 6].find((n) => span / (n * 30.4 * DAY) <= 14);
  if (months) {
    const d = new Date(from.getFullYear(), from.getMonth(), 1);
    if (d < from) d.setMonth(d.getMonth() + 1);
    while (d.getMonth() % months) d.setMonth(d.getMonth() + 1);
    for (; d <= to; d.setMonth(d.getMonth() + months)) push(new Date(d), { month: 'short', year: 'numeric' }, '%b %Y');
    return out;
  }
  const years = Math.max(1, Math.ceil(span / (365 * DAY) / 12));
  const d = new Date(from.getFullYear(), 0, 1);
  if (d < from) d.setFullYear(d.getFullYear() + 1);
  for (; d <= to; d.setFullYear(d.getFullYear() + years)) push(new Date(d), { year: 'numeric' }, '%Y');
  return out;
}

/* ---------- the chart ---------- */

/** About how wide a line of text is, to size the column of task names. */
const textW = (s: string, size: number) => s.length * size * 0.55;

export function ganttElements(chart: GanttChart, style: StyleDefaults, today: Date = new Date()): XElement[] {
  const h = mk(style);
  const rows = chart.tasks.filter((x) => !x.vert);
  if (!chart.tasks.length) return chart.title ? [h.text(0, 0, chart.title, 28)] : [];
  const first = new Date(Math.min(...chart.tasks.map((x) => x.start.getTime())));
  const to = new Date(Math.max(...chart.tasks.map((x) => Math.max(x.end.getTime(), x.start.getTime() + 1))));
  // a chart months long starts on the 1st, so its first month is labelled too (ganttTicks' months)
  const from = to.getTime() - first.getTime() > 196 * DAY ? new Date(first.getFullYear(), first.getMonth(), 1) : first;
  const span = Math.max(HOUR, to.getTime() - from.getTime());
  // about 1000 wide, with a day no narrower than 3 and no wider than 80
  const chartW = Math.min(80 * (span / DAY), Math.max(3 * (span / DAY), 1000));
  const xOf = (d: Date) => L + ((d.getTime() - from.getTime()) / span) * chartW;
  const L = Math.min(320, Math.max(180, ...rows.map((r) => textW(r.task, 16) + 40), ...chart.sections.map((s) => textW(s, 18) + 20)));
  const R = 48;
  const top = chart.title ? 90 : 40;

  // the sections in the order they first appear, then their tasks
  const order: string[] = [];
  for (const r of rows) if (!order.includes(r.section)) order.push(r.section);
  type Row = { section: string; index: number } | { task: GanttTask; index: number };
  const lines: Row[] = [];
  order.forEach((s, i) => {
    if (s) lines.push({ section: s, index: i });
    for (const task of rows.filter((r) => r.section === s)) lines.push({ task, index: i });
  });
  const bottom = top + lines.length * R;
  const right = L + chartW;

  const out: XElement[] = [];
  if (chart.title) out.push(h.text(0, 0, chart.title, 28));
  const locale = useI18n.getState().lang || undefined;
  for (const tick of ganttTicks(from, to, chart.axisFormat, locale)) {
    const x = xOf(tick.at);
    out.push(h.line([[x, top - 6], [x, bottom]], GRID, 'none', 1));
    out.push(h.textAt(x, top - 24, tick.label, 13, MUTED));
  }
  out.push(h.line([[0, top - 6], [right, top - 6]], GRID, 'none', 1), h.line([[0, bottom], [right, bottom]], GRID, 'none', 1));

  const bars = new Map<string, XElement>();
  lines.forEach((line, i) => {
    const y = top + i * R;
    const [stroke, fill] = SECTION[line.index % SECTION.length];
    if ('section' in line) {
      out.push(h.text(0, y + R / 2 - 12, line.section, 18, stroke));
      return;
    }
    const task = line.task;
    const name = h.text(order[line.index] ? 18 : 0, y + R / 2 - 11, task.task, 16, task.done ? MUTED : INK);
    out.push(name);
    if (task.milestone) {
      // Mermaid puts a milestone halfway through its (usually zero) length
      const x = (xOf(task.start) + xOf(task.end)) / 2;
      const d = h.shape('diamond', x - 15, y + R / 2 - 15, 30, 30, '', { bg: task.crit ? CRITICAL : stroke, stroke: task.crit ? CRITICAL : stroke });
      bars.set(task.id, d);
      out.push(d);
      return;
    }
    const x0 = xOf(task.start);
    const w = Math.max(8, xOf(task.end) - x0);
    const bar = h.shape('rectangle', x0, y + 10, w, R - 20, '', {
      bg: task.done ? TINT.gray[1] : task.active ? stroke : fill,
      stroke: task.crit ? CRITICAL : task.done ? MUTED : stroke,
      strokeWidth: task.crit ? 3 : 2,
      roundness: true,
      opacity: task.active ? 70 : undefined,
    });
    bars.set(task.id, bar);
    out.push(bar);
  });

  // dependencies: from the end of the task waited for to the start of the one that waits
  // down from just inside the end of the bar, then across into the start of the next: no loop
  // back when one task starts the moment the other ends
  const dep = (a: XElement, b: XElement) => {
    const link = h.link(a, b, 'arrow', '#495057', '', 'elbow');
    const along = a.type === 'diamond' ? 0.5 : Math.max(0.5, (a.width - 10) / a.width);
    return { ...link, startBinding: { elementId: a.id, anchor: [along, 1] as [number, number] }, endBinding: { elementId: b.id, anchor: [0, 0.5] as [number, number] } };
  };
  for (const task of rows) {
    const b = bars.get(task.id);
    if (!b) continue;
    for (const id of task.after) {
      const a = bars.get(id);
      if (a && a !== b) out.push(dep(a, b));
    }
    const u = task.until && bars.get(task.until);
    if (u && u !== b) out.push(dep(b, u));
  }

  // markers (`vert`) and today: lines across the chart
  for (const v of chart.tasks.filter((x) => x.vert)) {
    const x = xOf(v.start);
    out.push(h.line([[x, top - 10], [x, bottom + 6]], TINT.purple[0], 'none', 2, 'dashed'), h.textAt(x, bottom + 26, v.task, 14, TINT.purple[0]));
  }
  if (chart.todayMarker !== 'off' && today >= from && today <= to) {
    const x = xOf(today);
    out.push(h.line([[x, top - 10], [x, bottom + 6]], CRITICAL, 'none', 2, 'dashed'), h.textAt(x, bottom + 26, t('code.ganttToday'), 14, CRITICAL));
  }
  return out;
}
