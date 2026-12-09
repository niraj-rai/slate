import { Fragment, type ReactNode } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { cn } from '../../lib/cn';

/**
 * The markdown an assistant reply may use, rendered without any HTML.
 *
 * <b>What it covers.</b> Headings, paragraphs, bullet and numbered lists (nested
 * one level by indentation), quotes, fenced code, tables, rules, and inline
 * bold, italics, strikethrough, code and links — the shapes a model writes when
 * it is asked to explain something, and the ones that read badly as raw
 * asterisks and pipes. The first version did four of them, and a reply that
 * summarised an application as a table arrived as a paragraph of `| --- |`.
 *
 * <b>What it will not do.</b> Render HTML, images or anything not listed. A
 * reply is untrusted text — the model produced it, and part of what it read was
 * typed by somebody else — so everything is built as React nodes from parsed
 * text, and anything unrecognised is shown literally rather than interpreted.
 *
 * <b>Links.</b> A path inside the console (`/applications/app_1`) goes through
 * `onNavigate`, so it moves the console rather than opening a second copy of it
 * in a new tab. Anything else opens in a new tab with `noopener noreferrer`, and
 * only http, https and mailto survive — a `javascript:` URL renders as its label.
 */
export function RichText({ text, onNavigate }: { text: string; onNavigate?: (path: string) => void }) {
    const blocks = parse(text);

    return (
        <div className="space-y-2.5 text-body-sm leading-relaxed text-foreground">
            {blocks.map((block, i) => (
                <BlockNode key={i} block={block} onNavigate={onNavigate} />
            ))}
        </div>
    );
}

// ── Blocks ───────────────────────────────────────────────────────────────────

type ListItem = { text: string; children: ListItem[] };

export type RichBlock =
    | { kind: 'paragraph'; text: string }
    | { kind: 'heading'; level: 1 | 2 | 3; text: string }
    | { kind: 'list'; ordered: boolean; start: number; items: ListItem[] }
    | { kind: 'quote'; text: string }
    | { kind: 'code'; text: string; language?: string }
    | { kind: 'table'; header: string[]; align: ('left' | 'right' | 'center')[]; rows: string[][] }
    | { kind: 'rule' };

