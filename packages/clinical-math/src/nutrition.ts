import { ValidationError, assertNonNegative, round2 } from './units.js';

export interface Per100gMacros {
  kcalPer100g: number;
  carbsGPer100g: number;
  fiberGPer100g: number;
  proteinGPer100g: number;
  fatGPer100g: number;
}

export interface MacroTotals {
  kcal: number;
  carbsG: number;
  fiberG: number;
  netCarbsG: number;
  proteinG: number;
  fatG: number;
}

export interface MealMacroItem {
  kcal: number;
  carbsG: number;
  fiberG: number;
  proteinG: number;
  fatG: number;
  netCarbsG?: number;
}

/** Computes net carbs clamped at zero: max(carbsG - fiberG, 0), rounded to 2 decimal places. */
export function computeNetCarbs(carbsG: number, fiberG: number): number {
  const validCarbs = assertNonNegative(carbsG, 'carbsG');
  const validFiber = assertNonNegative(fiberG, 'fiberG');
  return round2(Math.max(validCarbs - validFiber, 0));
}

/** Computes macronutrient totals for a food portion given per-100g values, gram weight, and optional multiplier. */
export function computeFoodPortionMacros(
  per100g: Per100gMacros,
  grams: number,
  portionMultiplier = 1,
): MacroTotals {
  const validKcal = assertNonNegative(per100g.kcalPer100g, 'kcalPer100g');
  const validCarbs = assertNonNegative(per100g.carbsGPer100g, 'carbsGPer100g');
  const validFiber = assertNonNegative(per100g.fiberGPer100g, 'fiberGPer100g');
  const validProtein = assertNonNegative(per100g.proteinGPer100g, 'proteinGPer100g');
  const validFat = assertNonNegative(per100g.fatGPer100g, 'fatGPer100g');
  const validGrams = assertNonNegative(grams, 'grams');
  const validMultiplier = assertNonNegative(portionMultiplier, 'portionMultiplier');

  const scale = (validGrams * validMultiplier) / 100;
  const carbsG = round2(validCarbs * scale);
  const fiberG = round2(validFiber * scale);

  return {
    kcal: round2(validKcal * scale),
    carbsG,
    fiberG,
    netCarbsG: computeNetCarbs(carbsG, fiberG),
    proteinG: round2(validProtein * scale),
    fatG: round2(validFat * scale),
  };
}

/** Sums macronutrient totals across meal items and recomputes meal net carbs deterministically. */
export function sumMealMacros(items: MealMacroItem[]): MacroTotals {
  if (!Array.isArray(items)) {
    throw new ValidationError('items must be an array', 'items');
  }

  let kcal = 0;
  let carbsG = 0;
  let fiberG = 0;
  let proteinG = 0;
  let fatG = 0;

  for (const item of items) {
    kcal += assertNonNegative(item.kcal, 'kcal');
    carbsG += assertNonNegative(item.carbsG, 'carbsG');
    fiberG += assertNonNegative(item.fiberG, 'fiberG');
    proteinG += assertNonNegative(item.proteinG, 'proteinG');
    fatG += assertNonNegative(item.fatG, 'fatG');
    if (item.netCarbsG !== undefined) {
      assertNonNegative(item.netCarbsG, 'netCarbsG');
    }
  }

  const roundedCarbs = round2(carbsG);
  const roundedFiber = round2(fiberG);

  return {
    kcal: round2(kcal),
    carbsG: roundedCarbs,
    fiberG: roundedFiber,
    netCarbsG: computeNetCarbs(roundedCarbs, roundedFiber),
    proteinG: round2(proteinG),
    fatG: round2(fatG),
  };
}
