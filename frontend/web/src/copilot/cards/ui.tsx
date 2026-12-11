import type { ButtonHTMLAttributes, ReactNode } from 'react';

/** What Canvas's cards in Copilot share: their buttons and their frame. */

const BASE =
  'cv-button inline-flex min-h-8 items-center justify-center gap-1.5 rounded-full px-3 text-label font-medium transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-default disabled:opacity-60';
const TONES = {
  primary: 'bg-primary text-primary-foreground hover:bg-primary/90',
  quiet: 'text-muted-foreground hover:bg-secondary hover:text-foreground',
  outline: 'border border-border bg-background text-foreground hover:bg-secondary',
  danger: 'bg-destructive text-white hover:bg-destructive/90',
} as const;

export function CardButton({ tone = 'outline', className = '', children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: keyof typeof TONES; children: ReactNode }) {
  return (
    <button type="button" {...rest} className={`${BASE} ${TONES[tone]} ${className}`}>
      {children}
    </button>
  );
}

/** A card's frame: a bordered box, its title, then what it holds. */
export function Card({ children, testId, label }: { children: ReactNode; testId: string; label?: string }) {
  return (
    <section className="space-y-2 rounded-xl border border-border bg-card p-3 text-start" data-testid={testId} aria-label={label}>
      {children}
    </section>
  );
}
