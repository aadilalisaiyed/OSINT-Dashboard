import type { Prisma } from '@prisma/client';
import { prisma } from '../db.js';
import { ApiError } from '../validation.js';
import type { Target } from '../validation.js';
import { sourcesFor } from '../osint/sources.js';
import type { SourceAdapter, CollectedObservation } from '../osint/types.js';
import {
  classify,
  deduplicate,
  fingerprint,
  relationshipFor,
  compareObservation,
  type ComparableObservation,
} from '../osint/processing.js';

export const detailInclude = {
  entities: true,
  observations: { orderBy: { collectedAt: 'desc' as const } },
  relationships: { include: { evidence: true } },
  findings: { include: { evidence: true } },
  scans: { orderBy: { startedAt: 'desc' as const }, include: { sources: true } },
  events: { orderBy: { eventTime: 'asc' as const } },
} satisfies Prisma.InvestigationInclude;
export type SourceProvider = (target: Target) => SourceAdapter[];
const pending: Array<() => Promise<void>> = [];
let active = 0;
const MAX_SCANS = 2;
export function ensureCapacity() {
  if (pending.length + active >= 10)
    throw new ApiError(429, 'QUEUE_FULL', 'The scan queue is full. Try again later.');
}
function enqueue(task: () => Promise<void>) {
  pending.push(task);
  drain();
}
function drain() {
  while (active < MAX_SCANS && pending.length) {
    active++;
    const task = pending.shift()!;
    void task()
      .catch(() =>
        console.error('Scan runner failed; persisted status will be reconciled on restart.'),
      )
      .finally(() => {
        active--;
        drain();
      });
  }
}
export async function requireInvestigation(id: string) {
  const item = await prisma.investigation.findUnique({ where: { id } });
  if (!item) throw new ApiError(404, 'NOT_FOUND', 'Investigation not found.');
  return item;
}
export async function getInvestigation(id: string) {
  await requireInvestigation(id);
  const detail = await prisma.investigation.findUniqueOrThrow({
    where: { id },
    include: detailInclude,
  });
  const latest = detail.scans[0];
  const recent = detail.observations.filter((item) => item.scanRunId === latest?.id);
  return {
    ...detail,
    comparison: {
      scanId: latest?.id,
      newEntities: new Set(
        recent.filter((item) => item.isNewEntity).map((item) => item.entityId),
      ).size,
      newObservations: recent.filter((item) => item.changeStatus === 'new').length,
      changedObservations: recent.filter((item) => item.changeStatus === 'changed').length,
      unchangedObservations: recent.filter((item) => item.changeStatus === 'unchanged').length,
      comparedSources: latest?.sources.filter((source) => source.baselineScanId).length ?? 0,
      notice:
        'Comparison uses the latest prior finished scan with a complete result for each module. Unavailable or partial sources do not imply disappearance.',
    },
  };
}

export async function createInvestigation(
  target: Target,
  provider: SourceProvider = sourcesFor,
) {
  ensureCapacity();
  const item = await prisma.investigation.create({
    data: {
      target: target.target,
      targetType: target.targetType,
      events: {
        create: {
          type: 'created',
          title: 'Investigation created',
          description: 'Collection scope confirmed by the local user.',
        },
      },
    },
  });
  try {
    const scan = await startScan(item.id, provider);
    return { ...item, scanId: scan.id };
  } catch (error) {
    await prisma.investigation.delete({ where: { id: item.id } });
    throw error;
  }
}
export async function startScan(id: string, provider: SourceProvider = sourcesFor) {
  ensureCapacity();
  const item = await requireInvestigation(id);
  const target: Target = {
    target: item.target,
    targetType: item.targetType,
    authorized: true,
  };
  const adapters = provider(target);
  // An atomic conditional update prevents two concurrent HTTP requests claiming one investigation.
  const scan = await prisma.$transaction(async (tx) => {
    const claim = await tx.investigation.updateMany({
      where: { id, status: { notIn: ['queued', 'running'] } },
      data: { status: 'queued' },
    });
    const existing = await tx.scanRun.count({ where: { investigationId: id } });
    if (!claim.count && existing > 0)
      throw new ApiError(
        409,
        'SCAN_IN_PROGRESS',
        'This investigation already has a scan in progress.',
      );
    return tx.scanRun.create({
      data: {
        investigationId: id,
        sources: { create: adapters.map((source) => ({ sourceName: source.name })) },
      },
    });
  });
  enqueue(() => executeScan(id, scan.id, target, adapters));
  return scan;
}
async function event(
  investigationId: string,
  scanRunId: string,
  type: string,
  title: string,
  description: string,
  source?: string,
  observationId?: string,
) {
  await prisma.timelineEvent.create({
    data: { investigationId, scanRunId, type, title, description, source, observationId },
  });
}

