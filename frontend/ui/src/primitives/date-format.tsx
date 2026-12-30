import * as React from 'react';
import { useUiT } from '../i18n/useUiT';
import { datePattern, usesTwelveHours, type DatePattern } from './date-time';

export interface DateFormatPreference {
    /** `MM/DD/YYYY`, `DD/MM/YYYY`, `YYYY-MM-DD` or `DD MMM YYYY`. The locale's order without one. */
    dateFormat?: string;
    /** The locale's clock without one. */
    timeFormat?: '12h' | '24h';
}

const DateFormatContext = React.createContext<DateFormatPreference>({});

/**
 * How this person writes dates and times, for every picker inside.
 *
 * A product that lets somebody choose `DD/MM/YYYY` prints it in its tables, and
 * a field beside one that read `03/04` the other way round would be a wrong
 * date nobody could see. Without this, the pickers follow the language.
 */
export function DateFormatProvider({
    dateFormat,
    timeFormat,
    children,
}: DateFormatPreference & { children: React.ReactNode }) {
    const value = React.useMemo(() => ({ dateFormat, timeFormat }), [dateFormat, timeFormat]);

    return <DateFormatContext.Provider value={value}>{children}</DateFormatContext.Provider>;
}

export function useDateFormat(): { locale: string | undefined; pattern: DatePattern; twelve: boolean } {
    const { locale } = useUiT();
    const { dateFormat, timeFormat } = React.useContext(DateFormatContext);

    return React.useMemo(
        () => ({
            locale,
            pattern: datePattern(locale, dateFormat),
            twelve: timeFormat ? timeFormat === '12h' : usesTwelveHours(locale),
        }),
        [locale, dateFormat, timeFormat],
    );
}
