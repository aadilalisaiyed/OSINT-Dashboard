import express, { type RequestHandler } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { fileURLToPath } from 'node:url';
import { env } from './config.js';
import { prisma } from './db.js';
import { ApiError, idSchema, paginationSchema, validateTarget } from './validation.js';
import {
  createInvestigation,
  startScan,
  getInvestigation,
  requireInvestigation,
  type SourceProvider,
} from './services/investigations.js';

export function createApp(provider?: SourceProvider) {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use((req, res, next) => {
    const hostname = req.hostname;
    if (!['127.0.0.1', 'localhost', '[::1]', '::1'].includes(hostname))
      return next(
        new ApiError(403, 'LOCAL_ONLY', 'This application accepts local requests only.'),
      );
    if (req.headers.origin && req.headers.origin !== env.FRONTEND_ORIGIN)
      return next(new ApiError(403, 'ORIGIN_DENIED', 'Request origin is not allowed.'));
    next();
  });
  app.use(cors({ origin: env.FRONTEND_ORIGIN }));
  app.use(express.json({ limit: '16kb' }));
  app.use(
    '/api',
    rateLimit({
      windowMs: 60000,
      limit: 240,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      message: {
        error: { code: 'RATE_LIMIT', message: 'Too many requests. Try again in a minute.' },
      },
    }),
  );
  const scanLimit = rateLimit({
    windowMs: 60000,
    limit: 10,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: { code: 'RATE_LIMIT', message: 'Limit: 10 scan requests per minute.' } },
  });
  const wrap =
    (handler: RequestHandler): RequestHandler =>
    (req, res, next) => {
      Promise.resolve(handler(req, res, next)).catch(next);
    };
  app.get(
    '/api/health',
    wrap(async (_req, res) => {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ status: 'ok', database: 'connected' });
    }),
  );
  app.get('/api/capabilities', (_req, res) =>
    res.json({
      domain: [
        'DNS A',
        'DNS AAAA',
        'DNS MX',
        'DNS NS',
        'DNS TXT',
        'DNS CNAME',
        'DNS SOA',
        'Certificate Transparency',
      ],
      email: ['Domain DNS only; mailbox existence is not checked.'],
      username: {
        enabled: env.ENABLE_GITHUB === 'true',
        source: 'GitHub Public API',
        limitation: 'Username matches do not establish identity.',
      },
      access: 'Single-user local deployment; no authentication.',
    }),
  );
  app.get(
    '/api/dashboard/summary',
    wrap(async (_req, res) => {
      const [investigations, entities, observations, findings, recent] = await Promise.all([
        prisma.investigation.count(),
        prisma.entity.count(),
        prisma.observation.count(),
        prisma.finding.count(),
        prisma.investigation.findMany({
          take: 8,
          orderBy: { createdAt: 'desc' },
          include: { _count: { select: { entities: true, findings: true } } },
        }),
      ]);
      res.json({ investigations, entities, observations, findings, recent });
    }),
  );
  app.get(
    '/api/investigations',
    wrap(async (req, res) => {
      const { page, limit } = paginationSchema.parse(req.query);
      const [items, total] = await Promise.all([
        prisma.investigation.findMany({
          skip: (page - 1) * limit,
          take: limit,
          orderBy: { createdAt: 'desc' },
        }),
        prisma.investigation.count(),
      ]);
      res.json({ items, total, page, limit });
    }),
  );
  app.post(
    '/api/investigations',
    scanLimit,
    wrap(async (req, res) => {
      res.status(202).json(await createInvestigation(validateTarget(req.body), provider));
    }),
  );
  app.param('id', (req, _res, next, value) => {
    try {
      idSchema.parse(value);
      next();
    } catch (error) {
      next(error);
    }
  });
  app.get(
    '/api/investigations/:id',
    wrap(async (req, res) => {
      res.json(await getInvestigation(req.params.id));
    }),
  );
  app.post(
    '/api/investigations/:id/scan',
    scanLimit,
    wrap(async (req, res) => {
      res.status(202).json(await startScan(req.params.id, provider));
    }),
  );
  app.get(
    '/api/investigations/:id/status',
    wrap(async (req, res) => {
      const item = await requireInvestigation(req.params.id);
      const scan = await prisma.scanRun.findFirst({
        where: { investigationId: item.id },
        orderBy: { startedAt: 'desc' },
        include: { sources: true },
      });
      res.json({
        status: item.status,
        scanId: scan?.id,
        sourcesCompleted:
          scan?.sources.filter((source) => !['queued', 'running'].includes(source.status))
            .length ?? 0,
        sourcesTotal: scan?.sources.length ?? 0,
        sources: scan?.sources ?? [],
      });
    }),
  );
  app.get(
    '/api/investigations/:id/entities',
    wrap(async (req, res) => {
      await requireInvestigation(req.params.id);
      res.json(await prisma.entity.findMany({ where: { investigationId: req.params.id } }));
    }),
  );
  app.get(
    '/api/investigations/:id/observations',
    wrap(async (req, res) => {
      await requireInvestigation(req.params.id);
      const { page, limit } = paginationSchema.parse(req.query);
      const filter = z
        .object({
          source: z.string().max(100).optional(),
          type: z.string().max(50).optional(),
          verificationStatus: z.enum(['observed', 'historical', 'unverified']).optional(),
          search: z.string().max(254).optional(),
        })
        .parse(req.query);
      const where = {
        investigationId: req.params.id,
        ...(filter.source ? { source: filter.source } : {}),
        ...(filter.type ? { type: filter.type } : {}),
        ...(filter.verificationStatus
          ? { verificationStatus: filter.verificationStatus }
          : {}),
        ...(filter.search
          ? { value: { contains: filter.search, mode: 'insensitive' as const } }
          : {}),
      };
      const [items, total] = await Promise.all([
        prisma.observation.findMany({
          where,
          skip: (page - 1) * limit,
          take: limit,
          orderBy: { collectedAt: 'desc' },
        }),
        prisma.observation.count({ where }),
      ]);
      res.json({ items, total, page, limit });
    }),
  );
  app.get(
    '/api/investigations/:id/graph',
    wrap(async (req, res) => {
      const item = await getInvestigation(req.params.id);
      res.json({
        nodes: item.entities.map((entity) => ({
          data: {
            id: entity.id,
            label: entity.value,
            type: entity.type,
            firstSeen: entity.firstSeen,
            lastSeen: entity.lastSeen,
          },
        })),
        edges: item.relationships.map((edge) => ({
          data: {
            id: edge.id,
            source: edge.sourceEntityId,
            target: edge.targetEntityId,
            label: edge.relationshipType,
            confidence: edge.confidence,
            evidence: edge.evidence,
          },
        })),
      });
    }),
  );
  app.get(
    '/api/investigations/:id/timeline',
    wrap(async (req, res) => {
      await requireInvestigation(req.params.id);
      res.json(
        await prisma.timelineEvent.findMany({
          where: { investigationId: req.params.id },
          orderBy: { eventTime: 'asc' },
        }),
      );
    }),
  );
  app.get(
    '/api/investigations/:id/findings',
    wrap(async (req, res) => {
      await requireInvestigation(req.params.id);
      res.json(
        await prisma.finding.findMany({
          where: { investigationId: req.params.id },
          include: { evidence: true },
          orderBy: { createdAt: 'desc' },
        }),
      );
    }),
  );
  app.get(
    '/api/investigations/:id/export',
    wrap(async (req, res) => {
      const item = await getInvestigation(req.params.id);
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="atlasosint-${item.id}.json"`,
      );
      res.json({
        schemaVersion: 1,
        exportedAt: new Date().toISOString(),
        countRules:
          'Entities and relationships are unique per investigation; observations retain evidence per scan and source. Findings are unique per entity/category.',
        investigation: item,
      });
    }),
  );
  app.delete(
    '/api/investigations/:id',
    wrap(async (req, res) => {
      const item = await requireInvestigation(req.params.id);
      if (['queued', 'running'].includes(item.status))
        throw new ApiError(
          409,
          'SCAN_IN_PROGRESS',
          'Wait for the scan to finish before deleting.',
        );
      await prisma.investigation.delete({ where: { id: item.id } });
      res.status(204).end();
    }),
  );
  if (env.NODE_ENV === 'production') {
    const frontendDirectory = fileURLToPath(new URL('../../frontend/dist/', import.meta.url));
    app.use(express.static(frontendDirectory));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(frontendDirectory + 'index.html');
    });
  }
  app.use((_req, _res, next) => next(new ApiError(404, 'NOT_FOUND', 'API route not found.')));
  app.use(
    (
      error: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      if (error instanceof z.ZodError) {
        res
          .status(400)
          .json({
            error: {
              code: 'VALIDATION_ERROR',
              message: error.issues
                .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
                .join('; '),
            },
          });
        return;
      }
      if (error instanceof ApiError) {
        res.status(error.status).json({ error: { code: error.code, message: error.message } });
        return;
      }
      const status =
        typeof error === 'object' && error && 'status' in error ? Number(error.status) : 500;
      console.error('API error', error instanceof Error ? error.name : 'Unknown');
      res
        .status(status === 413 ? 413 : status === 400 ? 400 : 503)
        .json({
          error: {
            code:
              status === 413
                ? 'BODY_TOO_LARGE'
                : status === 400
                  ? 'INVALID_JSON'
                  : 'SERVICE_UNAVAILABLE',
            message:
              status === 413
                ? 'Request body too large.'
                : status === 400
                  ? 'Invalid JSON request.'
                  : 'The service or database is unavailable. Check the backend configuration.',
          },
        });
    },
  );
  return app;
}
