import { env } from './config.js';
import { prisma } from './db.js';
import { createApp } from './app.js';
import { reconcileInterrupted } from './services/investigations.js';
await prisma.$connect();
await reconcileInterrupted();
const server = createApp().listen(env.PORT, '127.0.0.1', () =>
  console.log(`AtlasOSINT API: http://127.0.0.1:${env.PORT}`),
);
for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.on(signal, () => {
    server.close(() => {
      void prisma.$disconnect().then(() => process.exit(0));
    });
  });
