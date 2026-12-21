import { describe, expect, it } from 'vitest';
import {
  ValidationError,
  computeBmi,
  computeFastingDurationMinutes,
  computeHomaIrFromMgDl,
  computeHomaIrFromMmol,
  computeWeeklyCheckinAverages,
  computeWhtr,
  glucoseMmolToMgDl,
  isWhtrAtTarget,
} from '../index.js';

describe('computeBmi', () => {
  it('computes BMI accurately rounded to 2 decimals', () => {
    expect(computeBmi(70, 175)).toBe(22.86);
    expect(computeBmi(92.5, 168)).toBe(32.77);
  });

  it('rejects non-positive, NaN, and Infinity inputs', () => {
    expect(() => computeBmi(0, 170)).toThrow(ValidationError);
    expect(() => computeBmi(-70, 170)).toThrow(ValidationError);
    expect(() => computeBmi(70, 0)).toThrow(ValidationError);
    expect(() => computeBmi(70, -170)).toThrow(ValidationError);
    expect(() => computeBmi(Number.NaN, 170)).toThrow(ValidationError);
    expect(() => computeBmi(70, Number.POSITIVE_INFINITY)).toThrow(ValidationError);
  });
});

describe('computeWhtr & isWhtrAtTarget', () => {
  it('computes WHtR to 3 decimals and enforces strict < 0.50 target', () => {
    expect(computeWhtr(80, 170)).toBe(0.471);
    expect(computeWhtr(85, 170)).toBe(0.5);
    expect(computeWhtr(95, 170)).toBe(0.559);

    expect(isWhtrAtTarget(0.499)).toBe(true);
    expect(isWhtrAtTarget(0.5)).toBe(false);
    expect(isWhtrAtTarget(0.501)).toBe(false);
  });

  it('rejects invalid WHtR inputs', () => {
    expect(() => computeWhtr(0, 170)).toThrow(ValidationError);
    expect(() => computeWhtr(80, 0)).toThrow(ValidationError);
    expect(() => computeWhtr(-80, 170)).toThrow(ValidationError);
    expect(() => isWhtrAtTarget(-0.1)).toThrow(ValidationError);
    expect(() => isWhtrAtTarget(Number.NaN)).toThrow(ValidationError);
  });
});

describe('HOMA-IR calculations', () => {
  it('computes HOMA-IR equivalently from mmol/L and mg/dL', () => {
    expect(computeHomaIrFromMmol(5.0, 9.0)).toBe(2.0);
    expect(computeHomaIrFromMgDl(90, 9.0)).toBe(2.0);
    expect(computeHomaIrFromMmol(0, 5.0)).toBe(0);

    const glucoseMmol = 5.6;
    const insulin = 12.4;
    const fromMmol = computeHomaIrFromMmol(glucoseMmol, insulin);
    const fromMgDl = computeHomaIrFromMgDl(glucoseMmolToMgDl(glucoseMmol), insulin);
    expect(Math.abs(fromMmol - fromMgDl)).toBeLessThanOrEqual(0.01);
  });

  it('rejects negative, NaN, and Infinity inputs', () => {
    expect(() => computeHomaIrFromMmol(-5, 10)).toThrow(ValidationError);
    expect(() => computeHomaIrFromMmol(5, -1)).toThrow(ValidationError);
    expect(() => computeHomaIrFromMgDl(Number.NaN, 10)).toThrow(ValidationError);
    expect(() => computeHomaIrFromMgDl(90, Number.POSITIVE_INFINITY)).toThrow(ValidationError);
  });
});

