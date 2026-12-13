import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { askCopilot, useCopilotAvailable } from '../store/copilotDock';
import { useT } from '../i18n';

/**
 * "Ask Copilot" in the diagram guide and the Explain panel: a question of the person's own, or one of
 * a few suggestions, handed to the Copilot beside the board (one turn, only when they press it). The
 * board, its diagram code and the selection already go with every turn (CopilotDock's boardContext).
 */
export function AskCopilot({ prefix, suggestions, before }: { prefix: string; suggestions: string[]; before?: () => void }) {
  const t = useT();
  const available = useCopilotAvailable();
  const [text, setText] = useState('');
  if (!available) return <p className="hint ask-copilot-off">{t('kc.askUnavailable')}</p>;

  const ask = (question: string) => {
    if (!question.trim()) return;
    before?.();
    askCopilot(`${prefix}${question.trim()}`);
    setText('');
  };

  return (
    <div className="ask-copilot" data-testid="ask-copilot">
      <strong>
        <Sparkles size={14} /> {t('kc.askCopilot')}
      </strong>
      <div className="ask-suggestions">
        {suggestions.map((s) => (
          <button key={s} className="pill small" onClick={() => ask(s)}>
            {s}
          </button>
        ))}
      </div>
      <form
        className="ask-row"
        onSubmit={(e) => {
          e.preventDefault();
          ask(text);
        }}
      >
        {/* the app's shared text box (.search): its rounded border, colours and soft focus ring */}
        <div className="search ask-field">
          <input aria-label={t('kc.askPlaceholder')} placeholder={t('kc.askPlaceholder')} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
        </div>
        <button className="pill primary" type="submit" disabled={!text.trim()}>
          {t('kc.askSend')}
        </button>
      </form>
    </div>
  );
}
