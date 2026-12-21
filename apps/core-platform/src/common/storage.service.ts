import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Injectable } from '@nestjs/common';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

export interface PresignedUpload {
  object_key: string;
  upload_url: string;
}

/**
 * Dual-mode Object Storage adapter:
 * - Uses S3/MinIO pre-signed URLs when `S3_ENDPOINT` is configured.
 * - Falls back to local disk `.local-storage/` + local signed URL tokens in zero-Docker mode.
 */
@Injectable()
export class StorageService {
  private readonly s3Client: S3Client | null;
  private readonly bucket: string;
  private readonly localRoot: string;
  private readonly appBaseUrl: string;
  private readonly signingSecret: string;

  constructor(options?: {
    s3Endpoint?: string;
    s3AccessKey?: string;
    s3SecretKey?: string;
    s3Bucket?: string;
    localRoot?: string;
    appBaseUrl?: string;
    signingSecret?: string;
  }) {
    const endpoint = options?.s3Endpoint ?? process.env.S3_ENDPOINT;
    this.bucket = options?.s3Bucket ?? process.env.S3_BUCKET ?? 'afyattude-media';
    this.localRoot =
      options?.localRoot ??
      process.env.LOCAL_STORAGE_DIR ??
      path.resolve(process.cwd(), '.local-storage');
    this.appBaseUrl = options?.appBaseUrl ?? process.env.CORE_PUBLIC_URL ?? 'http://localhost:4000';
    this.signingSecret =
      options?.signingSecret ?? process.env.INTERNAL_SERVICE_SECRET ?? 'dev-local-storage-secret';

    if (endpoint) {
      this.s3Client = new S3Client({
        endpoint,
        region: process.env.S3_REGION ?? 'us-east-1',
        forcePathStyle: true,
        credentials: {
          accessKeyId: options?.s3AccessKey ?? process.env.S3_ACCESS_KEY ?? 'afyattude',
          secretAccessKey:
            options?.s3SecretKey ?? process.env.S3_SECRET_KEY ?? 'afyattude_dev_password',
        },
      });
    } else {
      this.s3Client = null;
      fs.mkdirSync(this.localRoot, { recursive: true });
    }
  }

  private signLocalKey(objectKey: string, expiresEpochSec: number): string {
    return crypto
      .createHmac('sha256', this.signingSecret)
      .update(`${objectKey}:${expiresEpochSec}`)
      .digest('hex');
  }

  verifyLocalSignature(objectKey: string, expiresEpochSec: number, sig: string): boolean {
    if (Date.now() / 1000 > expiresEpochSec) {
      return false;
    }
    const expected = this.signLocalKey(objectKey, expiresEpochSec);
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig));
  }

  async createPresignedUploadUrl(
    objectKey: string,
    contentType: string,
    expiresInSeconds = 900,
  ): Promise<PresignedUpload> {
    if (this.s3Client) {
      const cmd = new PutObjectCommand({
        Bucket: this.bucket,
        Key: objectKey,
        ContentType: contentType,
      });
      const uploadUrl = await getSignedUrl(this.s3Client, cmd, { expiresIn: expiresInSeconds });
      return { object_key: objectKey, upload_url: uploadUrl };
    }

    const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
    const sig = this.signLocalKey(objectKey, exp);
    return {
      object_key: objectKey,
      upload_url: `${this.appBaseUrl}/v1/storage/local/${encodeURIComponent(objectKey)}?exp=${exp}&sig=${sig}`,
    };
  }

  async createPresignedDownloadUrl(objectKey: string, expiresInSeconds = 3600): Promise<string> {
    if (this.s3Client) {
      const cmd = new GetObjectCommand({
        Bucket: this.bucket,
        Key: objectKey,
      });
      return getSignedUrl(this.s3Client, cmd, { expiresIn: expiresInSeconds });
    }

    const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
    const sig = this.signLocalKey(objectKey, exp);
    return `${this.appBaseUrl}/v1/storage/local/${encodeURIComponent(objectKey)}?exp=${exp}&sig=${sig}`;
  }

  async putObject(objectKey: string, data: Buffer | string, contentType = 'application/octet-stream'): Promise<void> {
    const buf = typeof data === 'string' ? Buffer.from(data, 'utf8') : data;
    if (this.s3Client) {
      await this.s3Client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: objectKey,
          Body: buf,
          ContentType: contentType,
        }),
      );
      return;
    }

    const safeRel = objectKey.replace(/^\/+/, '').replace(/\.\./g, '_');
    const fullPath = path.join(this.localRoot, safeRel);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, buf);
  }

  async getObject(objectKey: string): Promise<Buffer | null> {
    if (this.s3Client) {
      const res = await this.s3Client.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: objectKey,
        }),
      );
      if (!res.Body) {
        return null;
      }
      const chunks: Uint8Array[] = [];
      for await (const chunk of res.Body as AsyncIterable<Uint8Array>) {
        chunks.push(chunk);
      }
      return Buffer.concat(chunks);
    }

    const safeRel = objectKey.replace(/^\/+/, '').replace(/\.\./g, '_');
    const fullPath = path.join(this.localRoot, safeRel);
    if (!fs.existsSync(fullPath)) {
      return null;
    }
    return fs.readFileSync(fullPath);
  }
}
