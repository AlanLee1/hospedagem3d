import type { INestApplication } from '@nestjs/common';
import { loadConfig } from '../../src/bootstrap/config.js';
import { createApp } from '../../src/bootstrap/create-app.js';
import type { Container, ContainerOverrides } from '../../src/bootstrap/container.js';

/** "Today" for API tests: searches for January 2027 are in the future. */
export const TEST_NOW = new Date('2026-12-07T15:00:00Z');

export interface TestApp {
  app: INestApplication;
  container: Container;
  logs: string[];
  server: any;
}

export async function startTestApp(env: Record<string, string> = {}, overrides: ContainerOverrides = {}): Promise<TestApp> {
  const logs: string[] = [];
  const config = loadConfig({
    LOG_LEVEL: 'info',
    FAKE_ENGINE_LATENCY_MS: '0',
    FAKE_ENGINE_SLOW_LATENCY_MS: '400',
    BOOKING_ENGINE_TIMEOUT_MS: '150',
    BOOKING_ENGINE_BACKOFF_MS: '1',
    FAKE_ENGINE_SCENARIOS: 'enabled',
    ...env,
  });
  const { app, container } = await createApp(config, { clock: { now: () => TEST_NOW }, logSink: (l) => logs.push(l), ...overrides });
  await app.init();
  return { app, container, logs, server: app.getHttpServer() };
}
