import {
  ValidationError,
  assertNonNegative,
  assertPositive,
  round2,
  round3,
} from './units.js';

export const WHTR_TARGET_MAX_EXCLUSIVE = 0.5;
export const HOMA_IR_MMOL_DIVISOR = 22.5;
export const HOMA_IR_MG_DL_DIVISOR = 405;

export interface DailyLogCheckinInput {
  weightKg?: number | null;
  waistCm?: number | null;
  fastingGlucoseMmol?: number | null;
  dailyNetCarbsG?: number | null;
  stepsCount?: number | null;
}

export interface WeeklyCheckinAverages {
  totalLogsCount: number;
  averageWeightKg: number | null;
  averageWaistCm: number | null;
  averageFastingGlucoseMmol: number | null;
  averageDailyNetCarbsG: number | null;
  averageStepsCount: number | null;
  counts: {
    weightKg: number;
    waistCm: number;
    fastingGlucoseMmol: number;
    dailyNetCarbsG: number;
    stepsCount: number;
  };
}

/** Computes Body Mass Index (kg/m^2), rounded to 2 decimal places. */
export function computeBmi(weightKg: number, heightCm: number): number {
  const validWeight = assertPositive(weightKg, 'weightKg');
  const validHeight = assertPositive(heightCm, 'heightCm');
  const heightM = validHeight / 100;
  return round2(validWeight / (heightM * heightM));
}

/** Computes Waist-to-Height Ratio (waistCm / heightCm), rounded to 3 decimal places. */
export function computeWhtr(waistCm: number, heightCm: number): number {
  const validWaist = assertPositive(waistCm, 'waistCm');
  const validHeight = assertPositive(heightCm, 'heightCm');
  return round3(validWaist / validHeight);
}

/** Returns true when Waist-to-Height Ratio is strictly below the 0.50 clinical target. */
export function isWhtrAtTarget(whtr: number): boolean {
  return assertNonNegative(whtr, 'whtr') < WHTR_TARGET_MAX_EXCLUSIVE;
}

/** Computes HOMA-IR from fasting glucose in mmol/L and fasting insulin in uIU/mL, rounded to 2 decimal places. */
export function computeHomaIrFromMmol(
  fastingGlucoseMmol: number,
  fastingInsulinUiuMl: number,
): number {
  const glucose = assertNonNegative(fastingGlucoseMmol, 'fastingGlucoseMmol');
  const insulin = assertNonNegative(fastingInsulinUiuMl, 'fastingInsulinUiuMl');
  return round2((glucose * insulin) / HOMA_IR_MMOL_DIVISOR);
}

/** Computes HOMA-IR from fasting glucose in mg/dL and fasting insulin in uIU/mL, rounded to 2 decimal places. */
export function computeHomaIrFromMgDl(
  fastingGlucoseMgDl: number,
  fastingInsulinUiuMl: number,
): number {
  const glucose = assertNonNegative(fastingGlucoseMgDl, 'fastingGlucoseMgDl');
  const insulin = assertNonNegative(fastingInsulinUiuMl, 'fastingInsulinUiuMl');
  return round2((glucose * insulin) / HOMA_IR_MG_DL_DIVISOR);
}

function parseTimestampMs(input: Date | string | number, fieldName: string): number {
  if (input instanceof Date) {
    const ms = input.getTime();
    if (!Number.isFinite(ms)) {
      throw new ValidationError(`${fieldName} must be a valid date`, fieldName);
    }
    return ms;
  }
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) {
      throw new ValidationError(`${fieldName} must be a finite timestamp`, fieldName);
    }
    return input;
  }
  if (typeof input === 'string' && input.trim().length > 0) {
    const ms = Date.parse(input);
    if (!Number.isFinite(ms)) {
      throw new ValidationError(`${fieldName} must be a valid date string`, fieldName);
    }
    return ms;
  }
  throw new ValidationError(`${fieldName} must be a valid Date, ISO string, or epoch ms`, fieldName);
}

/** Computes fasting duration in whole minutes; rejects endedAt earlier than startedAt. */
export function computeFastingDurationMinutes(
  startedAt: Date | string | number,
  endedAt: Date | string | number,
): number {
  const startMs = parseTimestampMs(startedAt, 'startedAt');
  const endMs = parseTimestampMs(endedAt, 'endedAt');
  if (endMs < startMs) {
    throw new ValidationError('endedAt cannot be earlier than startedAt', 'endedAt');
  }
  return Math.round((endMs - startMs) / 60_000);
}

function averageField(
  logs: DailyLogCheckinInput[],
  key: keyof DailyLogCheckinInput,
  rounder: (n: number) => number,
): { average: number | null; count: number } {
  let sum = 0;
  let count = 0;
  for (const log of logs) {
    const raw = log[key];
    if (raw === null || raw === undefined) {
      continue;
    }
    sum += assertNonNegative(raw, key);
    count += 1;
  }
  if (count === 0) {
    return { average: null, count: 0 };
  }
  return { average: rounder(sum / count), count };
}

/**
 * Computes weekly check-in averages across daily logs, averaging each metric strictly
 * over its own non-null entries rather than dividing by a fixed 7 days.
 */
export function computeWeeklyCheckinAverages(
  dailyLogs: DailyLogCheckinInput[],
): WeeklyCheckinAverages {
  if (!Array.isArray(dailyLogs)) {
    throw new ValidationError('dailyLogs must be an array', 'dailyLogs');
  }

  const weight = averageField(dailyLogs, 'weightKg', round2);
  const waist = averageField(dailyLogs, 'waistCm', round2);
  const glucose = averageField(dailyLogs, 'fastingGlucoseMmol', round3);
  const netCarbs = averageField(dailyLogs, 'dailyNetCarbsG', round2);
  const steps = averageField(dailyLogs, 'stepsCount', round2);

  return {
    totalLogsCount: dailyLogs.length,
    averageWeightKg: weight.average,
    averageWaistCm: waist.average,
    averageFastingGlucoseMmol: glucose.average,
    averageDailyNetCarbsG: netCarbs.average,
    averageStepsCount: steps.average,
    counts: {
      weightKg: weight.count,
      waistCm: waist.count,
      fastingGlucoseMmol: glucose.count,
      dailyNetCarbsG: netCarbs.count,
      stepsCount: steps.count,
    },
  };
}
