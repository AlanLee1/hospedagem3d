import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@resort3d/ui/styles.css';
import { ensureBaseTokens } from '@resort3d/ui';
import { App } from './app/App';
import './styles/app.css';

async function bootstrap() {
  ensureBaseTokens();
  // Literal env check so Vite folds it and API builds drop MSW entirely (same rule as config.mock).
  if (import.meta.env.VITE_API_MOCK === 'true' || (import.meta.env.VITE_API_MOCK === undefined && !import.meta.env.VITE_API_BASE_URL)) {
    // Demo/mock builds only; tree-shaken from builds with a real API.
    try {
      const { startMockWorker } = await import('./mocks/browser');
      await startMockWorker();
    } catch (error) {
      // No service worker (private mode, embedded webviews): render anyway so the page shows its error state.
      console.error('[resort3d] mock worker failed to start', error);
    }
  }
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

void bootstrap();
