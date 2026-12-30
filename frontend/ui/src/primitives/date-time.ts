/**
 * Turning dates into strings and back, without going through UTC.
 *
 * Shared by every picker here so one arrangement governs all of them: a value
 * is always a string, because that is what a form holds and what an API takes,
 * and a `Date` exists only for as long as the calendar needs one.
 *
 * <b>Local noon, never midnight.</b> A date picked in New York and stored as
 * `2026-03-14T00:00:00Z` reads as the 13th anywhere west of London. Noon
 * survives a shift in either direction, which is the oldest bug in date
 * handling and the reason none of these functions touch `toISOString`.
 */

/** What a picker is asking for. */
export type DateMode =
    /** A day. `yyyy-MM-dd`. */
    | 'date'
    /** A day and a time. `yyyy-MM-ddTHH:mm`. */
    | 'datetime'
    /** A time of day, with no date at all. `HH:mm`. */
    | 'time';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;

/** The date half of a value, or empty. */
export function datePart(value: string): string {
    return value.slice(0, 10);
}

/** The time half of a value, or empty. */
export function timePart(value: string): string {
    if (TIME.test(value)) return value;

    return DATE_TIME.test(value) ? value.slice(11, 16) : '';
}

/** A value to a local `Date`, or undefined when it is not one. */
export function parse(value: string, mode: DateMode = 'date'): Date | undefined {
    if (mode === 'time') {
        if (!TIME.test(value)) return undefined;

        const [hour, minute] = value.split(':').map(Number);

        // 25:70 matches the shape and would roll into the next day.
        if (hour! > 23 || minute! > 59) return undefined;

        const today = new Date();
        today.setHours(hour!, minute!, 0, 0);

        return today;
    }

    const day = datePart(value);
    if (!DATE.test(day)) return undefined;

    const [year, month, date] = day.split('-').map(Number);
    const time = timePart(value);
    const [hour, minute] = time ? time.split(':').map(Number) : [12, 0];

    const parsed = new Date(year!, month! - 1, date!, hour!, minute!);

    if (Number.isNaN(parsed.getTime())) return undefined;

    // `new Date` rolls an impossible component over rather than refusing:
    // 2026-13-45 becomes 14 February 2027, which matches the shape, is a valid
    // Date, and is not the date anybody wrote. Checking the components back out
    // is the only way to tell a real date from one that was silently corrected.
    if (parsed.getFullYear() !== year || parsed.getMonth() !== month! - 1 || parsed.getDate() !== date)
        return undefined;

    return parsed;
}

/** A local `Date` back to `yyyy-MM-dd`. */
export function serialiseDate(date: Date): string {
    const month = `${date.getMonth() + 1}`.padStart(2, '0');
    const day = `${date.getDate()}`.padStart(2, '0');

    return `${date.getFullYear()}-${month}-${day}`;
}

/** A local `Date` to `HH:mm`. */
export function serialiseTime(date: Date): string {
    return `${`${date.getHours()}`.padStart(2, '0')}:${`${date.getMinutes()}`.padStart(2, '0')}`;
}

/**
 * A day and a time into one value, in whatever shape the mode asks for.
 *
 * A datetime with no time yet takes midnight rather than refusing: somebody
 * picking a day first and a time second should get a usable value in between,
 * and the field shows the time it chose rather than hiding it.
 */
export function compose(mode: DateMode, day: string, time: string): string {
    if (mode === 'time') return time;
    if (!day) return '';
    if (mode === 'date') return day;

    return `${day}T${time || '00:00'}`;
}

/**
 * How a value reads in a sentence, in the reader's own locale.
 *
 * `locale` is the active `LocaleProvider`'s; without one, the browser's. Read
 * off the clock face in UTC, so an hour the reader's zone skips in spring is
 * still shown as the hour that was written.
 */
export function formatValue(value: string, mode: DateMode, locale?: string): string {
    if (!parse(value, mode)) return '';

    const time = timePart(value);
    if (mode === 'time')
        return onTheClock(locale, { hour: '2-digit', minute: '2-digit' }, '1970-01-01', time);

    const day = onTheClock(locale, { day: 'numeric', month: 'long', year: 'numeric' }, datePart(value));
    if (mode === 'date') return day;

    return `${day}, ${onTheClock(locale, { hour: '2-digit', minute: '2-digit' }, '1970-01-01', time)}`;
}

