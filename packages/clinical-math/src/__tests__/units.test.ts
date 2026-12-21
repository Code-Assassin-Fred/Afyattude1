import { describe, expect, it } from 'vitest';
import {
  GLUCOSE_MG_DL_PER_MMOL,
  HDL_MG_DL_PER_MMOL,
  TRIGLYCERIDES_MG_DL_PER_MMOL,
  ValidationError,
  assertFiniteNumber,
  assertNonNegative,
  assertPositive,
  glucoseMgDlToMmol,
  glucoseMmolToMgDl,
  hdlMgDlToMmol,
  hdlMmolToMgDl,
  round2,
  round3,
  roundTo,
  triglyceridesMgDlToMmol,
  triglyceridesMmolToMgDl,
} from '../index.js';

describe('units validation & rounding helpers', () => {
  it('validates finite, non-negative, and positive numbers', () => {
    expect(assertFiniteNumber(-4.5, 'x')).toBe(-4.5);
    expect(assertNonNegative(0, 'x')).toBe(0);
    expect(assertPositive(0.01, 'x')).toBe(0.01);

    for (const invalid of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(() => assertFiniteNumber(invalid, 'x')).toThrow(ValidationError);
      expect(() => assertNonNegative(invalid, 'x')).toThrow(ValidationError);
      expect(() => assertPositive(invalid, 'x')).toThrow(ValidationError);
    }

    expect(() => assertFiniteNumber('5' as unknown as number, 'x')).toThrow(ValidationError);
    expect(() => assertNonNegative(-0.001, 'x')).toThrow(ValidationError);
    expect(() => assertPositive(0, 'x')).toThrow(ValidationError);
    expect(() => assertPositive(-1, 'x')).toThrow(ValidationError);

    try {
      assertPositive(-5, 'weightKg');
    } catch (err) {
      expect(err).toBeInstanceOf(ValidationError);
      expect((err as ValidationError).name).toBe('ValidationError');
      expect((err as ValidationError).field).toBe('weightKg');
    }
  });

  it('rounds deterministically to 2 and 3 decimals and normalizes -0', () => {
    expect(round2(1.005)).toBe(1.01);
    expect(round2(-1.005)).toBe(-1.01);
    expect(round2(-0.001)).toBe(0);
    expect(Object.is(round2(-0.001), -0)).toBe(false);
    expect(round3(5.5555)).toBe(5.556);
    expect(roundTo(12.3456, 0)).toBe(12);

    expect(() => roundTo(1.23, -1)).toThrow(ValidationError);
    expect(() => roundTo(1.23, 1.5)).toThrow(ValidationError);
    expect(() => roundTo(1.23, 11)).toThrow(ValidationError);
    expect(() => round2(Number.NaN)).toThrow(ValidationError);
  });
});

describe('glucose unit conversions', () => {
  it('converts mg/dL to mmol/L and back accurately', () => {
    expect(glucoseMgDlToMmol(0)).toBe(0);
    expect(glucoseMgDlToMmol(100)).toBe(round3(100 / GLUCOSE_MG_DL_PER_MMOL));
    expect(glucoseMgDlToMmol(126)).toBe(6.993);
    expect(glucoseMmolToMgDl(5.5)).toBe(99.1);
    expect(glucoseMmolToMgDl(16.7)).toBe(300.9);
  });

  it('maintains round-trip accuracy within rounding tolerance', () => {
    for (const mmol of [2.8, 4.9, 5.5, 7.0, 11.1, 16.7]) {
      const mgDl = glucoseMmolToMgDl(mmol);
      const roundTripMmol = glucoseMgDlToMmol(mgDl);
      expect(Math.abs(roundTripMmol - mmol)).toBeLessThanOrEqual(0.002);
    }

    for (const mgDl of [54, 90, 99, 126, 200, 300]) {
      const mmol = glucoseMgDlToMmol(mgDl);
      const roundTripMgDl = glucoseMmolToMgDl(mmol);
      expect(Math.abs(roundTripMgDl - mgDl)).toBeLessThanOrEqual(0.02);
    }
  });

  it('throws ValidationError on negative, NaN, or Infinity inputs', () => {
    for (const bad of [-1, -0.01, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(() => glucoseMgDlToMmol(bad)).toThrow(ValidationError);
      expect(() => glucoseMmolToMgDl(bad)).toThrow(ValidationError);
    }
  });
});

describe('triglycerides unit conversions', () => {
  it('converts mg/dL to mmol/L and back accurately', () => {
    expect(triglyceridesMgDlToMmol(0)).toBe(0);
    expect(triglyceridesMgDlToMmol(150)).toBe(round3(150 / TRIGLYCERIDES_MG_DL_PER_MMOL));
    expect(triglyceridesMgDlToMmol(150)).toBe(1.694);
    expect(triglyceridesMmolToMgDl(1.7)).toBe(150.57);
  });

  it('maintains round-trip accuracy within rounding tolerance', () => {
    for (const mmol of [0.8, 1.7, 2.3, 4.5]) {
      const roundTrip = triglyceridesMgDlToMmol(triglyceridesMmolToMgDl(mmol));
      expect(Math.abs(roundTrip - mmol)).toBeLessThanOrEqual(0.002);
    }
  });

  it('throws ValidationError on negative, NaN, or Infinity inputs', () => {
    for (const bad of [-10, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(() => triglyceridesMgDlToMmol(bad)).toThrow(ValidationError);
      expect(() => triglyceridesMmolToMgDl(bad)).toThrow(ValidationError);
    }
  });
});

describe('HDL unit conversions', () => {
  it('converts mg/dL to mmol/L and back accurately', () => {
    expect(hdlMgDlToMmol(0)).toBe(0);
    expect(hdlMgDlToMmol(40)).toBe(round3(40 / HDL_MG_DL_PER_MMOL));
    expect(hdlMgDlToMmol(40)).toBe(1.034);
    expect(hdlMgDlToMmol(50)).toBe(1.293);
    expect(hdlMmolToMgDl(1.55)).toBe(59.94);
  });

  it('maintains round-trip accuracy within rounding tolerance', () => {
    for (const mmol of [0.9, 1.03, 1.29, 1.55, 2.1]) {
      const roundTrip = hdlMgDlToMmol(hdlMmolToMgDl(mmol));
      expect(Math.abs(roundTrip - mmol)).toBeLessThanOrEqual(0.002);
    }
  });

  it('throws ValidationError on negative, NaN, or Infinity inputs', () => {
    for (const bad of [-0.1, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(() => hdlMgDlToMmol(bad)).toThrow(ValidationError);
      expect(() => hdlMmolToMgDl(bad)).toThrow(ValidationError);
    }
  });
});
