export type AnimationPreset = 'none' | 'subtle' | 'smooth' | 'snappy';

export interface AnimationTokens {
    /** Small anchored surfaces — popovers, menus, tooltips. */
    durationFast: string;
    /** Larger modal-like surfaces — dialogs, sheets, toasts. */
    durationBase: string;
    /**
     * The modal entrance glow, which blooms and fades rather than just
     * appearing — so it outlasts `durationBase` by design. `none` disables it.
     */
    durationGlow: string;
    ease: string;
}

export const ANIMATION_PRESETS: Record<AnimationPreset, AnimationTokens> = {
    none: { durationFast: '0ms', durationBase: '0ms', durationGlow: '0ms', ease: 'linear' },
    subtle: {
        durationFast: '100ms',
        durationBase: '150ms',
        durationGlow: '500ms',
        ease: 'cubic-bezier(0.4, 0, 0.2, 1)',
    },
    smooth: {
        durationFast: '150ms',
        durationBase: '200ms',
        durationGlow: '700ms',
        ease: 'cubic-bezier(0.16, 1, 0.3, 1)',
    },
    snappy: {
        durationFast: '100ms',
        durationBase: '120ms',
        durationGlow: '450ms',
        ease: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
    },
};
