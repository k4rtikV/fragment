import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { loadConfig } from './config/env.js';

async function start() {
  const config = loadConfig();
  await connectDatabase(config.mongoUri);
  console.info('Connected to MongoDB (fragment).');

  const app = createApp({ config });
  const server = app.listen(config.port, '0.0.0.0', () => {
    console.info(`Fragment API listening on port ${config.port}`);
  });

  let shuttingDown = false;

  async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.info(`Received ${signal}. Shutting down Fragment API.`);

    const forceExit = setTimeout(() => process.exit(1), 10_000);
    forceExit.unref();

    try {
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
      await disconnectDatabase();
      clearTimeout(forceExit);
      process.exit(0);
    } catch (error) {
      console.error('Shutdown failed:', error?.name ?? 'UnknownError');
      process.exit(1);
    }
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  server.on('error', async (error) => {
    console.error('API server failed:', error?.code ?? error?.name ?? 'UnknownError');
    await disconnectDatabase();
    process.exit(1);
  });
}

start().catch(async (error) => {
  // Configuration validation contains only field names. Other failures are logged by type.
  console.error(
    'Startup failed:',
    error.message.startsWith('Invalid or missing environment settings:') ||
      error.message === 'FRONTEND_ORIGIN must use HTTPS in production.'
      ? error.message
      : (error?.name ?? 'UnknownError'),
  );
  await disconnectDatabase().catch(() => {});
  process.exit(1);
});
