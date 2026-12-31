import * as React from 'react';
import { Button } from './button';
import { Calendar } from './calendar';
import { Popover, PopoverContent } from './popover';
import { cn } from '../lib/cn';
import { useUiT } from '../i18n/useUiT';
import {
    DayInput,
    FieldBox,
    FieldProblem,
    OpenButton,
    TimeInput,
    TimeList,
    withinLimits,
} from './date-field';
import {
    compose,
    datePart,
    defaultYearRange,
    parse,
    serialiseDate,
    serialiseTime,
    timePart,
    type DateMode,
} from './date-time';

export interface DatePickerProps {
    /**
     * The value, in the shape <see cref="mode"/> implies: `yyyy-MM-dd`,
     * `yyyy-MM-ddTHH:mm`, or `HH:mm`. Empty for nothing chosen.
     */
    value: string;
    onChange: (value: string) => void;

    /**
     * The value once somebody has finished with it: they picked, cleared, or
     * left the field having changed it. For a form that saves as it is filled
     * in, where `onChange` would save every date passed through on the way.
     */
    onCommit?: (value: string) => void;

    /**
     * What is being asked for.
     *
     * <b>The control follows the field, not the other way round.</b> A field
     * that wants a time shows a clock and no grid; one that wants both shows
     * both. Defaults to a plain date, which is what most fields want.
     */
    mode?: DateMode;

    /**
     * The time a day takes when none has been given, in `datetime` mode:
     * `17:00` for a bill due by the end of a working day. Midnight without it.
     */
    defaultTime?: string;

    id?: string;
    /** In place of the format, `DD/MM/YYYY`, that an empty field shows. */
    placeholder?: string;
    /** Dates before this cannot be chosen. `yyyy-MM-dd`. */
    min?: string;
    /** Dates after this cannot be chosen. `yyyy-MM-dd`. */
    max?: string;
    /** Days inside the bounds that still cannot be chosen: a bank holiday, a full one. */
    isDateUnavailable?: (day: string) => boolean;

    /**
     * Pass on a day typed outside `min` and `max` rather than refusing it here,
     * for a screen that says why in its own words: "this loan was disbursed on
     * the 1st". The screen must then check it.
     */
    allowOutOfRange?: boolean;

    /**
     * Month and year as dropdowns rather than one month per click.
     *
     * <b>Dropdowns by default</b>, which is a change from stepping. A caption
     * that advances a month per click is four hundred clicks to a date of
     * birth, and the person gives up and leaves the field empty. Where `min`
     * and `max` are not given the range is a hundred years back and ten
     * forward, which covers a date of birth and a thirty-year maturity.
     */
    captionLayout?: 'label' | 'dropdown';

    /**
     * Whether to offer a jump to today.
     *
     * On by default. It is the most common destination in any calendar and the
     * one furthest away when the grid has been scrolled into the past.
     */
    showToday?: boolean;

    disabled?: boolean;
    required?: boolean;
    /** `bday` for the person's own date of birth, so a browser can fill it in. */
    autoComplete?: string;
    onBlur?: () => void;
    'aria-label'?: string;
    'aria-labelledby'?: string;
    'aria-invalid'?: boolean;
    'aria-describedby'?: string;
    className?: string;
}

/**
 * A date, a time, or both: typed, or picked from a calendar.
 *
 * <b>Replaces `<input type="date">`, which is the browser's control and not
 * ours.</b> Chrome draws a grey calendar in the operating system's typography
 * with its own idea of the accent colour; Safari draws something else; Firefox
 * draws a third thing. On a page where every other control is themed, the one
 * that is not looks broken rather than native.
 *
 * <b>The value stays a string.</b> That is what the form state holds, what the
 * API takes, and what the native input gave — so this is a swap at the call
 * site rather than a migration, and nothing downstream learns about `Date`.
 *
 * It never gives a date outside `min` and `max`, unless it is told to. One that is typed is refused
 * in words under the field, and holds back the form around it.
 */
