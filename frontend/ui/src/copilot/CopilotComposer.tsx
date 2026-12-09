import { useEffect, useRef, useState } from 'react';
import { ArrowUp, ImagePlus, Mic, Square, X } from 'lucide-react';
import { cn } from '../lib/cn';
import { Tooltip, TooltipContent, TooltipTrigger } from '../primitives/tooltip';
import { useUiT } from '../i18n/useUiT';
import { useCopilot } from './CopilotProvider';
import { CopilotSettingsButton, CopilotSettingsSummary } from './CopilotSettingsDialog';
import type { CopilotImage, CopilotVoiceSession } from './types';

/**
 * How tall the box may grow before it starts scrolling instead.
 *
 * Roughly six lines. Past that the composer is taking the conversation's room
 * to show what somebody is still in the middle of writing.
 */
const MAX_HEIGHT = 140;

/** What the platform's server accepts with a turn: see CopilotEndpoints.Pictures. */
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const MOST_IMAGES = 4;
const MOST_IMAGE_BYTES = 5 * 1024 * 1024;

/** A picture as a turn sends it: its type and its bytes as base64, or null when the server would refuse it. */
async function readImage(file: File): Promise<CopilotImage | null> {
    if (!IMAGE_TYPES.includes(file.type) || file.size === 0 || file.size > MOST_IMAGE_BYTES) return null;
    const url = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
    });
    return { mediaType: file.type, data: url.slice(url.indexOf(',') + 1) };
}

export interface CopilotComposerProps {
    placeholder?: string;
    /**
     * Whether the microphone is shown when no voice adapter is registered.
     *
     * On by default, and shown disabled with a tooltip saying so. The button is
     * the only place the capability is visible at all, and a deployment that
     * has not switched voice on is a different thing from a product that does
     * not do voice — a control that is simply absent says the second when the
     * truth is the first. A product that will never want it passes `false`.
     */
    showVoiceAffordance?: boolean;
}

/**
 * Where somebody types, and — when this deployment has a voice adapter — talks.
 *
 * The field and its buttons are one control rather than three sitting beside
 * each other: a single rounded surface that grows with what is being written,
 * with the microphone and the send button inside it. Two separate boxes made
 * the composer read as a form, and put the send button at a different height
 * from the text it sends the moment the field grew to a second line.
 */
