export const GLUCOSE_MG_DL_PER_MMOL = 18.0182;
export const TRIGLYCERIDES_MG_DL_PER_MMOL = 88.57;
export const HDL_MG_DL_PER_MMOL = 38.67;

/** Error thrown when clinical or nutrition calculation inputs fail validation. */
export class ValidationError extends Error {
  public readonly field?: string;

  constructor(message: string, field?: string) {
    super(message);
    this.name = 'ValidationError';
    this.field = field;
  }
}

/** Ensures a numeric input is a finite number (rejects NaN, +/-Infinity, and non-numbers). */
export function assertFiniteNumber(value: number, fieldName: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new ValidationError(`${fieldName} must be a finite number`, fieldName);
  }
  return value;
}

/** Ensures a numeric input is finite and >= 0. */
export function assertNonNegative(value: number, fieldName: string): number {
  assertFiniteNumber(value, fieldName);
  if (value < 0) {
    throw new ValidationError(`${fieldName} must be non-negative`, fieldName);
  }
  return value;
}

/** Ensures a numeric input is finite and strictly > 0. */
export function assertPositive(value: number, fieldName: string): number {
  assertFiniteNumber(value, fieldName);
  if (value <= 0) {
    throw new ValidationError(`${fieldName} must be greater than zero`, fieldName);
  }
  return value;
}

/**
 * Deterministically rounds a finite number to `decimals` decimal places
 * using half-away-from-zero semantics and normalizing `-0` to `0`.
 */
export function roundTo(value: number, decimals: number): number {
  assertFiniteNumber(value, 'value');
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 10) {
    throw new ValidationError('decimals must be an integer between 0 and 10', 'decimals');
  }
  const factor = 10 ** decimals;
  const sign = value < 0 ? -1 : 1;
  // Nudge by a single ULP relative to magnitude to avoid binary float boundary drift (e.g. 1.005 * 100 = 100.49999999999999).
  const rounded = Math.round(Math.abs(value) * factor * (1 + Number.EPSILON)) / factor;
  const result = sign * rounded;
  return Object.is(result, -0) ? 0 : result;
}

/** Deterministically rounds a finite number to 2 decimal places. */
export function round2(value: number): number {
  return roundTo(value, 2);
}

/** Deterministically rounds a finite number to 3 decimal places. */
export function round3(value: number): number {
  return roundTo(value, 3);
}

/** Converts blood glucose from mg/dL to mmol/L (rounded to 3 decimal places). */
export function glucoseMgDlToMmol(mgDl: number): number {
  return round3(assertNonNegative(mgDl, 'glucoseMgDl') / GLUCOSE_MG_DL_PER_MMOL);
}

/** Converts blood glucose from mmol/L to mg/dL (rounded to 2 decimal places). */
export function glucoseMmolToMgDl(mmol: number): number {
  return round2(assertNonNegative(mmol, 'glucoseMmol') * GLUCOSE_MG_DL_PER_MMOL);
}

/** Converts triglycerides from mg/dL to mmol/L (rounded to 3 decimal places). */
export function triglyceridesMgDlToMmol(mgDl: number): number {
  return round3(assertNonNegative(mgDl, 'triglyceridesMgDl') / TRIGLYCERIDES_MG_DL_PER_MMOL);
}

/** Converts triglycerides from mmol/L to mg/dL (rounded to 2 decimal places). */
export function triglyceridesMmolToMgDl(mmol: number): number {
  return round2(assertNonNegative(mmol, 'triglyceridesMmol') * TRIGLYCERIDES_MG_DL_PER_MMOL);
}

/** Converts HDL cholesterol from mg/dL to mmol/L (rounded to 3 decimal places). */
export function hdlMgDlToMmol(mgDl: number): number {
  return round3(assertNonNegative(mgDl, 'hdlMgDl') / HDL_MG_DL_PER_MMOL);
}

/** Converts HDL cholesterol from mmol/L to mg/dL (rounded to 2 decimal places). */
export function hdlMmolToMgDl(mmol: number): number {
  return round2(assertNonNegative(mmol, 'hdlMmol') * HDL_MG_DL_PER_MMOL);
}
