import { useState } from 'react';
import { Languages } from 'lucide-react';
import { LANGUAGES, setLanguage, useLanguage, useT } from '../i18n';
import { useStore } from '../store/store';
import { LoadingRegion, Skeleton } from './Skeleton';

/** The interface language, as a select at the foot of the main menu. Each language is named in itself. */
export function LanguagePicker() {
  const t = useT();
  const lang = useLanguage();
  // the language picked while its text downloads (each language is its own chunk)
  const [pending, setPending] = useState<string | null>(null);
  const pick = (code: string) => {
    setPending(code);
    void setLanguage(code)
      .catch(() => useStore.getState().toast(t('common.languageFailed'), 'error'))
      .finally(() => setPending((p) => (p === code ? null : p)));
  };
  return (
    <label className="menu-language" title={t('common.language')}>
      <Languages size={16} aria-hidden />
      <LoadingRegion as="span" className="menu-language-field" busy={!!pending} label={t('loading.language')}>
        <select value={pending ?? lang} aria-label={t('common.language')} data-testid="language-select" onChange={(e) => pick(e.target.value)}>
          {LANGUAGES.map((l) => (
            <option key={l.code} value={l.code} lang={l.code} title={l.english}>
              {l.name}
            </option>
          ))}
        </select>
        {pending && <Skeleton />}
      </LoadingRegion>
    </label>
  );
}
