import { Injectable } from '@nestjs/common';
import nodemailer, { Transporter } from 'nodemailer';

export interface OutboundEmail {
  to: string;
  subject: string;
  text: string;
  html?: string;
  sentAt: string;
}

/**
 * Dual-mode MailerService: delivers via SMTP when `SMTP_HOST` is set,
 * and always records sent emails in an in-memory outbox for local verification & tests.
 */
@Injectable()
export class MailerService {
  private readonly transporter: Transporter | null;
  private readonly fromAddress: string;
  private readonly sentOutbox: OutboundEmail[] = [];

  constructor() {
    this.fromAddress = process.env.SMTP_FROM ?? 'noreply@afyattude.org';
    const smtpHost = process.env.SMTP_HOST;
    if (smtpHost) {
      this.transporter = nodemailer.createTransport({
        host: smtpHost,
        port: Number(process.env.SMTP_PORT ?? 1025),
        secure: false,
      });
    } else {
      this.transporter = null;
    }
  }

  async sendMail(input: { to: string; subject: string; text: string; html?: string }): Promise<void> {
    const entry: OutboundEmail = {
      ...input,
      sentAt: new Date().toISOString(),
    };
    this.sentOutbox.push(entry);

    if (this.transporter) {
      try {
        await this.transporter.sendMail({
          from: this.fromAddress,
          to: input.to,
          subject: input.subject,
          text: input.text,
          html: input.html,
        });
      } catch {
        // Do not crash dev/test workflows when local Mailpit is not running
      }
    }
  }

  getOutbox(): readonly OutboundEmail[] {
    return this.sentOutbox;
  }

  clearOutbox(): void {
    this.sentOutbox.length = 0;
  }
}
