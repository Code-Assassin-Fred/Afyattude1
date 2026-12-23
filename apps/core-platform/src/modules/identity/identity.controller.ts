import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { GlucoseUnit } from '@afyattude/shared-types';
import { extractTraceId, type RequestWithActor } from '../../common/request-context.js';
import { AuthGuard } from './auth.guard.js';
import { FirebaseTokenVerifierService } from './firebase-token-verifier.service.js';
import { ConsentService, IdentityService } from './identity.service.js';

@Controller('v1')
export class IdentityController {
  constructor(
    @Inject(IdentityService) private readonly identity: IdentityService,
    @Inject(ConsentService) private readonly consent: ConsentService,
    @Inject(FirebaseTokenVerifierService) private readonly firebaseTokens: FirebaseTokenVerifierService,
  ) {}

  @Post('auth/register')
  @HttpCode(201)
  register(
    @Req() req: RequestWithActor,
    @Body()
    body: {
      email: string;
      phone?: string | null;
      full_name: string;
      password: string;
      preferred_glucose_unit?: GlucoseUnit;
      tenant_slug?: string;
    },
  ) {
    return this.identity.register({
      ...body,
      traceId: extractTraceId(req),
    });
  }

  @Post('auth/login')
  @HttpCode(200)
  login(
    @Req() req: RequestWithActor,
    @Body() body: { email: string; password: string; tenant_slug?: string },
  ) {
    return this.identity.login({
      ...body,
      traceId: extractTraceId(req),
    });
  }

  @Post('auth/firebase/exchange')
  @HttpCode(200)
  async exchangeFirebaseIdentity(
    @Req() req: RequestWithActor,
    @Body()
    body: {
      id_token: string;
      full_name?: string;
      phone?: string | null;
      preferred_glucose_unit?: GlucoseUnit;
      create_account?: boolean;
    },
  ) {
    const traceId = extractTraceId(req);
    const claims = await this.firebaseTokens.verify(body?.id_token, traceId);
    return this.identity.exchangeFirebaseIdentity({
      ...claims,
      full_name: body.full_name,
      phone: body.phone,
      preferred_glucose_unit: body.preferred_glucose_unit,
      create_account: Boolean(body.create_account),
      traceId,
    });
  }

  @Post('auth/refresh')
  @HttpCode(200)
  refresh(@Req() req: RequestWithActor, @Body() body: { refresh_token: string }) {
    return this.identity.refresh(body?.refresh_token, extractTraceId(req));
  }

  @Post('auth/logout')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  logout(@Req() req: RequestWithActor, @Body() body?: { refresh_token?: string }) {
    const actor = req.actor!;
    return this.identity.logout({
      tenantId: actor.tenantId,
      actorId: actor.actorId,
      role: actor.role,
      refreshToken: body?.refresh_token,
      traceId: actor.traceId,
    });
  }

  @Post('auth/request-password-reset')
  @HttpCode(200)
  requestPasswordReset(
    @Req() req: RequestWithActor,
    @Body() body: { email: string; tenant_slug?: string },
  ) {
    return this.identity.requestPasswordReset({
      ...body,
      traceId: extractTraceId(req),
    });
  }

  @Post('auth/reset-password')
  @HttpCode(200)
  resetPassword(
    @Req() req: RequestWithActor,
    @Body() body: { token: string; new_password: string },
  ) {
    return this.identity.resetPassword({
      ...body,
      traceId: extractTraceId(req),
    });
  }

  @Get('auth/me')
  @UseGuards(AuthGuard)
  getMe(@Req() req: RequestWithActor) {
    return this.identity.getMe(req.actor!);
  }

  @Patch('auth/me')
  @UseGuards(AuthGuard)
  updateMe(
    @Req() req: RequestWithActor,
    @Body()
    body: {
      full_name: string;
      phone?: string | null;
      preferred_glucose_unit: GlucoseUnit;
    },
  ) {
    return this.identity.updateMyProfile(req.actor!, body);
  }

  @Post('consent')
  @HttpCode(201)
  @UseGuards(AuthGuard)
  recordConsent(
    @Req() req: RequestWithActor,
    @Body()
    body: {
      consent_type: 'dpa_health_data' | 'ai_draft_processing' | 'fertility_tracking' | 'terms_of_service';
      policy_version: string;
      granted: boolean;
    },
  ) {
    return this.consent.recordConsent(req.actor!, body);
  }

  @Get('consent')
  @UseGuards(AuthGuard)
  listConsents(@Req() req: RequestWithActor) {
    return this.consent.listConsents(req.actor!);
  }
}
