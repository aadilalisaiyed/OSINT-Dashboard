import { afterAll, beforeAll, describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/db.js';
import { reconcileInterrupted } from '../src/services/investigations.js';
import type { SourceAdapter } from '../src/osint/types.js';
import { parseCertificateRecords } from '../src/osint/sources.js';
const fixture: SourceAdapter = {
  name: 'Fixture DNS (test only)',
  async collect() {
    return {
      observations: [
        {
          type: 'A',
          value: '192.0.2.1',
          entityType: 'ip',
          entityValue: '192.0.2.1',
          relation: 'resolves_to',
          source: 'Fixture DNS (test only)',
          verificationStatus: 'observed',
          collectedAt: new Date().toISOString(),
          metadata: { fixture: true },
        },
      ],
    };
  },
};
const failure: SourceAdapter = {
  name: 'Unavailable fixture',
  async collect() {
    throw new Error('Fixture source unavailable.');
  },
};
const app = createApp(() => [fixture, failure]);
const createdIds: string[] = [];
async function waitForScan(id: string) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const item = await prisma.investigation.findUniqueOrThrow({ where: { id } });
    if (!['queued', 'running'].includes(item.status)) return item;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error('Test scan did not finish.');
}
beforeAll(async () => {
  await prisma.$connect();
});
afterAll(async () => {
  await prisma.investigation.deleteMany({ where: { id: { in: createdIds } } });
  await prisma.$disconnect();
});
describe('API with isolated PostgreSQL persistence and fixture-only sources', () => {
  it('reports database health', async () =>
    expect((await request(app).get('/api/health')).body.database).toBe('connected'));
  it('validates scope, pagination, UUIDs and origins', async () => {
    expect(
      (
        await request(app)
          .post('/api/investigations')
          .send({ targetType: 'domain', target: 'example.com', authorized: false })
      ).status,
    ).toBe(400);
    expect((await request(app).get('/api/investigations?page=-1')).status).toBe(400);
    expect((await request(app).get('/api/investigations/not-a-uuid')).status).toBe(400);
    expect(
      (
        await request(app)
          .post('/api/investigations')
          .set('Origin', 'https://evil.example')
          .send({})
      ).status,
    ).toBe(403);
    expect((await request(app).get('/api/health').set('Host', 'evil.example')).status).toBe(
      403,
    );
  });
  it('persists partial scans, deduplicated entities, evidence links, and rescans', async () => {
    const created = await request(app)
      .post('/api/investigations')
      .send({ targetType: 'domain', target: 'example.com', authorized: true });
    expect(created.status).toBe(202);
    const id = created.body.id;
    createdIds.push(id);
    const conflict = await request(app).post(`/api/investigations/${id}/scan`);
    expect(conflict.status).toBe(409);
    await waitForScan(id);
    const detail = (await request(app).get(`/api/investigations/${id}`)).body;
    expect(detail.status).toBe('partial');
    expect(detail.entities).toHaveLength(2);
    expect(detail.observations).toHaveLength(1);
    expect(detail.relationships[0].evidence[0].observationId).toBe(detail.observations[0].id);
    expect(detail.findings[0].evidence).toHaveLength(1);
    expect(
      detail.scans[0].sources.some((source: { status: string }) => source.status === 'failed'),
    ).toBe(true);
    expect((await request(app).get(`/api/investigations/${id}/status`)).body).toMatchObject({
      sourcesCompleted: 2,
      sourcesTotal: 2,
      status: 'partial',
    });
    expect((await request(app).post(`/api/investigations/${id}/scan`)).status).toBe(202);
    await waitForScan(id);
    const rescanned = (await request(app).get(`/api/investigations/${id}`)).body;
    expect(rescanned.entities).toHaveLength(2);
    expect(rescanned.scans).toHaveLength(2);
    expect(rescanned.observations).toHaveLength(2);
    expect(rescanned.relationships).toHaveLength(1);
    expect(rescanned.findings).toHaveLength(1);
    expect(rescanned.relationships[0].evidence).toHaveLength(2);
    expect(rescanned.comparison.unchangedObservations).toBe(1);
    expect(rescanned.observations[0].changeStatus).toBe('unchanged');
    expect(
      (await request(app).get(`/api/investigations/${id}/graph`)).body.edges,
    ).toHaveLength(1);
    expect(
      (await request(app).get(`/api/investigations/${id}/observations?source=missing`)).body
        .total,
    ).toBe(0);
    expect(
      (await request(app).get(`/api/investigations/${id}/export`)).headers[
        'content-disposition'
      ],
    ).toContain('.json');
  });
  it('isolates investigations and cascades deletion', async () => {
    const created = await request(app)
      .post('/api/investigations')
      .send({ targetType: 'domain', target: 'example.org', authorized: true });
    const id = created.body.id;
    createdIds.push(id);
    await waitForScan(id);
    const detail = (await request(app).get(`/api/investigations/${id}`)).body;
    expect(
      detail.observations.every(
        (item: { investigationId: string }) => item.investigationId === id,
      ),
    ).toBe(true);
    expect((await request(app).delete(`/api/investigations/${id}`)).status).toBe(204);
    expect(await prisma.observation.count({ where: { investigationId: id } })).toBe(0);
    expect((await request(app).get(`/api/investigations/${id}`)).status).toBe(404);
    expect(
      await prisma.investigation.findUnique({ where: { id: createdIds[0] } }),
    ).not.toBeNull();
  });
  it('marks interrupted jobs on process restart', async () => {
    const item = await prisma.investigation.create({
      data: {
        target: 'example.net',
        targetType: 'domain',
        status: 'running',
        scans: {
          create: {
            status: 'running',
            sources: { create: { sourceName: 'Stale fixture', status: 'running' } },
          },
        },
      },
    });
    createdIds.push(item.id);
    await reconcileInterrupted();
    expect(
      (await prisma.investigation.findUniqueOrThrow({ where: { id: item.id } })).status,
    ).toBe('interrupted');
  });
  it('connects a certificate to the precise hostname in its evidence', async () => {
    const certificateApp = createApp(() => [
      {
        name: 'Fixture CT (test only)',
        async collect() {
          return parseCertificateRecords(
            [
              {
                id: 42,
                name_value: 'api.example.com',
                entry_timestamp: '2020-01-01T00:00:00',
              },
            ],
            'example.com',
          );
        },
      },
    ]);
    const created = await request(certificateApp)
      .post('/api/investigations')
      .send({ targetType: 'domain', target: 'example.com', authorized: true });
    const id = created.body.id;
    createdIds.push(id);
    await waitForScan(id);
    const result = await prisma.relationship.findFirstOrThrow({
      where: { investigationId: id, relationshipType: 'certificate_references' },
      include: {
        sourceEntity: true,
        targetEntity: true,
        evidence: { include: { observation: true } },
      },
    });
    expect(result.sourceEntity.type).toBe('certificate');
    expect(result.targetEntity.value).toBe('api.example.com');
    expect(result.evidence[0].observation.observedAt?.toISOString()).toBe(
      '2020-01-01T00:00:00.000Z',
    );
  });
  it('marks a scan failed when no source can run', async () => {
    const unavailableApp = createApp(() => [failure]);
    const created = await request(unavailableApp)
      .post('/api/investigations')
      .send({ targetType: 'email', target: 'name@example.com', authorized: true });
    const id = created.body.id;
    createdIds.push(id);
    expect((await waitForScan(id)).status).toBe('failed');
    expect(await prisma.observation.count({ where: { investigationId: id } })).toBe(0);
  });
  it('records changed evidence and never removes old observations when a rescan source fails', async () => {
    let value = 'v=spf1 -all';
    let fail = false;
    const testApp = createApp(() => [
      {
        name: 'Mail fixture',
        async collect() {
          if (fail) throw new Error('Source timeout');
          return {
            observations: [
              {
                type: 'SPF',
                value,
                entityType: 'mail_security',
                entityValue: 'example.com:SPF',
                relation: 'observed_at',
                source: 'Mail fixture',
                verificationStatus: 'observed',
                collectedAt: new Date().toISOString(),
                metadata: { fixture: true },
              },
            ],
          };
        },
      },
    ]);
    const created = await request(testApp)
      .post('/api/investigations')
      .send({ targetType: 'email', target: 'name@example.com', authorized: true });
    const id = created.body.id;
    createdIds.push(id);
    await waitForScan(id);
    value = 'v=spf1 ~all';
    await request(testApp).post(`/api/investigations/${id}/scan`);
    await waitForScan(id);
    let detail = (await request(testApp).get(`/api/investigations/${id}`)).body;
    expect(detail.comparison.changedObservations).toBe(1);
    expect(detail.observations[0].previousObservationId).toBe(detail.observations[1].id);
    fail = true;
    await request(testApp).post(`/api/investigations/${id}/scan`);
    await waitForScan(id);
    detail = (await request(testApp).get(`/api/investigations/${id}`)).body;
    expect(detail.observations).toHaveLength(2);
    expect(detail.comparison.changedObservations).toBe(0);
    expect(detail.scans[0].sources[0].outcome).toBe('unavailable');
  });
  it('distinguishes empty, disabled, and successful module outcomes', async () => {
    const testApp = createApp(() => [
      fixture,
      {
        name: 'Empty fixture',
        async collect() {
          return { observations: [], outcome: 'empty' };
        },
      },
      {
        name: 'Disabled fixture',
        async collect() {
          return { observations: [], outcome: 'disabled', message: 'Requires key' };
        },
      },
    ]);
    const created = await request(testApp)
      .post('/api/investigations')
      .send({ targetType: 'domain', target: 'example.com', authorized: true });
    const id = created.body.id;
    createdIds.push(id);
    expect((await waitForScan(id)).status).toBe('completed');
    const detail = (await request(testApp).get(`/api/investigations/${id}`)).body;
    expect(
      detail.scans[0].sources.map((source: { outcome: string }) => source.outcome),
    ).toEqual(expect.arrayContaining(['empty', 'disabled', 'completed']));
  });
  it('persists bounded adapter timeouts without blocking the request', async () => {
    const testApp = createApp(() => [
      {
        name: 'Slow fixture',
        timeoutMs: 25,
        async collect(_target, signal) {
          return new Promise((_resolve, reject) =>
            signal.addEventListener('abort', () => reject(new Error('Source timed out')), {
              once: true,
            }),
          );
        },
      },
    ]);
    const created = await request(testApp)
      .post('/api/investigations')
      .send({ targetType: 'domain', target: 'example.com', authorized: true });
    expect(created.status).toBe(202);
    const id = created.body.id;
    createdIds.push(id);
    expect((await waitForScan(id)).status).toBe('failed');
  });
});
