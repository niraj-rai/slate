import { useState } from 'react';
import { Button } from '../../primitives/button';
import { DatePicker } from '../../primitives/date-picker';
import { Input } from '../../primitives/input';
import { Label } from '../../primitives/label';
import { Textarea } from '../../primitives/textarea';
import { Switch } from '../../primitives/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../primitives/select';
import { useUiT } from '../../i18n/useUiT';
import { cn } from '../../lib/cn';
import type { CopilotField, CopilotFormBlock } from '../types';

/**
 * A form the assistant drew, filled in without leaving the conversation.
 *
 * Validation here is the shallow kind — required fields are required, and
 * nothing more. The server draws this form and the server receives the
 * submission, so it is the only party that can judge whether the answer is any
 * good; a second opinion in the browser would be a second set of rules to keep
 * in step with the first.
 */
export function CopilotForm({
    block,
    disabled,
    onSubmit,
}: {
    block: CopilotFormBlock;
    /** True once this reply has been acted on. A lead should not be raised twice. */
    disabled?: boolean;
    onSubmit: (values: Record<string, unknown>) => void;
}) {
    const [values, setValues] = useState<Record<string, unknown>>(() => initialValues(block.fields));
    const [touched, setTouched] = useState(false);
    const { t } = useUiT();

    const missing = missingValues(block.fields, values);

    function submit() {
        setTouched(true);
        if (missing.length > 0) return;
        onSubmit(values);
    }

    return (
        <div className="rounded-xl border border-border bg-card/60 p-3">
            {block.title && <p className="text-body-sm font-semibold text-foreground">{block.title}</p>}
            {block.description && (
                <p className="mt-0.5 text-label leading-relaxed text-muted-foreground">{block.description}</p>
            )}

            <CopilotFields
                className="mt-3"
                idPrefix="copilot-form"
                fields={block.fields}
                values={values}
                onChange={setValues}
                touched={touched}
                disabled={disabled}
            />

            <Button size="sm" className="mt-3 w-full" disabled={disabled} onClick={submit}>
                {block.submitLabel ?? t('copilot.send')}
            </Button>
        </div>
    );
}

/** Each field empty, or holding what was given for it — a switch is off rather than blank. */
export function initialValues(
    fields: CopilotField[],
    given: Record<string, unknown> = {},
): Record<string, unknown> {
    return Object.fromEntries(
        fields.map((f) => [f.name, given[f.name] ?? (f.kind === 'switch' ? false : '')]),
    );
}

/** The required fields with nothing in them. */
export function missingValues(fields: CopilotField[], values: Record<string, unknown>): CopilotField[] {
    return fields.filter((f) => 'required' in f && f.required && isEmpty(values[f.name]));
}

/**
 * The inputs themselves, for a form the assistant drew and for a command card.
 *
 * One renderer, so a field the assistant asks for looks the same whichever of
 * the two asked for it.
 */
export function CopilotFields({
    fields,
    values,
    onChange,
    touched,
    disabled,
    idPrefix,
    className,
}: {
    fields: CopilotField[];
    values: Record<string, unknown>;
    onChange: (next: (values: Record<string, unknown>) => Record<string, unknown>) => void;
    touched: boolean;
    disabled?: boolean;
    idPrefix: string;
    className?: string;
}) {
    // A field's words in the person's language when its module translated
    // them; otherwise, or when the catalog lacks the key, as written.
    const { t, label } = useUiT();
    const words = (text: string | undefined, key: string | undefined) =>
        text === undefined ? undefined : label(text, key);

    return (
        <div className={cn('space-y-3', className)}>
            {fields.map((field) => {
                const invalid =
                    touched && 'required' in field && field.required && isEmpty(values[field.name]);
                const set = (value: unknown) => onChange((v) => ({ ...v, [field.name]: value }));

                return (
                    <div key={field.name} className="space-y-1.5">
                        <Label htmlFor={`${idPrefix}-${field.name}`} className="text-label">
                            {label(field.label, field.labelKey)}
                            {'required' in field && field.required && (
                                <span className="ml-0.5 text-destructive">*</span>
                            )}
                        </Label>

                        {field.kind === 'textarea' ? (
                            <Textarea
                                id={`${idPrefix}-${field.name}`}
                                rows={3}
                                disabled={disabled}
                                placeholder={words(field.placeholder, field.placeholderKey)}
                                value={String(values[field.name] ?? '')}
                                onChange={(e) => set(e.target.value)}
                            />
                        ) : field.kind === 'select' ? (
                            <Select
                                disabled={disabled}
                                value={String(values[field.name] ?? '')}
                                onValueChange={set}
                            >
                                <SelectTrigger id={`${idPrefix}-${field.name}`} className="h-9">
                                    <SelectValue placeholder={t('copilot.form.choose')} />
                                </SelectTrigger>
                                <SelectContent>
                                    {field.options.map((o) => (
                                        <SelectItem key={o.value} value={o.value}>
                                            {label(o.label, o.labelKey)}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        ) : field.kind === 'switch' ? (
                            <div className="flex items-center gap-2">
                                <Switch
                                    id={`${idPrefix}-${field.name}`}
                                    disabled={disabled}
                                    checked={Boolean(values[field.name])}
                                    onCheckedChange={set}
                                />
                            </div>
                        ) : field.kind === 'date' ? (
                            <DatePicker
                                id={`${idPrefix}-${field.name}`}
                                disabled={disabled}
                                value={String(values[field.name] ?? '')}
                                onChange={set}
                            />
                        ) : (
                            <Input
                                id={`${idPrefix}-${field.name}`}
                                type={field.kind === 'number' ? 'number' : 'text'}
                                disabled={disabled}
                                placeholder={
                                    'placeholder' in field
                                        ? words(field.placeholder, field.placeholderKey)
                                        : undefined
                                }
                                min={field.kind === 'number' ? field.min : undefined}
                                max={field.kind === 'number' ? field.max : undefined}
                                step={field.kind === 'number' ? field.step : undefined}
                                value={String(values[field.name] ?? '')}
                                onChange={(e) =>
                                    set(
                                        field.kind === 'number'
                                            ? numberOrBlank(e.target.value)
                                            : e.target.value,
                                    )
                                }
                            />
                        )}

                        {field.help && !invalid && (
                            <p className="text-caption leading-snug text-muted-foreground">
                                {label(field.help, field.helpKey)}
                            </p>
                        )}
                        {invalid && (
                            <p className="text-caption text-destructive">{t('copilot.form.required')}</p>
                        )}
                    </div>
                );
            })}
        </div>
    );
}

function isEmpty(value: unknown): boolean {
    return value === '' || value === undefined || value === null;
}

/**
 * An empty number input is empty, not zero.
 *
 * `Number('')` is 0, so binding it directly turns "I have not filled this in"
 * into "the amount is nothing" — and a required-field check then passes on a
 * field nobody answered.
 */
function numberOrBlank(raw: string): number | '' {
    return raw === '' ? '' : Number(raw);
}
