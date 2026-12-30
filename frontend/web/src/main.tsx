import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/kalam/400.css';
import '@fontsource/kalam/700.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/jetbrains-mono/400.css';
import './index.css';
import App from './App.tsx';
import { setupPwa } from './pwa';
import { initI18n } from './i18n';
import { loadFonts } from './lib/fonts';
import { loadClientConfig } from './platform/clientConfig';
import { refresh } from './platform/session';
import { embedRequest } from './lib/embed';
import { EmbedApp } from './embed/EmbedApp';

// an embed (?embed=1) is a read-only viewer in someone else's page: no app shell, no install
const embed = embedRequest() !== null;
if (!embed) setupPwa();
// what this deployment offers; rendering doesn't wait for it (the Local edition until it answers)
// and, where it offers accounts, whether someone is signed in (the session cookie is HttpOnly:
// only the server can say)
void loadClientConfig().then((c) => c.signIn.enabled && refresh());

// the saved (or browser) language loads before the first render, so the interface doesn't flash English,
// and so do the board fonts, for at most a second: text on a board is wrapped by its measured width
void Promise.all([initI18n(), loadFonts(1000)]).then(() =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      {embed ? <EmbedApp /> : <App />}
    </StrictMode>,
  ),
);
