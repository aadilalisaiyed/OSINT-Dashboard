import { env } from './config.js';
import { prisma } from './db.js';
import { createApp } from './app.js';
import { reconcileInterrupted } from './services/investigations.js';
await prisma.$connect();
await reconcileInterrupted();
const host = env.CONTAINER_MODE === 'true' ? '0.0.0.0' : '127.0.0.1';
const server = createApp().listen(env.PORT, host, () =>
  console.log(`AtlasOSINT API listening on ${host}:${env.PORT}`),
);
for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.on(signal, () => {
    server.close(() => {
      void prisma.$disconnect().then(() => process.exit(0));
    });
  });
