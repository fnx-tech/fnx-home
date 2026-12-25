import './styles/main.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { applyStoredMode } from './looks/mode';
import { loadStoredStyle } from './looks/style/useStyleChoice';
import { reloadOnMissingFile } from './platform/cards/reloadOnce';
import { loadCurrentLanguage } from './platform/language/useLanguage';

const root = document.getElementById('root');
if (!root) throw new Error('The page has no #root element.');

// A lazy file that a newer release deleted reloads the page (once per build) instead of failing; the settings are on the device.
reloadOnMissingFile();

// The stored mode is applied at once, so a night visitor never sees a light frame before the page turns dark.
applyStoredMode();

// The stored style's CSS (one small file) is loaded before the first render, so the page opens in its style without a flash.
// If it cannot load (offline), the page still renders.
// The words of the language the page opens in are loaded with it (English is always there); no other language is fetched on opening.
Promise.all([loadStoredStyle(), loadCurrentLanguage()])
  .catch(() => undefined)
  .finally(() => {
    createRoot(root).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  });
