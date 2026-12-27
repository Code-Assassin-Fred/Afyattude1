import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { MealTrackCode } from '@afyattude/shared-types';
import type { RequestWithActor } from '../../common/request-context.js';
import { AuthGuard } from '../identity/auth.guard.js';
import { ClinicianWorkspaceService } from './clinician-workspace.service.js';

@Controller('v1/clinician')
@UseGuards(AuthGuard)
export class ClinicianController {
  constructor(
    @Inject(ClinicianWorkspaceService) private readonly clinician: ClinicianWorkspaceService,
  ) {}

  @Get('risk-flagged-cohort')
  listRiskFlaggedCohort(@Req() req: RequestWithActor) {
    return this.clinician.listRiskFlaggedCohort(req.actor!);
  }

  @Get('members/:member_id/wellness-overlay')
  getMemberWellnessOverlay(
    @Req() req: RequestWithActor,
    @Param('member_id') memberId: string,
    @Query('days') days?: string,
  ) {
    return this.clinician.getMemberWellnessOverlay(
      req.actor!,
      memberId,
      days ? Number(days) : 30,
    );
  }

  @Get('members/:member_id/meal-audit-stream')
  getMealAuditStream(@Req() req: RequestWithActor, @Param('member_id') memberId: string) {
    return this.clinician.getMealAuditStream(req.actor!, memberId);
  }

  @Patch('members/:member_id/protocol')
  updateProtocol(
    @Req() req: RequestWithActor,
    @Param('member_id') memberId: string,
    @Body()
    body: {
      selected_track_code?: MealTrackCode;
      custom_carb_target_g?: number | null;
      custom_protein_target_g?: number | null;
      custom_fasting_protocol?: string | null;
    },
  ) {
    return this.clinician.updateProtocol(req.actor!, memberId, body);
  }

  @Delete('members/:member_id')
  removeMember(@Req() req: RequestWithActor, @Param('member_id') memberId: string) {
    return this.clinician.removeMember(req.actor!, memberId);
  }

  @Post('members/:member_id/lab-followups')
  @HttpCode(201)
  scheduleLabFollowup(
    @Req() req: RequestWithActor,
    @Param('member_id') memberId: string,
    @Body()
    body: {
      milestone: 'day_30' | 'day_60' | 'day_90' | 'month_6' | 'custom';
      due_date: string;
      ordered_markers: string[];
      notes?: string | null;
    },
  ) {
    return this.clinician.scheduleLabFollowup(req.actor!, memberId, body);
  }

  @Post('members/:member_id/consultation-pdf')
  @HttpCode(201)
  generateConsultationPdf(@Req() req: RequestWithActor, @Param('member_id') memberId: string) {
    return this.clinician.generateConsultationPdf(req.actor!, memberId);
  }
}
