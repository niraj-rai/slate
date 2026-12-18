import { Code2, Image as ImageIcon, PenTool, Presentation as PresentIcon, Ruler, Sparkles, Share2, WifiOff } from 'lucide-react';
import { BrandMark } from '../brand/Mark';
import { startPresentation } from '../lib/presentation';
import { useEffect, useRef, useState } from 'react';
import { onMenuKeyDown } from '../a11y/menu';
import { ArrowLeftRight, BrainCircuit, Building2, Compass, KeyRound, LogIn, LogOut, RotateCcw, Settings2, UserPlus, UserRound, UserPen, Users } from 'lucide-react';
import { useOrganisationSettings } from '../platform/sharing';
import { clientConfig } from '../platform/clientConfig';
import { useSession } from '../platform/session';
import { signOutOfCanvas } from '../store/boards';
import { leadingRole, useCan } from '../platform/permissions';
import { knownAccounts, switchAccount } from '../platform/accounts';

/** How each Canvas role is named beside the person's email. */
const ROLE_NAMES = {
  'canvas.administrator': 'account.roleAdministrator',
  'canvas.workspace-admin': 'account.roleWorkspaceAdmin',
  'canvas.editor': 'account.roleEditor',
  'canvas.commenter': 'account.roleCommenter',
  'canvas.viewer': 'account.roleViewer',
  'canvas.guest': 'account.roleGuest',
} as const satisfies Record<string, `account.${string}`>;
import { Avatar } from './Onboarding';
import { LivePeople } from './Live';
import { startTour } from './tourControl';
import { saveProfile } from '../store/boards';
import { useT } from '../i18n';
import { useFitInViewport } from './fitInViewport';
import { roleLabel } from './profileData';

