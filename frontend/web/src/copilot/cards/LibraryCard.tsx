import { useEffect, useMemo, useState } from 'react';
import { Check, Loader2, Plus, Undo2 } from 'lucide-react';
import type { CopilotBlockRenderer } from '@slate/ui/src/copilot';
import { useT, type TKey } from '../../i18n';
import { useBoard } from '../board';
import { findItem, itemPreview, type LibraryItem, type LibraryKind } from '../catalog';
import type { CopilotOp } from '../tools/ops';
import { checkLibrary } from './data';
import { usePlan } from './plan';
import { Card, CardButton } from './ui';

/**
 * Templates, library shapes and icons a reply offers, each drawn small with its own Insert, which
 * puts it on the board as one undo step (and Undo takes it off again). Ids the app doesn't have are
 * left out, not guessed at.
 */
export const LibraryCard: CopilotBlockRenderer<unknown> = ({ data, messageId, title }) => {
  const t = useT();
  const checked = useMemo(() => checkLibrary(data), [data]);
  const [items, setItems] = useState<LibraryItem[] | null>(null);

  useEffect(() => {
    let gone = false;
    void Promise.all((checked?.items ?? []).map((i) => findItem(i.kind, i.id).catch(() => null))).then((found) => {
      if (!gone) setItems(found.filter((i): i is LibraryItem => !!i));
    });
    return () => {
      gone = true;
    };
  }, [checked]);

  if (!checked) return null;
  return (
    <Card testId="copilot-library" label={title ?? t('copilot.libraryTitle')}>
      {!title && <p className="text-body-sm font-medium">{t('copilot.libraryTitle')}</p>}
      {items === null ? (
        <p className="inline-flex items-center gap-1.5 text-caption text-muted-foreground" role="status">
          <Loader2 className="size-3.5 animate-spin" aria-hidden /> {t('copilot.loadingLibrary')}
        </p>
      ) : items.length ? (
        <ul className="grid grid-cols-2 gap-2">
          {items.map((item) => (
            <LibraryTile key={`${item.kind}:${item.id}`} item={item} cardKey={`${messageId ?? 'reply'}:library:${item.kind}:${item.id}`} />
          ))}
        </ul>
      ) : (
        <p className="text-caption text-muted-foreground">{t('copilot.notInLibrary')}</p>
      )}
    </Card>
  );
};

const KIND: Record<LibraryKind, TKey> = { template: 'copilot.kind.template', shape: 'copilot.kind.shape', icon: 'copilot.kind.icon' };

function LibraryTile({ item, cardKey }: { item: LibraryItem; cardKey: string }) {
  const t = useT();
  const [preview, setPreview] = useState<string | null | undefined>(undefined);
  const ops = useMemo<CopilotOp[]>(() => [{ op: item.kind, id: item.id } as CopilotOp], [item]);
  const { state, apply, undo } = usePlan(cardKey, ops);
  const editable = useBoard((s) => s.board?.editable !== false);

  useEffect(() => {
    let gone = false;
    const dark = document.documentElement.classList.contains('dark');
    itemPreview(item, dark)
      .then((url) => !gone && setPreview(url))
      .catch(() => !gone && setPreview(null));
    return () => {
      gone = true;
    };
  }, [item]);

  return (
    <li className="flex min-w-0 flex-col gap-1.5 rounded-lg border border-border bg-background p-2" data-testid="copilot-library-item">
      <div className="flex h-20 items-center justify-center overflow-hidden rounded-md bg-muted/40">
        {preview === undefined && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden />}
        {preview && <img src={preview} alt="" className="max-h-full max-w-full object-contain" />}
      </div>
      <div className="min-w-0">
        <p className="truncate text-label font-medium" title={item.name}>
          {item.name}
        </p>
        <p className="truncate text-caption text-muted-foreground">
          {t(KIND[item.kind])}
          {item.detail ? ` · ${item.detail}` : ''}
        </p>
      </div>
      {state.phase === 'done' ? (
        state.undoable ? (
          <CardButton onClick={() => void undo()} aria-label={t('copilot.undoItem', { name: item.name })}>
            <Undo2 className="size-3.5" aria-hidden /> {t('copilot.undo')}
          </CardButton>
        ) : (
          <span className="inline-flex items-center justify-center gap-1 text-label text-primary" role="status">
            <Check className="size-3.5" aria-hidden /> {t('copilot.inserted')}
          </span>
        )
      ) : (
        <CardButton
          tone="primary"
          disabled={!editable || state.phase === 'working' || state.phase === 'undoing'}
          onClick={() => void apply()}
          aria-label={t('copilot.insertItem', { name: item.name })}
        >
          {state.phase === 'working' ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Plus className="size-3.5" aria-hidden />}
          {t('copilot.insert')}
        </CardButton>
      )}
      {state.error && (
        <p role="alert" className="text-caption text-destructive">
          {state.error}
        </p>
      )}
    </li>
  );
}
