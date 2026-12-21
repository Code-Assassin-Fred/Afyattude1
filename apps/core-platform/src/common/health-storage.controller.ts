import {
  Controller,
  Get,
  Inject,
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { DatabaseService } from '../db/database.service.js';
import { notFound, policyDenied, validationFailed } from './errors.js';
import { extractTraceId } from './request-context.js';
import { StorageService } from './storage.service.js';

function inferContentType(objectKey: string): string {
  const lower = objectKey.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.json')) return 'application/json';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  return 'application/octet-stream';
}

@Controller()
export class HealthStorageController {
  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(StorageService) private readonly storage: StorageService,
  ) {}

  @Get('health')
  health() {
    return {
      status: 'ok',
      service: 'core-platform',
      db_mode: this.db.getMode(),
      timestamp: new Date().toISOString(),
    };
  }

  private verifySignedLocalAccess(
    req: FastifyRequest,
    expStr?: string,
    sig?: string,
  ): string {
    const traceId = extractTraceId(req);
    const rawKey = (req.params as Record<string, string>)['*'] ?? '';
    const objectKey = decodeURIComponent(rawKey).replace(/^\/+/, '');
    if (!objectKey) {
      throw validationFailed('Missing storage object key', traceId);
    }
    const exp = Number(expStr);
    if (!Number.isFinite(exp) || !sig || sig.length !== 64) {
      throw policyDenied('Invalid or missing signed storage URL parameters', traceId);
    }
    let valid = false;
    try {
      valid = this.storage.verifyLocalSignature(objectKey, exp, sig);
    } catch {
      valid = false;
    }
    if (!valid) {
      throw policyDenied('Expired or invalid signed storage URL signature', traceId);
    }
    return objectKey;
  }

  @Put('v1/storage/local/*')
  async putLocalObject(
    @Req() req: FastifyRequest,
    @Query('exp') expStr?: string,
    @Query('sig') sig?: string,
  ) {
    const objectKey = this.verifySignedLocalAccess(req, expStr, sig);
    const rawBody = req.body;
    const buf = Buffer.isBuffer(rawBody)
      ? rawBody
      : typeof rawBody === 'string'
        ? Buffer.from(rawBody, 'utf8')
        : Buffer.from(JSON.stringify(rawBody ?? {}), 'utf8');

    const contentType = String(req.headers['content-type'] ?? inferContentType(objectKey));
    await this.storage.putObject(objectKey, buf, contentType);
    return { ok: true, object_key: objectKey, bytes: buf.byteLength };
  }

  @Get('v1/storage/local/*')
  async getLocalObject(
    @Req() req: FastifyRequest,
    @Res() reply: FastifyReply,
    @Query('exp') expStr?: string,
    @Query('sig') sig?: string,
  ) {
    const traceId = extractTraceId(req);
    const objectKey = this.verifySignedLocalAccess(req, expStr, sig);
    const data = await this.storage.getObject(objectKey);
    if (!data) {
      throw notFound('Stored object not found', traceId);
    }
    void reply.header('content-type', inferContentType(objectKey));
    void reply.send(data);
  }
}
