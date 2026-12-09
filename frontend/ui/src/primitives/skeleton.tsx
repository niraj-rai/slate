import { cn } from '../lib/cn';

function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
    return <div className={cn(// ds.css `.skel`: a shimmer across the muted fill, not a pulse.
        'rounded-md bg-[linear-gradient(90deg,var(--muted)_0%,color-mix(in_srgb,var(--muted)_50%,var(--card))_50%,var(--muted)_100%)] bg-[length:200%_100%] animate-[slate-shimmer_1.4s_ease_infinite] motion-reduce:animate-none', className)} {...props} />;
}

export { Skeleton };
