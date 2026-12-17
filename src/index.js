import { loadConfig } from './config.js';
import { createApp } from './app.js';
import { logger } from './core/logger.js';

let app;
try {
  const config = loadConfig();
  app = createApp(config);
  const shutdown = () =>
    app.stop().catch((error) => {
      logger.error('shutdown', error);
      process.exitCode = 1;
    });
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
  await app.client.login(config.token);
} catch (error) {
  if (!app) console.error(`Startup configuration: ${error.message}`);
  else {
    logger.error('startup.login', error);
    await app.stop();
  }
  process.exitCode = 1;
}
