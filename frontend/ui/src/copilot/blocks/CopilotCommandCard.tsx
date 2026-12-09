import { useState } from 'react';
import { ArrowUpRight, CheckCircle2, CircleAlert, Loader2, Zap } from 'lucide-react';
import { cn } from '../../lib/cn';
import { getIcon } from '../../icons/registry';
import { Button } from '../../primitives/button';
import { useUiT } from '../../i18n/useUiT';
import { useCopilot } from '../CopilotProvider';
import type { CopilotAction } from '../types';
import { CopilotFields, initialValues, missingValues } from './CopilotForm';

/**
 * A command the assistant proposes, as a card the person reads, edits and runs.
 *
 * <b>The card is the confirmation.</b> It shows what will be done, every value
 * it will be done with — the ones the assistant filled in and the ones it left
 * for the person — and a button that names the action. Nothing happens until
 * that button is pressed, and then it happens as the person, through the
 * application's own API. A destructive command asks once more on top.
 *
 * <b>It says where it got to.</b> Running, done with what the command reported
 * and a link to what it changed, or failed in the API's own words with a way to
 * try again. That state is the card's own — keyed by the reply and the card's
 * place in it — so the next reply does not reset it, and a reply with two
 * proposals keeps each one's.
 *
 * <b>What it will not do</b> is run a command this person was not offered: the
 * server drops a proposal naming one, and the card draws a sentence instead of a
 * button if one arrives anyway.
 */
export function CopilotCommandCard({
    action,
    cardKey,
    messageId,
    spent,
}: {
    action: Extract<CopilotAction, { type: 'command' }>;
    cardKey: string;
    messageId: string;
    /** The reply was acted on another way — a different card in it, a chip. */
    spent: boolean;
}) {
    const { command: find, commandRun, runCommand, navigateTo } = useCopilot();
    const { t, label } = useUiT();

    const command = find(action.command);
    const run = commandRun(cardKey);

    const [values, setValues] = useState<Record<string, unknown>>(() =>
        initialValues(command?.inputs ?? [], action.args ?? {}),
    );
    const [touched, setTouched] = useState(false);
    const [dismissed, setDismissed] = useState(false);

    const Icon = getIcon(action.icon) ?? Zap;

    if (!command) {
        return (
            <div className="flex items-center gap-2 rounded-xl border border-border bg-card/60 px-3 py-2 text-label text-muted-foreground">
                <CircleAlert className="size-3.5 shrink-0" />
                {action.label} — {t('copilot.command.unavailable')}
            </div>
        );
    }

    // The command's own words, in the person's language when its module has
    // translated them. Without a key the card keeps what the reply called it;
    // with one the catalog lacks, the English label — never the raw key.
    const title = command.labelKey ? label(command.label, command.labelKey) : action.label;
    const description = label(command.description, command.descriptionKey);

    const fields = command.inputs ?? [];
    const busy = run?.status === 'running';
    const finished = run?.status === 'done';
    const locked = busy || finished || dismissed || (spent && !run);

    function submit() {
        setTouched(true);
        if (missingValues(fields, values).length > 0) return;
        runCommand(cardKey, messageId, command!, values);
    }

    return (
        <section
            aria-label={title}
            className={cn(
                'overflow-hidden rounded-xl border bg-card/70 shadow-sm',
                command.destructive ? 'border-destructive/40' : 'border-primary/30',
                (dismissed || (spent && !run)) && 'opacity-60',
            )}
        >
            <header className="flex items-start gap-2.5 border-b border-border/70 px-3 py-2.5">
                <div
                    className={cn(
                        'mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg',
                        command.destructive
                            ? 'bg-destructive/10 text-destructive'
                            : 'bg-primary/10 text-primary',
                    )}
                >
                    <Icon className="size-3.5" />
                </div>
                <div className="min-w-0 flex-1">
                    <p className="text-caption font-medium uppercase tracking-wider text-muted-foreground">
                        {t('copilot.command.proposed')}
                    </p>
                    <p className="text-body-sm font-semibold leading-snug text-foreground">{title}</p>
                    <p className="mt-0.5 text-label leading-relaxed text-muted-foreground">{description}</p>
                </div>
            </header>

            {fields.length > 0 && (
                <CopilotFields
                    className="px-3 py-3"
                    idPrefix={`copilot-${cardKey}`}
                    fields={fields}
                    values={values}
                    onChange={setValues}
                    touched={touched}
                    disabled={locked}
                />
            )}

            <footer className="flex flex-wrap items-center gap-2 border-t border-border/70 bg-muted/30 px-3 py-2">
                {run?.status === 'done' ? (
                    <div
                        role="status"
                        className="flex min-w-0 flex-1 items-start gap-1.5 text-label text-foreground"
                    >
                        <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-success" />
                        <span className="min-w-0">{run.summary ?? t('copilot.command.done')}</span>
                    </div>
                ) : run?.status === 'failed' ? (
                    <div
                        role="alert"
                        className="flex min-w-0 flex-1 items-start gap-1.5 text-label text-destructive"
                    >
                        <CircleAlert className="mt-0.5 size-3.5 shrink-0" />
                        <span className="min-w-0">{run.error}</span>
                    </div>
                ) : dismissed ? (
                    <span className="flex-1 text-label text-muted-foreground">
                        {t('copilot.command.dismissed')}
                    </span>
                ) : (
                    <span className="flex-1" />
                )}

                {finished && run?.path && (
                    <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 gap-1 px-2"
                        onClick={() => navigateTo(run.path!)}
                    >
                        {t('copilot.command.open')}
                        <ArrowUpRight className="size-3" />
                    </Button>
                )}

                {!finished && !dismissed && !(spent && !run) && (
                    <>
                        {!busy && run?.status !== 'failed' && (
                            <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2"
                                onClick={() => setDismissed(true)}
                            >
                                {t('copilot.command.dismiss')}
                            </Button>
                        )}
                        <Button
                            size="sm"
                            className="h-7 gap-1.5"
                            variant={command.destructive ? 'destructive' : 'default'}
                            disabled={busy}
                            onClick={submit}
                        >
                            {busy && <Loader2 className="size-3.5 animate-spin" />}
                            {busy
                                ? t('copilot.command.running')
                                : run?.status === 'failed'
                                  ? t('copilot.command.retry')
                                  : title}
                        </Button>
                    </>
                )}
            </footer>
        </section>
    );
}
