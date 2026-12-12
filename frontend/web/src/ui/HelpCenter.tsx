import { useState } from 'react';
import { BrandMark } from '../brand/Mark';
import { Code2, Compass, Keyboard, Library, Lightbulb, Search, Sparkles } from 'lucide-react';
import { DiagramGuide } from './DiagramGuide';
import { CloseButton } from './Dialogs';
import { useStore } from '../store/store';
import { Kbd } from './Tooltip';
import { REFERENCE } from '../dsl/reference';
import { startTour } from './tourControl';
import { openCopilot } from '../store/copilotDock';
import { t as translate, useT, type TKey, type TVars } from '../i18n';
import { rich } from '../i18n/rich';

type Tab = 'start' | 'shortcuts' | 'syntax' | 'tips' | 'diagrams';

/** A shortcut: its name and its keys, or a key for keys that include words ("Alt + drag"). */
type Shortcut = [TKey, string | { words: TKey }];

const CMD = { cmd: '⌘', shift: '⇧' };

const SHORTCUT_GROUPS: { name: TKey; items: Shortcut[] }[] = [
  {
    name: 'help.groupTools',
    items: [
      ['help.scSelect', 'V · 1'],
      ['help.scHand', 'H'],
      ['help.scRectangle', 'R · 2'],
      ['help.scDiamond', 'D · 3'],
      ['help.scEllipse', 'O · 4'],
      ['help.scCylinder', 'C'],
      ['help.scArrow', 'A · 5'],
      ['help.scLine', 'L · 6'],
      ['help.scPen', 'P · 7'],
      ['help.scText', 'T · 8'],
      ['help.scSticky', 'S'],
      ['help.scFrame', 'F'],
      ['help.scEraser', 'E · 0'],
      ['help.scLaser', 'K'],
      ['help.scKeepTool', 'Q'],
    ],
  },
  {
    name: 'help.groupEditing',
    items: [
      ['help.scUndo', '⌘Z · ⌘⇧Z'],
      ['help.scCopy', '⌘C · ⌘X · ⌘V'],
      ['help.scDuplicate', '⌘D'],
      ['help.scDuplicateDrag', { words: 'help.keysAltDrag' }],
      ['help.scSelectAll', '⌘A'],
      ['help.scMultiSelect', { words: 'help.keysMultiSelect' }],
      ['help.scContextMenu', { words: 'help.keysContextMenu' }],
      ['help.scFind', '⌘F'],
      ['help.scNextMatch', 'Enter · ⇧Enter'],
      ['help.scSelectMatch', '⌘Enter'],
      ['help.scDelete', 'Delete · Backspace'],
      ['help.scEditText', 'Enter'],
      ['help.scFinishText', 'Esc · ⌘Enter'],
      ['help.scGroup', '⌘G · ⌘⇧G'],
      ['help.scLock', '⌘⇧L'],
      ['help.scTextFormat', '⌘B · ⌘I · ⌘U · ⌘⇧X'],
      ['help.scForward', '⌘] · ⌘⇧]'],
      ['help.scBackward', '⌘[ · ⌘⇧['],
      ['help.scNudge', '← ↑ → ↓'],
      ['help.scAddConnected', '⌥← · ⌥↑ · ⌥→ · ⌥↓'],
      ['action.layout.auto', '⌥⇧L'],
      ['action.layout.vertical', '⌥⇧V'],
      ['action.layout.horizontal', '⌥⇧H'],
      ['a11y.helpResize', '⌘← · ⌘↑ · ⌘→ · ⌘↓'],
      ['a11y.helpConnectNearest', '⌥⇧← · ⌥⇧↑ · ⌥⇧→ · ⌥⇧↓'],
      ['a11y.helpNextShape', 'Tab · ⇧Tab'],
      ['a11y.helpPlace', 'Enter'],
      ['help.scRotate', { words: 'help.keysRotate' }],
      ['help.scConstrain', { words: 'help.keysHoldShift' }],
      ['help.scOpenLink', { words: 'help.keysCmdClick' }],
    ],
  },
  {
    name: 'help.groupView',
    items: [
      ['help.scPan', { words: 'help.keysPan' }],
      ['help.scPanAnyTool', { words: 'help.keysPanAnyTool' }],
      ['help.scBoxSelect', { words: 'help.keysBoxSelect' }],
      ['help.scTouch', { words: 'help.keysTouch' }],
      ['help.scZoom', { words: 'help.keysZoom' }],
      ['help.scZoomSteps', '⌘= · ⌘- · ⌘0'],
      ['help.scZoomFit', '⇧1 · ⇧2'],
      ['help.scGrid', 'G'],
      ['help.scMinimap', 'M'],
      ['help.scDarkMode', '⌥⇧D'],
      ['anim.scAuto', '⌥⇧M'],
      ['a11y.helpPan', '← ↑ → ↓'],
      ['a11y.elementsList', '⌥⇧E'],
    ],
  },
  {
    name: 'help.groupPanels',
    items: [
      ['help.scPalette', '⌘⇧P · ⌘/'],
      ['help.scAi', '⌘J'],
      ['help.scCode', '⌘K'],
      ['help.scApplyCode', '⌘Enter'],
      ['help.scFormatCode', '⇧⌥F'],
      ['help.scSuggestions', 'Ctrl Space'],
      ['help.scSave', '⌘S'],
      ['help.scExport', '⌘⇧E'],
      ['help.scHelp', '?'],
      ['help.scClose', 'Esc'],
    ],
  },
  {
    name: 'help.groupPresenting',
    items: [
      ['help.scPresent', '⌥⇧P'],
      ['help.scSlides', '→ · ← · Space'],
      ['help.scFirstLast', 'Home · End'],
      ['help.scFullScreen', 'F'],
      ['anim.scPause', '⌥⇧A'],
      ['help.scExit', 'Esc'],
    ],
  },
];

