import { Link2 } from 'lucide-react';
import { useT } from '../i18n';
import { chooseOrganisation } from '../platform/accounts';
import { clientConfig } from '../platform/clientConfig';
import { useSession } from '../platform/session';
import { saveLinkedCopy } from '../store/boards';
import { useLinkView } from '../store/linkView';

/**
 * Shown while a board opened from a link is on screen without being kept here: whose it is, that
 * it's view-only, and the ways on: keep a copy, or (an edit link) sign in to edit it.
 */
export function LinkBanner() {
  const t = useT();
  const view = useLinkView((s) => s.view);
  const signedIn = useSession((s) => s.status === 'signed-in');
  if (!view) return null;
  const signInToEdit = view.role === 'Editor' && !signedIn && clientConfig().signIn.enabled;
  const back = `/b/${view.token}${view.organisation ? `?organisation=${encodeURIComponent(view.organisation)}` : ''}`;
  return (
    <div className="update-banner island link-banner" role="status" data-testid="link-banner">
      <Link2 size={16} aria-hidden />
      <span>{t('sharing.viewingLink', { name: view.name })}</span>
      {signInToEdit && (
        <button
          className="pill small"
          onClick={() => {
            chooseOrganisation(view.organisation);
            location.assign(`/account/sign-in?return=${encodeURIComponent(back)}`);
          }}
        >
          {t('sharing.signInToEdit')}
        </button>
      )}
      <button className="pill small primary" onClick={() => void saveLinkedCopy()}>
        {t('sharing.saveCopy')}
      </button>
    </div>
  );
}
