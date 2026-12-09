import { Settings2 } from 'lucide-react';
import { cn } from '../lib/cn';
import {
    Dialog,
    DialogBody,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '../primitives/dialog';
import { RadioGroup, RadioGroupItem } from '../primitives/radio-group';
import { Tooltip, TooltipContent, TooltipTrigger } from '../primitives/tooltip';
import { useUiT } from '../i18n/useUiT';
import { useCopilot } from './CopilotProvider';
import type { CopilotMode } from './types';

const MODES: CopilotMode[] = ['manual', 'interactive', 'auto'];

/**
 * The composer's settings: which model answers, and how far the assistant may
 * act. Behind one gear rather than spread under the message box, so the box
 * stays a box to type in. Drawn only when there is something to choose.
 *
 * A change applies from the next turn, the one in flight keeps what it was
 * asked with, and both are remembered in this browser.
 */
export function CopilotSettingsButton() {
    const { models, model, chooseModel, modesOffered, mode, chooseMode, assistantName } = useCopilot();
    const { t } = useUiT();
    const choosesModel = models.length > 1;
    if (!choosesModel && !modesOffered) return null;

    return (
        <Dialog>
            <Tooltip>
                <TooltipTrigger asChild>
                    <DialogTrigger asChild>
                        <button
                            type="button"
                            aria-label={t('copilot.settings')}
                            data-testid="copilot-settings"
                            className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                        >
                            <Settings2 className="size-4" />
                        </button>
                    </DialogTrigger>
                </TooltipTrigger>
                <TooltipContent>{t('copilot.settings')}</TooltipContent>
            </Tooltip>
            <DialogContent className="max-w-[420px]" data-testid="copilot-settings-dialog">
                <DialogHeader>
                    <DialogTitle>{t('copilot.settingsTitle', { name: assistantName })}</DialogTitle>
                    <DialogDescription>{t('copilot.settingsHint')}</DialogDescription>
                </DialogHeader>
                <DialogBody className="space-y-5">
                    {choosesModel && (
                        <div className="space-y-1.5">
                            <label htmlFor="copilot-model" className="text-label font-[560] text-foreground">
                                {t('copilot.model')}
                            </label>
                            <select
                                id="copilot-model"
                                data-testid="copilot-model"
                                value={model ?? models[0].id}
                                onChange={(e) => chooseModel(e.target.value)}
                                className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-body-sm text-foreground outline-none focus:border-ring"
                            >
                                {models.map((m) => (
                                    <option key={m.id} value={m.id}>
                                        {m.label}
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}
                    {modesOffered && (
                        <fieldset className="space-y-1.5">
                            <legend className="mb-1.5 text-label font-[560] text-foreground">
                                {t('copilot.mode')}
                            </legend>
                            <RadioGroup
                                value={mode}
                                onValueChange={(v) => chooseMode(v as CopilotMode)}
                                aria-label={t('copilot.mode')}
                                data-testid="copilot-mode"
                            >
                                {MODES.map((m) => (
                                    <label
                                        key={m}
                                        htmlFor={`copilot-mode-${m}`}
                                        className={cn(
                                            'flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 transition-colors',
                                            mode === m
                                                ? 'border-primary bg-primary/5'
                                                : 'border-border hover:bg-secondary',
                                        )}
                                    >
                                        <RadioGroupItem
                                            id={`copilot-mode-${m}`}
                                            value={m}
                                            className="mt-0.5"
                                            data-testid={`copilot-mode-${m}`}
                                        />
                                        <span className="min-w-0">
                                            <span className="block text-body-sm font-[560] text-foreground">
                                                {t(`copilot.mode.${m}`)}
                                            </span>
                                            <span className="block text-caption text-muted-foreground">
                                                {t(`copilot.mode.${m}Hint`)}
                                            </span>
                                        </span>
                                    </label>
                                ))}
                            </RadioGroup>
                        </fieldset>
                    )}
                </DialogBody>
            </DialogContent>
        </Dialog>
    );
}

/** What the settings are now, in a line under the message box: "Auto · Claude Opus 5.5". */
export function CopilotSettingsSummary() {
    const { models, model, modesOffered, mode } = useCopilot();
    const { t } = useUiT();
    const label =
        models.length > 1 ? (models.find((m) => m.id === model)?.label ?? models[0].label) : undefined;
    const parts = [modesOffered ? t(`copilot.mode.${mode}`) : undefined, label].filter(Boolean);
    if (parts.length === 0) return null;
    return (
        <span className="truncate text-caption text-muted-foreground" data-testid="copilot-settings-summary">
            {parts.join(' · ')}
        </span>
    );
}
