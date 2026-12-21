import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { RequestWithActor } from '../../common/request-context.js';
import { AuthGuard } from '../identity/auth.guard.js';
import { JournalService } from './journal.service.js';

@Controller('v1/journal')
@UseGuards(AuthGuard)
export class JournalController {
  constructor(@Inject(JournalService) private readonly journal: JournalService) {}

  @Post('fasting/start')
  @HttpCode(201)
  startFasting(
    @Req() req: RequestWithActor,
    @Body()
    body: {
      protocol: '14:10' | '16:8' | '18:6' | 'custom';
      target_hours: number;
      started_at?: string;
    },
  ) {
    return this.journal.startFasting(req.actor!, body);
  }

  @Post('fasting/stop')
  @HttpCode(200)
  stopFasting(
    @Req() req: RequestWithActor,
    @Body() body?: { ended_at?: string; cancel?: boolean },
  ) {
    return this.journal.stopFasting(req.actor!, body ?? {});
  }

  @Get('fasting/active')
  getActiveFasting(@Req() req: RequestWithActor) {
    return this.journal.getActiveFasting(req.actor!);
  }

  @Put('daily-logs/:log_date')
  upsertDailyLog(
    @Req() req: RequestWithActor,
    @Param('log_date') logDate: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.journal.upsertDailyLog(req.actor!, logDate, body);
  }

  @Get('daily-logs')
  listDailyLogs(
    @Req() req: RequestWithActor,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.journal.listDailyLogs(req.actor!, from, to);
  }

  @Get('weekly-checkins/prefill')
  prefillWeeklyCheckin(@Req() req: RequestWithActor, @Query('week_number') weekNumber: string) {
    return this.journal.prefillWeeklyCheckin(req.actor!, Number(weekNumber));
  }

  @Post('weekly-checkins')
  @HttpCode(201)
  submitWeeklyCheckin(
    @Req() req: RequestWithActor,
    @Body()
    body: {
      week_number: number;
      week_start_date: string;
      confirmed_weight_kg?: number | null;
      confirmed_waist_cm?: number | null;
      wins?: string | null;
      challenges?: string | null;
      next_week_adjustments?: string | null;
    },
  ) {
    return this.journal.submitWeeklyCheckin(req.actor!, body);
  }

  @Get('weekly-themes')
  listWeeklyThemes() {
    return this.journal.listWeeklyThemes();
  }

  @Get('progress-charts')
  getProgressCharts(@Req() req: RequestWithActor, @Query('days') days?: string) {
    return this.journal.getProgressCharts(req.actor!, days ? Number(days) : 30);
  }

  @Put('fertility-logs/:log_date')
  upsertFertilityLog(
    @Req() req: RequestWithActor,
    @Param('log_date') logDate: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.journal.upsertFertilityLog(req.actor!, logDate, body);
  }

  @Get('fertility-logs')
  listFertilityLogs(
    @Req() req: RequestWithActor,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.journal.listFertilityLogs(req.actor!, from, to);
  }
}
