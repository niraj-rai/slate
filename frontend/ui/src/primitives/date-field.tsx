import * as React from 'react';
import { CalendarDays, Clock } from 'lucide-react';
import { cn } from '../lib/cn';
import { useUiT } from '../i18n/useUiT';
import { useDateFormat } from './date-format';
import { formatValue, punctuateDate, readDate, readTime, writeDate, writeTime } from './date-time';
import { PopoverAnchor, PopoverTrigger } from './popover';

/*
   The parts a date, time or range picker is made of: the box that looks like
   every other `Input`, the text typed into it, and the button that opens the
   calendar. Not exported from the package; a screen uses the pickers.
*/

/** Which days a field takes. */
export interface DayLimits {
    min?: string;
    max?: string;
    isDateUnavailable?: (day: string) => boolean;
}

export function withinLimits(day: string, { min, max, isDateUnavailable }: DayLimits): boolean {
    // ISO days compare as text, so no zone comes into it.
    return !(min && day < min.slice(0, 10)) && !(max && day > max.slice(0, 10)) && !isDateUnavailable?.(day);
}

/** The outline, height and focus ring of `Input`, around more than one part. */
export function FieldBox({
    className,
    invalid,
    disabled,
    ...props
}: React.ComponentProps<'div'> & { invalid?: boolean; disabled?: boolean }) {
    return (
        <PopoverAnchor asChild>
            <div
                data-slot="date-field"
                data-invalid={invalid || undefined}
                data-disabled={disabled || undefined}
                className={cn(
                    'flex h-9 w-full min-w-0 items-center rounded-lg border border-input bg-card pr-1 pl-3 text-body-sm text-foreground transition-[border-color,box-shadow] hover:border-[color-mix(in_oklch,var(--input)_70%,var(--foreground))] has-[input:focus-visible]:border-ring has-[input:focus-visible]:shadow-[0_0_0_3px_color-mix(in_oklch,var(--ring)_22%,transparent)] data-disabled:cursor-not-allowed data-disabled:bg-muted data-disabled:opacity-55 data-invalid:border-destructive data-invalid:[--ring:var(--destructive)]',
                    className,
                )}
                {...props}
            />
        </PopoverAnchor>
    );
}

export function OpenButton({
    kind,
    disabled,
    label,
}: {
    kind: 'calendar' | 'clock';
    disabled?: boolean;
    label: string;
}) {
    const Icon = kind === 'clock' ? Clock : CalendarDays;

    return (
        <PopoverTrigger asChild>
            <button
                type="button"
                disabled={disabled}
                aria-label={label}
                className="ml-auto grid size-7 max-h-full shrink-0 cursor-pointer place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:shadow-[0_0_0_3px_color-mix(in_oklch,var(--ring)_22%,transparent)] focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none"
            >
                <Icon className="size-4" />
            </button>
        </PopoverTrigger>
    );
}

export type TypedInputProps = Omit<
    React.ComponentProps<'input'>,
    'value' | 'onChange' | 'type' | 'min' | 'max' | 'step' | 'defaultValue'
> & {
    value: string;
    onChange: (value: string) => void;
    /** What is wrong with what was typed, in words, or null. */
    onProblem: (problem: string | null) => void;
    /** Told once somebody has finished with the field, and only when it changed. */
    onCommit?: (value: string) => void;
    onOpen?: () => void;
};

/** What a kind of text needs to say about itself to be typed. */
interface Reading {
    shown: string;
    read: (text: string, finished: boolean) => string | undefined;
    /** Why a well-formed answer is still not one this field takes. */
    refuse: (value: string) => string | null;
    unreadable: string;
    tidy?: (text: string, before: string) => string;
}

/**
 * Text that is a value once it can be read.
 *
 * A whole answer is passed on as it is typed, so pressing Enter or a button
 * straight away sends what the person sees. Half of one is not: it would blank
 * the field in the caller's hands while somebody was correcting a digit. It is
 * settled on leaving, when anything unreadable or out of bounds becomes no
 * value, and is said beside the field and to the form around it.
 */
function TypedInput({
    value,
    onChange,
    onProblem,
    onCommit,
    onOpen,
    shown,
    read,
    refuse,
    unreadable,
    tidy,
    className,
    onBlur,
    onKeyDown,
    ...props
}: TypedInputProps & Reading) {
    const ref = React.useRef<HTMLInputElement>(null);
    const [draft, setDraft] = React.useState<string | null>(null);
    const sent = React.useRef(value);
    const settled = React.useRef(value);

    const report = (problem: string | null) => {
        ref.current?.setCustomValidity(problem ?? '');
        onProblem(problem);
    };
    const send = (next: string) => {
        if (next === sent.current && next === value) return;
        sent.current = next;
        onChange(next);
    };

    // Set from outside — picked in the calendar, or a form reset — so whatever
    // was half typed is no longer what the field holds.
    React.useEffect(() => {
        if (value === sent.current) return;
        sent.current = value;
        setDraft(null);
        report(null);
        if (document.activeElement !== ref.current) settled.current = value;
    }, [value]);

    const settle = () => {
        let final = value;
        if (draft !== null) {
            const answer = draft.trim() ? read(draft, true) : '';
            const problem = answer === undefined ? unreadable : answer && refuse(answer);
            final = problem ? '' : answer!;
            report(problem || null);
            if (!problem) setDraft(null);
            send(final);
        }
        if (final !== settled.current) {
            settled.current = final;
            onCommit?.(final);
        }
    };

    return (
        <input
            ref={ref}
            type="text"
            autoComplete="off"
            spellCheck={false}
            className={cn(
                'h-full min-w-0 flex-1 bg-transparent tabular-nums outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed',
                className,
            )}
            value={draft ?? shown}
            onChange={(e) => {
                const text = tidy ? tidy(e.target.value, draft ?? shown) : e.target.value;
                const answer = text.trim() ? read(text, false) : '';

                setDraft(text);
                report(null);
                if (answer !== undefined && !(answer && refuse(answer))) send(answer);
            }}
            onBlur={(e) => {
                settle();
                onBlur?.(e);
            }}
            onKeyDown={(e) => {
                // Enter submits the form around it, which must see the answer.
                if (e.key === 'Enter') settle();
                if (e.key === 'ArrowDown' && onOpen) {
                    e.preventDefault();
                    settle();
                    onOpen();
                }
                onKeyDown?.(e);
            }}
            {...props}
        />
    );
}