const shortcutKeys = (k: Shortcut[1]) => (typeof k === 'string' ? k : translate(k.words, CMD));

/** Tips: title, description, and the values for the description's placeholders. */
const TIPS: [TKey, TKey, TVars?][] = [
  ['help.tipConnect', 'help.tipConnectDesc'],
  ['help.tipQuick', 'help.tipQuickDesc'],
  ['help.tipLabel', 'help.tipLabelDesc'],
  ['help.tipShapes', 'help.tipShapesDesc'],
  ['help.tipText', 'help.tipTextDesc', { key: '⌘K', example: 'User > API > Database' }],
  ['help.tipAi', 'help.tipAiDesc', { key: '⌘J' }],
  ['help.tipIcons', 'help.tipIconsDesc', { a: 'icon: aws-lambda', b: 'icon: llm', c: 'icon: postgresql' }],
  ['help.tipStyle', 'help.tipStyleDesc'],
  ['help.tipThemes', 'help.tipThemesDesc'],
  ['help.tipPresent', 'help.tipPresentDesc', { key: 'F' }],
  ['anim.tipAnimate', 'anim.tipAnimateDesc', { flow: 'A > B: [animate: flow]', pulse: 'Node [animate: pulse]' }],
  ['help.tipShare', 'help.tipShareDesc'],
  ['help.tipReuse', 'help.tipReuseDesc'],
];

const START_CARDS: [TKey, TKey, string][] = [
  ['help.startDraw', 'help.startDrawDesc', 'R · A · T'],
  ['help.startConnect', 'help.startConnectDesc', 'A'],
  ['help.startAi', 'help.startAiDesc', '⌘J'],
  ['help.startCode', 'help.startCodeDesc', '⌘K'],
  ['help.startTemplates', 'help.startTemplatesDesc', ''],
  ['help.startPresent', 'help.startPresentDesc', '⌥⇧P'],
];