async function saveObservations(
  investigationId: string,
  scanRunId: string,
  sourceExecutionId: string,
  target: Target,
  raw: CollectedObservation[],
  baseline?: ComparableObservation[],
  comparisonAllowed = true,
) {
  const items = deduplicate(raw);
  const summary: Record<string, number> = {
    new: 0,
    changed: 0,
    unchanged: 0,
    baseline: 0,
    not_compared: 0,
    newEntities: 0,
  };
  for (const item of items) {
    const comparison = comparisonAllowed
      ? compareObservation(item, baseline)
      : { changeStatus: 'not_compared', previousObservationId: undefined };
    await prisma.$transaction(async (tx) => {
      const now = new Date(item.collectedAt);
      const rootType = target.targetType === 'email' ? 'email_domain' : target.targetType;
      const rootValue =
        target.targetType === 'email' ? target.target.split('@')[1] : target.target;
      const root = await tx.entity.upsert({
        where: {
          investigationId_type_normalizedValue: {
            investigationId,
            type: rootType,
            normalizedValue: rootValue,
          },
        },
        update: { lastSeen: now },
        create: {
          investigationId,
          type: rootType,
          value: rootValue,
          normalizedValue: rootValue,
        },
      });
      const existingEntity = await tx.entity.findUnique({
        where: {
          investigationId_type_normalizedValue: {
            investigationId,
            type: item.entityType,
            normalizedValue: item.entityValue,
          },
        },
      });
      const entity = await tx.entity.upsert({
        where: {
          investigationId_type_normalizedValue: {
            investigationId,
            type: item.entityType,
            normalizedValue: item.entityValue,
          },
        },
        update: { lastSeen: now },
        create: {
          investigationId,
          type: item.entityType,
          value: item.entityValue,
          normalizedValue: item.entityValue,
        },
      });
      const observation = await tx.observation.upsert({
        where: { scanRunId_fingerprint: { scanRunId, fingerprint: fingerprint(item) } },
        update: {},
        create: {
          investigationId,
          scanRunId,
          sourceExecutionId,
          entityId: entity.id,
          type: item.type,
          value: item.value,
          source: item.source,
          sourceUrl: item.sourceUrl,
          verificationStatus: item.verificationStatus,
          collectedAt: now,
          observedAt: item.observedAt ? new Date(item.observedAt) : undefined,
          metadata: item.metadata,
          fingerprint: fingerprint(item),
          ...comparison,
          isNewEntity: !existingEntity,
        },
      });
      summary[comparison.changeStatus]++;
      if (!existingEntity) summary.newEntities++;
      const relation = relationshipFor(item);
      let sourceEntityId = relation === 'subdomain_of' ? entity.id : root.id;
      let targetEntityId = relation === 'subdomain_of' ? root.id : entity.id;
      if (
        relation === 'certificate_references' &&
        typeof item.metadata.hostname === 'string'
      ) {
        const hostname = item.metadata.hostname;
        const hostType = hostname === rootValue ? rootType : 'subdomain';
        const host = await tx.entity.upsert({
          where: {
            investigationId_type_normalizedValue: {
              investigationId,
              type: hostType,
              normalizedValue: hostname,
            },
          },
          update: { lastSeen: now },
          create: {
            investigationId,
            type: hostType,
            value: hostname,
            normalizedValue: hostname,
          },
        });
        // A certificate references the hostname actually recorded in its SAN evidence.
        sourceEntityId = entity.id;
        targetEntityId = host.id;
      }
      if (sourceEntityId !== targetEntityId) {
        const edge = await tx.relationship.upsert({
          where: {
            investigationId_sourceEntityId_targetEntityId_relationshipType: {
              investigationId,
              sourceEntityId,
              targetEntityId,
              relationshipType: relation,
            },
          },
          update: {},
          create: {
            investigationId,
            sourceEntityId,
            targetEntityId,
            relationshipType: relation,
            confidence:
              item.verificationStatus === 'unverified' ? 'Unverified' : 'Source-observed',
          },
        });
        await tx.relationshipEvidence.upsert({
          where: {
            relationshipId_observationId: {
              relationshipId: edge.id,
              observationId: observation.id,
            },
          },
          update: {},
          create: { relationshipId: edge.id, observationId: observation.id },
        });
      }
      const classification = classify(item);
      const existingFinding = await tx.finding.findUnique({
        where: {
          investigationId_entityId_category: {
            investigationId,
            entityId: entity.id,
            category: classification.category,
          },
        },
      });
      const finding = await tx.finding.upsert({
        where: {
          investigationId_entityId_category: {
            investigationId,
            entityId: entity.id,
            category: classification.category,
          },
        },
        update: {},
        create: { investigationId, entityId: entity.id, ...classification },
      });
      await tx.findingEvidence.upsert({
        where: {
          findingId_observationId: { findingId: finding.id, observationId: observation.id },
        },
        update: {},
        create: { findingId: finding.id, observationId: observation.id },
      });
      await tx.timelineEvent.create({
        data: {
          investigationId,
          scanRunId,
          type: 'observation',
          title: `${item.type} collected`,
          description: item.value.slice(0, 500),
          source: item.source,
          observationId: observation.id,
          eventTime: now,
        },
      });
      if (!existingFinding)
        await tx.timelineEvent.create({
          data: {
            investigationId,
            scanRunId,
            type: 'finding',
            title: finding.title,
            description: classification.description,
            observationId: observation.id,
            source: item.source,
          },
        });
    });
  }
  return summary;
}

