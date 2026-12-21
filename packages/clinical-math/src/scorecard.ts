import { ValidationError, assertNonNegative, assertPositive } from './units.js';

export type ScorecardMarker =
  | 'waist_circumference'
  | 'blood_pressure'
  | 'fasting_blood_sugar'
  | 'hba1c'
  | 'fasting_insulin'
  | 'triglycerides'
  | 'hdl';

export type RiskBand = 'low' | 'moderate' | 'highest';
export type BiologicalSex = 'female' | 'male' | 'other';

export interface ScorecardInput {
  waistCm?: number | null;
  systolicBp?: number | null;
  diastolicBp?: number | null;
  fastingGlucoseMmol?: number | null;
  hba1cPercent?: number | null;
  fastingInsulinUiuMl?: number | null;
  triglyceridesMmol?: number | null;
  hdlMmol?: number | null;
}

/** Threshold rule where higher values indicate higher risk (< moderateMin = low, >= highestMin = highest). */
export interface AscendingThresholdRule {
  moderateMin: number;
  highestMin: number;
}

/** Threshold rule for protective markers where lower values indicate higher risk (>= lowMin = low, < moderateMin = highest). */
export interface DescendingThresholdRule {
  lowMin: number;
  moderateMin: number;
}

export interface BloodPressureThresholdRule {
  systolicModerateMin: number;
  systolicHighestMin: number;
  diastolicModerateMin: number;
  diastolicHighestMin: number;
}

export interface ScorecardThresholdsConfig {
  waist_circumference?: AscendingThresholdRule | Partial<Record<BiologicalSex, AscendingThresholdRule>>;
  blood_pressure?: BloodPressureThresholdRule;
  fasting_blood_sugar?: AscendingThresholdRule;
  hba1c?: AscendingThresholdRule;
  fasting_insulin?: AscendingThresholdRule;
  triglycerides?: AscendingThresholdRule;
  hdl?: DescendingThresholdRule | Partial<Record<BiologicalSex, DescendingThresholdRule>>;
}

export interface ScorecardSummary {
  low: number;
  moderate: number;
  highest: number;
  overallRisk: RiskBand;
}

export interface ScorecardEvaluation {
  biologicalSex: BiologicalSex;
  markers: Record<ScorecardMarker, RiskBand | null>;
  summary: ScorecardSummary;
}

/**
 * Default Insulin IQ / IDF / ADA / ACC-AHA clinical scorecard thresholds in SI units.
 * Sex-aware thresholds apply to waist circumference (IDF criteria) and HDL cholesterol (IDF/NCEP criteria).
 * Biological sex `'other'` defaults to the more conservative female/screening cutoffs.
 */
export const DEFAULT_SCORECARD_THRESHOLDS = {
  waist_circumference: {
    male: { moderateMin: 94, highestMin: 102 },
    female: { moderateMin: 80, highestMin: 88 },
    other: { moderateMin: 80, highestMin: 88 },
  },
  blood_pressure: {
    systolicModerateMin: 120,
    systolicHighestMin: 140,
    diastolicModerateMin: 80,
    diastolicHighestMin: 90,
  },
  fasting_blood_sugar: {
    moderateMin: 5.6,
    highestMin: 7.0,
  },
  hba1c: {
    moderateMin: 5.7,
    highestMin: 6.5,
  },
  fasting_insulin: {
    moderateMin: 8.0,
    highestMin: 15.0,
  },
  triglycerides: {
    moderateMin: 1.7,
    highestMin: 2.3,
  },
  hdl: {
    male: { lowMin: 1.3, moderateMin: 1.03 },
    female: { lowMin: 1.55, moderateMin: 1.29 },
    other: { lowMin: 1.55, moderateMin: 1.29 },
  },
} as const;

function validateAscendingRule(rule: AscendingThresholdRule, marker: string): AscendingThresholdRule {
  assertNonNegative(rule.moderateMin, `${marker}.moderateMin`);
  assertNonNegative(rule.highestMin, `${marker}.highestMin`);
  if (rule.highestMin < rule.moderateMin) {
    throw new ValidationError(`${marker}.highestMin must be >= moderateMin`, marker);
  }
  return rule;
}

function validateDescendingRule(rule: DescendingThresholdRule, marker: string): DescendingThresholdRule {
  assertNonNegative(rule.lowMin, `${marker}.lowMin`);
  assertNonNegative(rule.moderateMin, `${marker}.moderateMin`);
  if (rule.lowMin < rule.moderateMin) {
    throw new ValidationError(`${marker}.lowMin must be >= moderateMin`, marker);
  }
  return rule;
}

function resolveSexRule<T extends object>(
  custom: T | Partial<Record<BiologicalSex, T>> | undefined,
  defaults: Record<BiologicalSex, T>,
  sex: BiologicalSex,
  directKey: keyof T,
): T {
  if (!custom) {
    return defaults[sex];
  }
  if (directKey in custom) {
    return custom as T;
  }
  const bySex = custom as Partial<Record<BiologicalSex, T>>;
  return bySex[sex] ?? defaults[sex];
}

function classifyAscending(value: number, rule: AscendingThresholdRule): RiskBand {
  if (value >= rule.highestMin) {
    return 'highest';
  }
  if (value >= rule.moderateMin) {
    return 'moderate';
  }
  return 'low';
}

function classifyDescending(value: number, rule: DescendingThresholdRule): RiskBand {
  if (value >= rule.lowMin) {
    return 'low';
  }
  if (value >= rule.moderateMin) {
    return 'moderate';
  }
  return 'highest';
}