export function HelpCenter() {
  const t = useT();
  const open = useStore((s) => s.helpOpen);
  const tab = useStore((s) => s.helpTab);
  const set = useStore((s) => s.set);
  const [query, setQuery] = useState('');

  if (!open) return null;
  // in the current language, so the search matches what's shown
  const q = query.toLowerCase().trim();
  const groups = SHORTCUT_GROUPS.map((g) => ({
    name: t(g.name),
    items: g.items.map(([a, k]): [string, string] => [t(a), shortcutKeys(k)]).filter(([a, k]) => !q || `${a} ${k}`.toLowerCase().includes(q)),
  })).filter((g) => g.items.length);
  const close = () => set({ helpOpen: false });
  const go = (next: Tab) => set({ helpTab: next });
  const tabs: { v: Tab; label: string; icon: React.ElementType }[] = [
    { v: 'start', label: t('help.tabStart'), icon: Compass },
    { v: 'shortcuts', label: t('help.tabShortcuts'), icon: Keyboard },
    { v: 'syntax', label: t('help.tabSyntax'), icon: Code2 },
    { v: 'tips', label: t('help.tabTips'), icon: Lightbulb },
    { v: 'diagrams', label: t('kc.tab'), icon: Library },
  ];

  return (
    <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className={`modal island help-center${tab === 'diagrams' ? ' wide' : ''}`} onKeyDown={(e) => e.stopPropagation()}>
        <header>
          <h3>
            <BrandMark size={22} /> {t('help.title')}
          </h3>
          <CloseButton onClose={close} />
        </header>
        <div className="help-body">
          <nav className="help-tabs">
            {tabs.map((b) => (
              <button key={b.v} className={tab === b.v ? 'active' : ''} onClick={() => go(b.v)} data-help-tab={b.v}>
                <b.icon size={15} /> {b.label}
              </button>
            ))}
            <div className="spacer" />
            <button
              className="pill primary"
              onClick={() => {
                close();
                startTour();
              }}
            >
              <Compass size={14} /> {t('help.takeTour')}
            </button>
          </nav>

          <div className="help-content">
            {tab === 'start' && (
              <div className="help-start">
                <p className="lead">{t('help.lead')}</p>
                <div className="start-grid">
                  {START_CARDS.map(([title, d, k]) => (
                    <div key={title} className="start-card">
                      <strong>{t(title)}</strong>
                      <p>{t(d)}</p>
                      {k && <Kbd keys={k} />}
                    </div>
                  ))}
                </div>
                <div className="row wrap">
                  <button
                    className="pill"
                    onClick={() => {
                      close();
                      openCopilot();
                    }}
                  >
                    <Sparkles size={14} /> {t('help.openAi')}
                  </button>
                  <button
                    className="pill"
                    onClick={() => {
                      close();
                      set({ templatesOpen: true });
                    }}
                  >
                    {t('help.browseTemplates')}
                  </button>
                  <button className="pill" onClick={() => go('diagrams')}>
                    <Library size={14} /> {t('kc.tab')}
                  </button>
                  <button className="pill" onClick={() => go('shortcuts')}>
                    <Keyboard size={14} /> {t('help.allShortcuts')}
                  </button>
                </div>
                <p className="hint">{t('help.savedHint', { key: '?' })}</p>
              </div>
            )}

            {tab === 'shortcuts' && (
              <>
                <div className="search">
                  <Search size={14} />
                  <input autoFocus aria-label={t('help.searchShortcuts')} placeholder={t('help.searchShortcuts')} value={query} onChange={(e) => setQuery(e.target.value)} />
                </div>
                <div className="shortcut-groups">
                  {groups.map((g) => (
                    <section key={g.name}>
                      <h4>{g.name}</h4>
                      {g.items.map(([a, k]) => (
                        <div key={a} className="shortcut-row">
                          <span>{a}</span>
                          <Kbd keys={k} />
                        </div>
                      ))}
                    </section>
                  ))}
                  {!groups.length && <p className="hint">{t('help.noShortcuts', { query })}</p>}
                </div>
              </>
            )}

            {tab === 'syntax' && (
              <>
                <p className="hint" style={{ marginTop: 0 }}>
                  {rich('help.syntaxIntro', { key: <Kbd keys="⌘K" /> })}
                </p>
                <pre className="code-ref help-syntax">{REFERENCE}</pre>
              </>
            )}

            {tab === 'diagrams' && <DiagramGuide close={close} />}

            {tab === 'tips' && (
              <div className="tips-list">
                {TIPS.map(([title, d, vars]) => (
                  <div key={title}>
                    <strong>{t(title)}</strong>
                    <p>{t(d, vars)}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
