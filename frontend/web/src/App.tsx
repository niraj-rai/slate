import { useEffect, useState } from 'react';
import { Canvas } from './canvas/Canvas';
import { useStore } from './store/store';
import { initApp } from './store/boards';
import { useShortcuts } from './hooks/useShortcuts';
import { Toolbar } from './ui/Toolbar';
import { StylePanel } from './ui/StylePanel';
import { LaserPanel } from './ui/LaserOptions';
import { MainMenu } from './ui/MainMenu';
import { BoardTitle, TopRight } from './ui/TopRight';
import { createBoard } from './store/boards';
import { UpdateBanner } from './ui/UpdateBanner';
import { LinkBanner } from './ui/LinkBanner';
import { ZoomControls } from './ui/ZoomControls';
import { CodePanel } from './ui/CodePanel';
import { LibraryPanel } from './ui/LibraryPanel';
import { BoardsDialog } from './ui/BoardsDialog';
import { ExportDialog, ImportDialog, MermaidDialog, Toasts } from './ui/Dialogs';
import { HelpCenter } from './ui/HelpCenter';
import { ExplainPanel } from './ui/ExplainPanel';
import { TooltipLayer } from './ui/Tooltip';
import { Tour } from './ui/Tour';
import { startTour, tourSeen } from './ui/tourControl';
import { Onboarding } from './ui/Onboarding';
import { settingsReady } from './store/settingsSync';
import { recommendedTemplates } from './ui/profileData';
import { insertTemplate } from './templates/insert';
import { useAppPalette } from './themes/useAppPalette';
import { applyAppPalette } from './themes/appThemes';
import { Minimap } from './ui/Minimap';
import { Presentation } from './ui/Presentation';
import { FramesPanel } from './ui/FramesPanel';
import { TemplatesGallery } from './ui/TemplatesGallery';
import { ThemesDialog } from './ui/ThemesDialog';
import { ShareDialog } from './ui/ShareDialog';
import { CloudDialog } from './ui/CloudDialog';
import { CopilotDock } from './ui/CopilotDock';
import { openCopilot, useCopilotDock } from './store/copilotDock';
import { useT } from './i18n';
import { FindBar } from './ui/FindBar';
import { CommandPalette } from './ui/CommandPalette';
import { ElementsPanel } from './ui/ElementsPanel';
import { setupA11y } from './a11y';
import { BRAND } from './brand';
import { BrandMark } from './brand/Mark';
import { trackVisualViewport } from './ui/visualViewport';
import { BridgeBanner } from './ui/BridgeBanner';
import { bridgeRequested } from './lib/bridge';
import { startBridge } from './store/bridge';

