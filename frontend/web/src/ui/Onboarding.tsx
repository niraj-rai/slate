import { useEffect, useRef, useState } from 'react';
import { BrandMark } from '../brand/Mark';
import { ArrowLeft, ArrowRight, Check, Compass, Monitor, Moon, PenTool, Ruler, Sun } from 'lucide-react';
import { CloseButton } from './Dialogs';
import { useStore } from '../store/store';
import { saveProfile } from '../store/boards';
import { accountName } from '../store/settingsSync';
import { applyTheme } from '../themes/apply';
import { findTheme } from '../themes/themes';
import { APP_THEMES } from '../themes/appThemes';
import { startTour, tourSeen } from './tourControl';
import type { Profile, ThemeMode } from '../types';
import { useT, type TKey } from '../i18n';
import { AVATAR_COLORS, ROLES, USE_CASES, initials, recommendedTemplates } from './profileData';


export function Avatar({ profile, size = 30 }: { profile: Pick<Profile, 'name' | 'avatarColor'>; size?: number }) {
  return (
    <span className="avatar" style={{ width: size, height: size, background: profile.avatarColor, fontSize: size * 0.4 }}>
      {initials(profile.name)}
    </span>
  );
}


const STEPS: TKey[] = ['onboarding.stepYou', 'onboarding.stepWork', 'onboarding.stepLook', 'onboarding.stepReady'];

export function Onboarding() {
  const mode = useStore((s) => s.onboarding);
  // keyed by mode so each opening starts from a fresh draft
  return mode ? <OnboardingDialog key={mode} mode={mode} /> : null;
}

