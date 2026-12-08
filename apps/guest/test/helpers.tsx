import { render } from '@testing-library/react';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { createGuestApi } from '@resort3d/api-client';
import { NullSceneController, type DeviceCapabilities } from '@resort3d/scene';
import { App, createQueryClient } from '../src/app/App';
import { ResortPage } from '../src/features/resort/ResortPage';
import { AnnouncerProvider } from '../src/app/announcer';
import { QueryClientProvider } from '@tanstack/react-query';
import { createHandlers } from '../src/mocks/handlers';

export const server = setupServer(...createHandlers());
export function setupMockServer() {
  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());
}

export const FAMILY = 'checkIn=2027-01-10&checkOut=2027-01-14&adults=2&childrenAges=4,9';
export const NO_WEBGL: DeviceCapabilities = { webgl2: false, saveData: false, slowNetwork: false };
export const WEBGL: DeviceCapabilities = { webgl2: true, saveData: false, slowNetwork: false, deviceMemoryGb: 8 };

export function renderPage(url: string, opts: { caps?: DeviceCapabilities; scenario?: 'down' | 'sold-out'; scene?: NullSceneController } = {}) {
  history.replaceState(null, '', url);
  const slug = new URL(url, 'http://localhost').pathname.split('/')[1]!;
  const api = createGuestApi({ baseUrl: 'http://localhost', ...(opts.scenario ? { fakeEngineScenario: opts.scenario } : {}) });
  const scene = opts.scene ?? new NullSceneController();
  const utils = render(
    <QueryClientProvider client={createQueryClient()}>
      <AnnouncerProvider>
        <ResortPage slug={slug} api={api} capabilities={opts.caps ?? NO_WEBGL} sceneFactory={async () => scene} />
      </AnnouncerProvider>
    </QueryClientProvider>,
  );
  return { ...utils, scene };
}

export function renderApp(url: string) {
  history.replaceState(null, '', url);
  return render(<App api={createGuestApi({ baseUrl: 'http://localhost' })} />);
}

export const tile = (n: string) => document.querySelector<SVGGElement>(`[data-testid="room-${n}"]`);
