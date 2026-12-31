/**
 * Reads the markdown an assistant reply may use into blocks — no React, so the
 * web's `RichText` and the phone's draw the same reading of the same reply.
 *
 * Everything it returns is text. Anything it does not recognise stays literal.
 */

export type ListItem = { text: string; children: ListItem[] };

export type RichBlock =
    | { kind: 'paragraph'; text: string }
    | { kind: 'heading'; level: 1 | 2 | 3; text: string }
    | { kind: 'list'; ordered: boolean; start: number; items: ListItem[] }
    | { kind: 'quote'; text: string }
    | { kind: 'code'; text: string; language?: string }
    | { kind: 'table'; header: string[]; align: ('left' | 'right' | 'center')[]; rows: string[][] }
    | { kind: 'rule' };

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
export const INLINE =
    /(\[[^\]]+\]\([^)\s]+\))|(`[^`]+`)|(\*\*[^*]+\*\*)|(~~[^~]+~~)|(\*[^*\s](?:[^*]*[^*\s])?\*)|((?<![\w])_[^_\s](?:[^_]*[^_\s])?_(?![\w]))|((?<![\w-])[A-Z]{2,6}-\d{4}-\d{3,}(?![\w-]))/g;

/** A reference people quote: LAN-2026-000005, CLI-2026-000009. */
export const REFERENCE = /^[A-Z]{2,6}-\d{4}-\d{3,}$/;

/**
 * Whether backticked text is code — a permission, a field, a path — rather
 * than the name of something. Code keeps the monospace look; a name or a
 * reference is drawn as a label.
 */
export function isCode(text: string): boolean {
    if (REFERENCE.test(text)) return false;
    return /[./\\_:=(){}<>[\]$@#]/.test(text) || /^[a-z][a-z0-9]*[A-Z]/.test(text);
}
