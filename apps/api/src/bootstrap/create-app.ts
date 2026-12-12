import 'reflect-metadata';
import { Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { json } from 'express';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ProblemDetailsFilter } from '../shared/http/problem-details.filter.js';
import { requestContextMiddleware } from '../shared/http/request-context.middleware.js';
import type { AppConfig } from './config.js';
import { createContainer, type Container, type ContainerOverrides } from './container.js';
import { HealthController, READINESS_CHECKS } from './health.controller.js';

export async function createApp(config: AppConfig, overrides: ContainerOverrides = {}): Promise<{ app: INestApplication; container: Container }> {
  const container = createContainer(config, overrides);

  @Module({
    controllers: [...container.controllers, HealthController],
    providers: [
      ...container.providers,
      { provide: READINESS_CHECKS, useValue: container.readiness },
      { provide: 'CONNECTIONS', useValue: { onApplicationShutdown: () => container.close() } },
    ],
  })
  class AppModule {}

  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: container.logger, bufferLogs: false, bodyParser: false });
  app.disable('x-powered-by');
  // Panel bodies (a 500-room catalog) exceed the 100 kB default of the guest API; both stay bounded.
  app.use('/admin', json({ limit: '1mb' }));
  app.use(json({ limit: '100kb' }));
  app.use(requestContextMiddleware(container.logger, { fakeScenariosEnabled: config.fakeEngine.scenariosEnabled }));
  app.useGlobalFilters(new ProblemDetailsFilter(container.logger));
  // Guest API is public but browser access is limited to the resorts' own origins (CORS_ORIGINS).
  app.enableCors({ origin: config.corsOrigins.length > 0 ? [...config.corsOrigins] : false });
  app.enableShutdownHooks();
  return { app, container };
}
