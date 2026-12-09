import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './copilot.css';
import { initI18n } from '../i18n';
import { applyTheme } from '../account/theme';
import { CopilotApp } from './CopilotApp';

// only ever a frame of the editor: opened on its own, there's no board to talk about
if (window.parent !== window) {
  applyTheme();
  void initI18n().then(() =>
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <CopilotApp />
      </StrictMode>,
    ),
  );
}
