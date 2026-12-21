const { env, validateServerEnv } = require('./src/config/env');
const { connectDB, disconnectDB } = require('./src/config/db');
const createApp = require('./src/app');
const logger = require('./src/utils/logger');

let server;

async function startServer() {
  validateServerEnv(env);
  await connectDB(env.MONGO_URI);

  const app = createApp();
  server = app.listen(env.PORT, () => {
    logger.info(`StudioFlow API running on port ${env.PORT}`, {
      env: env.NODE_ENV,
      timezone: env.TIMEZONE,
    });
  });

  const shutdown = async (signal) => {
    logger.info(`Received ${signal}. Shutting down gracefully...`);
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await disconnectDB();
    process.exit(0);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch((err) => {
  logger.error('Failed to start StudioFlow API', { message: err.message });
  process.exit(1);
});

