import * as React from 'react';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { DayPicker, type DropdownProps } from 'react-day-picker';
import { de } from 'react-day-picker/locale/de';
import { es } from 'react-day-picker/locale/es';
import { fr } from 'react-day-picker/locale/fr';
import { cn } from '../lib/cn';
import { buttonVariants } from './button';
import { weekStart } from './date-time';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './select';
import { useUiT } from '../i18n/useUiT';

/**
 * Month and weekday names, week start and the grid's accessible labels for the
 * languages the framework ships. Anything else — including English, and an app
 * with no `LocaleProvider` — keeps the library's default, and a caller can
 * still pass `locale` itself.
 */
const DAY_PICKER_LOCALES: Record<string, React.ComponentProps<typeof DayPicker>['locale']> = { de, es, fr };

export type CalendarProps = React.ComponentProps<typeof DayPicker>;

/**
 * A month grid, wearing this design system rather than a library's.
 *
 * <b>`react-day-picker`, which is what shadcn's Calendar is.</b> Building the
 * grid by hand is a weekend and then a decade of edge cases — week starts by
 * locale, the ISO-week year, the day a country skipped when it changed
 * calendars, keyboard navigation that a screen reader agrees with. This is the
 * library everybody uses for those reasons.
 *
 * <b>Every class here comes from a token.</b> The default stylesheet is not
 * imported at all: styling it after the fact means shipping a second set of
 * colours that drift from the first, and the whole point of adopting a
 * component into a design system is that it stops looking adopted. Day cells
 * borrow `buttonVariants` so a date and a button in the same popover are the
 * same object at the same size.
 */