function BlockNode({ block, onNavigate }: { block: RichBlock; onNavigate?: (path: string) => void }) {
    const line = (text: string) => inline(text, onNavigate);

    switch (block.kind) {
        case 'heading':
            return (
                <p
                    role="heading"
                    aria-level={block.level + 2}
                    className={cn(
                        'font-semibold text-foreground',
                        block.level === 1 ? 'pt-1 text-body' : 'text-body-sm',
                        block.level === 3 && 'text-muted-foreground',
                    )}
                >
                    {line(block.text)}
                </p>
            );

        case 'list':
            return <List block={block} line={line} />;

        case 'quote':
            return (
                <blockquote className="whitespace-pre-wrap border-l-2 border-primary/40 pl-3 text-muted-foreground">
                    {line(block.text)}
                </blockquote>
            );

        case 'code':
            return (
                <pre
                    className="overflow-x-auto rounded-lg border border-border bg-muted/60 px-3 py-2 font-mono text-[0.8rem] leading-relaxed"
                    aria-label={block.language ? `${block.language} code` : undefined}
                >
                    <code>{block.text}</code>
                </pre>
            );

        case 'table':
            return (
                // Scrolls inside itself: the panel is narrow and stays narrow.
                <div className="overflow-x-auto rounded-lg border border-border">
                    <table className="w-full border-collapse text-label">
                        <thead className="bg-muted/50">
                            <tr>
                                {block.header.map((cell, i) => (
                                    <th
                                        key={i}
                                        className={cn(
                                            'whitespace-nowrap px-2.5 py-1.5 font-medium text-muted-foreground',
                                            alignClass(block.align[i]),
                                        )}
                                    >
                                        {line(cell)}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                            {block.rows.map((row, r) => (
                                <tr key={r}>
                                    {block.header.map((_, c) => (
                                        <td
                                            key={c}
                                            className={cn(
                                                'px-2.5 py-1.5 align-top',
                                                alignClass(block.align[c]),
                                                block.align[c] === 'right' && 'tabular-nums',
                                            )}
                                        >
                                            {line(row[c] ?? '')}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            );

        case 'rule':
            return <hr className="border-border" />;

        case 'paragraph':
            return <p className="whitespace-pre-wrap">{line(block.text)}</p>;
    }
}

function List({
    block,
    line,
}: {
    block: Extract<RichBlock, { kind: 'list' }>;
    line: (text: string) => ReactNode[];
}) {
    const render = (entries: ListItem[], ordered: boolean, start: number, nested: boolean) => {
        const Tag = ordered ? 'ol' : 'ul';
        return (
            <Tag
                start={ordered && start !== 1 ? start : undefined}
                className={cn(
                    'space-y-1 pl-5 marker:text-muted-foreground',
                    ordered ? 'list-decimal' : nested ? 'list-[circle]' : 'list-disc',
                    nested && 'mt-1',
                )}
            >
                {entries.map((item, i) => (
                    <li key={i}>
                        {line(item.text)}
                        {item.children.length > 0 && render(item.children, false, 1, true)}
                    </li>
                ))}
            </Tag>
        );
    };

    return render(block.items, block.ordered, block.start, false);
}

function alignClass(align: 'left' | 'right' | 'center' | undefined) {
    return align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left';
}

// ── Parsing ──────────────────────────────────────────────────────────────────

const BULLET = /^(\s*)[-*+]\s+(.*)$/;
const NUMBERED = /^(\s*)(\d+)[.)]\s+(.*)$/;
const HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const FENCE = /^\s*```\s*([\w+-]*)\s*$/;
const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/;
const TABLE_DIVIDER = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
const QUOTE = /^\s*>\s?/;

/** The blocks a reply becomes. Exported for its tests. */
export function parse(text: string): RichBlock[] {
    const lines = text.replace(/\r\n?/g, '\n').split('\n');
    const blocks: RichBlock[] = [];
    let paragraph: string[] = [];

    const flush = () => {
        if (paragraph.length === 0) return;
        blocks.push({ kind: 'paragraph', text: paragraph.join('\n') });
        paragraph = [];
    };

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i]!;

        // Fenced code: everything to the closing fence, literally. An unclosed
        // fence runs to the end, which is what a model cut off mid-answer wrote.
        const fence = FENCE.exec(line);
        if (fence) {
            flush();
            const body: string[] = [];
            while (++i < lines.length && !FENCE.test(lines[i]!)) body.push(lines[i]!);
            blocks.push({ kind: 'code', text: body.join('\n'), language: fence[1] || undefined });
            continue;
        }

        if (line.trim() === '') {
            flush();
            continue;
        }

        const heading = HEADING.exec(line);
        if (heading) {
            flush();
            blocks.push({
                kind: 'heading',
                level: Math.min(heading[1]!.length, 3) as 1 | 2 | 3,
                text: heading[2]!,
            });
            continue;
        }

        if (RULE.test(line)) {
            flush();
            blocks.push({ kind: 'rule' });
            continue;
        }

        // A table is a row of pipes followed by a divider row. Without the
        // divider it is a sentence that happens to contain a pipe.
        if (line.includes('|') && i + 1 < lines.length && TABLE_DIVIDER.test(lines[i + 1]!)) {
            flush();
            const header = cells(line);
            const align = cells(lines[i + 1]!).map((c) =>
                c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : 'left',
            ) as ('left' | 'right' | 'center')[];
            const rows: string[][] = [];
            i += 1;
            while (i + 1 < lines.length && lines[i + 1]!.includes('|') && lines[i + 1]!.trim() !== '') {
                rows.push(cells(lines[++i]!));
            }
            blocks.push({ kind: 'table', header, align, rows });
            continue;
        }

        if (QUOTE.test(line)) {
            flush();
            const quoted = [line.replace(QUOTE, '')];
            while (i + 1 < lines.length && QUOTE.test(lines[i + 1]!))
                quoted.push(lines[++i]!.replace(QUOTE, ''));
            blocks.push({ kind: 'quote', text: quoted.join('\n') });
            continue;
        }

        const bullet = BULLET.exec(line);
        const numbered = NUMBERED.exec(line);
        if (bullet || numbered) {
            flush();
            const indent = (bullet ?? numbered)![1]!.length;
            const itemText = bullet ? bullet[2]! : numbered![3]!;
            const ordered = !bullet;
            const last = blocks.at(-1);

            // Indented under the previous item: a child of it. One level, which
            // is as deep as anything in a panel this wide should go.
            if (indent >= 2 && last?.kind === 'list' && last.items.length > 0) {
                last.items.at(-1)!.children.push({ text: itemText, children: [] });
                continue;
            }

            if (last?.kind === 'list' && last.ordered === ordered) {
                last.items.push({ text: itemText, children: [] });
            } else {
                blocks.push({
                    kind: 'list',
                    ordered,
                    start: numbered ? Number(numbered[2]) : 1,
                    items: [{ text: itemText, children: [] }],
                });
            }
            continue;
        }

        // A line continuing the previous list item, indented under it.
        const last = blocks.at(-1);
        if (paragraph.length === 0 && /^\s{2,}\S/.test(line) && last?.kind === 'list') {
            const item = last.items.at(-1)!;
            const target = item.children.at(-1) ?? item;
            target.text += ` ${line.trim()}`;
            continue;
        }

        paragraph.push(line);
    }

    flush();
    return blocks;
}

function cells(row: string): string[] {
    return row
        .trim()
        .replace(/^\|/, '')
        .replace(/\|$/, '')
        .split('|')
        .map((cell) => cell.trim());
}

// ── Inline ───────────────────────────────────────────────────────────────────

// Links first, then code, then bold, strikethrough, italics — one pass, so a
// link's label can hold emphasis without the emphasis rule eating the
// brackets, and code keeps its asterisks literal. Underscore italics need word
// boundaries, so snake_case_names stay as written. Last, a record's reference
// written bare — CLI-2026-000009 — which is drawn as the chip a backticked one
// is, so it reads the same however the model happened to write it.
const INLINE =
    /(\[[^\]]+\]\([^)\s]+\))|(`[^`]+`)|(\*\*[^*]+\*\*)|(~~[^~]+~~)|(\*[^*\s](?:[^*]*[^*\s])?\*)|((?<![\w])_[^_\s](?:[^_]*[^_\s])?_(?![\w]))|((?<![\w-])[A-Z]{2,6}-\d{4}-\d{3,}(?![\w-]))/g;

/** A reference people quote: LAN-2026-000005, CLI-2026-000009. */
const REFERENCE = /^[A-Z]{2,6}-\d{4}-\d{3,}$/;

/**
 * Whether backticked text is code — a permission, a field, a path — rather
 * than the name of something. Code keeps the monospace look; a name or a
 * reference is drawn as a label.
 */
function isCode(text: string): boolean {
    if (REFERENCE.test(text)) return false;
    return /[./\\_:=(){}<>[\]$@#]/.test(text) || /^[a-z][a-z0-9]*[A-Z]/.test(text);
}

function inline(text: string, onNavigate?: (path: string) => void): ReactNode[] {
    const nodes: ReactNode[] = [];
    let cursor = 0;
    let key = 0;

    for (const match of text.matchAll(INLINE)) {
        const index = match.index ?? 0;
        if (index > cursor) nodes.push(<Fragment key={key++}>{text.slice(cursor, index)}</Fragment>);

        const token = match[0];

        if (token.startsWith('[')) {
            const [, label, href] = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(token)!;
            nodes.push(<Link key={key++} label={label!} href={href!} onNavigate={onNavigate} />);
        } else if (token.startsWith('`')) {
            const body = token.slice(1, -1);
            nodes.push(
                isCode(body) ? (
                    <code key={key++} className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]">
                        {body}
                    </code>
                ) : (
                    <EntityChip key={key++}>{body}</EntityChip>
                ),
            );
        } else if (REFERENCE.test(token)) {
            nodes.push(<EntityChip key={key++}>{token}</EntityChip>);
        } else if (token.startsWith('**')) {
            nodes.push(
                <strong key={key++} className="font-semibold">
                    {inline(token.slice(2, -2), onNavigate)}
                </strong>,
            );
        } else if (token.startsWith('~~')) {
            nodes.push(<s key={key++}>{token.slice(2, -2)}</s>);
        } else {
            nodes.push(<em key={key++}>{inline(token.slice(1, -1), onNavigate)}</em>);
        }

        cursor = index + token.length;
    }

    if (cursor < text.length) nodes.push(<Fragment key={key++}>{text.slice(cursor)}</Fragment>);
    return nodes;
}

function Link({
    label,
    href,
    onNavigate,
}: {
    label: string;
    href: string;
    onNavigate?: (path: string) => void;
}) {
    const className = 'font-medium text-primary underline underline-offset-2 hover:text-primary/80';

    // Inside the console: moved there, in this tab — unless somebody asked for
    // a new one, which a modifier key or a middle click still gives them.
    // Drawn as a chip that looks pressable, because it is: the quiet chip a
    // name or reference gets is reserved for what goes nowhere.
    if (inConsole(href) && onNavigate) {
        return (
            <a
                href={href}
                className="inline-flex items-center gap-0.5 rounded-md border border-primary/30 bg-primary/5 px-1.5 py-px align-baseline text-[0.9em] font-medium text-primary no-underline transition-colors hover:border-primary/50 hover:bg-primary/10"
                onClick={(event) => {
                    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
                    event.preventDefault();
                    onNavigate(href);
                }}
            >
                {label}
                <ArrowUpRight aria-hidden className="size-3 shrink-0" />
            </a>
        );
    }

    // A scheme we do not allow renders as its own label rather than
    // disappearing — silently dropping content is how a reader ends up trusting
    // a sentence that is missing a word.
    if (!safeHref(href)) return <>{label}</>;

    return (
        <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
            {label}
        </a>
    );
}

/**
 * A record's name or reference, as a label rather than as text or a control.
 *
 * Set apart so a name reads as a thing — Priya Shah, CLI-2026-000009 — and
 * deliberately inert: no hover, no pointer, no colour of its own. It was drawn
 * as inline code, on a grey ground that read as a selection or a button, and a
 * person pressed it expecting to go somewhere. Only a link looks pressable.
 */
function EntityChip({ children }: { children: ReactNode }) {
    return (
        <span className="inline-flex items-center rounded-md border border-border bg-muted/40 px-1.5 py-px align-baseline text-[0.9em] font-medium text-foreground tabular-nums">
            {children}
        </span>
    );
}

function inConsole(href: string): boolean {
    return href.startsWith('/') && !href.startsWith('//');
}

function safeHref(href: string): boolean {
    if (inConsole(href) || href.startsWith('#')) return true;
    try {
        const { protocol } = new URL(href, 'https://placeholder.invalid');
        return protocol === 'http:' || protocol === 'https:' || protocol === 'mailto:';
    } catch {
        return false;
    }
}
