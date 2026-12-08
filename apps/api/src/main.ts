import 'reflect-metadata';
import { loadConfig } from './bootstrap/config.js';
import { createApp } from './bootstrap/create-app.js';

const config = loadConfig();
const { app, container } = await createApp(config);
await app.listen(config.port, '0.0.0.0');
container.logger.write('info', 'api started', {
  port: config.port,
  fakeEngineScenario: config.fakeEngine.defaultScenario,
  fakeEngineScenariosEnabled: config.fakeEngine.scenariosEnabled,
});
