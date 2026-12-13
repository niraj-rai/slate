import { useEffect, useState } from 'react';
import { Link2, Trash2, UserPlus } from 'lucide-react';
import { useT, type TKey } from '../i18n';
import { CloudError } from '../platform/cloudBoards';
import { changeShare, linkUrl, listShares, makeLink, SHARE_ROLES, shareWithPerson, stopSharing, useOrganisationSettings, type BoardShare, type ShareRole } from '../platform/sharing';
import { linkOf, syncBoard } from '../store/cloudSync';
import { useStore } from '../store/store';
import { Modal } from './Dialogs';
import { embedUrl, iframeSnippet } from '../lib/embed';

const ROLE_NAMES: Record<ShareRole, TKey> = { Viewer: 'sharing.roleViewer', Commenter: 'sharing.roleCommenter', Editor: 'sharing.roleEditor' };
const EXPIRY: { days: number | null; key: TKey }[] = [
  { days: null, key: 'sharing.expiresNever' },
  { days: 1, key: 'sharing.expiresDay' },
  { days: 7, key: 'sharing.expiresWeek' },
  { days: 30, key: 'sharing.expiresMonth' },
];
const until = (days: number | null) => (days === null ? null : new Date(Date.now() + days * 86_400_000).toISOString());

/**
 * Sharing one cloud board: with people in the organisation (or guests, where it invites them), and
 * by link. A link's address is shown once, when it's made; the server keeps only a fingerprint of it.
 */
