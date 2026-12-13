import { useMemo, useState } from 'react';
import { Code2, Plus, ScanSearch, Search } from 'lucide-react';
import { useStore } from '../store/store';
import { GROUPS, GUIDE, guideEntry, guideKey } from '../help/guide';
import { insertTemplate } from '../templates/insert';
import { Preview } from './TemplatesGallery';
import { NotationSymbol } from './NotationSymbol';
import { AskCopilot } from './AskCopilot';
import { useLanguage, useT } from '../i18n';
import { exampleCode, exampleTemplate } from '../help/example';
import { CodeBlock } from './SyntaxGuide';
import { tryCode } from '../help/tryCode';

/**
 * The knowledge center: Help's Diagram guide tab. A list of diagram types; for the chosen one, what
 * it's for, how to read it, its notation, an example drawn with the app's own diagram engine, and
 * a way to insert it or to ask Copilot.
 */
export function DiagramGuide({ close }: { close: () => void }) {
  const t = useT();
  const lang = useLanguage();
  const id = useStore((s) => s.helpGuide);
  const style = useStore((s) => s.style);
  const set = useStore((s) => s.set);
  const [query, setQuery] = useState('');
  const g = guideEntry(id);
  // made again in the new language, so its name follows
  const tpl = useMemo(() => exampleTemplate(g, lang), [g, lang]);
  const name = t(guideKey(g.id, 'name'));
  const code = exampleCode(g);
  const openCode = code
    ? (
        <button className="pill" onClick={() => tryCode(code)} data-testid="guide-open-code">
          <Code2 size={14} /> {t('kc.openInCode')}
        </button>
      )
    : null;

  const q = query.toLowerCase().trim();
  const shown = GUIDE.filter((e) => !q || `${t(guideKey(e.id, 'name'))} ${e.tags} ${e.id}`.toLowerCase().includes(q));

  const insert = async () => {
    if (!tpl) return;
    close();
    await insertTemplate(tpl);
    useStore.getState().toast(t('kc.exampleInserted'), 'info');
  };

  return (
    <div className="diagram-guide" data-testid="diagram-guide">
      <nav className="guide-list" aria-label={t('kc.tab')}>
        <div className="search">
          <Search size={14} />
          <input aria-label={t('kc.searchTypes')} placeholder={t('kc.searchTypes')} value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        {GROUPS.map((grp) => {
          const items = shown.filter((e) => e.group === grp.id);
          if (!items.length) return null;
          return (
            <section key={grp.id}>
              <h4>{t(grp.label)}</h4>
              {items.map((e) => (
                <button key={e.id} className={e.id === id ? 'active' : ''} aria-current={e.id === id ? 'true' : undefined} onClick={() => set({ helpGuide: e.id })} data-guide={e.id}>
                  {t(guideKey(e.id, 'name'))}
                </button>
              ))}
            </section>
          );
        })}
        {!shown.length && <p className="hint">{t('kc.noTypes', { query })}</p>}
      </nav>

      <article className="guide-entry" aria-labelledby="guide-entry-title">
        <h3 id="guide-entry-title">{name}</h3>
        <section>
          <h4>{t('kc.purpose')}</h4>
          <p>{t(guideKey(g.id, 'purpose'))}</p>
        </section>
        <section>
          <h4>{t('kc.howToRead')}</h4>
          <p>{t(guideKey(g.id, 'read'))}</p>
        </section>
        <section>
          <h4>{t('kc.make')}</h4>
          <p>{t(guideKey(g.id, 'make'))}</p>
        </section>
        {'picture' in g.example && (
          <section>
            <h4>{t('kc.example')}</h4>
            <p className="hint">{t('kc.pictureNote')}</p>
            <CodeBlock code={g.example.picture} label={t('help.synExample', { name })} />
            <div className="row wrap">{openCode}</div>
          </section>
        )}
        {tpl && (
          <section>
            <h4>{t('kc.example')}</h4>
            <div className="guide-example">
              <Preview key={`${tpl.id}:${lang}`} tpl={tpl} style={style} />
            </div>
            <div className="row wrap">
              <button className="pill primary" onClick={() => void insert()} data-testid="guide-insert">
                <Plus size={14} /> {t('kc.insertExample')}
              </button>
              {openCode}
              <button
                className="pill"
                onClick={() => {
                  close();
                  set({ panel: 'explain' });
                }}
              >
                <ScanSearch size={14} /> {t('kc.explainBoard')}
              </button>
            </div>
          </section>
        )}
        <section>
          <h4>{t('kc.notation')}</h4>
          <dl className="notation-list">
            {g.notations.map((n) => (
              <div key={n.key} className="notation-row" data-notation={n.key}>
                <NotationSymbol kind={n.symbol} />
                <dt>{t(guideKey(g.id, n.key))}</dt>
                <dd>
                  {t(guideKey(g.id, `${n.key}Desc`))}
                  {n.notDrawn && <span className="hint"> {t('kc.notDrawn')}</span>}
                </dd>
              </div>
            ))}
          </dl>
        </section>
        <AskCopilot
          prefix={t('kc.askAboutType', { type: name })}
          suggestions={[t('kc.askSuggestTypeWhen', { type: name }), t('kc.askSuggestTypeDraw', { type: name })]}
          before={close}
        />
      </article>
    </div>
  );
}