function WelcomeHint() {
  const t = useT();
  const empty = useStore((s) => s.elements.length === 0);
  const tool = useStore((s) => s.tool);
  const profile = useStore((s) => s.profile);
  const onboarding = useStore((s) => s.onboarding);
  const set = useStore((s) => s.set);
  if (!empty || tool !== 'selection' || onboarding) return null;
  const first = profile?.name.trim().split(/\s+/)[0];
  const recs = recommendedTemplates(profile).slice(0, 3);
  return (
    <div className="welcome">
      <div className="welcome-mark">
        <BrandMark size={64} />
      </div>
      <h2 className="welcome-title">{first ? t('app.hiName', { name: first }) : BRAND.name}</h2>
      <p>{first ? t('app.welcomeLeadNamed') : t('app.welcomeLead')}</p>
      <div className="row center">
        <button className="pill primary" onClick={openCopilot}>
          {t('app.generateWithAi')}
        </button>
        <button className="pill" onClick={() => set({ templatesOpen: true })}>
          {t('app.startFromTemplate')}
        </button>
        <button className="pill" onClick={() => set({ panel: 'code' })}>
          {t('app.diagramFromCode')}
        </button>
        <button className="pill" onClick={() => set({ panel: 'library' })}>
          {t('app.browseIcons')}
        </button>
        <button className="pill" onClick={() => set({ helpOpen: true, helpTab: 'start' })}>
          {t('app.shortcuts')}
        </button>
      </div>
      {recs.length > 0 && (
        <div className="welcome-recs">
          <span>{t('app.suggestedForYou')}</span>
          <div className="row center">
            {recs.map((tpl) => (
              <button key={tpl.id} className="pill small" onClick={() => insertTemplate(tpl)} title={tpl.description}>
                {tpl.name}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [ready, setReady] = useState(false);
  const theme = useStore((s) => s.theme);
  const panel = useStore((s) => s.panel);
  const presenting = useStore((s) => s.presenting !== null);
  const copilotDocked = useCopilotDock((s) => s.state === 'docked');
  const minimap = useStore((s) => s.minimap);
  // a view-only live-session link: no drawing tools or style panel
  const viewOnly = useStore((s) => s.viewOnly);
  const t = useT();
  useShortcuts();

  // dialogs stay above the on-screen keyboard
  useEffect(() => trackVisualViewport(), []);

  useEffect(() => {
    setupA11y();
    initApp().then(() => {
      setReady(true);
      // editing a note app's board (lib/bridge.ts): its page sends the board; no welcome or tour
      if (bridgeRequested()) return startBridge();
      // the installed app's "New board" shortcut opens /?new
      const params = new URLSearchParams(location.search);
      if (params.has('new')) {
        params.delete('new');
        history.replaceState(null, '', location.pathname + (params.size ? `?${params}` : '') + location.hash);
        void createBoard();
      }
      // first visit: onboarding (profile, look) then the walkthrough; both can be reopened later.
      // A signed-in person's profile may be on their account: wait for it before asking again.
      void settingsReady().then(() => {
        if (!useStore.getState().profile) setTimeout(() => useStore.getState().set({ onboarding: 'welcome' }), 500);
        else if (!tourSeen()) setTimeout(startTour, 700);
      });
    });
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  // application theme → CSS variables used by every panel, button and dialog
  const palette = useAppPalette();
  useEffect(() => applyAppPalette(palette), [palette]);

  if (!ready)
    return (
      <div className="loading">
        <BrandMark size={56} />
        <span>{BRAND.name}</span>
      </div>
    );

  if (presenting)
    return (
      <div className="app presenting">
        <Canvas />
        <Presentation />
        <Toasts />
      </div>
    );

  return (
    <div className={copilotDocked ? 'app copilot-docked' : 'app'}>
      <a className="skip-link" href="#canvas" onClick={(e) => (e.preventDefault(), document.querySelector<HTMLElement>('.canvas-container')?.focus())}>
        {t('a11y.skipToCanvas')}
      </a>
      <main id="canvas" tabIndex={-1} aria-label={t('a11y.board')}>
        <h1 className="sr-only">{BRAND.name}</h1>
        <Canvas />
        <WelcomeHint />
      </main>
      <div className="top-left">
        <MainMenu />
        <BoardTitle />
      </div>
      {!viewOnly && <Toolbar />}
      <TopRight />
      <UpdateBanner />
      <LinkBanner />
      <BridgeBanner />
      {!viewOnly && <StylePanel />}
      {!viewOnly && <LaserPanel />}
      <ZoomControls />
      {panel === 'code' && <CodePanel />}
      {panel === 'library' && <LibraryPanel />}
      {panel === 'frames' && <FramesPanel />}
      {panel === 'explain' && <ExplainPanel />}
      <CopilotDock />
      {panel === 'elements' && <ElementsPanel />}
      {minimap && <Minimap />}
      <FindBar />
      <BoardsDialog />
      <ExportDialog />
      <HelpCenter />
      <Onboarding />
      <Tour />
      <TooltipLayer />
      <MermaidDialog />
      <ImportDialog />
      <TemplatesGallery />
      <ThemesDialog />
      <ShareDialog />
      <CloudDialog />
      <CommandPalette />
      <Toasts />
    </div>
  );
}