export function CopilotComposer({ placeholder, showVoiceAffordance = true }: CopilotComposerProps) {
    const { send, thinking, cancel, voice, acceptImages, models, modesOffered, composerExtra } = useCopilot();
    const { t } = useUiT();
    const [value, setValue] = useState('');
    const [images, setImages] = useState<CopilotImage[]>([]);
    const [refused, setRefused] = useState(false);
    const picker = useRef<HTMLInputElement>(null);
    const [listening, setListening] = useState(false);
    const session = useRef<CopilotVoiceSession | null>(null);
    const textarea = useRef<HTMLTextAreaElement>(null);

    /**
     * Grows with what is typed, and only scrolls once it cannot grow.
     *
     * The overflow toggle is the whole of it. Left to itself the field carries a
     * scrollbar from the first character — `scrollHeight` exceeds a
     * single row's `clientHeight` by the padding alone — so an empty box looked
     * like a box with something scrolled out of view. Resetting `scrollTop`
     * matters for the same reason: after shrinking back, a stale offset leaves
     * the first line scrolled off the top of a field that now fits.
     */
    useEffect(() => {
        const el = textarea.current;
        if (!el) return;

        el.style.height = 'auto';
        const wanted = el.scrollHeight;
        const capped = Math.min(wanted, MAX_HEIGHT);

        el.style.height = `${capped}px`;
        el.style.overflowY = wanted > MAX_HEIGHT ? 'auto' : 'hidden';
        if (wanted <= MAX_HEIGHT) el.scrollTop = 0;
    }, [value]);

    // A session outlives a render, so stopping it belongs to unmount rather than
    // to whichever handler happened to run last. Without this, closing the panel
    // mid-utterance leaves the microphone on.
    useEffect(() => () => session.current?.stop(), []);

    function submit(text?: string) {
        const message = (text ?? value).trim();
        if (!message || thinking) return;
        setValue('');
        const attached = images;
        setImages([]);
        setRefused(false);
        void send(message, undefined, attached.length ? { images: attached } : undefined);
    }

    /** Adds pictures from a picker or a paste; any the server would refuse are left out, and said so. */
    async function attach(files: File[]) {
        if (!acceptImages || files.length === 0) return;
        const read = await Promise.all(files.map(readImage));
        const good = read.filter((i): i is CopilotImage => i !== null);
        const room = MOST_IMAGES - images.length;
        setRefused(good.length < files.length || good.length > room);
        if (room > 0) setImages((now) => [...now, ...good].slice(0, MOST_IMAGES));
    }

    async function toggleVoice() {
        if (!voice) return;

        if (session.current) {
            session.current.stop();
            session.current = null;
            setListening(false);
            return;
        }

        try {
            setListening(true);
            session.current = await voice.start({
                onPartial: setValue,
                onFinal: (text) => {
                    session.current?.stop();
                    session.current = null;
                    setListening(false);
                    submit(text);
                },
                onError: () => {
                    session.current = null;
                    setListening(false);
                },
            });
        } catch {
            // Refused permission, no device, no network. Falling back to the
            // keyboard silently is right: the person can still ask their question.
            setListening(false);
        }
    }

    const canSend = value.trim().length > 0;
    const pasted = (e: React.ClipboardEvent) => {
        const files = [...e.clipboardData.files].filter((f) => f.type.startsWith('image/'));
        if (!acceptImages || files.length === 0) return;
        e.preventDefault();
        void attach(files);
    };
    const micLabel = voice ? (voice.label ?? t('copilot.dictate')) : t('copilot.voiceUnavailable');

    return (
        <div className="relative z-10 shrink-0 border-t border-border bg-card/80 p-3 backdrop-blur-sm">
            {images.length > 0 && (
                <ul className="mb-2 flex flex-wrap gap-2" aria-label={t('copilot.attachedImages')}>
                    {images.map((image, i) => (
                        <li key={i} className="relative">
                            <img
                                src={`data:${image.mediaType};base64,${image.data}`}
                                alt=""
                                className="size-14 rounded-lg border border-border object-cover"
                            />
                            <button
                                type="button"
                                onClick={() => setImages((now) => now.filter((_, j) => j !== i))}
                                aria-label={t('copilot.removeImage')}
                                className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-foreground text-background"
                            >
                                <X className="size-3" />
                            </button>
                        </li>
                    ))}
                </ul>
            )}
            {refused && (
                <p role="status" className="mb-2 text-caption text-muted-foreground">
                    {t('copilot.imageRefused')}
                </p>
            )}
            {/* One surface, not three. `items-end` so the buttons stay level
                with the last line as the field grows upward. */}
            <div
                className={cn(
                    // A capsule at one line (48px tall), as the search field is —
                    // a literal half-height, not a theme step: the theme scales
                    // its radius steps and a capsule must not move with them.
                    // Focus drawn as every other field's is.
                    'flex items-end gap-1 rounded-[1.5rem] border border-input bg-background py-1.5 pl-3 pr-1.5',
                    'shadow-sm transition-[color,box-shadow] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50',
                )}
            >
                <textarea
                    ref={textarea}
                    value={value}
                    rows={1}
                    onPaste={pasted}
                    onChange={(e) => setValue(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            submit();
                        }
                    }}
                    placeholder={placeholder ?? t('copilot.placeholder')}
                    // `py-1.5` matched to the buttons' own height so a single
                    // line of text sits on their centre line.
                    className="max-h-[140px] min-w-0 flex-1 resize-none border-0 bg-transparent py-1.5 text-body-sm outline-none placeholder:text-muted-foreground"
                />

                {/* Which model answers and how far it may act. */}
                <CopilotSettingsButton />

                {acceptImages && (
                    <>
                        <input
                            ref={picker}
                            type="file"
                            accept={IMAGE_TYPES.join(',')}
                            multiple
                            hidden
                            data-testid="copilot-image-input"
                            onChange={(e) => {
                                void attach([...(e.target.files ?? [])]);
                                e.target.value = '';
                            }}
                        />
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <button
                                    type="button"
                                    onClick={() => picker.current?.click()}
                                    disabled={images.length >= MOST_IMAGES}
                                    aria-label={t('copilot.attachImage')}
                                    className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-40"
                                >
                                    <ImagePlus className="size-4" />
                                </button>
                            </TooltipTrigger>
                            <TooltipContent>{t('copilot.attachImage')}</TooltipContent>
                        </Tooltip>
                    </>
                )}

                {(voice || showVoiceAffordance) && (
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <button
                                type="button"
                                disabled={!voice}
                                onClick={() => void toggleVoice()}
                                aria-label={micLabel}
                                aria-pressed={listening}
                                className={cn(
                                    'flex size-8 shrink-0 items-center justify-center rounded-full transition-colors',
                                    listening
                                        ? 'bg-destructive text-destructive-foreground'
                                        : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
                                    // Dimmed rather than hidden. See showVoiceAffordance.
                                    !voice &&
                                        'cursor-not-allowed opacity-40 hover:bg-transparent hover:text-muted-foreground',
                                )}
                            >
                                <Mic className={cn('size-4', listening && 'animate-pulse')} />
                            </button>
                        </TooltipTrigger>
                        <TooltipContent>{listening ? t('copilot.stopListening') : micLabel}</TooltipContent>
                    </Tooltip>
                )}

                {/* Stop rather than a disabled send while a reply is coming. A
                    model that has been thinking for twenty seconds is one
                    somebody wants to interrupt, and a greyed-out button gives
                    them nothing to press. */}
                <Tooltip>
                    <TooltipTrigger asChild>
                        <button
                            type="button"
                            onClick={() => (thinking ? cancel() : submit())}
                            disabled={!thinking && !canSend}
                            aria-label={thinking ? t('copilot.stop') : t('copilot.send')}
                            className={cn(
                                'flex size-8 shrink-0 items-center justify-center rounded-full transition-colors',
                                thinking
                                    ? 'bg-secondary text-foreground hover:bg-secondary/80'
                                    : canSend
                                      ? 'bg-primary text-primary-foreground hover:bg-primary/90'
                                      : 'bg-secondary text-muted-foreground',
                            )}
                        >
                            {thinking ? (
                                <Square className="size-3 fill-current" />
                            ) : (
                                <ArrowUp className="size-4" />
                            )}
                        </button>
                    </TooltipTrigger>
                    <TooltipContent>{thinking ? t('copilot.stop') : t('copilot.sendHint')}</TooltipContent>
                </Tooltip>
            </div>
            {/* What the gear has set, and the product's own control. The line
                goes when there is neither. */}
            {(models.length > 1 || modesOffered || composerExtra) && (
                <div className="mt-2 flex min-h-7 items-center gap-1.5 px-1">
                    <CopilotSettingsSummary />
                    {composerExtra && <div className="ml-auto flex items-center">{composerExtra}</div>}
                </div>
            )}
        </div>
    );
}
