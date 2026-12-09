import fs from 'node:fs';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import multipart from '@fastify/multipart';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { config, ROOT } from './config.js';
import type { Db } from './db/index.js';
import { createServices, type Services } from './services/index.js';
import { AppError } from './domain/errors.js';
import { makeAuthHooks } from './http.js';
import { registerPublicRoutes } from './routes/public.js';
import { registerUserRoutes } from './routes/user.js';
import { registerAdminRoutes } from './routes/admin.js';

export interface BuiltApp { app: FastifyInstance; services: Services; db: Db }

export async function buildApp(db: Db, options: { seed?: boolean; docsUi?: boolean; adminUi?: boolean } = {}): Promise<BuiltApp> {
  const app = Fastify({ logger: { level: config.isProduction ? 'info' : 'warn' }, trustProxy: true, bodyLimit: config.maxUploadBytes + 1024 * 1024 });
  const services = createServices(db);
  const hooks = makeAuthHooks(services.auth);

  // Route schemas are authored with Zod; compile them directly so validation,
  // coercion and error messages stay consistent with the handlers.
  app.setValidatorCompiler(({ schema }) => {
    if (schema && typeof (schema as any).safeParse === 'function') {
      return (data: unknown) => {
        const result = (schema as any).safeParse(data);
        if (result.success) return { value: result.data };
        return { errors: result.error.issues.map((issue: any) => ({
          keyword: issue.code, message: issue.message, params: { path: issue.path.join('.') },
        })) };
      };
    }
    return (data: unknown) => ({ value: data });
  });

  // Enforce Zod schemas explicitly. Fastify's schema lifecycle is used for
  // OpenAPI metadata, while this hook guarantees strict parsing/coercion.
  app.addHook('preValidation', async (req) => {
    const schema = (req as any).routeOptions?.schema;
    if (!schema) return;
    for (const [key, requestKey] of [['body', 'body'], ['querystring', 'query'], ['params', 'params']] as const) {
      const zod = schema[key];
      if (!zod || typeof zod.safeParse !== 'function') continue;
      const parsed = zod.safeParse((req as any)[requestKey]);
      if (!parsed.success) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Invalid request', parsed.error.issues);
      }
      (req as any)[requestKey] = parsed.data;
    }
  });

  await app.register(cors, {
    origin: config.corsOrigins.includes('*') ? true : config.corsOrigins,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept-Language'],
  });
  await app.register(rateLimit, { max: 500, timeWindow: '15 minutes' });
  await app.register(multipart, { limits: { fileSize: config.maxUploadBytes, files: 1 } });
  await app.register(swagger, {
    transform: ({ schema, url }) => {
      if (!schema) return { schema, url };
      const converted: any = { ...schema };
      for (const key of ['body', 'querystring', 'params', 'headers']) {
        const value = converted[key];
        if (value && typeof value.safeParse === 'function') {
          converted[key] = zodToJsonSchema(value, { target: 'openApi3' });
        }
      }
      return { schema: converted, url };
    },
    openapi: {
      openapi: '3.1.0',
      info: { title: 'CHALLENGE ME API', version: '1.0.0', description: 'Server-authoritative social competition platform by ELVIK.' },
      servers: [{ url: config.publicBaseUrl }],
      components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } } },
      security: [{ bearerAuth: [] }],
    },
  });
  // Swagger UI ships static assets on disk; serverless runtimes (Neon Functions)
  // bundle only code, so the UI is optional there while /docs/json stays available.
  if (options.docsUi !== false) {
    await app.register(swaggerUi, { routePrefix: '/docs', uiConfig: { docExpansion: 'list' } });
  }

  app.setErrorHandler((error, req, reply) => {
    if (error instanceof AppError) {
      return reply.code(error.statusCode).send({ success: false, error: { code: error.code, message: error.message, details: error.details } });
    }
    if (error instanceof z.ZodError) {
      return reply.code(400).send({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid request', details: error.issues } });
    }
    const status = (error as any).statusCode;
    if (status && status >= 400 && status < 500) {
      return reply.code(status).send({ success: false, error: { code: 'BAD_REQUEST', message: (error as any).message } });
    }
    req.log.error({ err: error }, 'Unhandled server error');
    return reply.code(500).send({ success: false, error: { code: 'INTERNAL_ERROR', message: config.isProduction ? 'Internal server error' : String((error as any)?.message ?? error) } });
  });

  app.get('/health', async () => ({
    status: 'ok', service: 'challenge-me-api', version: '1.0.0',
    database: db.kind, uptimeSeconds: Math.round(process.uptime()), timestamp: new Date().toISOString(),
  }));

  app.get('/ready', async (req, reply) => {
    try {
      await db.query('SELECT 1 AS ready');
      const tables = await db.query<any>("SELECT count(*)::int AS c FROM information_schema.tables WHERE table_schema NOT IN ('pg_catalog','information_schema')");
      if (Number(tables.rows[0]?.c ?? 0) < 10) throw new Error('Schema is not initialized');
      return { ready: true, database: db.kind, tableCount: Number(tables.rows[0].c), timestamp: new Date().toISOString() };
    } catch (e: any) {
      return reply.code(503).send({ ready: false, reason: config.isProduction ? 'dependencies unavailable' : String(e?.message ?? e) });
    }
  });

  app.get('/api/v1', async () => ({
    service: 'CHALLENGE ME API', version: '1', documentation: '/docs', health: '/health', readiness: '/ready',
    notice: 'All scoring, ranking, role and reward decisions are made on this server. Client-supplied scores are rejected.',
  }));

  await app.register(async (api) => {
    registerPublicRoutes(api, services, hooks);
    registerUserRoutes(api, services, hooks);
    registerAdminRoutes(api, services, hooks);
  }, { prefix: '/api/v1' });

  // Owner web dashboard (separate from the Android client, protected by backend RBAC).
  // Assets are embedded so this works on serverless runtimes too (see scripts/embed-admin-assets.mjs).
  if (options.adminUi !== false) {
    const { ADMIN_HTML, ADMIN_CSS, ADMIN_JS } = await import('./admin-assets.js');
    app.get('/admin', async (_req, reply) => reply.type('text/html; charset=utf-8').send(ADMIN_HTML));
    app.get('/admin/styles.css', async (_req, reply) => reply.type('text/css; charset=utf-8').send(ADMIN_CSS));
    app.get('/admin/app.js', async (_req, reply) => reply.type('application/javascript; charset=utf-8').send(ADMIN_JS));
  }

  if (options.seed) {
    const { seedAll } = await import('./seed/index.js');
    const report = await seedAll(db, services.challenges, services.auth, services.engagement);
    app.log.info({ seed: report }, 'Content seeding complete');
  }
  return { app, services, db };
}
