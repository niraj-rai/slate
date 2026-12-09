import { useState } from 'react';
import { KeyRound, X } from 'lucide-react';
import { loadBrowserKey, saveBrowserKey } from './browser/key';
import { useT } from '../i18n';

/**
 * The person's own Anthropic key, for Copilot in the browser (browser/transport.ts), kept in this
 * browser only and sent only to Anthropic. Which model answers is chosen in the composer.
 */
export function KeySetup({ onDone }: { onDone: () => void }) {
  const t = useT();
  const initial = loadBrowserKey();
  const [apiKey, setApiKey] = useState('');

  const field = 'h-9 w-full rounded-md border border-input bg-background px-3 text-body-sm outline-none focus:border-ring focus:ring-[3px] focus:ring-ring/50';

  return (
    <div className="fixed inset-x-3 top-14 z-[70] rounded-2xl border border-border bg-popover p-4 shadow-2xl" role="dialog" aria-label={t('copilot.keyTitle')} data-testid="copilot-key">
      <div className="mb-2 flex items-start justify-between gap-2">
        <p className="flex items-center gap-2 text-body-sm font-semibold">
          <KeyRound className="size-4 text-primary" /> {t('copilot.keyTitle')}
        </p>
        <button type="button" onClick={onDone} aria-label={t('copilot.keyLater')} className="rounded-full p-1 text-muted-foreground hover:bg-secondary">
          <X className="size-4" />
        </button>
      </div>
      <p className="mb-3 text-caption leading-relaxed text-muted-foreground">{t('copilot.keyIntro')}</p>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          saveBrowserKey(apiKey.trim());
          onDone();
        }}
      >
        <label className="block space-y-1 text-caption font-medium">
          <span>{t('copilot.keyLabel')}</span>
          {/* the kept key is never put back in the page: only its last characters are shown */}
          <input
            type="password"
            autoComplete="off"
            placeholder={initial.apiKey ? `•••• ${initial.apiKey.slice(-4)}` : 'sk-ant-…'}
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            className={field}
          />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" disabled={!apiKey.trim()} className="h-8 rounded-full bg-primary px-4 text-label font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
            {t('copilot.keySave')}
          </button>
          {initial.apiKey && (
            <button
              type="button"
              onClick={() => {
                saveBrowserKey('');
                onDone();
              }}
              className="h-8 rounded-full px-3 text-label text-muted-foreground hover:bg-secondary"
            >
              {t('copilot.keyRemove')}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
