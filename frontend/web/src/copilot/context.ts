import { create } from 'zustand';
import type { CopilotImage, CopilotSendInput } from '@slate/ui/src/copilot';

/**
 * What the person has attached to the message they're writing, shown as chips over the message
 * box and sent with it: a template to work from, a file's text, a picture of the selection. The
 * selection itself goes with every message unless they take its chip off.
 */

export type Attachment =
  | { kind: 'template'; id: string; name: string }
  | { kind: 'file'; name: string; text: string }
  | { kind: 'picture'; name: string; image: CopilotImage };

/** The most attachments one message carries, and the most of a file's text. */
export const MOST_ATTACHED = 4;
export const MOST_FILE = 12_000;
/** A file of more than this many bytes isn't read at all. */
export const MOST_FILE_BYTES = 512_000;
/** File types read as text. */
export const TEXT_FILES = '.txt,.md,.markdown,.csv,.tsv,.json,.yaml,.yml,.xml,.mmd,.mermaid,.xdraw,.puml,.sql,.ts,.js,.py,.java,.cs,.go,.rb,.html,.css';

interface ContextState {
  attached: Attachment[];
  /** The selection the person took off this message's context, as it was; it comes back when they select something else. */
  selectionOff: string | null;
}

export const useAttached = create<ContextState>(() => ({ attached: [], selectionOff: null }));

export function attach(item: Attachment) {
  useAttached.setState((s) => {
    const same = (a: Attachment) => a.kind === item.kind && (a.kind === 'template' ? a.id === (item as { id: string }).id : a.name === item.name);
    return { attached: [...s.attached.filter((a) => !same(a)), item].slice(-MOST_ATTACHED) };
  });
}

export function detach(index: number) {
  useAttached.setState((s) => ({ attached: s.attached.filter((_, i) => i !== index) }));
}

const key = (ids: string[]) => [...ids].sort().join(',');

/** Whether the selection goes with the next message. */
export function selectionWanted(selection: string[]): boolean {
  const off = useAttached.getState().selectionOff;
  return !!selection.length && off !== key(selection);
}

export function setSelectionWanted(selection: string[], wanted: boolean) {
  useAttached.setState({ selectionOff: wanted ? null : key(selection) });
}

/** The attachments as the model reads them: text, quoted with the rest of the context. */
export function describeAttached(attached: Attachment[]): string | null {
  const parts = attached
    .map((a) => {
      if (a.kind === 'template') return `They chose the template "${a.name}" (id ${a.id}) to work from.`;
      if (a.kind === 'file') return `A file they attached, "${a.name}":\n${a.text}`;
      return `A picture they attached: ${a.name}.`;
    })
    .filter(Boolean);
  return parts.length ? parts.join('\n\n') : null;
}

/**
 * A turn with the attachments added: their text in the context, their pictures with the
 * question's (at most four in all, as the platform takes). The chips are cleared once it's sent.
 */
export function withAttachments(input: CopilotSendInput): CopilotSendInput {
  const { attached } = useAttached.getState();
  if (!attached.length) return input;
  useAttached.setState({ attached: [] });
  const text = describeAttached(attached);
  const pictures = attached.flatMap((a) => (a.kind === 'picture' ? [a.image] : []));
  const images = [...(input.images ?? []), ...pictures].slice(0, 4);
  // before the catalogue, which goes last: the first thing cut when there's too much
  const { catalog, ...extra } = input.context?.extra ?? {};
  return {
    ...input,
    ...(images.length ? { images } : {}),
    context: { ...(input.context ?? {}), extra: { ...extra, ...(text ? { attached: text } : {}), ...(catalog ? { catalog } : {}) } },
  };
}
