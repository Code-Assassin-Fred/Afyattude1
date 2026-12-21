import { describe, expect, it } from 'vitest';
import {
  ValidationError,
  evaluate7MarkerScorecard,
  type BiologicalSex,
  type ScorecardInput,
} from '../index.js';

const optimalMaleInput: ScorecardInput = {
  waistCm: 88,
  systolicBp: 115,
  diastolicBp: 74,
  fastingGlucoseMmol: 4.9,
  hba1cPercent: 5.2,
  fastingInsulinUiuMl: 5.5,
  triglyceridesMmol: 1.1,
  hdlMmol: 1.45,
};

const optimalFemaleInput: ScorecardInput = {
  ...optimalMaleInput,
  waistCm: 76,
  hdlMmol: 1.65,
};

describe('evaluate7MarkerScorecard', () => {
  it('evaluates all 7 markers as low risk for optimal male and female profiles', () => {
    const maleResult = evaluate7MarkerScorecard(optimalMaleInput, 'male');
    expect(maleResult).toEqual({
      biologicalSex: 'male',
      markers: {
        waist_circumference: 'low',
        blood_pressure: 'low',
        fasting_blood_sugar: 'low',
        hba1c: 'low',
        fasting_insulin: 'low',
        triglycerides: 'low',
        hdl: 'low',
      },
      summary: {
        low: 7,
        moderate: 0,
        highest: 0,
        overallRisk: 'low',
      },
    });

    const femaleResult = evaluate7MarkerScorecard(optimalFemaleInput, 'female');
    expect(femaleResult.summary).toEqual({
      low: 7,
      moderate: 0,
      highest: 0,
      overallRisk: 'low',
    });
  });

  it('applies sex-specific thresholds for waist circumference and HDL', () => {
    // Waist 85 cm: low for male (<94), moderate for female (80..87.9), moderate for other
    expect(evaluate7MarkerScorecard({ waistCm: 85 }, 'male').markers.waist_circumference).toBe('low');
    expect(evaluate7MarkerScorecard({ waistCm: 85 }, 'female').markers.waist_circumference).toBe('moderate');
    expect(evaluate7MarkerScorecard({ waistCm: 85 }, 'other').markers.waist_circumference).toBe('moderate');

    // Waist 90 cm: low for male (<94), highest for female (>=88)
    expect(evaluate7MarkerScorecard({ waistCm: 90 }, 'male').markers.waist_circumference).toBe('low');
    expect(evaluate7MarkerScorecard({ waistCm: 90 }, 'female').markers.waist_circumference).toBe('highest');

    // HDL 1.25 mmol/L: moderate for male (1.03..1.29), highest for female (<1.29)
    expect(evaluate7MarkerScorecard({ hdlMmol: 1.25 }, 'male').markers.hdl).toBe('moderate');
    expect(evaluate7MarkerScorecard({ hdlMmol: 1.25 }, 'female').markers.hdl).toBe('highest');
  });

  it('enforces exact boundary values across all 7 markers', () => {
    // Waist male boundaries: 93.9 low, 94 moderate, 101.9 moderate, 102 highest
    expect(evaluate7MarkerScorecard({ waistCm: 93.9 }, 'male').markers.waist_circumference).toBe('low');
    expect(evaluate7MarkerScorecard({ waistCm: 94 }, 'male').markers.waist_circumference).toBe('moderate');
    expect(evaluate7MarkerScorecard({ waistCm: 101.9 }, 'male').markers.waist_circumference).toBe('moderate');
    expect(evaluate7MarkerScorecard({ waistCm: 102 }, 'male').markers.waist_circumference).toBe('highest');

    // Blood pressure boundaries (worst of systolic/diastolic)
    expect(evaluate7MarkerScorecard({ systolicBp: 119, diastolicBp: 79 }, 'male').markers.blood_pressure).toBe('low');
    expect(evaluate7MarkerScorecard({ systolicBp: 120, diastolicBp: 75 }, 'male').markers.blood_pressure).toBe('moderate');
    expect(evaluate7MarkerScorecard({ systolicBp: 118, diastolicBp: 80 }, 'male').markers.blood_pressure).toBe('moderate');
    expect(evaluate7MarkerScorecard({ systolicBp: 140, diastolicBp: 75 }, 'male').markers.blood_pressure).toBe('highest');
    expect(evaluate7MarkerScorecard({ systolicBp: 118, diastolicBp: 90 }, 'male').markers.blood_pressure).toBe('highest');
    expect(evaluate7MarkerScorecard({ systolicBp: 130 }, 'male').markers.blood_pressure).toBe('moderate');
    expect(evaluate7MarkerScorecard({ diastolicBp: 92 }, 'male').markers.blood_pressure).toBe('highest');

    // Fasting glucose boundaries
    expect(evaluate7MarkerScorecard({ fastingGlucoseMmol: 5.59 }, 'male').markers.fasting_blood_sugar).toBe('low');
    expect(evaluate7MarkerScorecard({ fastingGlucoseMmol: 5.6 }, 'male').markers.fasting_blood_sugar).toBe('moderate');
    expect(evaluate7MarkerScorecard({ fastingGlucoseMmol: 6.99 }, 'male').markers.fasting_blood_sugar).toBe('moderate');
    expect(evaluate7MarkerScorecard({ fastingGlucoseMmol: 7.0 }, 'male').markers.fasting_blood_sugar).toBe('highest');

    // HbA1c boundaries
    expect(evaluate7MarkerScorecard({ hba1cPercent: 5.6 }, 'female').markers.hba1c).toBe('low');
    expect(evaluate7MarkerScorecard({ hba1cPercent: 5.7 }, 'female').markers.hba1c).toBe('moderate');
    expect(evaluate7MarkerScorecard({ hba1cPercent: 6.49 }, 'female').markers.hba1c).toBe('moderate');
    expect(evaluate7MarkerScorecard({ hba1cPercent: 6.5 }, 'female').markers.hba1c).toBe('highest');

    // Fasting insulin boundaries
    expect(evaluate7MarkerScorecard({ fastingInsulinUiuMl: 7.9 }, 'female').markers.fasting_insulin).toBe('low');
    expect(evaluate7MarkerScorecard({ fastingInsulinUiuMl: 8.0 }, 'female').markers.fasting_insulin).toBe('moderate');
    expect(evaluate7MarkerScorecard({ fastingInsulinUiuMl: 14.9 }, 'female').markers.fasting_insulin).toBe('moderate');
    expect(evaluate7MarkerScorecard({ fastingInsulinUiuMl: 15.0 }, 'female').markers.fasting_insulin).toBe('highest');

    // Triglycerides boundaries
    expect(evaluate7MarkerScorecard({ triglyceridesMmol: 1.69 }, 'male').markers.triglycerides).toBe('low');
    expect(evaluate7MarkerScorecard({ triglyceridesMmol: 1.7 }, 'male').markers.triglycerides).toBe('moderate');
    expect(evaluate7MarkerScorecard({ triglyceridesMmol: 2.29 }, 'male').markers.triglycerides).toBe('moderate');
    expect(evaluate7MarkerScorecard({ triglyceridesMmol: 2.3 }, 'male').markers.triglycerides).toBe('highest');

    // HDL boundaries (male)
    expect(evaluate7MarkerScorecard({ hdlMmol: 1.3 }, 'male').markers.hdl).toBe('low');
    expect(evaluate7MarkerScorecard({ hdlMmol: 1.03 }, 'male').markers.hdl).toBe('moderate');
    expect(evaluate7MarkerScorecard({ hdlMmol: 1.02 }, 'male').markers.hdl).toBe('highest');
  });

  it('computes summary counts and overallRisk accurately for mixed and empty inputs', () => {
    const mixed = evaluate7MarkerScorecard(
      {
        waistCm: 98, // moderate (male)
        systolicBp: 145,
        diastolicBp: 88, // highest
        fastingGlucoseMmol: 5.8, // moderate
        hba1cPercent: 5.4, // low
        fastingInsulinUiuMl: 16.0, // highest
        triglyceridesMmol: 1.4, // low
        hdlMmol: 1.4, // low
      },
      'male',
    );
    expect(mixed.summary).toEqual({
      low: 3,
      moderate: 2,
      highest: 2,
      overallRisk: 'highest',
    });

    const moderateOverall = evaluate7MarkerScorecard(
      { ...optimalMaleInput, hba1cPercent: 6.0 },
      'male',
    );
    expect(moderateOverall.summary).toEqual({
      low: 6,
      moderate: 1,
      highest: 0,
      overallRisk: 'moderate',
    });

    const empty = evaluate7MarkerScorecard({}, 'other');
    expect(empty.markers).toEqual({
      waist_circumference: null,
      blood_pressure: null,
      fasting_blood_sugar: null,
      hba1c: null,
      fasting_insulin: null,
      triglycerides: null,
      hdl: null,
    });
    expect(empty.summary).toEqual({
      low: 0,
      moderate: 0,
      highest: 0,
      overallRisk: 'low',
    });
  });

  it('supports custom thresholds both directly and per-sex', () => {
    const customDirect = evaluate7MarkerScorecard(
      {
        waistCm: 91,
        systolicBp: 125,
        diastolicBp: 78,
        fastingGlucoseMmol: 5.2,
        hba1cPercent: 5.5,
        fastingInsulinUiuMl: 7.0,
        triglyceridesMmol: 1.5,
        hdlMmol: 1.2,
      },
      'male',
      {
        waist_circumference: { moderateMin: 90, highestMin: 100 },
        blood_pressure: {
          systolicModerateMin: 130,
          systolicHighestMin: 145,
          diastolicModerateMin: 85,
          diastolicHighestMin: 95,
        },
        fasting_blood_sugar: { moderateMin: 5.0, highestMin: 6.5 },
        hba1c: { moderateMin: 5.4, highestMin: 6.0 },
        fasting_insulin: { moderateMin: 6.0, highestMin: 12.0 },
        triglycerides: { moderateMin: 1.4, highestMin: 2.0 },
        hdl: { lowMin: 1.1, moderateMin: 0.9 },
      },
    );

    expect(customDirect.markers).toEqual({
      waist_circumference: 'moderate',
      blood_pressure: 'low',
      fasting_blood_sugar: 'moderate',
      hba1c: 'moderate',
      fasting_insulin: 'moderate',
      triglycerides: 'moderate',
      hdl: 'low',
    });

    const customBySexPartial = evaluate7MarkerScorecard(
      { waistCm: 91, hdlMmol: 1.2 },
      'female',
      {
        waist_circumference: { male: { moderateMin: 90, highestMin: 100 } },
        hdl: { male: { lowMin: 1.1, moderateMin: 0.9 } },
      },
    );
    // Female falls back to defaults since only male was overridden
    expect(customBySexPartial.markers.waist_circumference).toBe('highest');
    expect(customBySexPartial.markers.hdl).toBe('highest');
  });

  it('throws ValidationError on invalid biologicalSex, metrics, or threshold rules', () => {
    expect(() =>
      evaluate7MarkerScorecard(optimalMaleInput, 'unknown' as BiologicalSex),
    ).toThrow(ValidationError);
    expect(() => evaluate7MarkerScorecard({ waistCm: -80 }, 'male')).toThrow(ValidationError);
    expect(() => evaluate7MarkerScorecard({ hba1cPercent: 0 }, 'male')).toThrow(ValidationError);
    expect(() =>
      evaluate7MarkerScorecard({ fastingGlucoseMmol: Number.NaN }, 'male'),
    ).toThrow(ValidationError);
    expect(() =>
      evaluate7MarkerScorecard({ waistCm: 90 }, 'male', {
        waist_circumference: { moderateMin: 105, highestMin: 100 },
      }),
    ).toThrow(ValidationError);
    expect(() =>
      evaluate7MarkerScorecard({ hdlMmol: 1.2 }, 'male', {
        hdl: { lowMin: 0.9, moderateMin: 1.2 },
      }),
    ).toThrow(ValidationError);
  });
});