/** Avatar button with the local profile and quick links. */
function ProfileMenu() {
  const t = useT();
  const profile = useStore((s) => s.profile);
  const set = useStore((s) => s.set);
  const session = useSession();
  // accounts are offered only when this deployment has them (a server with a database)
  const accounts = clientConfig().signIn.enabled;
  // administrators manage the team (people, invitations, roles) on the account pages
  const canManageTeam = useCan('platform.team.view') && !!session.user?.permissions;
  // Canvas cloud: the deployment's operator approves organisations; anyone may register one
  const organisations = clientConfig().organisations;
  const canRunOrganisations = useCan('platform.organisations.view') && !!session.user?.permissions;
  // single sign-on is an organisation's own (not in personal accounts)
  const canSetUpSso = useCan('platform.federation.view') && !!session.user?.permissions && !!session.user?.organisation;
  // the organisation's storage and sharing settings, for whoever may change them
  const canManageSettings = useOrganisationSettings((s) => !!s.settings?.canManage);
  const here = session.user?.organisation?.slug ?? null;
  const otherAccounts = organisations.enabled ? knownAccounts().filter((a) => a.organisation !== here) : [];
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  useFitInViewport(menu, open);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [open]);
  const item = (icon: React.ReactNode, label: string, onClick: () => void) => (
    <button
      className="menu-item"
      onClick={() => {
        setOpen(false);
        onClick();
      }}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
  return (
    <div
      className="profile-menu"
      ref={ref}
      onKeyDown={(e) => {
        if (!open) return;
        onMenuKeyDown(e);
        if (e.key !== 'Escape') return;
        e.stopPropagation();
        setOpen(false);
        ref.current?.querySelector<HTMLElement>(':scope > button')?.focus();
      }}
    >
      <button
        className="island profile-btn"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        title={profile?.name ? t('app.profileTitle', { name: profile.name }) : t('app.setUpYourProfile')}
        aria-label={profile?.name ? t('app.profileTitle', { name: profile.name }) : t('app.setUpYourProfile')}
        data-tour="profile"
      >
        {profile?.name ? <Avatar profile={profile} size={28} /> : <UserRound size={18} />}
      </button>
      {open && (
        <div className="dropdown island profile-dropdown" ref={menu}>
          <div className="profile-head">
            {profile?.name ? <Avatar profile={profile} size={40} /> : <UserRound size={28} />}
            <div>
              <strong>{profile?.name || t('app.guest')}</strong>
              <small>{profile?.role ? roleLabel(profile.role) : t('app.profileStored')}</small>
            </div>
          </div>
          {accounts && session.user && (
            <p className="hint account-line" data-testid="account-email" style={{ margin: '0 8px 6px' }}>
              {t('account.menuSignedIn', { email: session.user.email })}
              {session.user.organisation && (
                <span className="org-chip" data-testid="account-organisation">
                  {session.user.organisation.name}
                </span>
              )}
              {leadingRole(session.user) && (
                <span className="role-chip" data-testid="account-role">
                  {t(ROLE_NAMES[leadingRole(session.user)!])}
                </span>
              )}
            </p>
          )}
          <hr />
          {accounts && !session.user && item(<LogIn size={16} />, t('account.signInButton'), () => location.assign('/account/sign-in'))}
          {accounts && session.user && canManageTeam && item(<Users size={16} />, t('account.menuTeam'), () => location.assign('/account/team'))}
          {accounts && session.user && canManageSettings && item(<Settings2 size={16} />, t('sharing.menuSettings'), () => location.assign('/account/settings'))}
          {accounts && session.user && clientConfig().copilot.connections && item(<BrainCircuit size={16} />, t('aiSettings.menu'), () => location.assign('/account/ai'))}
          {accounts && session.user && canSetUpSso && item(<KeyRound size={16} />, t('account.menuSso'), () => location.assign('/account/sso'))}
          {accounts && session.user && canRunOrganisations && item(<Building2 size={16} />, t('account.menuOrganisations'), () => location.assign('/account/organisations'))}
          {organisations.enabled && session.user && (
            <>
              {otherAccounts.map((a) =>
                item(<ArrowLeftRight size={16} />, t('account.switchTo', { name: a.organisation ? a.name || a.organisation : t('account.personalAccount') }), () => switchAccount(a.organisation)),
              )}
              {item(<UserPlus size={16} />, t('account.addAccount'), () => location.assign('/account/sign-in'))}
              {organisations.signUp && item(<Building2 size={16} />, t('account.createOrganisation'), () => location.assign('/account/organisation'))}
            </>
          )}
          {item(<UserPen size={16} />, profile ? t('app.editProfile') : t('app.setUpProfile'), () => set({ onboarding: profile ? 'edit' : 'welcome' }))}
          {item(<Compass size={16} />, t('app.takeTour'), () => startTour())}
          {item(<RotateCcw size={16} />, t('app.restartOnboarding'), async () => {
            if (!confirm(t('app.restartConfirm'))) return;
            await saveProfile(null);
            try {
              localStorage.removeItem('slate:tour-done');
            } catch {
              /* ignore */
            }
            set({ onboarding: 'welcome' });
          })}
          {accounts &&
            session.user &&
            item(<LogOut size={16} />, t('account.signOut'), () => void signOutOfCanvas((count) => confirm(t('cloud.signOutUnsynced', { count }))))}
          {/* "accounts and sync will come with server support": true only where there's no server */}
          {!accounts && (
            <p className="hint" style={{ margin: '6px 8px 4px' }}>
              {t('app.profileNote')}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
import { useStore } from '../store/store';
import { usePwa } from '../pwa';
import { toggleCopilot, useCopilotAvailable, useCopilotDock } from '../store/copilotDock';

export function BoardTitle() {
  const t = useT();
  const name = useStore((s) => s.boardName);
  const set = useStore((s) => s.set);
  const online = usePwa((s) => s.online);
  // a name too long for the field shows in full in a tooltip
  const field = useRef<HTMLInputElement>(null);
  const [cut, setCut] = useState(false);
  useEffect(() => {
    const el = field.current;
    if (!el) return;
    const check = () => setCut(el.scrollWidth > el.clientWidth + 1);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [name]);
  return (
    <div className="board-title island">
      <button className="icon-btn ghost" title={t('app.myBoards')} onClick={() => set({ boardsOpen: true })}>
        <BrandMark size={20} />
      </button>
      <input ref={field} data-tip={cut ? name : undefined} data-tip-plain aria-label={t('a11y.boardName')} placeholder={t('boards.namePlaceholder')} value={name} onChange={(e) => set({ boardName: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} spellCheck={false} />
      {!online && (
        <span className="offline-badge" title={t('app.offline')} data-tip-desc={t('app.offlineTip')}>
          <WifiOff size={13} /> {t('app.offline')}
        </span>
      )}
    </div>
  );
}

/** Switches the default drawing look (and the selection, if any) between sketchy and clean. */
export function StyleToggle() {
  const t = useT();
  const roughness = useStore((s) => s.style.roughness);
  const sketch = roughness > 0;
  const choose = (toSketch: boolean) => {
    const s = useStore.getState();
    s.setStyle({ roughness: toSketch ? 0.5 : 0, fontFamily: toSketch ? 'hand' : 'sans' });
  };
  return (
    <div className="island style-toggle icons">
      <button
        className={sketch ? 'active' : ''}
        onClick={() => choose(true)}
        title={t('app.sketchStyle')}
        data-tip-desc={t('app.sketchStyleTip')}
        aria-label={t('app.sketchStyle')}
        aria-pressed={sketch}
      >
        <PenTool size={15} />
      </button>
      <button
        className={!sketch ? 'active' : ''}
        onClick={() => choose(false)}
        title={t('app.cleanStyle')}
        data-tip-desc={t('app.cleanStyleTip')}
        aria-label={t('app.cleanStyle')}
        aria-pressed={!sketch}
      >
        <Ruler size={15} />
      </button>
    </div>
  );
}

export function TopRight() {
  const t = useT();
  const panel = useStore((s) => s.panel);
  const set = useStore((s) => s.set);
  const copilot = useCopilotAvailable();
  const copilotOpen = useCopilotDock((s) => s.state !== 'closed');
  return (
    <div className="top-right">
      {copilot && (
        <button
          className={`island pill accent-pill copilot-pill ${copilotOpen ? 'active' : ''}`}
          onClick={toggleCopilot}
          aria-pressed={copilotOpen}
          title={t('copilot.buttonTitle')}
          data-tip-desc={t('copilot.buttonTip')}
          data-testid="copilot-button"
          data-tour="ai"
        >
          <Sparkles size={16} /> <span className="pill-label">{t('copilot.button')}</span>
        </button>
      )}
      <button className={`island pill ${panel === 'code' ? 'active' : ''}`} onClick={() => set({ panel: panel === 'code' ? null : 'code' })} title={t('app.codeTitle', { key: '⌘K' })} data-tip-desc={t('app.codeTip')} data-tour="code">
        <Code2 size={16} /> <span className="pill-label">{t('app.code')}</span>
      </button>
      <button
        className={`island pill ${panel === 'frames' ? 'active' : ''}`}
        onClick={() => set({ panel: panel === 'frames' ? null : 'frames' })}
        onDoubleClick={() => startPresentation(0)}
        title={t('app.presentTitle', { key: '⌥⇧P' })}
        data-tip-desc={t('app.presentTip')}
        data-tour="present"
      >
        <PresentIcon size={16} /> <span className="pill-label">{t('app.present')}</span>
      </button>
      <button className="island pill export-pill" onClick={() => set({ exportOpen: true })} title={t('app.exportTitle', { key: '⌘⇧E' })}>
        <ImageIcon size={16} /> <span className="pill-label">{t('app.export')}</span>
      </button>
      <button className="island pill accent-pill" onClick={() => set({ shareOpen: true })} title={t('app.share')} aria-label={t('app.share')} data-tip-desc={t('app.shareTip')} data-tour="share">
        <Share2 size={16} /> <span className="pill-label">{t('app.share')}</span>
      </button>
      <LivePeople />
      <ProfileMenu />
    </div>
  );
}
