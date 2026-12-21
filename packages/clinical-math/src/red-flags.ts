import { ValidationError, assertNonNegative } from './units.js';

export const CRITICAL_HYPOGLYCEMIA_MMOL = 3.0;
export const SEVERE_HYPERGLYCEMIA_MMOL = 16.7;
export const HYPERTENSIVE_CRISIS_SYSTOLIC = 180;
export const HYPERTENSIVE_CRISIS_DIASTOLIC = 120;

export const EMERGENCY_BANNER_MESSAGE =
  'Urgent warning signs detected — please seek immediate emergency medical attention.';

export interface TriageRedFlagInput {
  symptomsText: string;
  fastingGlucoseMmol?: number | null;
  systolicBp?: number | null;
  diastolicBp?: number | null;
}

export interface TriageRedFlagResult {
  isUrgentRedFlag: boolean;
  reasons: string[];
  emergencyBannerMessage: string | null;
}

interface SymptomKeywordPattern {
  label: string;
  pattern: RegExp;
}

const CRITICAL_SYMPTOM_PATTERNS: readonly SymptomKeywordPattern[] = [
  { label: 'chest pain', pattern: /\bchest\s+(?:pain|pressure|tightness)\b/i },
  { label: 'shortness of breath', pattern: /\bshortness\s+of\s+breath\b/i },
  { label: 'difficulty breathing', pattern: /\b(?:difficulty|trouble)\s+breathing\b|\bcan(?:not|'t)\s+breathe\b/i },
  { label: 'fainting', pattern: /\b(?:fainting|fainted|passed\s+out)\b/i },
  { label: 'syncope', pattern: /\bsyncope\b/i },
  { label: 'loss of consciousness', pattern: /\b(?:loss\s+of\s+consciousness|unconscious)\b/i },
  { label: 'suicidal ideation', pattern: /\b(?:suicidal|suicide|kill\s+myself|end\s+my\s+life)\b/i },
  { label: 'severe dizziness', pattern: /\bsevere\s+dizziness\b/i },
  { label: 'stroke warning signs', pattern: /\bstroke\b|\bslurred\s+speech\b|\bweakness\s+on\s+one\s+side\b|\bone[- ]sided\s+weakness\b|\bfacial\s+droop\b/i },
];

/**
 * Deterministic pre-LLM clinical triage red-flag screener.
 * Flags critical hypoglycemia (< 3.0 mmol/L), severe hyperglycemia (> 16.7 mmol/L),
 * hypertensive crisis (SBP >= 180 or DBP >= 120), and critical emergency symptom keywords.
 */
export function screenTriageRedFlags(input: TriageRedFlagInput): TriageRedFlagResult {
  if (typeof input.symptomsText !== 'string') {
    throw new ValidationError('symptomsText must be a string', 'symptomsText');
  }

  const reasons: string[] = [];

  if (input.fastingGlucoseMmol != null) {
    const glucose = assertNonNegative(input.fastingGlucoseMmol, 'fastingGlucoseMmol');
    if (glucose < CRITICAL_HYPOGLYCEMIA_MMOL) {
      reasons.push(`Critical hypoglycemia (fasting glucose < ${CRITICAL_HYPOGLYCEMIA_MMOL.toFixed(1)} mmol/L)`);
    } else if (glucose > SEVERE_HYPERGLYCEMIA_MMOL) {
      reasons.push(`Severe hyperglycemia (fasting glucose > ${SEVERE_HYPERGLYCEMIA_MMOL} mmol/L)`);
    }
  }

  const sbp = input.systolicBp != null ? assertNonNegative(input.systolicBp, 'systolicBp') : null;
  const dbp = input.diastolicBp != null ? assertNonNegative(input.diastolicBp, 'diastolicBp') : null;
  if (
    (sbp !== null && sbp >= HYPERTENSIVE_CRISIS_SYSTOLIC) ||
    (dbp !== null && dbp >= HYPERTENSIVE_CRISIS_DIASTOLIC)
  ) {
    reasons.push(
      `Hypertensive crisis (BP >= ${HYPERTENSIVE_CRISIS_SYSTOLIC}/${HYPERTENSIVE_CRISIS_DIASTOLIC} mmHg)`,
    );
  }

  const normalizedText = input.symptomsText.trim();
  if (normalizedText.length > 0) {
    for (const { label, pattern } of CRITICAL_SYMPTOM_PATTERNS) {
      if (pattern.test(normalizedText)) {
        reasons.push(`Critical emergency symptom: ${label}`);
      }
    }
  }

  const isUrgentRedFlag = reasons.length > 0;
  return {
    isUrgentRedFlag,
    reasons,
    emergencyBannerMessage: isUrgentRedFlag ? EMERGENCY_BANNER_MESSAGE : null,
  };
}