function evaluateBloodPressure(
  systolicBp: number | null | undefined,
  diastolicBp: number | null | undefined,
  rule: BloodPressureThresholdRule,
): RiskBand | null {
  if (systolicBp == null && diastolicBp == null) {
    return null;
  }
  assertNonNegative(rule.systolicModerateMin, 'blood_pressure.systolicModerateMin');
  assertNonNegative(rule.systolicHighestMin, 'blood_pressure.systolicHighestMin');
  assertNonNegative(rule.diastolicModerateMin, 'blood_pressure.diastolicModerateMin');
  assertNonNegative(rule.diastolicHighestMin, 'blood_pressure.diastolicHighestMin');

  const sbp = systolicBp != null ? assertPositive(systolicBp, 'systolicBp') : null;
  const dbp = diastolicBp != null ? assertPositive(diastolicBp, 'diastolicBp') : null;

  if (
    (sbp !== null && sbp >= rule.systolicHighestMin) ||
    (dbp !== null && dbp >= rule.diastolicHighestMin)
  ) {
    return 'highest';
  }
  if (
    (sbp !== null && sbp >= rule.systolicModerateMin) ||
    (dbp !== null && dbp >= rule.diastolicModerateMin)
  ) {
    return 'moderate';
  }
  return 'low';
}

/**
 * Evaluates all 7 Insulin IQ / cardiometabolic risk scorecard markers into `'low' | 'moderate' | 'highest'`
 * risk bands using sex-aware default thresholds (or optional custom overrides) and computes summary counts
 * and overall risk (worst assessed marker wins so high-risk markers are never masked).
 */
export function evaluate7MarkerScorecard(
  input: ScorecardInput,
  biologicalSex: BiologicalSex,
  customThresholds?: ScorecardThresholdsConfig,
): ScorecardEvaluation {
  if (biologicalSex !== 'female' && biologicalSex !== 'male' && biologicalSex !== 'other') {
    throw new ValidationError("biologicalSex must be 'female', 'male', or 'other'", 'biologicalSex');
  }

  const waistRule = validateAscendingRule(
    resolveSexRule(
      customThresholds?.waist_circumference,
      DEFAULT_SCORECARD_THRESHOLDS.waist_circumference,
      biologicalSex,
      'moderateMin',
    ),
    'waist_circumference',
  );
  const bpRule = customThresholds?.blood_pressure ?? DEFAULT_SCORECARD_THRESHOLDS.blood_pressure;
  const glucoseRule = validateAscendingRule(
    customThresholds?.fasting_blood_sugar ?? DEFAULT_SCORECARD_THRESHOLDS.fasting_blood_sugar,
    'fasting_blood_sugar',
  );
  const hba1cRule = validateAscendingRule(
    customThresholds?.hba1c ?? DEFAULT_SCORECARD_THRESHOLDS.hba1c,
    'hba1c',
  );
  const insulinRule = validateAscendingRule(
    customThresholds?.fasting_insulin ?? DEFAULT_SCORECARD_THRESHOLDS.fasting_insulin,
    'fasting_insulin',
  );
  const triglyceridesRule = validateAscendingRule(
    customThresholds?.triglycerides ?? DEFAULT_SCORECARD_THRESHOLDS.triglycerides,
    'triglycerides',
  );
  const hdlRule = validateDescendingRule(
    resolveSexRule(
      customThresholds?.hdl,
      DEFAULT_SCORECARD_THRESHOLDS.hdl,
      biologicalSex,
      'lowMin',
    ),
    'hdl',
  );

  const markers: Record<ScorecardMarker, RiskBand | null> = {
    waist_circumference:
      input.waistCm != null
        ? classifyAscending(assertPositive(input.waistCm, 'waistCm'), waistRule)
        : null,
    blood_pressure: evaluateBloodPressure(input.systolicBp, input.diastolicBp, bpRule),
    fasting_blood_sugar:
      input.fastingGlucoseMmol != null
        ? classifyAscending(assertNonNegative(input.fastingGlucoseMmol, 'fastingGlucoseMmol'), glucoseRule)
        : null,
    hba1c:
      input.hba1cPercent != null
        ? classifyAscending(assertPositive(input.hba1cPercent, 'hba1cPercent'), hba1cRule)
        : null,
    fasting_insulin:
      input.fastingInsulinUiuMl != null
        ? classifyAscending(assertNonNegative(input.fastingInsulinUiuMl, 'fastingInsulinUiuMl'), insulinRule)
        : null,
    triglycerides:
      input.triglyceridesMmol != null
        ? classifyAscending(assertNonNegative(input.triglyceridesMmol, 'triglyceridesMmol'), triglyceridesRule)
        : null,
    hdl:
      input.hdlMmol != null
        ? classifyDescending(assertNonNegative(input.hdlMmol, 'hdlMmol'), hdlRule)
        : null,
  };

  let low = 0;
  let moderate = 0;
  let highest = 0;

  for (const band of Object.values(markers)) {
    if (band === 'low') {
      low += 1;
    } else if (band === 'moderate') {
      moderate += 1;
    } else if (band === 'highest') {
      highest += 1;
    }
  }

  const overallRisk: RiskBand =
    highest > 0 ? 'highest' : moderate > 0 ? 'moderate' : 'low';

  return {
    biologicalSex,
    markers,
    summary: {
      low,
      moderate,
      highest,
      overallRisk,
    },
  };
}
