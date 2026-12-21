import { describe, expect, it } from 'vitest';
import {
  EMERGENCY_BANNER_MESSAGE,
  ValidationError,
  screenTriageRedFlags,
} from '../index.js';

describe('screenTriageRedFlags', () => {
  it('returns non-urgent when symptoms and vitals are within safe bounds', () => {
    expect(
      screenTriageRedFlags({
        symptomsText: 'Mild headache and feeling tired after starting low-carb meals.',
        fastingGlucoseMmol: 5.4,
        systolicBp: 128,
        diastolicBp: 82,
      }),
    ).toEqual({
      isUrgentRedFlag: false,
      reasons: [],
      emergencyBannerMessage: null,
    });

    expect(screenTriageRedFlags({ symptomsText: '   ' })).toEqual({
      isUrgentRedFlag: false,
      reasons: [],
      emergencyBannerMessage: null,
    });
  });

  it('flags critical hypoglycemia (< 3.0 mmol/L) and severe hyperglycemia (> 16.7 mmol/L) with exact boundaries', () => {
    // Exact safe boundaries: 3.0 and 16.7 are NOT red flags
    expect(
      screenTriageRedFlags({ symptomsText: '', fastingGlucoseMmol: 3.0 }).isUrgentRedFlag,
    ).toBe(false);
    expect(
      screenTriageRedFlags({ symptomsText: '', fastingGlucoseMmol: 16.7 }).isUrgentRedFlag,
    ).toBe(false);

    const hypo = screenTriageRedFlags({
      symptomsText: 'Feeling shaky',
      fastingGlucoseMmol: 2.99,
    });
    expect(hypo.isUrgentRedFlag).toBe(true);
    expect(hypo.reasons).toEqual(['Critical hypoglycemia (fasting glucose < 3.0 mmol/L)']);
    expect(hypo.emergencyBannerMessage).toBe(EMERGENCY_BANNER_MESSAGE);

    const hyper = screenTriageRedFlags({
      symptomsText: 'Excessive thirst',
      fastingGlucoseMmol: 17.2,
    });
    expect(hyper.isUrgentRedFlag).toBe(true);
    expect(hyper.reasons).toEqual(['Severe hyperglycemia (fasting glucose > 16.7 mmol/L)']);
    expect(hyper.emergencyBannerMessage).toBe(EMERGENCY_BANNER_MESSAGE);
  });

  it('flags hypertensive crisis when SBP >= 180 or DBP >= 120', () => {
    expect(
      screenTriageRedFlags({ symptomsText: '', systolicBp: 179, diastolicBp: 119 }).isUrgentRedFlag,
    ).toBe(false);

    const highSbp = screenTriageRedFlags({ symptomsText: '', systolicBp: 180 });
    expect(highSbp.isUrgentRedFlag).toBe(true);
    expect(highSbp.reasons).toContain('Hypertensive crisis (BP >= 180/120 mmHg)');

    const highDbp = screenTriageRedFlags({ symptomsText: '', diastolicBp: 120 });
    expect(highDbp.isUrgentRedFlag).toBe(true);
    expect(highDbp.reasons).toContain('Hypertensive crisis (BP >= 180/120 mmHg)');
  });

  it('flags all critical emergency symptom keywords deterministically', () => {
    const emergencyInputs = [
      'Sudden chest pain radiating to arm',
      'Experiencing shortness of breath while resting',
      'Having difficulty breathing tonight',
      'Had a fainting episode after standing up',
      'Clinician noted syncope yesterday',
      'Brief loss of consciousness at work',
      'Feeling suicidal and hopeless',
      'Woke up with severe dizziness',
      'Suspected stroke symptoms with slurred speech and weakness on one side',
    ];

    for (const symptomsText of emergencyInputs) {
      const result = screenTriageRedFlags({ symptomsText });
      expect(result.isUrgentRedFlag).toBe(true);
      expect(result.reasons.length).toBeGreaterThanOrEqual(1);
      expect(result.emergencyBannerMessage).toBe(EMERGENCY_BANNER_MESSAGE);
    }

    // Multiple combined red flags accumulate cleanly
    const combined = screenTriageRedFlags({
      symptomsText: 'Chest pain and severe dizziness',
      fastingGlucoseMmol: 2.5,
      systolicBp: 195,
      diastolicBp: 125,
    });
    expect(combined.isUrgentRedFlag).toBe(true);
    expect(combined.reasons).toHaveLength(4);
  });

  it('rejects invalid non-string symptoms or negative/NaN/Infinity vitals', () => {
    expect(() =>
      screenTriageRedFlags({ symptomsText: null as unknown as string }),
    ).toThrow(ValidationError);
    expect(() =>
      screenTriageRedFlags({ symptomsText: '', fastingGlucoseMmol: -1 }),
    ).toThrow(ValidationError);
    expect(() =>
      screenTriageRedFlags({ symptomsText: '', systolicBp: Number.NaN }),
    ).toThrow(ValidationError);
    expect(() =>
      screenTriageRedFlags({ symptomsText: '', diastolicBp: Number.POSITIVE_INFINITY }),
    ).toThrow(ValidationError);
  });
});
