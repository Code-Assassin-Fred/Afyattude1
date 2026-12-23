'use client';

import React, { useMemo, useState } from 'react';
import {
  computeBmi,
  computeHomaIrFromMmol,
  computeWhtr,
  evaluate7MarkerScorecard,
  glucoseMgDlToMmol,
  glucoseMmolToMgDl,
  hdlMgDlToMmol,
  hdlMmolToMgDl,
  triglyceridesMgDlToMmol,
  triglyceridesMmolToMgDl,
  type BiologicalSex,
  type RiskBand,
} from '@afyattude/clinical-math';
import type { GlucoseUnit } from '@afyattude/shared-types';
import { Activity, AlertTriangle, CheckCircle2, Info } from 'lucide-react';

export interface ScorecardFormValues {
  waistCm: string;
  systolicBp: string;
  diastolicBp: string;
  fastingGlucoseMmol: string;
  hba1cPercent: string;
  fastingInsulinUiuMl: string;
  triglyceridesMmol: string;
  hdlMmol: string;
}

interface ScorecardWidgetProps {
  biologicalSex: BiologicalSex;
  heightCm: number;
  weightKg: number;
  unit: GlucoseUnit;
  onToggleUnit: (next: GlucoseUnit) => void;
  values: ScorecardFormValues;
  onChangeValues?: (next: ScorecardFormValues) => void;
  readOnly?: boolean;
  onSubmitScorecard?: () => void;
  submitting?: boolean;
}

function bandStyles(band: RiskBand | null): {
  bg: string;
  text: string;
  border: string;
  label: string;
} {
  if (band === 'highest') {
    return {
      bg: 'bg-[#FCE8E6]',
      text: 'text-[#B3261E]',
      border: 'border-[#F2B2AD]',
      label: 'Highest Risk',
    };
  }
  if (band === 'moderate') {
    return {
      bg: 'bg-[#FDF0DB]',
      text: 'text-[#A65107]',
      border: 'border-[#F2C57C]',
      label: 'Moderate Risk',
    };
  }
  if (band === 'low') {
    return {
      bg: 'bg-[#E3F3EA]',
      text: 'text-[#176B3E]',
      border: 'border-[#9FD3B6]',
      label: 'Optimal / Low',
    };
  }
  return {
    bg: 'bg-[#ECE8DF]',
    text: 'text-[#5E6B64]',
    border: 'border-[#D5CEC0]',
    label: 'Pending Input',
  };
}

function parseOptionalPositive(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num <= 0) return null;
  return num;
}

function parseOptionalNonNegative(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0) return null;
  return num;
}

