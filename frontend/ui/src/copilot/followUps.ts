import type { CopilotFollowUp, CopilotMessage, CopilotSuggestion } from './types';

/**
 * What to offer under the conversation next — the chips below the transcript.
 *
 * Plain functions over the transcript and what the modules declared, with no
 * React and no DOM, because both panels draw these chips: the web's and the
 * phone's. One copy is the point — a follow-up a module declares is chosen the
 * same way wherever it is shown, and a fix to the choosing lands in both.
 *
 * A new conversation gets the screen's prompts. After a reply that brought no
 * follow-ups of its own: the follow-ups for the record it was about — found by
 * the reference in it, or failing that in the question — then for the topic it
 * talked about, or failing that the one asked about, and only when there was
 * neither, the screen's prompts not yet asked.
 */
export function nextPrompts({
    messages,
    suggestions,
    followUps,
    thinking,
    label,
}: {
    messages: CopilotMessage[];
    /** The screen's prompts, already permission-filtered. */
    suggestions: CopilotSuggestion[];
    /** Follow-ups by record and topic, already permission-filtered. */
    followUps: CopilotFollowUp[];
    /** Whether a reply is on its way. Nothing is offered over one. */
    thinking: boolean;
    /** Resolves a label that lives in data, with its optional `namespace:key` — `useUiT().label`. */
    label: (text: string, key: string | undefined) => string;
}): CopilotSuggestion[] {
    if (messages.length === 0) return suggestions.slice(0, 6);

    const last = messages[messages.length - 1];
    if (thinking || !last || last.role !== 'assistant') return [];
    if (last.blocks?.some((b) => b.kind === 'suggestions')) return [];

    const asked = new Set(messages.filter((m) => m.role === 'user').map((m) => m.text.trim()));
    const question = [...messages].reverse().find((m) => m.role === 'user');
    const prompt = (s: CopilotSuggestion) =>
        s.prompt ? label(s.prompt, s.promptKey) : label(s.label, s.labelKey);

    const reply = `${last.text}\n${JSON.stringify(last.blocks ?? [])}`;
    const offer = (chosen: CopilotFollowUp[], reference = '') =>
        chosen
            .map((f) => ({
                id: `${f.reference ?? f.topics?.[0] ?? ''}:${f.label}`,
                label: label(f.label, f.labelKey).replaceAll('{reference}', reference),
                prompt: (f.prompt ? label(f.prompt, f.promptKey) : label(f.label, f.labelKey)).replaceAll(
                    '{reference}',
                    reference,
                ),
                icon: f.icon,
            }))
            .filter((s) => !asked.has(s.prompt.trim()))
            .slice(0, 3);

    // The record it named, when it named one.
    const about = recordAbout([reply, question?.text ?? ''], followUps);
    if (about) {
        const byRecord = offer(
            followUps.filter((f) => f.reference === about.prefix),
            about.reference,
        );
        if (byRecord.length > 0) return byRecord;
    }

    // What it talked about, when it named nothing — most prominent first.
    const byTopic = offer(onTopic(last.text, followUps));
    if (byTopic.length > 0) return byTopic;

    // A reply that never named its subject — "that comparison is not
    // possible with the data here" — is still about what was asked.
    const byQuestion = offer(onTopic(question?.text ?? '', followUps));
    if (byQuestion.length > 0) return byQuestion;

    return suggestions.filter((s) => !asked.has(prompt(s).trim())).slice(0, 3);
}

/** LN-2026-000020, CLI-2026-000009: what people quote, and what a reply names. */
const REFERENCES = /(?<![\w-])([A-Z]{2,6})-\d{4}-\d{3,}(?![\w-])/g;

/**
 * The record a reply was about: the first reference in it that some module has
 * follow-ups for, looked for in each text in turn.
 */
export function recordAbout(
    texts: string[],
    followUps: CopilotFollowUp[],
): { reference: string; prefix: string } | undefined {
    const known = new Set(followUps.flatMap((f) => (f.reference ? [f.reference] : [])));
    for (const text of texts) {
        for (const match of text.matchAll(REFERENCES)) {
            if (known.has(match[1]!)) return { reference: match[0], prefix: match[1]! };
        }
    }
    return undefined;
}

/**
 * The follow-ups whose topics the reply talks about, the earliest-mentioned
 * first: a reply that opens on a goal and mentions the budget in passing is
 * about the goal.
 */
export function onTopic(text: string, followUps: CopilotFollowUp[]): CopilotFollowUp[] {
    const first = (topic: string) => {
        const escaped = topic.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const match = new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'iu').exec(text);
        return match ? match.index : -1;
    };

    return followUps
        .map((f, order) => {
            const at = (f.topics ?? []).map(first).filter((i) => i >= 0);
            return { f, order, at: at.length > 0 ? Math.min(...at) : -1 };
        })
        .filter((x) => x.at >= 0)
        .sort((a, b) => a.at - b.at || a.order - b.order)
        .map((x) => x.f);
}
