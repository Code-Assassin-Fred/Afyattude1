import { describe, expect, it } from 'vitest';
import {
  ValidationError,
  computeFoodPortionMacros,
  computeNetCarbs,
  sumMealMacros,
} from '../index.js';

describe('computeNetCarbs', () => {
  it('subtracts fiber from carbs and clamps at zero', () => {
    expect(computeNetCarbs(25.5, 6.2)).toBe(19.3);
    expect(computeNetCarbs(10.3, 4.1)).toBe(6.2);
    expect(computeNetCarbs(5, 8)).toBe(0);
    expect(computeNetCarbs(0, 0)).toBe(0);
  });

  it('rejects negative, NaN, and Infinity inputs', () => {
    expect(() => computeNetCarbs(-1, 2)).toThrow(ValidationError);
    expect(() => computeNetCarbs(10, -2)).toThrow(ValidationError);
    expect(() => computeNetCarbs(Number.NaN, 2)).toThrow(ValidationError);
    expect(() => computeNetCarbs(10, Number.POSITIVE_INFINITY)).toThrow(ValidationError);
  });
});

describe('computeFoodPortionMacros', () => {
  const sukumaWiki = {
    kcalPer100g: 32,
    carbsGPer100g: 5.4,
    fiberGPer100g: 4.0,
    proteinGPer100g: 3.0,
    fatGPer100g: 0.6,
  };

  it('scales per-100g macros by grams and default/custom portionMultiplier', () => {
    expect(computeFoodPortionMacros(sukumaWiki, 180)).toEqual({
      kcal: 57.6,
      carbsG: 9.72,
      fiberG: 7.2,
      netCarbsG: 2.52,
      proteinG: 5.4,
      fatG: 1.08,
    });

    expect(computeFoodPortionMacros(sukumaWiki, 100, 1.5)).toEqual({
      kcal: 48,
      carbsG: 8.1,
      fiberG: 6,
      netCarbsG: 2.1,
      proteinG: 4.5,
      fatG: 0.9,
    });

    expect(computeFoodPortionMacros(sukumaWiki, 0)).toEqual({
      kcal: 0,
      carbsG: 0,
      fiberG: 0,
      netCarbsG: 0,
      proteinG: 0,
      fatG: 0,
    });
  });

  it('rejects negative or non-finite values', () => {
    expect(() => computeFoodPortionMacros(sukumaWiki, -50)).toThrow(ValidationError);
    expect(() => computeFoodPortionMacros(sukumaWiki, 100, -1)).toThrow(ValidationError);
    expect(() =>
      computeFoodPortionMacros({ ...sukumaWiki, proteinGPer100g: Number.NaN }, 100),
    ).toThrow(ValidationError);
  });
});

describe('sumMealMacros', () => {
  it('sums multiple meal items and handles empty meals', () => {
    expect(sumMealMacros([])).toEqual({
      kcal: 0,
      carbsG: 0,
      fiberG: 0,
      netCarbsG: 0,
      proteinG: 0,
      fatG: 0,
    });

    const tilapia = { kcal: 192, carbsG: 0, fiberG: 0, netCarbsG: 0, proteinG: 39.2, fatG: 4.05 };
    const sukuma = { kcal: 57.6, carbsG: 9.72, fiberG: 7.2, proteinG: 5.4, fatG: 1.08 };
    const avocado = { kcal: 160, carbsG: 8.53, fiberG: 6.7, netCarbsG: 1.83, proteinG: 2, fatG: 14.66 };

    expect(sumMealMacros([tilapia, sukuma, avocado])).toEqual({
      kcal: 409.6,
      carbsG: 18.25,
      fiberG: 13.9,
      netCarbsG: 4.35,
      proteinG: 46.6,
      fatG: 19.79,
    });
  });

  it('rejects non-array or invalid item macros', () => {
    expect(() => sumMealMacros('invalid' as unknown as [])).toThrow(ValidationError);
    expect(() =>
      sumMealMacros([{ kcal: 100, carbsG: 10, fiberG: 2, proteinG: 5, fatG: -1 }]),
    ).toThrow(ValidationError);
    expect(() =>
      sumMealMacros([{ kcal: 100, carbsG: 10, fiberG: 2, netCarbsG: -1, proteinG: 5, fatG: 1 }]),
    ).toThrow(ValidationError);
  });
});
