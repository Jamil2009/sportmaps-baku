import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { preloadBasemap } from './ui/basemap';
import '@fontsource-variable/geologica/wght.css';
import './app.css';
import { startTheme } from './core/theme';

startTheme();

// The map library and style download while the venue data loads, not after it.
void preloadBasemap().catch(() => {});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Offline app shell for the built site (not in development, where it would cache stale code).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`./sw.js?v=${__BUILD_ID__}`)
      .then(() => navigator.serviceWorker.ready)
      // Load the photo-metadata reader too, so adding a place with a photo also works offline.
      .then(async (registration) => {
        // Later and only when the phone is idle: not competing with the map on a weak connection.
        await new Promise((r) => setTimeout(r, 5000));
        await import('exifr').catch(() => {});
        // Files this first visit loaded before the worker existed: hand them over, so the app
        // opens offline after a single visit (important on site, with weak mobile internet).
        const urls = [
          location.href.split('#')[0]!,
          ...performance
            .getEntriesByType('resource')
            .map((e) => e.name)
            .filter((u) => u.startsWith(location.origin)),
        ];
        registration.active?.postMessage({ type: 'precache', urls });
      })
      .catch(() => {
        // No offline mode (private window, unsupported browser): the site still works online.
      });
  });
}
