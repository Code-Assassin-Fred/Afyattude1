import { EventEmitter } from 'node:events';
import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { connect, NatsConnection, StringCodec } from 'nats';

export interface PublishedEventEnvelope {
  topic: string;
  payload: Record<string, unknown>;
}

/**
 * Dual-mode EventBus: publishes to NATS JetStream when `NATS_URL` is set,
 * or emits in-process via EventEmitter for zero-Docker local development and tests.
 */
@Injectable()
export class EventBusService implements OnModuleDestroy {
  private readonly emitter = new EventEmitter();
  private natsConn: NatsConnection | null = null;
  private readonly sc = StringCodec();
  private readonly natsUrl?: string;
  private readonly publishedHistory: PublishedEventEnvelope[] = [];

  constructor(natsUrl = process.env.NATS_URL) {
    this.natsUrl = natsUrl;
  }

  private async ensureNats(): Promise<NatsConnection | null> {
    if (!this.natsUrl) {
      return null;
    }
    if (this.natsConn && !this.natsConn.isClosed()) {
      return this.natsConn;
    }
    try {
      this.natsConn = await connect({ servers: this.natsUrl, timeout: 1500 });
      return this.natsConn;
    } catch {
      return null;
    }
  }

  async publish(topic: string, payload: Record<string, unknown>): Promise<void> {
    this.publishedHistory.push({ topic, payload });
    this.emitter.emit(topic, payload);
    this.emitter.emit('*', { topic, payload });

    const nc = await this.ensureNats();
    if (nc) {
      nc.publish(topic, this.sc.encode(JSON.stringify(payload)));
    }
  }

  subscribe(topic: string, handler: (payload: Record<string, unknown>) => void): () => void {
    this.emitter.on(topic, handler);
    return () => {
      this.emitter.off(topic, handler);
    };
  }

  getPublishedHistory(): readonly PublishedEventEnvelope[] {
    return this.publishedHistory;
  }

  async onModuleDestroy(): Promise<void> {
    if (this.natsConn && !this.natsConn.isClosed()) {
      await this.natsConn.close().catch(() => undefined);
      this.natsConn = null;
    }
  }
}
