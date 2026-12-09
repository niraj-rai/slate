import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
    return (
        <kbd
            className={cn(
                // ds.css `kbd`: a key cap — strong border, a thicker bottom edge.
                'inline-grid h-[18px] min-w-[18px] place-items-center rounded border border-b-2 border-border-strong bg-card px-[5px] font-mono text-[10.5px] leading-none font-medium text-muted-foreground',
                className,
            )}
        >
            {children}
        </kbd>
    );
}
