import { useState } from 'react';
import { ArrowRight, Code2, LayoutGrid, Lightbulb, Palette, PenLine, Presentation, Sparkles, type LucideIcon } from 'lucide-react';
import { useStore } from '../store/store';
import { openCopilot } from '../store/copilotDock';
import { TIPS, TIP_TOPICS, tipOfTheDay, type Tip, type TipAction, type TipTopic } from '../help/tips';
import { Kbd } from './Tooltip';
import { useT } from '../i18n';

const TOPIC_ICON: Record<TipTopic, LucideIcon> = { draw: PenLine, code: Code2, layout: LayoutGrid, style: Palette, share: Presentation };

const ACTION: Record<TipAction, { label: 'help.tipOpenCode' | 'help.openAi' | 'help.tipOpenThemes'; icon: LucideIcon; run: () => void }> = {
  code: { label: 'help.tipOpenCode', icon: Code2, run: () => useStore.getState().set({ panel: 'code' }) },
  copilot: { label: 'help.openAi', icon: Sparkles, run: () => openCopilot() },
  themes: { label: 'help.tipOpenThemes', icon: Palette, run: () => useStore.getState().set({ themesOpen: true }) },
};

function TipBody({ tip, close }: { tip: Tip; close: () => void }) {
  const t = useT();
  const action = tip.action && ACTION[tip.action];
  return (
    <>
      <p>{t(tip.desc, tip.vars)}</p>
      {(tip.keys || action) && (
        <div className="tip-foot">
          {tip.keys && <Kbd keys={tip.keys} />}
          {action && (
            <button
              className="link-btn"
              onClick={() => {
                close();
                action.run();
              }}
            >
              <action.icon size={13} /> {t(action.label)}
            </button>
          )}
        </div>
      )}
    </>
  );
}

/** Help's Tips & tricks: the tip of the day, then every tip as a short card, grouped by topic. */
export function TipsTab({ close }: { close: () => void }) {
  const t = useT();
  const [today, setToday] = useState(tipOfTheDay);
  const tip = TIPS[today];
  const Icon = TOPIC_ICON[tip.topic];
  return (
    <div className="tips" data-testid="tips">
      <section className="tip-of-day" aria-labelledby="tip-of-day-title" aria-live="polite">
        <div className="tip-of-day-icon" aria-hidden="true">
          <Lightbulb size={20} />
        </div>
        <div className="tip-of-day-text">
          <span className="tip-of-day-label">{t('help.tipOfDay')}</span>
          <h4 id="tip-of-day-title">
            <Icon size={15} aria-hidden="true" /> {t(tip.title)}
          </h4>
          <TipBody tip={tip} close={close} />
        </div>
        <button className="pill small" onClick={() => setToday((i) => (i + 1) % TIPS.length)} data-testid="next-tip">
          {t('help.nextTip')} <ArrowRight size={13} className="flip-rtl" />
        </button>
      </section>

      {TIP_TOPICS.map((topic) => {
        const TopicIcon = TOPIC_ICON[topic.id];
        return (
          <section key={topic.id} className="tip-topic" data-topic={topic.id} aria-labelledby={`tip-topic-${topic.id}`}>
            <h3 id={`tip-topic-${topic.id}`}>
              <span className="tip-topic-icon" aria-hidden="true">
                <TopicIcon size={15} />
              </span>
              {t(topic.label)}
            </h3>
            <div className="tip-cards">
              {TIPS.filter((x) => x.topic === topic.id).map((x) => (
                <article key={x.title} className="tip-card">
                  <h4>{t(x.title)}</h4>
                  <TipBody tip={x} close={close} />
                </article>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
