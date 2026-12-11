import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, FileText, LayoutTemplate, Maximize, MousePointer2, Network, Paperclip, Plus, Presentation, Search, X } from 'lucide-react';
import { useCopilot } from '@slate/ui/src/copilot';
import { useT } from '../i18n';
import { runOnBoard, snapshotBoard, useBoard } from './board';
import { catalogItems, type LibraryItem } from './catalog';
import { MOST_FILE, MOST_FILE_BYTES, TEXT_FILES, attach, detach, selectionWanted, setSelectionWanted, useAttached, type Attachment } from './context';
import type { CopilotOp } from './tools/ops';

/**
 * The message box's context: chips over it for what goes with the message (the selection, a
 * template, a file, a picture), and, beside the model picker, the way to add one, with a few
 * things to do on the board right away.
 */
export function ContextBar({ children }: { children?: React.ReactNode }) {
  const t = useT();
  const anchor = useRef<HTMLSpanElement>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [open, setOpen] = useState(false);

  // the chips sit over the message box, in the panel's composer: a place of our own at its top
  useLayoutEffect(() => {
    let node: HTMLElement | null = anchor.current;
    while (node && !node.querySelector('textarea')) node = node.parentElement;
    if (!node) return;
    const place = document.createElement('div');
    place.dataset.testid = 'copilot-context';
    node.prepend(place);
    setHost(place);
    return () => place.remove();
  }, []);

  return (
    <span ref={anchor} className="relative flex items-center gap-1">
      {host && createPortal(<Chips />, host)}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="cv-button flex h-7 items-center gap-1 rounded-md px-1.5 text-caption text-muted-foreground hover:bg-secondary hover:text-foreground"
        data-testid="copilot-add-context"
      >
        <Paperclip className="size-3.5" aria-hidden /> {t('copilot.addContext')}
      </button>
      {children}
      {open && <ContextMenu onClose={() => setOpen(false)} />}
    </span>
  );
}

function Chips() {
  const t = useT();
  const selection = useBoard((s) => s.board?.selection ?? []);
  const attached = useAttached((s) => s.attached);
  const off = useAttached((s) => s.selectionOff);
  const withSelection = selectionWanted(selection);
  if (!selection.length && !attached.length) return null;
  void off;

  return (
    <ul className="mb-2 flex flex-wrap gap-1.5" aria-label={t('copilot.attachedContext')}>
      {selection.length > 0 &&
        (withSelection ? (
          <Chip icon={<MousePointer2 className="size-3.5" aria-hidden />} label={t('copilot.ctxSelection', { count: selection.length })} onRemove={() => setSelectionWanted(selection, false)} testId="copilot-chip-selection" />
        ) : (
          <li>
            <button
              type="button"
              onClick={() => setSelectionWanted(selection, true)}
              className="cv-button inline-flex h-7 items-center gap-1 rounded-full border border-dashed border-border px-2.5 text-caption text-muted-foreground hover:bg-secondary"
              data-testid="copilot-chip-selection-off"
            >
              <Plus className="size-3.5" aria-hidden /> {t('copilot.ctxSelection', { count: selection.length })}
            </button>
          </li>
        ))}
      {attached.map((a, i) => (
        <Chip key={`${a.kind}:${a.name}`} icon={chipIcon(a)} label={chipLabel(a, t)} onRemove={() => detach(i)} testId={`copilot-chip-${a.kind}`} />
      ))}
    </ul>
  );
}

function chipIcon(a: Attachment) {
  if (a.kind === 'picture') return <img src={`data:${a.image.mediaType};base64,${a.image.data}`} alt="" className="size-5 rounded object-cover" />;
  return a.kind === 'template' ? <LayoutTemplate className="size-3.5" aria-hidden /> : <FileText className="size-3.5" aria-hidden />;
}

function chipLabel(a: Attachment, t: ReturnType<typeof useT>) {
  return a.kind === 'template' ? t('copilot.ctxTemplate', { name: a.name }) : a.name;
}

function Chip({ icon, label, onRemove, testId }: { icon: React.ReactNode; label: string; onRemove: () => void; testId: string }) {
  const t = useT();
  return (
    <li className="inline-flex h-7 max-w-full items-center gap-1 rounded-full border border-border bg-secondary/60 ps-2 pe-0.5 text-caption" data-testid={testId}>
      {icon}
      <span className="max-w-[14rem] truncate">{label}</span>
      <button
        type="button"
        onClick={onRemove}
        aria-label={t('copilot.ctxRemove', { name: label })}
        className="cv-button flex size-6 items-center justify-center rounded-full text-muted-foreground hover:bg-background hover:text-foreground"
      >
        <X className="size-3" aria-hidden />
      </button>
    </li>
  );
}

const QUICK: { op: CopilotOp; icon: typeof Network; label: 'action.layout.vertical' | 'action.zoomFit' | 'action.present' }[] = [
  { op: { op: 'layout', direction: 'down' }, icon: Network, label: 'action.layout.vertical' },
  { op: { op: 'zoom', to: 'fit' }, icon: Maximize, label: 'action.zoomFit' },
  { op: { op: 'present' }, icon: Presentation, label: 'action.present' },
];