describe('computeFastingDurationMinutes', () => {
  it('computes duration in minutes for Date, ISO string, and epoch ms inputs', () => {
    const startIso = '2026-05-01T20:00:00.000Z';
    const endIso = '2026-05-02T12:00:00.000Z';
    expect(computeFastingDurationMinutes(startIso, endIso)).toBe(960);
    expect(computeFastingDurationMinutes(new Date(startIso), new Date(endIso))).toBe(960);
    expect(computeFastingDurationMinutes(Date.parse(startIso), Date.parse(endIso))).toBe(960);
    expect(computeFastingDurationMinutes(startIso, startIso)).toBe(0);
  });

  it('rejects endedAt < startedAt and invalid date inputs', () => {
    expect(() =>
      computeFastingDurationMinutes('2026-05-02T12:00:00Z', '2026-05-02T11:59:00Z'),
    ).toThrow(ValidationError);
    expect(() =>
      computeFastingDurationMinutes(new Date('invalid'), new Date('2026-05-02T12:00:00Z')),
    ).toThrow(ValidationError);
    expect(() =>
      computeFastingDurationMinutes('not-a-date', '2026-05-02T12:00:00Z'),
    ).toThrow(ValidationError);
    expect(() =>
      computeFastingDurationMinutes('', '2026-05-02T12:00:00Z'),
    ).toThrow(ValidationError);
    expect(() =>
      computeFastingDurationMinutes(Number.NaN, Date.now()),
    ).toThrow(ValidationError);
    expect(() =>
      computeFastingDurationMinutes(null as unknown as string, '2026-05-02T12:00:00Z'),
    ).toThrow(ValidationError);
  });
});

describe('computeWeeklyCheckinAverages', () => {
  it('averages strictly over non-null entries rather than dividing by 7 when fewer logs exist', () => {
    const result = computeWeeklyCheckinAverages([
      { weightKg: 82.0, waistCm: 92.0, fastingGlucoseMmol: 5.4, dailyNetCarbsG: 40, stepsCount: 6000 },
      { weightKg: 81.4, waistCm: null, fastingGlucoseMmol: 5.2, dailyNetCarbsG: 50, stepsCount: 8000 },
      { weightKg: null, waistCm: 91.0, fastingGlucoseMmol: null, dailyNetCarbsG: 45, stepsCount: null },
    ]);

    expect(result.totalLogsCount).toBe(3);
    expect(result.averageWeightKg).toBe(81.7); // (82.0 + 81.4) / 2, NOT / 7 or / 3
    expect(result.averageWaistCm).toBe(91.5); // (92.0 + 91.0) / 2
    expect(result.averageFastingGlucoseMmol).toBe(5.3); // (5.4 + 5.2) / 2
    expect(result.averageDailyNetCarbsG).toBe(45); // (40 + 50 + 45) / 3
    expect(result.averageStepsCount).toBe(7000); // (6000 + 8000) / 2
    expect(result.counts).toEqual({
      weightKg: 2,
      waistCm: 2,
      fastingGlucoseMmol: 2,
      dailyNetCarbsG: 3,
      stepsCount: 2,
    });
  });

  it('returns null averages when logs are empty or a metric is never logged', () => {
    expect(computeWeeklyCheckinAverages([])).toEqual({
      totalLogsCount: 0,
      averageWeightKg: null,
      averageWaistCm: null,
      averageFastingGlucoseMmol: null,
      averageDailyNetCarbsG: null,
      averageStepsCount: null,
      counts: {
        weightKg: 0,
        waistCm: 0,
        fastingGlucoseMmol: 0,
        dailyNetCarbsG: 0,
        stepsCount: 0,
      },
    });

    const partial = computeWeeklyCheckinAverages([{ stepsCount: 0 }]);
    expect(partial.averageStepsCount).toBe(0);
    expect(partial.averageWeightKg).toBeNull();
  });

  it('rejects non-array input and negative/NaN metric entries', () => {
    expect(() =>
      computeWeeklyCheckinAverages('bad' as unknown as []),
    ).toThrow(ValidationError);
    expect(() =>
      computeWeeklyCheckinAverages([{ weightKg: -5 }]),
    ).toThrow(ValidationError);
    expect(() =>
      computeWeeklyCheckinAverages([{ fastingGlucoseMmol: Number.NaN }]),
    ).toThrow(ValidationError);
    expect(() =>
      computeWeeklyCheckinAverages([{ stepsCount: Number.POSITIVE_INFINITY }]),
    ).toThrow(ValidationError);
  });
});
