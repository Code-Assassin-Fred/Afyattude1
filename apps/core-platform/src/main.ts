import 'reflect-metadata';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule, type CoreAppModuleOptions } from './app.module.js';
import { ErrorEnvelopeFilter } from './common/error-envelope.filter.js';
import { IdempotencyInterceptor } from './common/idempotency.interceptor.js';
import { extractTraceId, type RequestWithActor } from './common/request-context.js';
import { IdempotencyService } from './common/idempotency.service.js';

export interface CreateCoreAppOptions extends CoreAppModuleOptions {
  logger?: boolean;
}

export async function createCoreApp(
  options?: CreateCoreAppOptions,
): Promise<NestFastifyApplication> {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule.register(options),
    new FastifyAdapter({ bodyLimit: 10 * 1024 * 1024 }),
    { logger: options?.logger === false ? false : ['error', 'warn'] },
  );

  const fastify = app.getHttpAdapter().getInstance();

  // Accept binary payloads for local storage uploads
  for (const mime of [
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/octet-stream',
    'application/pdf',
  ]) {
    fastify.addContentTypeParser(
      mime,
      { parseAs: 'buffer' },
      (_req: unknown, body: Buffer, done: (err: Error | null, body?: Buffer) => void) => {
        done(null, body);
      },
    );
  }

  fastify.addHook('onRequest', async (req) => {
    const r = req as unknown as RequestWithActor;
    r.traceId = extractTraceId(r);
  });

  app.enableShutdownHooks();
  app.enableCors({ origin: true, credentials: true });
  app.useGlobalFilters(new ErrorEnvelopeFilter());
  app.useGlobalInterceptors(new IdempotencyInterceptor(app.get(IdempotencyService)));

  await app.init();
  await fastify.ready();
  return app;
}

const isDirectEntry =
  Boolean(process.argv[1]) &&
  path.resolve(fileURLToPath(import.meta.url)) === path.resolve(process.argv[1]!);

if (isDirectEntry) {
  (async () => {
    const port = Number(process.env.PORT ?? 4000);
    console.log(`Starting Afyattude Core Platform on port ${port}...`);
    const app = await createCoreApp();
    await app.listen(port, '0.0.0.0');
    console.log(`Afyattude Core Platform API listening on http://0.0.0.0:${port}`);
  })().catch((err) => {
    console.error('Failed to start Afyattude Core Platform:', err);
    process.exit(1);
  });
}