function onTheClock(
    locale: string | undefined,
    options: Intl.DateTimeFormatOptions,
    day: string,
    time = '12:00',
): string {
    return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(
        new Date(`${day}T${time || '00:00'}:00Z`),
    );
}

type DateField = 'day' | 'month' | 'year';

/** How a date is typed: which part comes first, and what stands between them. */
export interface DatePattern {
    order: DateField[];
    separator: string;
}

/**
 * The order a person writes a date in.
 *
 * Their own choice when the product has one (`DD/MM/YYYY`), or else their
 * locale's. A format that spells the month out is typed as its numbers.
 */
export function datePattern(locale?: string, format?: string): DatePattern {
    if (format) {
        const at = { day: format.indexOf('D'), month: format.indexOf('M'), year: format.indexOf('Y') };
        const order = (Object.keys(at) as DateField[]).sort((a, b) => at[a] - at[b]);

        return { order, separator: /[/.-]/.exec(format)?.[0] ?? '/' };
    }

    const parts = new Intl.DateTimeFormat(locale, {
        calendar: 'gregory',
        numberingSystem: 'latn',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        timeZone: 'UTC',
    }).formatToParts(0);

    return {
        order: parts.map((p) => p.type).filter((type): type is DateField => /^(day|month|year)$/.test(type)),
        separator: /[/.-]/.exec(parts.find((p) => p.type === 'literal')?.value ?? '')?.[0] ?? '/',
    };
}

/** `yyyy-MM-dd` as the pattern writes it, or empty. */
export function writeDate(value: string, { order, separator }: DatePattern): string {
    if (!parse(value)) return '';
    const [year, month, day] = datePart(value).split('-');
    const parts = { year, month, day };

    return order.map((part) => parts[part]).join(separator);
}

/**
 * What somebody typed, as `yyyy-MM-dd`, or undefined while it is not a date.
 *
 * `yyyy-MM-dd` is always understood: it is what a browser fills in for a saved
 * birthday, and what is pasted out of a spreadsheet. `finished` is for when
 * they have left the field, and lets a two-digit year stand for a whole one.
 */
export function readDate(text: string, { order }: DatePattern, finished = false): string | undefined {
    const typed = text.trim();
    let parts: string[];
    let as = order;

    if (/^\d{4}\D\d{1,2}\D\d{1,2}$/.test(typed)) {
        parts = typed.split(/\D/);
        as = ['year', 'month', 'day'];
    } else if (/^\d{8}$/.test(typed)) {
        let at = 0;
        parts = order.map((part) => typed.slice(at, (at += part === 'year' ? 4 : 2)));
    } else {
        parts = typed.split(/[\s/.,-]+/).filter(Boolean);
    }
    if (parts.length !== 3 || !parts.every((part) => /^\d+$/.test(part))) return undefined;

    const of = (part: DateField) => parts[as.indexOf(part)]!;
    let year = of('year');
    if (finished && year.length === 2) {
        const now = new Date().getFullYear();
        const near = Math.floor(now / 100) * 100 + Number(year);
        // '91' is a birth year and '31' a maturity: the same reach forward as the calendar's.
        year = `${near > now + 10 ? near - 100 : near}`;
    }
    if (!/^[1-9]\d{3}$/.test(year) || of('month').length > 2 || of('day').length > 2) return undefined;

    const value = `${year}-${of('month').padStart(2, '0')}-${of('day').padStart(2, '0')}`;

    return parse(value) ? value : undefined;
}

/**
 * Puts the separators in as somebody types digits, because a phone's number
 * pad has none. Only ever adds to the end, so correcting the middle of a date
 * or deleting is left alone.
 */
export function punctuateDate(text: string, before: string, { order, separator }: DatePattern): string {
    if (text.length !== before.length + 1 || !text.startsWith(before)) return text;
    const typed = before.split(separator);
    const tooBig = (part: DateField | undefined, digits: string) =>
        part !== 'year' && Number(digits) > (part === 'month' ? 12 : 31);

    if (/\D$/.test(text)) {
        // `20/27` and then a dash: they are writing 2027-01-05, year first.
        if (typed.length === 2 && tooBig(order[1], typed[1]!)) return `${typed.join('')}-`;
        // Typed the separator that was just put in for them.
        return before.endsWith(separator) ? before : text;
    }

    const groups = text.split(separator);
    const part = order[groups.length - 1];
    if (!part || groups.length === order.length || /\D/.test(groups.join(''))) return text;

    const last = groups.at(-1)!;
    return last.length === (part === 'year' ? 4 : 2) && !tooBig(part, last) ? text + separator : text;
}