/** A day, typed. */
export function DayInput({
    min,
    max,
    isDateUnavailable,
    refuse,
    placeholder,
    ...props
}: TypedInputProps & DayLimits & { refuse?: (day: string) => string | null }) {
    const { t } = useUiT();
    const { locale, pattern } = useDateFormat();
    const letters = {
        day: t('datePicker.dayLetters'),
        month: t('datePicker.monthLetters'),
        year: t('datePicker.yearLetters'),
    };
    const say = (day: string) => formatValue(day.slice(0, 10), 'date', locale);

    return (
        <TypedInput
            inputMode="numeric"
            {...props}
            placeholder={placeholder ?? pattern.order.map((part) => letters[part]).join(pattern.separator)}
            shown={writeDate(props.value, pattern)}
            read={(text, finished) => readDate(text, pattern, finished)}
            tidy={(text, before) => punctuateDate(text, before, pattern)}
            unreadable={t('datePicker.unreadable', {
                example: writeDate(`${new Date().getFullYear()}-01-31`, pattern),
            })}
            refuse={(day) => {
                if (min && day < min.slice(0, 10)) return t('datePicker.tooEarly', { date: say(min) });
                if (max && day > max.slice(0, 10)) return t('datePicker.tooLate', { date: say(max) });
                if (isDateUnavailable?.(day)) return t('datePicker.unavailable');
                return refuse?.(day) ?? null;
            }}
        />
    );
}

/** A time of day, typed. */
export function TimeInput({ placeholder, ...props }: TypedInputProps) {
    const { t } = useUiT();
    const { locale, twelve } = useDateFormat();

    return (
        <TypedInput
            {...props}
            placeholder={placeholder ?? (twelve ? '--:-- --' : '--:--')}
            shown={writeTime(props.value, locale, twelve)}
            read={(text, finished) => readTime(text, locale, finished)}
            unreadable={t('datePicker.unreadableTime', { example: writeTime('17:00', locale, twelve) })}
            refuse={() => null}
        />
    );
}

/** What is wrong, under the field, where the caller has not said it already. */
export function FieldProblem({ id, children }: { id: string; children: string | null }) {
    if (!children) return null;

    return (
        <p id={id} role="alert" className="m-0 text-caption text-destructive">
            {children}
        </p>
    );
}

/**
 * The half hours of a day, to pick from. Any other minute is typed.
 */
export function TimeList({
    value,
    onPick,
    autoFocus,
    className,
}: {
    value: string;
    onPick: (time: string) => void;
    autoFocus?: boolean;
    className?: string;
}) {
    const { t } = useUiT();
    const { locale, twelve } = useDateFormat();
    const list = React.useRef<HTMLDivElement>(null);
    // Where the list opens: the time chosen, or the working morning.
    const start = TIMES.filter((time) => time <= (value || '09:00')).length - 1;
    const [active, setActive] = React.useState(start);

    React.useEffect(() => {
        const option = list.current?.children[start] as HTMLElement | undefined;
        if (list.current && option)
            list.current.scrollTop = option.offsetTop - (list.current.clientHeight - option.offsetHeight) / 2;
        if (autoFocus) option?.focus({ preventScroll: true });
    }, []);

    const move = (to: number) => {
        const next = Math.max(0, Math.min(TIMES.length - 1, to));
        setActive(next);
        (list.current?.children[next] as HTMLElement | undefined)?.focus();
    };

    return (
        <div
            ref={list}
            role="listbox"
            aria-label={t('datePicker.time')}
            className={cn('relative overflow-y-auto overscroll-contain p-1', className)}
            onKeyDown={(e) => {
                const to = {
                    ArrowDown: active + 1,
                    ArrowUp: active - 1,
                    PageDown: active + 6,
                    PageUp: active - 6,
                    Home: 0,
                    End: TIMES.length - 1,
                }[e.key];
                if (to === undefined) return;
                e.preventDefault();
                move(to);
            }}
        >
            {TIMES.map((time, i) => (
                <button
                    key={time}
                    type="button"
                    role="option"
                    aria-selected={time === value}
                    tabIndex={i === active ? 0 : -1}
                    onFocus={() => setActive(i)}
                    onClick={() => onPick(time)}
                    className="flex h-8 w-full cursor-pointer items-center rounded-md px-3 text-body-sm whitespace-nowrap tabular-nums outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset aria-selected:bg-primary aria-selected:text-primary-foreground pointer-coarse:h-10"
                >
                    {writeTime(time, locale, twelve)}
                </button>
            ))}
        </div>
    );
}

const TIMES = Array.from(
    { length: 48 },
    (_, i) => `${`${Math.floor(i / 2)}`.padStart(2, '0')}:${i % 2 ? '30' : '00'}`,
);