function ContextMenu({ onClose }: { onClose: () => void }) {
  const t = useT();
  const { acceptImages } = useCopilot();
  const board = useBoard((s) => s.board);
  const [choosing, setChoosing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const empty = !board || board.description.startsWith('(the board is empty)');

  useEffect(() => {
    menu.current?.querySelector<HTMLElement>('button')?.focus();
    const away = (e: PointerEvent) => !menu.current?.parentElement?.contains(e.target as Node) && onClose();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [onClose]);

  const picture = async () => {
    const image = await snapshotBoard().catch(() => null);
    if (image) attach({ kind: 'picture', name: board?.selection.length ? t('copilot.ctxPictureSelection') : t('copilot.ctxPictureBoard'), image });
    onClose();
  };

  const readFile = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > MOST_FILE_BYTES) return setProblem(t('copilot.fileTooBig'));
    const text = await f.text().catch(() => '');
    // a file with control characters other than whitespace isn't text
    // eslint-disable-next-line no-control-regex
    if (!text.trim() || /[\x00-\x08\x0e-\x1f]/.test(text.slice(0, 2000))) return setProblem(t('copilot.fileUnreadable'));
    attach({ kind: 'file', name: f.name.slice(0, 80), text: text.slice(0, MOST_FILE) });
    onClose();
  };

  const row = 'cv-button flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-start text-label hover:bg-secondary disabled:opacity-50';

  return (
    <div ref={menu} role="menu" aria-label={t('copilot.addContext')} className="absolute bottom-full end-0 z-30 mb-2 w-64 rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-lg" data-testid="copilot-context-menu">
      {choosing ? (
        <TemplatePicker
          onPick={(item) => {
            attach({ kind: 'template', id: item.id, name: item.name });
            onClose();
          }}
        />
      ) : (
        <>
          {acceptImages && (
            <button type="button" role="menuitem" className={row} onClick={() => void picture()} disabled={empty}>
              <Camera className="size-4 text-muted-foreground" aria-hidden />
              {board?.selection.length ? t('copilot.menuPictureSelection') : t('copilot.menuPictureBoard')}
            </button>
          )}
          <button type="button" role="menuitem" className={row} onClick={() => setChoosing(true)}>
            <LayoutTemplate className="size-4 text-muted-foreground" aria-hidden />
            {t('copilot.menuTemplate')}
          </button>
          <button type="button" role="menuitem" className={row} onClick={() => file.current?.click()}>
            <FileText className="size-4 text-muted-foreground" aria-hidden />
            {t('copilot.menuFile')}
          </button>
          <input ref={file} type="file" accept={TEXT_FILES} hidden data-testid="copilot-file-input" onChange={(e) => void readFile(e.target.files?.[0]).finally(() => (e.target.value = ''))} />
          {problem && (
            <p role="alert" className="px-2 py-1 text-caption text-destructive">
              {problem}
            </p>
          )}
          <p className="mt-1 border-t border-border px-2 pb-0.5 pt-1.5 text-caption font-medium uppercase tracking-wider text-muted-foreground">{t('copilot.doNow')}</p>
          {QUICK.map(({ op, icon: Icon, label }) => (
            <button
              key={label}
              type="button"
              role="menuitem"
              className={row}
              disabled={empty || (op.op === 'layout' && board?.editable === false)}
              onClick={() => {
                void runOnBoard([op]).catch(() => {});
                onClose();
              }}
            >
              <Icon className="size-4 text-muted-foreground" aria-hidden />
              {t(label)}
            </button>
          ))}
        </>
      )}
    </div>
  );
}

function TemplatePicker({ onPick }: { onPick: (item: LibraryItem) => void }) {
  const t = useT();
  const [all, setAll] = useState<LibraryItem[]>([]);
  const [query, setQuery] = useState('');
  useEffect(() => {
    void catalogItems().then((items) => setAll(items.filter((i) => i.kind === 'template')));
  }, []);
  const q = query.trim().toLowerCase();
  const shown = all.filter((i) => !q || `${i.name} ${i.detail}`.toLowerCase().includes(q)).slice(0, 30);
  return (
    <div className="space-y-1">
      <label className="flex items-center gap-1.5 rounded-md border border-input bg-background px-2">
        <Search className="size-3.5 text-muted-foreground" aria-hidden />
        <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('copilot.findTemplate')} aria-label={t('copilot.findTemplate')} className="h-8 min-w-0 flex-1 bg-transparent text-label outline-none" />
      </label>
      <ul className="max-h-60 overflow-auto" role="listbox" aria-label={t('copilot.menuTemplate')}>
        {shown.map((item) => (
          <li key={item.id}>
            <button type="button" role="option" aria-selected={false} onClick={() => onPick(item)} className="cv-button flex w-full flex-col items-start rounded-md px-2 py-1 text-start hover:bg-secondary">
              <span className="text-label">{item.name}</span>
              <span className="text-caption text-muted-foreground">{item.detail}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
