import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AiProviderId, AiWorkloadScope, Role } from '@afyattude/shared-types';
import type { RequestWithActor } from '../../common/request-context.js';
import { AuthGuard } from '../identity/auth.guard.js';
import { AdminService, AiConfigService, PrivacyDpaService } from './admin.service.js';

@Controller('v1')
@UseGuards(AuthGuard)
export class AdminPrivacyController {
  constructor(
    @Inject(AdminService) private readonly admin: AdminService,
    @Inject(AiConfigService) private readonly aiConfig: AiConfigService,
    @Inject(PrivacyDpaService) private readonly privacy: PrivacyDpaService,
  ) {}

  @Get('admin/users')
  listUsers(@Req() req: RequestWithActor) {
    return this.admin.listUsers(req.actor!);
  }

  @Put('admin/users')
  upsertUser(
    @Req() req: RequestWithActor,
    @Body()
    body: {
      id?: string | null;
      email: string;
      full_name: string;
      phone?: string | null;
      role: Role;
      password?: string | null;
    },
  ) {
    return this.admin.upsertUser(req.actor!, body);
  }

  @Patch('admin/users/:user_id/toggle-active')
  toggleUserActive(
    @Req() req: RequestWithActor,
    @Param('user_id') userId: string,
    @Body() body: { active: boolean },
  ) {
    return this.admin.toggleUserActive(req.actor!, userId, body.active);
  }

  @Get('admin/platform-overview')
  getPlatformOverview(@Req() req: RequestWithActor) {
    return this.admin.getPlatformOverview(req.actor!);
  }

  @Get('admin/audit-logs')
  listAuditLogs(
    @Req() req: RequestWithActor,
    @Query('action_id') actionId?: string,
    @Query('limit') limit?: string,
  ) {
    return this.admin.listAuditLogs(req.actor!, {
      action_id: actionId,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('admin/consent-records')
  listConsentRecords(@Req() req: RequestWithActor) {
    return this.admin.listConsentRecords(req.actor!);
  }

  @Get('admin/ai-provider-configs')
  listAiConfigs(@Req() req: RequestWithActor) {
    return this.aiConfig.listConfigs(req.actor!);
  }

  @Put('admin/ai-provider-configs')
  upsertAiConfig(
    @Req() req: RequestWithActor,
    @Body()
    body: {
      provider_id: AiProviderId;
      workload_scope: AiWorkloadScope;
      model_name: string;
      base_url?: string | null;
      api_key?: string | null;
      use_global_default?: boolean;
      zero_retention_verified?: boolean;
      is_enabled: boolean;
    },
  ) {
    return this.aiConfig.upsertConfig(req.actor!, body);
  }

  @Post('admin/ai-provider-configs/:config_id/test')
  @HttpCode(200)
  testAiConfig(@Req() req: RequestWithActor, @Param('config_id') configId: string) {
    return this.aiConfig.testConfig(req.actor!, configId);
  }

  @Post('privacy/export-my-data')
  @HttpCode(202)
  exportMyData(@Req() req: RequestWithActor) {
    return this.privacy.exportMyData(req.actor!);
  }

  @Post('privacy/request-account-deletion')
  @HttpCode(202)
  requestAccountDeletion(
    @Req() req: RequestWithActor,
    @Body() body?: { reason?: string; immediate_anonymize?: boolean },
  ) {
    return this.privacy.requestAccountDeletion(req.actor!, body ?? {});
  }
}