function OnboardingDialog({ mode }: { mode: 'welcome' | 'edit' }) {
  const t = useT();
  const existing = useStore((s) => s.profile);
  const themeMode = useStore((s) => s.themeMode);
  const appThemeId = useStore((s) => s.appThemeId);
  const set = useStore((s) => s.set);
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<Profile>(
    () =>
      existing ?? {
        // signed in: the name on their account
        name: accountName(),
        role: '',
        useCases: [],
        avatarColor: AVATAR_COLORS[0],
        defaultCanvasThemeId: 'classic',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
  );
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => nameRef.current?.focus(), 50);
    return () => clearTimeout(timer);
  }, []);

  const welcome = mode === 'welcome';
  const up = (p: Partial<Profile>) => setDraft({ ...draft, ...p });
  const toggleUse = (id: string) => up({ useCases: draft.useCases.includes(id) ? draft.useCases.filter((u) => u !== id) : [...draft.useCases, id] });

  const finish = async (thenTour: boolean) => {
    const profile = { ...draft, name: draft.name.trim(), updatedAt: Date.now() };
    await saveProfile(profile);
    // apply the chosen look: an empty board takes the canvas theme fully, otherwise only new shapes do
    const s = useStore.getState();
    const theme = findTheme(profile.defaultCanvasThemeId, s.customThemes);
    if (!s.elements.length) applyTheme(theme, { recolor: false, canvas: true });
    else s.set({ style: { ...s.style, roughness: theme.roughness, fontFamily: theme.font } });
    set({ onboarding: null });
    if (thenTour) setTimeout(startTour, 250);
    else s.toast(welcome ? (profile.name ? t('onboarding.welcomeToast', { name: profile.name }) : t('onboarding.welcomeToastNoName')) : t('onboarding.profileSaved'));
  };

  const skip = async () => {
    // remember that onboarding was offered, with defaults
    if (welcome && !existing) await saveProfile({ ...draft, updatedAt: Date.now() });
    set({ onboarding: null });
    if (welcome && !tourSeen()) setTimeout(startTour, 250);
  };

  const canNext = step !== 0 || draft.name.trim().length > 0;
  const recommended = recommendedTemplates(draft);

  return (
    <div className="modal-backdrop onboarding-backdrop">
      <div className="modal island onboarding" onKeyDown={(e) => e.stopPropagation()}>
        <header>
          <div className="ob-steps">
            {STEPS.map((label, i) => (
              <button key={label} className={i === step ? 'active' : i < step ? 'done' : ''} onClick={() => (i < step || canNext) && setStep(i)}>
                <span>{i < step ? <Check size={11} /> : i + 1}</span> {t(label)}
              </button>
            ))}
          </div>
          <CloseButton onClose={() => void skip()} label={welcome ? t('onboarding.skipForNow') : t('common.close')} />
        </header>

        {step === 0 && (
          <section className="ob-section">
            {welcome && <BrandMark size={44} />}
            <h2>{welcome ? t('onboarding.welcomeTitle') : t('onboarding.profileTitle')}</h2>
            <p className="hint">{welcome ? t('onboarding.introWelcome') : t('onboarding.introEdit')}</p>
            <div className="ob-identity">
              <Avatar profile={draft} size={64} />
              <div className="ob-fields">
                <label>
                  <span>{t('onboarding.nameLabel')}</span>
                  <input
                    ref={nameRef}
                    value={draft.name}
                    placeholder={t('onboarding.namePlaceholder')}
                    autoComplete="name"
                    maxLength={60}
                    onChange={(e) => up({ name: e.target.value })}
                    onKeyDown={(e) => e.key === 'Enter' && canNext && setStep(1)}
                  />
                </label>
                <div className="ob-colors">
                  {AVATAR_COLORS.map((c) => (
                    <button key={c} className={draft.avatarColor === c ? 'active' : ''} style={{ background: c }} onClick={() => up({ avatarColor: c })} title={t('onboarding.avatarColour')} />
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}

        {step === 1 && (
          <section className="ob-section">
            <h2>{t('onboarding.roleHeading')}</h2>
            <div className="ob-chips">
              {ROLES.map((r) => (
                <button key={r.id} className={draft.role === r.id ? 'active' : ''} onClick={() => up({ role: r.id })}>
                  {t(r.labelKey)}
                </button>
              ))}
            </div>
            <h2 style={{ marginTop: 18 }}>{t('onboarding.createHeading')}</h2>
            <p className="hint">{t('onboarding.createHint')}</p>
            <div className="ob-chips">
              {USE_CASES.map((u) => (
                <button key={u.id} className={draft.useCases.includes(u.id) ? 'active' : ''} onClick={() => toggleUse(u.id)}>
                  {draft.useCases.includes(u.id) && <Check size={12} />} {t(u.labelKey)}
                </button>
              ))}
            </div>
          </section>
        )}

        {step === 2 && (
          <section className="ob-section">
            <h2>{t('onboarding.lookHeading')}</h2>
            <h4>{t('onboarding.drawingStyle')}</h4>
            <div className="ob-looks">
              {[
                { id: 'classic', icon: PenTool, title: t('onboarding.sketch'), desc: t('onboarding.sketchDesc') },
                { id: 'slate-clean', icon: Ruler, title: t('onboarding.clean'), desc: t('onboarding.cleanDesc') },
              ].map((l) => (
                <button key={l.id} className={draft.defaultCanvasThemeId === l.id ? 'active' : ''} onClick={() => up({ defaultCanvasThemeId: l.id })}>
                  <l.icon size={18} />
                  <strong>{l.title}</strong>
                  <small>{l.desc}</small>
                </button>
              ))}
            </div>
            <h4>{t('onboarding.appColour')}</h4>
            <div className="ob-app-themes">
              {APP_THEMES.filter((th) => th.group === 'platform').map((th) => (
                <button key={th.id} className={appThemeId === th.id ? 'active' : ''} onClick={() => set({ appThemeId: th.id })} title={th.description}>
                  <span style={{ background: th.light.accent }} />
                  {th.name}
                </button>
              ))}
            </div>
            <h4>{t('onboarding.appearance')}</h4>
            <div className="seg">
              {(
                [
                  ['light', Sun, t('onboarding.light')],
                  ['dark', Moon, t('onboarding.dark')],
                  ['system', Monitor, t('onboarding.auto')],
                ] as [ThemeMode, React.ElementType, string][]
              ).map(([m, Icon, label]) => (
                <button key={m} className={themeMode === m ? 'active' : ''} onClick={() => set({ themeMode: m })}>
                  <span className="row" style={{ gap: 6 }}>
                    <Icon size={14} /> {label}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {step === 3 && (
          <section className="ob-section">
            <h2>{draft.name.trim() ? t('onboarding.allSetName', { name: draft.name.trim().split(/\s+/)[0] }) : t('onboarding.allSet')}</h2>
            <p className="hint">{t('onboarding.suggestedHint')}</p>
            <div className="ob-recs">
              {recommended.map((tpl) => (
                <div key={tpl.id}>
                  <strong>{tpl.name}</strong>
                  <small>{tpl.description}</small>
                </div>
              ))}
            </div>
          </section>
        )}

        <footer className="ob-foot">
          {step > 0 ? (
            <button className="pill" onClick={() => setStep(step - 1)}>
              <ArrowLeft size={14} /> {t('common.back')}
            </button>
          ) : (
            <button className="pill ghost-pill" onClick={skip}>
              {welcome ? t('onboarding.skipForNow') : t('common.cancel')}
            </button>
          )}
          <div className="spacer" />
          {step < 3 ? (
            <button className="pill primary" disabled={!canNext} onClick={() => setStep(step + 1)}>
              {t('onboarding.continue')} <ArrowRight size={14} />
            </button>
          ) : (
            <>
              {welcome && (
                <button className="pill" onClick={() => finish(false)}>
                  {t('onboarding.startDrawing')}
                </button>
              )}
              <button className="pill primary" onClick={() => finish(welcome)}>
                {welcome ? (
                  <>
                    <Compass size={14} /> {t('onboarding.takeTour')}
                  </>
                ) : (
                  t('onboarding.saveProfile')
                )}
              </button>
            </>
          )}
        </footer>
      </div>
    </div>
  );
}
