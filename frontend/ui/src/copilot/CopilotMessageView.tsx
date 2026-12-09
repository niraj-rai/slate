import { AlertCircle, Sparkles } from 'lucide-react';
import { cn } from '../lib/cn';
import { CopilotBlockView } from './blocks/CopilotBlockView';
import { RichText } from './blocks/RichText';
import { useUiT } from '../i18n/useUiT';
import { useOptionalCopilot } from './CopilotProvider';
import { COPILOT_STOPPED, copilotErrorText } from './errors';
import type { CopilotMessage } from './types';

/**
 * One turn in the transcript.
 *
 * The person's turns are bubbles; the assistant's are not. That asymmetry is
 * deliberate — an assistant reply here is frequently a table, a form or an
 * embedded widget, and boxing those inside a chat bubble makes them read as a
 * quotation rather than as part of the console.
 */
export function CopilotMessageView({
    message,
    latest = true,
}: {
    message: CopilotMessage;
    latest?: boolean;
}) {
    const { t } = useUiT();
    const copilot = useOptionalCopilot();

    // A path in a reply moves the console, as a navigate button does.
    const onNavigate = copilot?.navigateTo;

    // What a command reported back: a line in the conversation, not the
    // person's speech — they pressed a button, they did not type this.
    if (message.role === 'user' && message.event) {
        return (
            <div className="flex items-center gap-2 px-1 text-caption text-muted-foreground">
                <span className="h-px flex-1 bg-border" />
                <span className="max-w-[85%] text-center">{message.text}</span>
                <span className="h-px flex-1 bg-border" />
            </div>
        );
    }

    if (message.role === 'user') {
        return (
            <div className="flex flex-col items-end gap-1.5">
                {message.images?.length ? (
                    <div className="flex max-w-[85%] flex-wrap justify-end gap-1.5">
                        {message.images.map((image, i) => (
                            <img
                                key={i}
                                src={`data:${image.mediaType};base64,${image.data}`}
                                alt={t('copilot.attachedImage')}
                                className="max-h-32 max-w-40 rounded-xl border border-border object-cover"
                            />
                        ))}
                    </div>
                ) : null}
                <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-primary px-3.5 py-2 text-body-sm text-primary-foreground">
                    <p className="whitespace-pre-wrap leading-relaxed">{message.text}</p>
                </div>
            </div>
        );
    }

    // Stopped by the person: what was written is a reply, not a failure.
    const stopped = message.error === COPILOT_STOPPED;

    if (message.error && !stopped) {
        return (
            <div className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2">
                <AlertCircle className="mt-0.5 size-3.5 shrink-0 text-destructive" />
                <p className="text-label leading-relaxed">{copilotErrorText(message, t)}</p>
            </div>
        );
    }

    const blocks = message.blocks?.length ? message.blocks : null;

    // The reply's own sentence, above whatever it drew — unless the blocks
    // already carry the prose. Drawing blocks *instead* of the text meant a
    // reply that added one button lost everything it had said.
    // A notice that only repeats the text — the lines this browser writes
    // itself after an action — is not drawn twice.
    const prose =
        message.text.trim() &&
        !blocks?.some(
            (b) => b.kind === 'text' || (b.kind === 'notice' && b.text.trim() === message.text.trim()),
        );

    return (
        <div className="flex gap-2">
            <div className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10">
                <Sparkles className="size-3.5 text-primary" />
            </div>

            <div className={cn('min-w-0 flex-1 space-y-2.5')}>
                {blocks ? (
                    <>
                        {prose && <RichText text={message.text} onNavigate={onNavigate} />}
                        {blocks.map((block, i) => (
                            <CopilotBlockView
                                key={i}
                                block={block}
                                messageId={message.id}
                                spent={!!message.resolved}
                                auto={!!message.auto}
                                latest={latest}
                                blockIndex={i}
                            />
                        ))}
                    </>
                ) : (
                    // A reply with no blocks is a reply that is only prose. Every
                    // message carries `text` for exactly this, so a server that
                    // sends nothing but a sentence needs to know nothing about
                    // blocks at all.
                    <RichText text={message.text} onNavigate={onNavigate} />
                )}
                {stopped && <p className="text-caption text-muted-foreground">{t('copilot.stopped')}</p>}
            </div>
        </div>
    );
}
