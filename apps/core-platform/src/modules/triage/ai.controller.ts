import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { RequestWithActor } from '../../common/request-context.js';
import { ReportService } from '../clinical/report.service.js';
import { AuthGuard } from '../identity/auth.guard.js';
import { CoachingService, SnapAndVerifyService, TriageService } from './triage.service.js';

@Controller('v1/ai')
@UseGuards(AuthGuard)
export class AiController {
  constructor(
    @Inject(TriageService) private readonly triage: TriageService,
    @Inject(CoachingService) private readonly coaching: CoachingService,
    @Inject(ReportService) private readonly reports: ReportService,
    @Inject(SnapAndVerifyService) private readonly snapVerify: SnapAndVerifyService,
  ) {}

  @Post('triage/requests')
  @HttpCode(201)
  submitTriageRequest(
    @Req() req: RequestWithActor,
    @Body()
    body: {
      symptoms_text: string;
      structured_vitals?: {
        fasting_glucose_mmol?: number | null;
        systolic_bp?: number | null;
        diastolic_bp?: number | null;
        temperature_c?: number | null;
      };
    },
  ) {
    return this.triage.submitRequest(req.actor!, body);
  }

  @Get('triage/my-requests')
  listMyTriageRequests(@Req() req: RequestWithActor) {
    return this.triage.listMyRequests(req.actor!);
  }

  @Get('triage/clinician-inbox')
  listTriageInbox(@Req() req: RequestWithActor) {
    return this.triage.listClinicianInbox(req.actor!);
  }

  @Post('triage/requests/:triage_id/review')
  @HttpCode(200)
  reviewTriageRequest(
    @Req() req: RequestWithActor,
    @Param('triage_id') triageId: string,
    @Body()
    body: {
      clinician_status: 'confirmed' | 'edited_confirmed' | 'rejected';
      final_member_response?: string | null;
      final_prescription_note?: string | null;
      clinician_internal_notes?: string | null;
    },
  ) {
    return this.triage.clinicianReview(req.actor!, triageId, body);
  }

  @Post('clinician/ask')
  @HttpCode(200)
  askSpecialist(
    @Req() req: RequestWithActor,
    @Body() body: { member_id?: string | null; question: string },
  ) {
    return this.coaching.askSpecialist(req.actor!, body);
  }

  @Post('coaching/drafts/generate')
  @HttpCode(201)
  generateCoachingDraft(
    @Req() req: RequestWithActor,
    @Body()
    body: {
      member_id: string;
      draft_type: 'weekly_feedback' | 'kenyan_meal_swap' | 'pre_visit_summary';
    },
  ) {
    return this.coaching.generateDraft(req.actor!, body);
  }

  @Get('coaching/drafts')
  listCoachingDrafts(
    @Req() req: RequestWithActor,
    @Query('member_id') memberId?: string,
  ) {
    return this.coaching.listDrafts(req.actor!, memberId);
  }

  @Post('coaching/drafts/:draft_id/approve-send')
  @HttpCode(200)
  approveSendCoachingDraft(
    @Req() req: RequestWithActor,
    @Param('draft_id') draftId: string,
    @Body() body: { action: 'approve_send' | 'discard'; final_sent_text?: string | null },
  ) {
    return this.coaching.approveSend(req.actor!, draftId, body);
  }

  @Post('reports/generate-weekly')
  @HttpCode(201)
  generateWeeklyReport(
    @Req() req: RequestWithActor,
    @Body()
    body: {
      member_id: string;
      period_start: string;
      period_end: string;
    },
  ) {
    return this.reports.generateReport(req.actor!, {
      ...body,
      report_period: 'weekly',
    });
  }

  @Post('reports/generate-monthly')
  @HttpCode(201)
  generateMonthlyReport(
    @Req() req: RequestWithActor,
    @Body()
    body: {
      member_id: string;
      report_period?: 'weekly' | 'monthly' | 'day_90' | 'month_6';
      period_start: string;
      period_end: string;
    },
  ) {
    return this.reports.generateReport(req.actor!, {
      ...body,
      report_period: body.report_period ?? 'monthly',
    });
  }

  @Get('reports/clinician-queue')
  listReportsClinicianQueue(@Req() req: RequestWithActor) {
    return this.reports.listClinicianQueue(req.actor!);
  }

  @Post('reports/:report_id/approve-release')
  @HttpCode(200)
  approveReleaseReport(
    @Req() req: RequestWithActor,
    @Param('report_id') reportId: string,
    @Body()
    body: { decision: 'approved_released' | 'rejected'; final_narrative?: string | null },
  ) {
    return this.reports.approveRelease(req.actor!, reportId, body);
  }

  @Get('reports/my-released')
  listMyReleasedReports(@Req() req: RequestWithActor) {
    return this.reports.listMyReleased(req.actor!);
  }

  @Post('snap-verify/presign-upload')
  @HttpCode(201)
  presignUpload(
    @Req() req: RequestWithActor,
    @Body()
    body: {
      content_type: 'image/jpeg' | 'image/png' | 'image/webp';
      byte_size: number;
    },
  ) {
    return this.snapVerify.presignUpload(req.actor!, body);
  }

  @Post('snap-verify/analyze-meal')
  @HttpCode(200)
  analyzeMeal(
    @Req() req: RequestWithActor,
    @Body() body: { object_key: string; caption?: string | null },
  ) {
    return this.snapVerify.analyzeMeal(req.actor!, body);
  }

  @Post('snap-verify/parse-text')
  @HttpCode(200)
  parseText(
    @Req() req: RequestWithActor,
    @Body() body: { text: string; language?: 'auto' | 'en' | 'sw' },
  ) {
    return this.snapVerify.parseText(req.actor!, body);
  }
}