export function ShareBoardDialog({ boardId, name, onClose }: { boardId: string; name: string; onClose: () => void }) {
  const t = useT();
  const toast = useStore((s) => s.toast);
  const settings = useOrganisationSettings((s) => s.settings);
  const links = settings?.publicLinks ?? 'view';
  const [shares, setShares] = useState<BoardShare[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<ShareRole>('Viewer');
  const [expiry, setExpiry] = useState<number | null>(null);
  const [linkRole, setLinkRole] = useState<ShareRole>('Viewer');
  const [linkExpiry, setLinkExpiry] = useState<number | null>(null);
  const [made, setMade] = useState<string | null>(null);
  // a view link can also be embedded in other pages (lib/embed.ts); an edit link isn't offered, as its code would hand out editing
  const [madeView, setMadeView] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const server = () => linkOf(boardId)?.id ?? boardId;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await syncBoard(boardId); // a board just kept on the cloud is there before it's shared
      const list = await listShares(server());
      if (!cancelled) setShares(list);
    })().catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boardId]);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(e instanceof CloudError ? e.message : t('sharing.failed'));
    } finally {
      setBusy(false);
    }
  };

  const upsert = (share: BoardShare) => setShares((list) => [...(list ?? []).filter((s) => s.id !== share.id), share]);

  const share = () =>
    run(async () => {
      const added = await shareWithPerson(server(), email.trim(), role, until(expiry));
      upsert(added);
      setEmail('');
      toast(added.pending ? t('sharing.invited', { email: added.email ?? '' }) : t('sharing.shared', { name: added.name ?? added.email ?? '' }), 'info');
    });

  const link = () =>
    run(async () => {
      const added = await makeLink(server(), linkRole, until(linkExpiry));
      upsert({ ...added, token: null });
      setMade(linkUrl(added.token ?? ''));
      setMadeView((added.role ?? linkRole) === 'Viewer');
    });

  const embedCode = made && madeView ? iframeSnippet(embedUrl(made), name) : '';
  const copy = async (text = made, done: TKey = 'sharing.linkCopied') => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      toast(t(done), 'info');
    } catch {
      /* the field is selectable */
    }
  };

  const linkRoles: ShareRole[] = links === 'edit' ? ['Viewer', 'Editor'] : ['Viewer'];
  const people = (shares ?? []).filter((s) => s.kind === 'person');
  const madeLinks = (shares ?? []).filter((s) => s.kind === 'link');
  const expires = (s: BoardShare) => (s.expiresAt ? t('sharing.expiresOn', { date: new Date(s.expiresAt).toLocaleDateString() }) : '');

  const row = (s: BoardShare) => (
    <li key={s.id} className="history-row" data-testid="share-row">
      <div>
        <strong>{s.kind === 'link' ? t('sharing.linkLabel') : (s.name ?? s.email)}</strong>
        <small>
          {[s.kind === 'person' && s.name ? s.email : null, s.pending ? t('sharing.pending') : null, s.viaLink ? t('sharing.viaLink') : null, expires(s)].filter(Boolean).join(' · ')}
        </small>
      </div>
      <div className="row">
        <select
          aria-label={t('sharing.roleFor', { name: s.kind === 'link' ? t('sharing.linkLabel') : (s.name ?? s.email ?? '') })}
          value={s.role}
          disabled={busy}
          onChange={(e) => run(async () => upsert(await changeShare(server(), s.id, e.target.value as ShareRole, s.expiresAt)))}
        >
          {(s.kind === 'link' ? (linkRoles.includes(s.role) ? linkRoles : [...linkRoles, s.role]) : SHARE_ROLES).map((r) => (
            <option key={r} value={r}>
              {t(ROLE_NAMES[r])}
            </option>
          ))}
        </select>
        <button
          className="icon-btn ghost danger"
          title={t('sharing.remove')}
          aria-label={t('sharing.removeFor', { name: s.kind === 'link' ? t('sharing.linkLabel') : (s.name ?? s.email ?? '') })}
          disabled={busy}
          onClick={() =>
            run(async () => {
              await stopSharing(server(), s.id);
              setShares((list) => (list ?? []).filter((x) => x.id !== s.id && !(s.kind === 'link' && x.viaLink)));
            })
          }
        >
          <Trash2 size={14} />
        </button>
      </div>
    </li>
  );

  const expirySelect = (value: number | null, onChange: (v: number | null) => void, label: string) => (
    <select aria-label={label} value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}>
      {EXPIRY.map((x) => (
        <option key={x.key} value={x.days ?? ''}>
          {t(x.key)}
        </option>
      ))}
    </select>
  );

  return (
    <Modal title={t('sharing.title', { name })} onClose={onClose} className="share-board-dialog">
      {failed && <p className="hint">{t('sharing.loadFailed')}</p>}
      {error && (
        <p className="hint danger" role="alert" data-testid="share-error">
          {error}
        </p>
      )}

      <section className="share-section">
        <h4>{t('sharing.people')}</h4>
        <form
          className="row wrap"
          onSubmit={(e) => {
            e.preventDefault();
            if (email.trim()) void share();
          }}
        >
          <input className="share-email" type="email" required placeholder={t('sharing.emailPlaceholder')} aria-label={t('sharing.email')} value={email} onChange={(e) => setEmail(e.target.value)} />
          <select aria-label={t('sharing.role')} value={role} onChange={(e) => setRole(e.target.value as ShareRole)}>
            {SHARE_ROLES.map((r) => (
              <option key={r} value={r}>
                {t(ROLE_NAMES[r])}
              </option>
            ))}
          </select>
          {expirySelect(expiry, setExpiry, t('sharing.expiry'))}
          <button className="pill primary" type="submit" disabled={busy || !email.trim()}>
            <UserPlus size={14} /> {t('sharing.share')}
          </button>
        </form>
        {settings?.externalGuests && <p className="hint">{t('sharing.guestsHint')}</p>}
        {shares && !people.length && <p className="hint">{t('sharing.nobody')}</p>}
        {people.length > 0 && (
          <ul className="history-list" data-testid="share-people">
            {people.map(row)}
          </ul>
        )}
      </section>

      <section className="share-section">
        <h4>{t('sharing.links')}</h4>
        {links === 'off' ? (
          <p className="hint" data-testid="links-off">
            {t('sharing.linksOff')}
          </p>
        ) : (
          <>
            <div className="row wrap">
              <select aria-label={t('sharing.linkRole')} value={linkRole} onChange={(e) => setLinkRole(e.target.value as ShareRole)}>
                {linkRoles.map((r) => (
                  <option key={r} value={r}>
                    {t(r === 'Editor' ? 'sharing.linkEdit' : 'sharing.linkView')}
                  </option>
                ))}
              </select>
              {expirySelect(linkExpiry, setLinkExpiry, t('sharing.linkExpiry'))}
              <button className="pill" disabled={busy} onClick={link}>
                <Link2 size={14} /> {t('sharing.makeLink')}
              </button>
            </div>
            {made && (
              <>
                <div className="share-link">
                  <input readOnly aria-label={t('sharing.linkAddress')} data-testid="share-link-url" value={made} onFocus={(e) => e.target.select()} />
                  <button className="pill primary" onClick={() => void copy()}>
                    {t('sharing.copy')}
                  </button>
                </div>
                <p className="hint">{t('sharing.linkOnce')}</p>
                {embedCode && (
                  <>
                    <p className="hint" style={{ margin: 0 }}>
                      {t('embed.liveHint')}
                    </p>
                    <div className="share-link">
                      <input readOnly aria-label={t('embed.codeLabel')} data-testid="share-embed-code" value={embedCode} onFocus={(e) => e.target.select()} />
                      <button className="pill" onClick={() => void copy(embedCode, 'embed.copied')}>
                        {t('embed.liveCopy')}
                      </button>
                    </div>
                  </>
                )}
              </>
            )}
            {madeLinks.length > 0 && (
              <ul className="history-list" data-testid="share-links">
                {madeLinks.map(row)}
              </ul>
            )}
          </>
        )}
      </section>
    </Modal>
  );
}