function Calendar({ className, classNames, showOutsideDays = true, captionLayout, ...props }: CalendarProps) {
    const { locale } = useUiT();
    const dayPickerLocale = locale ? DAY_PICKER_LOCALES[locale.split('-')[0]!] : undefined;

    // The caption label is reused inside each month and year dropdown, so a
    // width cap meant for the plain caption collapses them to empty boxes.
    // Which layout is in use is the only thing that tells the two apart.
    const isDropdown =
        captionLayout === 'dropdown' ||
        captionLayout === 'dropdown-months' ||
        captionLayout === 'dropdown-years';

    return (
        <DayPicker
            locale={dayPickerLocale}
            // The reader's region decides, not only their language: a week
            // starts on Monday in London and on Sunday in New York.
            weekStartsOn={weekStart(locale)}
            captionLayout={captionLayout}
            showOutsideDays={showOutsideDays}
            // The month arrows are placed against the calendar, not whatever holds it.
            className={cn('relative p-3', className)}
            classNames={{
                months: 'flex flex-col sm:flex-row gap-4',
                month: 'flex flex-col gap-4',
                // Left, not centred.
                //
                // The nav is absolutely positioned at the top right — the
                // library's own arrangement — so a caption centred across the
                // whole width runs underneath it: "September 2026" sat behind
                // the two switcher buttons, which is what a long month in a
                // wide year does. Left-aligned it starts far enough from them
                // to clear.
                // The reserve is on the row, which is what the nav overlaps.
                // It cannot squeeze the dropdowns — they are content-sized and
                // the row has width to spare — and it keeps both the plain
                // label and the month/year selects clear of the buttons.
                month_caption: 'flex items-center h-7 pt-1 ps-1 pe-[4.25rem] relative',

                // The reserve is on the label rather than on the row, because
                // the row also holds the dropdowns and padding it squeezed them
                // until the chevron wrapped under the text. And only in the
                // plain layout, because the dropdowns render this same class
                // inside themselves, where a cap of "everything but 68px"
                // leaves nothing at all.
                caption_label: cn(
                    'text-sm font-medium',
                    isDropdown
                        ? // The library renders the chevron *inside* this
                          // label, after the text, and an svg is display:block
                          // under the base stylesheet — so a plain label put it
                          // on a second line and every dropdown was two rows
                          // tall with an arrow under the month.
                          'inline-flex items-center gap-1 whitespace-nowrap'
                        : // Truncated, but not capped: the row above already
                          // reserves the nav's width, and reserving it again
                          // here took another 68px out of a 210px caption and
                          // turned "September 2026" into "September…". The
                          // ellipsis is for a month name long enough to need
                          // one in some locale, not for every September.
                          'truncate',
                ),

                // The month and year selects, for `captionLayout="dropdown"`:
                // `CaptionSelect`, below.
                dropdowns: 'flex items-center gap-1 whitespace-nowrap',
                nav: 'flex items-center gap-1 absolute right-3 top-3 z-10',
                button_previous: cn(
                    buttonVariants({ variant: 'outline' }),
                    'size-7 p-0 opacity-60 hover:opacity-100',
                ),
                button_next: cn(
                    buttonVariants({ variant: 'outline' }),
                    'size-7 p-0 opacity-60 hover:opacity-100',
                ),
                month_grid: 'w-full border-collapse',
                weekdays: 'flex',
                weekday:
                    'text-muted-foreground rounded-md min-w-8 flex-1 font-normal text-[0.75rem] pointer-coarse:min-w-10',
                week: 'flex w-full mt-1.5',
                // 32 px, 40 under a finger, and an equal share of a row
                // that a long month name has made wider.
                day: 'h-8 min-w-8 flex-1 p-0 text-center text-sm pointer-coarse:h-10 pointer-coarse:min-w-10',
                day_button: cn(
                    buttonVariants({ variant: 'ghost' }),
                    'size-full p-0 font-normal aria-selected:opacity-100',
                ),
                selected:
                    '[&>button]:bg-primary [&>button]:text-primary-foreground ' +
                    '[&>button:hover]:bg-primary [&>button:hover]:text-primary-foreground',
                // The days between the two ends are a band, so the ends stand out.
                range_middle:
                    '[&>button]:bg-accent! [&>button]:text-accent-foreground! [&>button]:rounded-none',
                // Today is marked, not selected. A ring rather than a fill, so
                // it never reads as the chosen date when it is not.
                today: '[&>button]:ring-1 [&>button]:ring-primary [&>button]:ring-inset',
                // Visible but recessive: they help somebody see where a month
                // sits in the weeks around it, and picking one is a mistake
                // more often than an intention.
                outside: '[&>button]:text-muted-foreground [&>button]:opacity-40',
                disabled: '[&>button]:text-muted-foreground [&>button]:opacity-30',
                hidden: 'invisible',
                ...classNames,
            }}
            components={{
                Dropdown: CaptionSelect,
                // Four orientations, not two. The library asks for a `down`
                // chevron inside each caption dropdown, and falling through to
                // the right-pointing one put a "next month" arrow beside the
                // year — which reads as a control that does something.
                Chevron: ({ orientation, ...rest }) => {
                    if (orientation === 'left') return <ChevronLeft className="size-4" {...rest} />;
                    if (orientation === 'right') return <ChevronRight className="size-4" {...rest} />;

                    return <ChevronDown className="size-3.5 shrink-0 opacity-60" {...rest} />;
                },
            }}
            {...props}
        />
    );
}
Calendar.displayName = 'Calendar';

/**
 * The caption's month and year, as this system's own `Select`.
 *
 * The library draws a native `<select>`, whose list is the operating system's:
 * grey, in its own type, and light in a dark theme on some of them.
 */
function CaptionSelect({ options, value, onChange, disabled, 'aria-label': label }: DropdownProps) {
    return (
        <Select
            value={String(value)}
            disabled={disabled}
            onValueChange={(next) =>
                // The library reads the target's value and nothing else.
                onChange?.({ target: { value: next } } as React.ChangeEvent<HTMLSelectElement>)
            }
        >
            <SelectTrigger aria-label={label} className="h-7 w-auto gap-1 rounded-md pr-1.5 pl-2 font-medium">
                <SelectValue />
            </SelectTrigger>
            <SelectContent className="max-h-64 min-w-0">
                {options?.map((option) => (
                    <SelectItem key={option.value} value={String(option.value)} disabled={option.disabled}>
                        {option.label}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}

export { Calendar };