export function ScorecardWidget({
  biologicalSex,
  heightCm,
  weightKg,
  unit,
  onToggleUnit,
  values,
  onChangeValues,
  readOnly = false,
  onSubmitScorecard,
  submitting = false,
}: ScorecardWidgetProps) {
  const [localError, setLocalError] = useState<string | null>(null);

  const glucoseMmol = parseOptionalNonNegative(values.fastingGlucoseMmol);
  const triglyceridesMmol = parseOptionalNonNegative(values.triglyceridesMmol);
  const hdlMmol = parseOptionalNonNegative(values.hdlMmol);
  const waistCm = parseOptionalPositive(values.waistCm);
  const systolicBp = parseOptionalPositive(values.systolicBp);
  const diastolicBp = parseOptionalPositive(values.diastolicBp);
  const hba1cPercent = parseOptionalPositive(values.hba1cPercent);
  const fastingInsulinUiuMl = parseOptionalNonNegative(values.fastingInsulinUiuMl);

  const evaluation = useMemo(() => {
    try {
      setLocalError(null);
      return evaluate7MarkerScorecard(
        {
          waistCm,
          systolicBp,
          diastolicBp,
          fastingGlucoseMmol: glucoseMmol,
          hba1cPercent,
          fastingInsulinUiuMl,
          triglyceridesMmol,
          hdlMmol,
        },
        biologicalSex,
      );
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Invalid marker value');
      return null;
    }
  }, [
    biologicalSex,
    waistCm,
    systolicBp,
    diastolicBp,
    glucoseMmol,
    hba1cPercent,
    fastingInsulinUiuMl,
    triglyceridesMmol,
    hdlMmol,
  ]);

  const bmi = useMemo(() => {
    if (weightKg > 0 && heightCm > 0) {
      return computeBmi(weightKg, heightCm);
    }
    return null;
  }, [weightKg, heightCm]);

  const whtr = useMemo(() => {
    if (waistCm && heightCm > 0) {
      return computeWhtr(waistCm, heightCm);
    }
    return null;
  }, [waistCm, heightCm]);

  const homaIr = useMemo(() => {
    if (glucoseMmol !== null && fastingInsulinUiuMl !== null) {
      return computeHomaIrFromMmol(glucoseMmol, fastingInsulinUiuMl);
    }
    return null;
  }, [glucoseMmol, fastingInsulinUiuMl]);

  const displayGlucose =
    glucoseMmol !== null
      ? unit === 'mmol_l'
        ? String(glucoseMmol)
        : String(glucoseMmolToMgDl(glucoseMmol))
      : '';
  const displayTrig =
    triglyceridesMmol !== null
      ? unit === 'mmol_l'
        ? String(triglyceridesMmol)
        : String(triglyceridesMmolToMgDl(triglyceridesMmol))
      : '';
  const displayHdl =
    hdlMmol !== null
      ? unit === 'mmol_l'
        ? String(hdlMmol)
        : String(hdlMmolToMgDl(hdlMmol))
      : '';

  function updateField(field: keyof ScorecardFormValues, rawValue: string) {
    if (!onChangeValues) return;
    onChangeValues({ ...values, [field]: rawValue });
  }

  function updateUnitConvertedField(
    field: 'fastingGlucoseMmol' | 'triglyceridesMmol' | 'hdlMmol',
    rawInput: string,
  ) {
    if (!onChangeValues) return;
    if (!rawInput.trim()) {
      onChangeValues({ ...values, [field]: '' });
      return;
    }
    const parsed = Number(rawInput);
    if (!Number.isFinite(parsed) || parsed < 0) {
      return;
    }
    if (unit === 'mmol_l') {
      onChangeValues({ ...values, [field]: String(parsed) });
      return;
    }
    const mmolValue =
      field === 'fastingGlucoseMmol'
        ? glucoseMgDlToMmol(parsed)
        : field === 'triglyceridesMmol'
          ? triglyceridesMgDlToMmol(parsed)
          : hdlMgDlToMmol(parsed);
    onChangeValues({ ...values, [field]: String(mmolValue) });
  }

  const unitLabel = unit === 'mmol_l' ? 'mmol/L' : 'mg/dL';

  const markerCards: Array<{
    key: keyof NonNullable<typeof evaluation>['markers'];
    title: string;
    valueDisplay: string;
    targetHint: string;
  }> = [
    {
      key: 'waist_circumference',
      title: '1. Waist Circumference',
      valueDisplay: waistCm !== null ? `${waistCm} cm` : '—',
      targetHint: biologicalSex === 'male' ? '< 94 cm optimal' : '< 80 cm optimal',
    },
    {
      key: 'blood_pressure',
      title: '2. Blood Pressure',
      valueDisplay:
        systolicBp !== null && diastolicBp !== null ? `${systolicBp}/${diastolicBp} mmHg` : '—',
      targetHint: '< 120/80 mmHg',
    },
    {
      key: 'fasting_blood_sugar',
      title: '3. Fasting Blood Sugar',
      valueDisplay: displayGlucose ? `${displayGlucose} ${unitLabel}` : '—',
      targetHint: unit === 'mmol_l' ? '< 5.6 mmol/L' : '< 100.9 mg/dL',
    },
    {
      key: 'hba1c',
      title: '4. HbA1c',
      valueDisplay: hba1cPercent !== null ? `${hba1cPercent}%` : '—',
      targetHint: '< 5.7%',
    },
    {
      key: 'fasting_insulin',
      title: '5. Fasting Insulin',
      valueDisplay: fastingInsulinUiuMl !== null ? `${fastingInsulinUiuMl} uIU/mL` : '—',
      targetHint: '< 8.0 uIU/mL',
    },
    {
      key: 'triglycerides',
      title: '6. Triglycerides',
      valueDisplay: displayTrig ? `${displayTrig} ${unitLabel}` : '—',
      targetHint: unit === 'mmol_l' ? '< 1.7 mmol/L' : '< 150.6 mg/dL',
    },
    {
      key: 'hdl',
      title: '7. HDL cholesterol',
      valueDisplay: displayHdl ? `${displayHdl} ${unitLabel}` : '—',
      targetHint:
        unit === 'mmol_l'
          ? biologicalSex === 'male'
            ? '>= 1.3 mmol/L'
            : '>= 1.55 mmol/L'
          : biologicalSex === 'male'
            ? '>= 50.3 mg/dL'
            : '>= 59.9 mg/dL',
    },
  ];

  return (
    <section className="bg-[#FFFFFF] border border-[#DFD6C7] rounded-2xl p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#DFD6C7] pb-4">
        <div>
          <h2 className="text-lg font-bold text-[#17211C]">7-Marker Metabolic Risk Scorecard</h2>
          <p className="text-sm text-[#47544D]">
            Deterministic Insulin IQ &amp; IDF cardiometabolic screening powered by{' '}
            <code className="text-xs font-mono bg-[#F3EDE3] px-1.5 py-0.5 rounded">
              @afyattude/clinical-math
            </code>
          </p>
        </div>

        <div className="inline-flex items-center rounded-xl bg-[#F3EDE3] p-1 border border-[#DFD6C7] self-start">
          <button
            type="button"
            onClick={() => onToggleUnit('mmol_l')}
            aria-pressed={unit === 'mmol_l'}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              unit === 'mmol_l'
                ? 'bg-[#144D36] text-[#FFFFFF]'
                : 'bg-[#F3EDE3] text-[#47544D] hover:text-[#17211C]'
            }`}
          >
            mmol/L (Kenya SI)
          </button>
          <button
            type="button"
            onClick={() => onToggleUnit('mg_dl')}
            aria-pressed={unit === 'mg_dl'}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              unit === 'mg_dl'
                ? 'bg-[#144D36] text-[#FFFFFF]'
                : 'bg-[#F3EDE3] text-[#47544D] hover:text-[#17211C]'
            }`}
          >
            mg/dL (US)
          </button>
        </div>
      </div>

      {/* Derived Clinical Indices */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl bg-[#FAF7F2] border border-[#DFD6C7] p-4">
          <p className="text-xs font-medium text-[#68756E] uppercase tracking-wide">BMI</p>
          <p className="mt-1 text-2xl font-bold text-[#17211C]">{bmi !== null ? bmi : '—'}</p>
          <p className="text-xs text-[#47544D]">kg/m²</p>
        </div>
        <div className="rounded-xl bg-[#FAF7F2] border border-[#DFD6C7] p-4">
          <p className="text-xs font-medium text-[#68756E] uppercase tracking-wide">
            Waist-to-Height Ratio
          </p>
          <p className="mt-1 text-2xl font-bold text-[#17211C]">{whtr !== null ? whtr : '—'}</p>
          <p className="text-xs text-[#47544D]">Target &lt; 0.500</p>
        </div>
        <div className="rounded-xl bg-[#FAF7F2] border border-[#DFD6C7] p-4">
          <p className="text-xs font-medium text-[#68756E] uppercase tracking-wide">HOMA-IR</p>
          <p className="mt-1 text-2xl font-bold text-[#17211C]">{homaIr !== null ? homaIr : '—'}</p>
          <p className="text-xs text-[#47544D]">(Glucose × Insulin) / 22.5</p>
        </div>
      </div>

      {!readOnly && onChangeValues ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#17211C]">Waist (cm)</span>
            <input
              type="number"
              step="0.1"
              value={values.waistCm}
              onChange={(e) => updateField('waistCm', e.target.value)}
              className="w-full rounded-lg border border-[#C6BAA6] bg-[#FFFFFF] px-3 py-2 text-sm text-[#17211C]"
              placeholder="e.g. 94"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#17211C]">Systolic BP (mmHg)</span>
            <input
              type="number"
              value={values.systolicBp}
              onChange={(e) => updateField('systolicBp', e.target.value)}
              className="w-full rounded-lg border border-[#C6BAA6] bg-[#FFFFFF] px-3 py-2 text-sm text-[#17211C]"
              placeholder="e.g. 128"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#17211C]">Diastolic BP (mmHg)</span>
            <input
              type="number"
              value={values.diastolicBp}
              onChange={(e) => updateField('diastolicBp', e.target.value)}
              className="w-full rounded-lg border border-[#C6BAA6] bg-[#FFFFFF] px-3 py-2 text-sm text-[#17211C]"
              placeholder="e.g. 82"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#17211C]">
              Fasting glucose ({unitLabel})
            </span>
            <input
              type="number"
              step="0.1"
              aria-label="Fasting glucose"
              value={displayGlucose}
              onChange={(e) => updateUnitConvertedField('fastingGlucoseMmol', e.target.value)}
              className="w-full rounded-lg border border-[#C6BAA6] bg-[#FFFFFF] px-3 py-2 text-sm text-[#17211C]"
              placeholder={unit === 'mmol_l' ? 'e.g. 6.1' : 'e.g. 110'}
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#17211C]">HbA1c (%)</span>
            <input
              type="number"
              step="0.1"
              value={values.hba1cPercent}
              onChange={(e) => updateField('hba1cPercent', e.target.value)}
              className="w-full rounded-lg border border-[#C6BAA6] bg-[#FFFFFF] px-3 py-2 text-sm text-[#17211C]"
              placeholder="e.g. 6.0"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#17211C]">
              Fasting Insulin (uIU/mL)
            </span>
            <input
              type="number"
              step="0.1"
              value={values.fastingInsulinUiuMl}
              onChange={(e) => updateField('fastingInsulinUiuMl', e.target.value)}
              className="w-full rounded-lg border border-[#C6BAA6] bg-[#FFFFFF] px-3 py-2 text-sm text-[#17211C]"
              placeholder="e.g. 14.5"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#17211C]">
              Triglycerides ({unitLabel})
            </span>
            <input
              type="number"
              step="0.1"
              aria-label="Triglycerides"
              value={displayTrig}
              onChange={(e) => updateUnitConvertedField('triglyceridesMmol', e.target.value)}
              className="w-full rounded-lg border border-[#C6BAA6] bg-[#FFFFFF] px-3 py-2 text-sm text-[#17211C]"
              placeholder={unit === 'mmol_l' ? 'e.g. 1.9' : 'e.g. 168'}
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#17211C]">
              HDL cholesterol ({unitLabel})
            </span>
            <input
              type="number"
              step="0.1"
              aria-label="HDL cholesterol"
              value={displayHdl}
              onChange={(e) => updateUnitConvertedField('hdlMmol', e.target.value)}
              className="w-full rounded-lg border border-[#C6BAA6] bg-[#FFFFFF] px-3 py-2 text-sm text-[#17211C]"
              placeholder={unit === 'mmol_l' ? 'e.g. 1.1' : 'e.g. 42'}
            />
          </label>
        </div>
      ) : null}

      {localError ? (
        <div className="rounded-xl bg-[#FCE8E6] border border-[#F2B2AD] px-4 py-3 text-sm text-[#B3261E]">
          {localError}
        </div>
      ) : null}

      {/* 7 Marker Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {markerCards.map((item) => {
          const band = evaluation ? evaluation.markers[item.key] : null;
          const style = bandStyles(band);
          return (
            <div
              key={item.key}
              className="rounded-xl bg-[#FAF7F2] border border-[#DFD6C7] p-4 flex flex-col justify-between gap-2"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-bold text-[#17211C]">{item.title}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-xs font-semibold border ${style.bg} ${style.text} ${style.border}`}
                >
                  {style.label}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-lg font-bold text-[#17211C]">{item.valueDisplay}</span>
                <span className="text-xs text-[#68756E]">{item.targetHint}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Summary & Action */}
      {evaluation ? (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-xl bg-[#F3EDE3] border border-[#DFD6C7] p-4">
          <div className="flex items-center gap-3">
            {evaluation.summary.overallRisk === 'highest' ? (
              <AlertTriangle className="h-5 w-5 text-[#B3261E] shrink-0" />
            ) : evaluation.summary.overallRisk === 'moderate' ? (
              <Info className="h-5 w-5 text-[#A65107] shrink-0" />
            ) : (
              <CheckCircle2 className="h-5 w-5 text-[#176B3E] shrink-0" />
            )}
            <div className="text-sm text-[#17211C]">
              <span className="font-bold">
                Overall Risk Band: {evaluation.summary.overallRisk.toUpperCase()}
              </span>{' '}
              <span className="text-[#47544D]">
                ({evaluation.summary.low} Low · {evaluation.summary.moderate} Moderate ·{' '}
                {evaluation.summary.highest} Highest)
              </span>
            </div>
          </div>

          {onSubmitScorecard ? (
            <button
              type="button"
              onClick={onSubmitScorecard}
              disabled={submitting}
              data-action="scorecard.record_baseline"
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#144D36] text-[#FFFFFF] text-sm font-semibold hover:bg-[#0E3928] disabled:cursor-not-allowed disabled:bg-[#EAE2D6] disabled:text-[#68756E]"
            >
              <Activity className="h-4 w-4" />
              <span>{submitting ? 'Saving Scorecard...' : 'Save Baseline Scorecard'}</span>
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
