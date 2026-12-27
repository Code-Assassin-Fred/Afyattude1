import {
  Body,
  Controller,
  Delete,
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
import { WeeklyMealPlanService, type WeeklyScheduleInput } from './weekly-meal-plan.service.js';

@Controller('v1')
@UseGuards(AuthGuard)
export class MealPlanController {
  constructor(
    @Inject(WeeklyMealPlanService) private readonly mealPlan: WeeklyMealPlanService,
  ) {}

  @Get('meal-plans/weekly-schedules')
  getActiveSchedule(@Req() req: RequestWithActor) {
    return this.mealPlan.getActiveSchedule(req.actor!);
  }

  @Put('meal-plans/weekly-schedules')
  upsertSchedule(@Req() req: RequestWithActor, @Body() body: WeeklyScheduleInput) {
    return this.mealPlan.upsertSchedule(req.actor!, body, false);
  }

  @Delete('meal-plans/weekly-schedules/slots/:slot_id')
  removeSlot(@Req() req: RequestWithActor, @Param('slot_id') slotId: string) {
    return this.mealPlan.removeSlot(req.actor!, slotId);
  }

  @Get('meal-plans/weekly-schedules/today')
  getTodayPlannedMeals(@Req() req: RequestWithActor, @Query('date') date?: string) {
    return this.mealPlan.getTodayPlannedMeals(req.actor!, date);
  }

  @Post('meal-plans/weekly-schedules/apply-template')
  @HttpCode(201)
  applyTemplate(
    @Req() req: RequestWithActor,
    @Body() body: { template_id: string; household_id?: string | null },
  ) {
    return this.mealPlan.applyTemplate(req.actor!, body);
  }

  @Put('admin/meal-plans/templates')
  upsertAdminTemplate(@Req() req: RequestWithActor, @Body() body: WeeklyScheduleInput) {
    return this.mealPlan.upsertSchedule(req.actor!, body, true);
  }
}