export function DatePicker({
    value,
    onChange,
    onCommit,
    mode = 'date',
    defaultTime = '',
    id,
    placeholder,
    min,
    max,
    isDateUnavailable,
    allowOutOfRange,
    captionLayout = 'dropdown',
    showToday = true,
    disabled,
    required,
    autoComplete,
    onBlur,
    className,
    ...aria
}: DatePickerProps) {
    const [open, setOpen] = React.useState(false);
    const [problem, setProblem] = React.useState<string | null>(null);
    // A time typed before its day, which is not yet a value.
    const [early, setEarly] = React.useState('');
    const problemId = React.useId();
    const { t } = useUiT();

    const day = mode === 'time' ? '' : datePart(value);
    const time = timePart(value) || (day ? '' : early);
    const limits = { min, max, isDateUnavailable };
    const years = React.useMemo(() => defaultYearRange(), []);

    const pick = (next: string) => {
        onChange(next);
        onCommit?.(next);
    };

    const now = new Date();
    const today = serialiseDate(now);

    const invalid = aria['aria-invalid'] || problem !== null;
    const shared = {
        disabled,
        required,
        onProblem: setProblem,
        onOpen: () => setOpen(true),
        onBlur: onBlur && (() => onBlur()),
        'aria-invalid': invalid || undefined,
        'aria-describedby':
            [aria['aria-describedby'], problem && problemId].filter(Boolean).join(' ') || undefined,
    };
    const named = { id, 'aria-label': aria['aria-label'], 'aria-labelledby': aria['aria-labelledby'] };

    return (
        // Modal, so that inside a dialog the list of times scrolls: the
        // dialog holds the wheel for everything that is not its own.
        <Popover modal open={open} onOpenChange={setOpen}>
            <FieldBox className={className} invalid={invalid} disabled={disabled}>
                {mode !== 'time' && (
                    <DayInput
                        {...shared}
                        {...named}
                        {...(!allowOutOfRange && limits)}
                        placeholder={placeholder}
                        autoComplete={autoComplete}
                        value={day}
                        onChange={(next) => onChange(compose(mode, next, time || defaultTime))}
                        onCommit={onCommit && ((next) => onCommit(compose(mode, next, time || defaultTime)))}
                    />
                )}
                {mode !== 'date' && (
                    <TimeInput
                        {...shared}
                        {...(mode === 'time' ? named : { 'aria-label': t('datePicker.time') })}
                        placeholder={mode === 'time' ? placeholder : undefined}
                        className={
                            mode === 'datetime' ? 'max-w-[4.75rem] border-l border-border pl-2' : undefined
                        }
                        value={time}
                        onChange={(next) => {
                            setEarly(next);
                            if (mode === 'time' || day) onChange(compose(mode, day, next));
                        }}
                        onCommit={
                            onCommit &&
                            ((next) => {
                                if (mode === 'time' || day) onCommit(compose(mode, day, next));
                            })
                        }
                    />
                )}
                <OpenButton
                    kind={mode === 'time' ? 'clock' : 'calendar'}
                    label={mode === 'time' ? t('datePicker.openTimes') : t('datePicker.openCalendar')}
                    disabled={disabled}
                />
            </FieldBox>
            <FieldProblem id={problemId}>{problem}</FieldProblem>

            <PopoverContent
                className="w-auto p-0"
                align="start"
                collisionPadding={8}
                aria-label={mode === 'time' ? t('datePicker.pickTime') : t('datePicker.pickDate')}
            >
                <div className={cn(mode === 'datetime' && 'flex max-sm:flex-col')}>
                    {mode !== 'time' && (
                        <Calendar
                            mode="single"
                            selected={parse(day)}
                            // An empty field opens at the newest date it will accept
                            // rather than at today. For a range that ends in the
                            // past — a date of birth — today is not a month the
                            // calendar can even show, and opening there means
                            // arriving on a grid where every day is disabled.
                            defaultMonth={parse(day) ?? parse(openingDay(today, min, max))}
                            captionLayout={captionLayout}
                            startMonth={min ? parse(min) : years.start}
                            endMonth={max ? parse(max) : years.end}
                            disabled={(date) => !withinLimits(serialiseDate(date), limits)}
                            onSelect={(picked) => {
                                pick(picked ? compose(mode, serialiseDate(picked), time || defaultTime) : '');

                                // Closed on choosing, because a single date is a
                                // complete answer and leaving it open makes the
                                // person dismiss a panel they have finished with.
                                // A datetime is not complete until the time is set.
                                if (picked && mode === 'date') setOpen(false);
                            }}
                            autoFocus
                        />
                    )}
                    {mode !== 'date' && (
                        <TimeList
                            value={time}
                            autoFocus={mode === 'time'}
                            className={
                                mode === 'time'
                                    ? 'h-64 min-w-32'
                                    : // As tall as the grid beside it, whichever month that is.
                                      'h-28 border-t sm:h-auto sm:min-h-full sm:w-28 sm:border-t-0 sm:border-l sm:[contain:size]'
                            }
                            onPick={(next) => {
                                setEarly(next);
                                if (mode === 'time' || day) {
                                    pick(compose(mode, day, next));
                                    setOpen(false);
                                }
                            }}
                        />
                    )}
                </div>

                <div className="flex justify-between gap-2 border-t p-2">
                    {showToday && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={mode !== 'time' && !withinLimits(today, limits)}
                            onClick={() => {
                                pick(compose(mode, today, (!day && defaultTime) || serialiseTime(now)));
                                setOpen(false);
                            }}
                        >
                            {mode === 'date' ? t('datePicker.today') : t('datePicker.now')}
                        </Button>
                    )}

                    {/* Clearing is its own act and belongs beside the jump
                        rather than hidden in the grid, where re-clicking a
                        selected day is the only way to reach it. */}
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="ml-auto"
                        disabled={!value}
                        onClick={() => {
                            setEarly('');
                            pick('');
                            setOpen(false);
                        }}
                    >
                        {t('common.clear')}
                    </Button>
                </div>
            </PopoverContent>
        </Popover>
    );
}

/** The day an empty calendar opens at: today, or the nearest one it will take. */
export function openingDay(today: string, min?: string, max?: string): string {
    if (max && today > datePart(max)) return max;
    if (min && today < datePart(min)) return min;

    return today;
}