async function executeScan(
  id: string,
  scanId: string,
  target: Target,
  adapters: SourceAdapter[],
) {
  try {
    await prisma.investigation.update({ where: { id }, data: { status: 'running' } });
    await prisma.scanRun.update({ where: { id: scanId }, data: { status: 'running' } });
    await event(
      id,
      scanId,
      'scan',
      'Collection started',
      'Public-source collection running with at most two source requests per scan.',
    );
    const sources = await prisma.sourceExecution.findMany({ where: { scanRunId: scanId } });
    let next = 0;
    async function worker() {
      while (next < adapters.length) {
        const adapter = adapters[next++];
        const execution = sources.find((source) => source.sourceName === adapter.name)!;
        await prisma.sourceExecution.update({
          where: { id: execution.id },
          data: { status: 'running', startedAt: new Date() },
        });
        const controller = new AbortController();
        let timer: ReturnType<typeof setTimeout> | undefined;
        const deadline = Math.min(adapter.timeoutMs ?? 15000, 35000);
        try {
          const timeout = new Promise<never>((_, reject) => {
            timer = setTimeout(() => {
              controller.abort();
              reject(new Error(`Source timed out after ${deadline / 1000} seconds.`));
            }, deadline);
          });
          const result = await Promise.race([
            adapter.collect(target, controller.signal),
            timeout,
          ]);
          const outcome =
            result.outcome ?? (result.observations.length ? 'completed' : 'empty');
          const baseline = await prisma.sourceExecution.findFirst({
            where: {
              sourceName: adapter.name,
              status: 'completed',
              scanRunId: { not: scanId },
              scanRun: { investigationId: id, status: { in: ['completed', 'partial'] } },
              OR: [{ outcome: null }, { outcome: { in: ['completed', 'empty'] } }],
            },
            orderBy: { completedAt: 'desc' },
            include: {
              observations: {
                include: { entity: { select: { type: true, normalizedValue: true } } },
              },
            },
          });
          const comparable = !result.warning && ['completed', 'empty'].includes(outcome);
          const changeSummary = await saveObservations(
            id,
            scanId,
            execution.id,
            target,
            result.observations,
            baseline?.observations,
            comparable,
          );
          await prisma.sourceExecution.update({
            where: { id: execution.id },
            data: {
              status:
                outcome === 'unavailable'
                  ? 'failed'
                  : result.warning
                    ? 'partial'
                    : 'completed',
              completedAt: new Date(),
              errorMessage: result.message ?? result.warning,
              outcome,
              baselineScanId: comparable ? baseline?.scanRunId : undefined,
              changeSummary,
            },
          });
          await event(
            id,
            scanId,
            'source',
            `${adapter.name} ${outcome}`,
            result.message ??
              result.warning ??
              `${result.observations.length} source observations returned.`,
            adapter.name,
          );
          if (comparable && baseline)
            await event(
              id,
              scanId,
              'changes',
              `${adapter.name} compared`,
              `${changeSummary.new} new, ${changeSummary.changed} changed, ${changeSummary.unchanged} unchanged observations compared with scan ${baseline.scanRunId}. No disappearance is inferred.`,
              adapter.name,
            );
        } catch (error) {
          const message =
            error instanceof Error ? error.message.slice(0, 300) : 'Source unavailable.';
          await prisma.sourceExecution.update({
            where: { id: execution.id },
            data: {
              status: 'failed',
              outcome: /malformed|did not match/i.test(message) ? 'failed' : 'unavailable',
              completedAt: new Date(),
              errorMessage: message,
            },
          });
          await event(
            id,
            scanId,
            'source',
            `${adapter.name} unavailable`,
            message,
            adapter.name,
          );
        } finally {
          clearTimeout(timer);
          controller.abort();
        }
      }
    }
    const settled = await Promise.allSettled([worker(), worker()]);
    if (settled.some((result) => result.status === 'rejected'))
      throw new Error('Failed to persist source execution.');
    const finished = await prisma.sourceExecution.findMany({ where: { scanRunId: scanId } });
    const succeeded = finished.filter(
      (source) =>
        (source.status === 'completed' || source.status === 'partial') &&
        !['disabled', 'unavailable'].includes(source.outcome ?? ''),
    ).length;
    const status =
      succeeded === 0
        ? 'failed'
        : finished.every(
              (source) => source.status === 'completed' || source.outcome === 'disabled',
            )
          ? 'completed'
          : 'partial';
    await prisma.$transaction([
      prisma.scanRun.update({
        where: { id: scanId },
        data: { status, completedAt: new Date() },
      }),
      prisma.investigation.update({ where: { id }, data: { status } }),
    ]);
    await event(
      id,
      scanId,
      'completed',
      `Scan ${status}`,
      `${succeeded} of ${finished.length} sources returned successfully. Empty results do not prove absence.`,
    );
  } catch {
    await prisma.$transaction([
      prisma.scanRun.update({
        where: { id: scanId },
        data: {
          status: 'failed',
          completedAt: new Date(),
          errorMessage: 'Scan interrupted by a persistence or execution error.',
        },
      }),
      prisma.investigation.update({ where: { id }, data: { status: 'failed' } }),
    ]);
  }
}
export async function reconcileInterrupted() {
  await prisma.$transaction([
    prisma.sourceExecution.updateMany({
      where: { status: { in: ['queued', 'running'] } },
      data: {
        status: 'interrupted',
        completedAt: new Date(),
        errorMessage: 'Server stopped before source completed.',
      },
    }),
    prisma.scanRun.updateMany({
      where: { status: { in: ['queued', 'running'] } },
      data: {
        status: 'interrupted',
        completedAt: new Date(),
        errorMessage: 'Server restarted; rescan to collect again.',
      },
    }),
    prisma.investigation.updateMany({
      where: { status: { in: ['queued', 'running'] } },
      data: { status: 'interrupted' },
    }),
  ]);
}
