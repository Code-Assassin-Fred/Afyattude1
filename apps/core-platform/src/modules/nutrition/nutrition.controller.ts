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
import type { RequestWithActor } from '../../common/request-context.js';
import { AuthGuard } from '../identity/auth.guard.js';
import { JournalService } from '../journal/journal.service.js';
import {
  HouseholdService,
  NutritionService,
  SavedMealItemInput,
  SavedMealService,
} from './nutrition.service.js';

@Controller('v1')
@UseGuards(AuthGuard)
export class NutritionController {
  constructor(
    @Inject(NutritionService) private readonly nutrition: NutritionService,
    @Inject(HouseholdService) private readonly households: HouseholdService,
    @Inject(SavedMealService) private readonly savedMeals: SavedMealService,
    @Inject(JournalService) private readonly journal: JournalService,
  ) {}

  @Get('nutrition/foods/search')
  searchFoods(
    @Req() req: RequestWithActor,
    @Query('q') q: string,
    @Query('source') source?: string,
    @Query('limit') limit?: string,
  ) {
    return this.nutrition.searchFoods(req.actor!, {
      q: q ?? '',
      source,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('nutrition/foods/barcode/:barcode')
  lookupBarcode(@Req() req: RequestWithActor, @Param('barcode') barcode: string) {
    return this.nutrition.lookupBarcode(req.actor!, barcode);
  }

  @Put('admin/nutrition/foods')
  adminUpsertFood(
    @Req() req: RequestWithActor,
    @Body()
    body: {
      id?: string | null;
      barcode?: string | null;
      name: string;
      local_names?: string[];
      category: string;
      afyattude_group: 'approved' | 'moderate_limit' | 'avoid';
      serving_unit?: string;
      serving_grams?: number;
      household_measure?: string | null;
      kcal_per_100g: number;
      carbs_g_per_100g: number;
      fiber_g_per_100g: number;
      protein_g_per_100g: number;
      fat_g_per_100g: number;
      sugar_g_per_100g?: number;
      glycemic_index?: number | null;
    },
  ) {
    return this.nutrition.adminUpsertFood(req.actor!, body);
  }

  @Post('nutrition/households')
  @HttpCode(201)
  createHousehold(@Req() req: RequestWithActor, @Body() body: { name: string }) {
    return this.households.createHousehold(req.actor!, body);
  }

  @Post('nutrition/households/join')
  @HttpCode(200)
  joinHousehold(@Req() req: RequestWithActor, @Body() body: { invite_code: string }) {
    return this.households.joinHousehold(req.actor!, body);
  }

  @Get('nutrition/households/:household_id')
  getHousehold(@Req() req: RequestWithActor, @Param('household_id') householdId: string) {
    return this.households.getHousehold(req.actor!, householdId);
  }

  @Post('nutrition/saved-meals')
  @HttpCode(201)
  createSavedMeal(
    @Req() req: RequestWithActor,
    @Body()
    body: {
      name: string;
      description?: string | null;
      scope: 'personal' | 'family' | 'admin_template';
      household_id?: string | null;
      is_favorite?: boolean;
      items: SavedMealItemInput[];
    },
  ) {
    return this.savedMeals.createSavedMeal(req.actor!, body);
  }

  @Get('nutrition/saved-meals')
  listSavedMeals(@Req() req: RequestWithActor, @Query('scope') scope?: string) {
    return this.savedMeals.listSavedMeals(req.actor!, scope ?? 'all');
  }

  @Patch('nutrition/saved-meals/:saved_meal_id')
  updateSavedMeal(
    @Req() req: RequestWithActor,
    @Param('saved_meal_id') savedMealId: string,
    @Body()
    body: {
      name: string;
      description?: string | null;
      scope: 'personal' | 'family' | 'admin_template';
      household_id?: string | null;
      is_favorite?: boolean;
      items: SavedMealItemInput[];
    },
  ) {
    return this.savedMeals.updateSavedMeal(req.actor!, savedMealId, body);
  }

  @Post('nutrition/meal-logs/confirm-planned')
  @HttpCode(201)
  confirmPlannedMeal(
    @Req() req: RequestWithActor,
    @Body() body: { weekly_slot_id: string; log_date: string; portion_multiplier?: number },
  ) {
    return this.journal.confirmPlannedMeal(req.actor!, body);
  }

  @Post('nutrition/meal-logs/manual')
  @HttpCode(201)
  createManualMealLog(
    @Req() req: RequestWithActor,
    @Body()
    body: {
      log_date: string;
      meal_slot: 'breakfast' | 'lunch' | 'dinner' | 'snack_1' | 'snack_2';
      logging_method: 'manual' | 'saved_meal' | 'barcode' | 'typed_text' | 'snap_verify';
      saved_meal_id?: string | null;
      title: string;
      photo_object_key?: string | null;
      items: SavedMealItemInput[];
    },
  ) {
    return this.journal.createManualMealLog(req.actor!, body);
  }

  @Post('nutrition/meal-logs/swap-planned')
  @HttpCode(201)
  swapPlannedMeal(
    @Req() req: RequestWithActor,
    @Body()
    body: {
      weekly_slot_id: string;
      log_date: string;
      saved_meal_id?: string | null;
      title: string;
      update_weekly_schedule?: boolean;
      items: SavedMealItemInput[];
    },
  ) {
    return this.journal.swapPlannedMeal(req.actor!, body);
  }
}
