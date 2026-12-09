import { Check, Languages } from 'lucide-react';
import { Button } from '../primitives/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '../primitives/dropdown-menu';
import { cn } from '../lib/cn';
import { useLocale } from './LocaleProvider';

export interface LocaleSwitcherProps {
    className?: string;
    /** 'full' shows the current language's name; 'icon' is just the globe, for a collapsed sidebar. */
    variant?: 'full' | 'icon';
    /** Menu heading. Left to the app because this component cannot translate its own chrome
     *  without assuming a namespace the app may not have. */
    label?: string;
}

/**
 * The language picker.
 *
 * Renders nothing when the deployment offers one language, which is the common
 * case and should not cost a control. Every entry is written in its own
 * language: someone looking for German is looking for "Deutsch", and a list
 * reading "Hindi" in English only helps people who did not need the list.
 */
export function LocaleSwitcher({ className, variant = 'full', label = 'Language' }: LocaleSwitcherProps) {
    const { locale, locales, setLocale } = useLocale();

    if (locales.length < 2) return null;

    const active = locales.find((l) => l.code === locale) ?? locales[0]!;

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    variant="ghost"
                    size="sm"
                    className={cn('gap-2', variant === 'icon' && 'w-9 px-0', className)}
                    aria-label={`${label}: ${active.label}`}
                >
                    <Languages className="size-4 shrink-0" />
                    {variant === 'full' && <span className="truncate text-label">{active.endonym}</span>}
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-44">
                <DropdownMenuLabel className="text-label">{label}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {locales.map((entry) => (
                    <DropdownMenuItem
                        key={entry.code}
                        onSelect={() => setLocale(entry.code)}
                        className="justify-between gap-4"
                    >
                        <span className="flex flex-col">
                            {/* The endonym leads and the English name follows, so
                                an administrator supporting someone else's session
                                can still tell which row is which. */}
                            <span>{entry.endonym}</span>
                            {entry.endonym !== entry.label && (
                                <span className="text-caption text-muted-foreground">{entry.label}</span>
                            )}
                        </span>
                        {entry.code === locale && <Check className="size-3.5 shrink-0" />}
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