/** Whether this locale's clock runs to twelve. */
export function usesTwelveHours(locale?: string): boolean {
    return new Intl.DateTimeFormat(locale, { hour: 'numeric' }).resolvedOptions().hour12 ?? false;
}

/** `HH:mm` as it is read off a clock: `5:00 PM`, or `17:00`. */
export function writeTime(value: string, locale: string | undefined, twelve: boolean): string {
    if (!parse(value, 'time')) return '';
    if (!twelve) return value;

    return onTheClock(
        locale,
        { hour: 'numeric', minute: '2-digit', hour12: true, numberingSystem: 'latn' },
        '1970-01-01',
        value,
    );
}

/**
 * What somebody typed, as `HH:mm`: `17:00`, `1700`, `5pm`, `5:00 p. m.`
 *
 * An hour on its own, or four digits run together, waits for `finished`,
 * because it is also the start of a longer time.
 */
export function readTime(text: string, locale?: string, finished = false): string | undefined {
    const plain = (words: string) => words.toLocaleLowerCase(locale).replace(/[\s.\u200e\u200f]/g, '');
    const typed = text.trim().replace(/(\d)[.h](?=\d)/i, '$1:');
    const [, hours, minutes, rest] = /^(\d{1,2}?):?(\d{2})?(?!\d)(.*)$/s.exec(typed) ?? [];
    if (!hours) return undefined;

    const suffix = plain(rest ?? '');
    if (!suffix && !finished && !/^\d{1,2}:\d{2}$/.test(typed)) return undefined;

    let hour = Number(hours);
    if (suffix) {
        const half = (at: string) =>
            plain(
                new Intl.DateTimeFormat(locale, { hour: 'numeric', hour12: true, timeZone: 'UTC' })
                    .formatToParts(new Date(`1970-01-01T${at}:00Z`))
                    .find((part) => part.type === 'dayPeriod')?.value ?? '',
            );
        const after = suffix === 'p' || suffix === 'pm' || suffix === half('13:00');
        const before = suffix === 'a' || suffix === 'am' || suffix === half('01:00');
        if (!after && !before) return undefined;
        if (hour <= 12) hour = (hour % 12) + (after ? 12 : 0);
        else if (before) return undefined;
    }

    const value = `${`${hour}`.padStart(2, '0')}:${minutes ?? '00'}`;

    return parse(value, 'time') ? value : undefined;
}

/** The day the reader's week starts on, 0 for Sunday, where the runtime knows. */
export function weekStart(locale?: string): 0 | 1 | 2 | 3 | 4 | 5 | 6 | undefined {
    try {
        const known = new Intl.Locale(locale ?? navigator.language) as Intl.Locale & {
            getWeekInfo?: () => { firstDay: number };
            weekInfo?: { firstDay: number };
        };
        const first = (known.getWeekInfo?.() ?? known.weekInfo)?.firstDay;

        return first === undefined ? undefined : ((first % 7) as 0 | 1 | 2 | 3 | 4 | 5 | 6);
    } catch {
        return undefined;
    }
}

/**
 * The years a dropdown offers when nothing said.
 *
 * <b>A hundred back and ten forward.</b> The caption that steps one month per
 * click is unusable for a date of birth — four hundred clicks, or the field
 * stays empty — and a dropdown needs a range to populate. Without bounds the
 * library falls back to the stepping caption, so leaving this to the caller
 * means most fields get the unusable one.
 *
 * Wide enough for a date of birth and a thirty-year maturity; a caller who
 * knows better passes `min` and `max` and gets exactly those.
 */
export function defaultYearRange(today = new Date()): { start: Date; end: Date } {
    return {
        start: new Date(today.getFullYear() - 100, 0, 1, 12),
        end: new Date(today.getFullYear() + 10, 11, 31, 12),
    };
}
