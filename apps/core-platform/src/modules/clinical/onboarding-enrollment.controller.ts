import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { BiologicalSex } from '@afyattude/clinical-math';
import { GlucoseUnit, MealTrackCode } from '@afyattude/shared-types';
import type { RequestWithActor } from '../../common/request-context.js';
import { AuthGuard } from '../identity/auth.guard.js';
import { EnrollmentApprovalService, OnboardingService } from './onboarding-approval.service.js';

@Controller('v1')
@UseGuards(AuthGuard)
export class OnboardingEnrollmentController {
  constructor(
    @Inject(OnboardingService) private readonly onboarding: OnboardingService,
    @Inject(EnrollmentApprovalService) private readonly enrollment: EnrollmentApprovalService,
  ) {}

  @Post('onboarding/baseline')
  @HttpCode(200)
  submitBaseline(
    @Req() req: RequestWithActor,
    @Body()
    body: {
      age: number;
      biological_sex: BiologicalSex;
      height_cm: number;
      baseline_weight_kg: number;
      baseline_waist_cm: number;
      medical_conditions?: string[];
      medications_supplements?: Array<Record<string, unknown>>;
      support_system?: string | null;
      fertility_module_enabled?: boolean;
      selected_track_code?: MealTrackCode;
      weekly_smart_goals?: string[];
    },
  ) {
    return this.onboarding.submitBaseline(req.actor!, body);
  }

  @Get('onboarding/progress')
  getProgress(@Req() req: RequestWithActor) {
    return this.onboarding.getProgress(req.actor!);
  }

  @Post('onboarding/complete')
  @HttpCode(200)
  complete(@Req() req: RequestWithActor) {
    return this.onboarding.completeOnboarding(req.actor!);
  }

  @Post('onboarding/scorecard')
  @HttpCode(201)
  recordScorecard(
    @Req() req: RequestWithActor,
    @Body()
    body: {
      assessment_type: 'baseline' | 'day_30' | 'day_60' | 'day_90' | 'month_6' | 'adhoc';
      input_unit?: GlucoseUnit;
      weight_kg?: number;
      waist_cm?: number;
      systolic_bp?: number;
      diastolic_bp?: number;
      fasting_glucose?: number;
      hba1c_percent?: number;
      fasting_insulin_uiu_ml?: number;
      triglycerides?: number;
      hdl?: number;
    },
  ) {
    return this.onboarding.recordScorecard(req.actor!, body);
  }

  @Get('onboarding/scorecard')
  getLatestScorecard(@Req() req: RequestWithActor) {
    return this.onboarding.getLatestScorecard(req.actor!);
  }

  @Post('onboarding/future-self-letter')
  @HttpCode(201)
  lockFutureSelfLetter(
    @Req() req: RequestWithActor,
    @Body() body: { letter_text: string; audio_object_key?: string | null },
  ) {
    return this.onboarding.lockFutureSelfLetter(req.actor!, body);
  }

  @Get('onboarding/future-self-letter')
  getFutureSelfLetter(@Req() req: RequestWithActor) {
    return this.onboarding.getFutureSelfLetter(req.actor!);
  }

  @Get('enrollment/pending')
  listPending(@Req() req: RequestWithActor) {
    return this.enrollment.listPending(req.actor!);
  }

  @Post('enrollment/:member_id/approve')
  @HttpCode(200)
  approve(
    @Req() req: RequestWithActor,
    @Param('member_id') memberId: string,
    @Body()
    body: {
      selected_track_code: MealTrackCode;
      custom_carb_target_g?: number | null;
      custom_protein_target_g?: number | null;
      custom_fasting_protocol?: string | null;
      clinician_review_notes?: string | null;
    },
  ) {
    return this.enrollment.approve(req.actor!, memberId, body);
  }

  @Post('enrollment/:member_id/request-changes')
  @HttpCode(200)
  requestChanges(
    @Req() req: RequestWithActor,
    @Param('member_id') memberId: string,
    @Body() body: { clinician_review_notes: string },
  ) {
    return this.enrollment.requestChanges(req.actor!, memberId, body);
  }
}
