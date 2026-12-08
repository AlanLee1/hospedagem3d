import { setupWorker } from 'msw/browser';
import { config } from '../config';
import { createHandlers } from './handlers';

/** Starts the MSW worker (demo/mock builds only; loaded through a dynamic import). */
export async function startMockWorker(): Promise<void> {
  const worker = setupWorker(...createHandlers({ latencyMs: 150 }));
  await worker.start({
    serviceWorker: { url: `${config.basePath}mockServiceWorker.js`, options: { scope: config.basePath } },
    quiet: true,
    onUnhandledFrame: 'bypass',
  });
}
