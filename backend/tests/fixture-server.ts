// This entry point is only used by Playwright. The production server never imports it.
import 'dotenv/config';
if (!process.env.TEST_DATABASE_URL)
  throw new Error('A dedicated TEST_DATABASE_URL is required.');
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.NODE_ENV = 'test';
process.env.FRONTEND_ORIGIN = 'http://127.0.0.1:5174';
const { createApp } = await import('../src/app.js');
const { prisma } = await import('../src/db.js');
const { reconcileInterrupted } = await import('../src/services/investigations.js');
await prisma.$connect();
await reconcileInterrupted();
createApp(() => [
  {
    name: 'Fixture DNS — test data only',
    async collect() {
      // Make progress polling observable in the end-to-end workflow.
      await new Promise((resolve) => setTimeout(resolve, 2200));
      return {
        observations: [
          {
            type: 'A',
            value: '192.0.2.1',
            entityType: 'ip',
            entityValue: '192.0.2.1',
            relation: 'resolves_to',
            source: 'Fixture DNS — test data only',
            verificationStatus: 'observed',
            collectedAt: new Date().toISOString(),
            metadata: { fixture: true, notice: 'Injected test data; not live intelligence.' },
          },
        ],
      };
    },
  },
]).listen(8001, '127.0.0.1', () => console.log('Fixture API on 8001 — test data only'));
